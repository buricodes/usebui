package turn

import (
	"encoding/json"
	"time"

	"server-bui/global"
	"server-bui/internal/models"
	"server-bui/internal/prompt"
)

type stream struct {
	r *run

	content       string
	completionErr error

	turnType           models.TurnType
	ackSpoken          bool
	droppedSentences   int
	realSentences      int
	earlyActionEmitted bool
	blocksLiveHandled  bool
	blocksEmitted      int
	blocksExpected     int
	pendingReveals     []pendingBlockReveal
}

type deltaReader struct {
	tracker      *sentenceTracker
	typeCh       chan models.TurnType
	blocksCh     chan []models.UIBlockInstruction
	earlyCh      chan turnCompletion
	firstToken   chan struct{}
	start        time.Time
	sawToken     bool
	streamType   string
	earlyChecked bool
	blocksSent   bool
}

func (d *deltaReader) onDelta(delta string) {
	if !d.sawToken {
		d.sawToken = true
		global.Logger.Info("first llm token", "elapsedMs", time.Since(d.start).Milliseconds())
		close(d.firstToken)
	}
	if d.streamType == "" {
		if t, ok := topLevelString(d.tracker.Raw()+delta, topLevelTypeRe); ok {
			d.streamType = t
			d.typeCh <- models.TurnType(t)
		}
	}
	d.tracker.onDelta(delta)
	if d.streamType == "annotate" && !d.earlyChecked {
		if early, ok := detectEarlyAnnotate(d.tracker.Raw()); ok {
			d.earlyChecked = true
			d.earlyCh <- early
		}
	}
	if d.blocksSent {
		return
	}
	raw, ok := d.tracker.Blocks()
	if !ok {
		return
	}
	d.blocksSent = true
	var blocks []models.UIBlockInstruction
	if err := json.Unmarshal(raw, &blocks); err != nil {
		global.Logger.Warn("model's blocks array failed to parse, dropping", "error", err.Error(), global.UserPreview("rawPreview", string(raw), 500))
		return
	}
	d.blocksCh <- blocks
}

func (r *run) streamAndSpeak(message string, prefixLen int, acks <-chan ackResult) *stream {
	sentenceCh := make(chan string, 4)
	reader := &deltaReader{
		tracker:    newSentenceTracker(sentenceCh),
		typeCh:     make(chan models.TurnType, 1),
		blocksCh:   make(chan []models.UIBlockInstruction, 1),
		earlyCh:    make(chan turnCompletion, 1),
		firstToken: make(chan struct{}),
		start:      r.req.Start,
	}
	s := &stream{r: r}

	go func() {
		defer close(sentenceCh)
		s.content, s.completionErr = r.ai.Turn.Complete(r.ctx, prompt.TurnActionSystemInstruction, message, prefixLen, prompt.TurnActionResponseSchema, reader.onDelta)
		reader.tracker.flush()
	}()

	fillerDelay := time.Duration(global.Config.Turn.FillerDelaySeconds) * time.Second
	firstToken := reader.firstToken
	var fillerTimer <-chan time.Time

	for {
		select {
		case sentence, ok := <-sentenceCh:
			if !ok {
				return s
			}
			s.onSentence(sentence, reader.typeCh)
		case t := <-reader.typeCh:
			s.turnType = t
		case early := <-reader.earlyCh:
			s.onEarlyAnnotate(early)
		case blocks := <-reader.blocksCh:
			s.onBlocks(blocks)
		case ack := <-acks:
			s.onAcknowledgment(ack)
		case <-firstToken:
			firstToken = nil
			fillerTimer = time.After(fillerDelay)
		case <-fillerTimer:
			fillerTimer = nil
			s.onFillerDue()
		}
	}
}

func (s *stream) onSentence(sentence string, typeCh <-chan models.TurnType) {
	if s.turnType == "" {
		select {
		case t := <-typeCh:
			s.turnType = t
		default:
		}
	}
	if !shouldSpeakTurnText(s.turnType, s.ackSpoken) {
		s.droppedSentences++
		return
	}
	if s.realSentences == 0 {
		global.Logger.Info("first sentence ready", "elapsedMs", s.r.elapsedMs(), "afterAck", s.ackSpoken)
	}
	s.r.say(sentence)
	s.realSentences++
	for i := range s.pendingReveals {
		if !s.pendingReveals[i].revealed && s.realSentences-1 == s.pendingReveals[i].afterSentence {
			s.r.out.Emit(models.TurnEventNameReveal, models.UIRevealEvent{ID: s.pendingReveals[i].id})
			s.pendingReveals[i].revealed = true
		}
	}
}

func (s *stream) onEarlyAnnotate(early turnCompletion) {
	s.earlyActionEmitted = true
	global.Logger.Info("annotate hand-off emitted early", "elapsedMs", s.r.elapsedMs())
	s.r.out.Emit(models.TurnEventNameAction, models.ActionEvent{TurnAction: models.TurnAction{Type: early.Type, Text: early.Text, Goal: early.Goal}})
}

func (s *stream) onBlocks(blocks []models.UIBlockInstruction) {
	s.blocksLiveHandled = true
	s.blocksExpected = len(blocks)
	s.blocksEmitted, s.pendingReveals = s.r.emitBlocks(blocks)
}

func (s *stream) onAcknowledgment(ack ackResult) {
	if s.r.spoken != 0 || ack.text == "" || s.earlyActionEmitted {
		return
	}
	s.ackSpoken = true
	s.r.acknowledge(ack)
}

func (s *stream) onFillerDue() {
	if s.r.spoken != 0 || s.earlyActionEmitted {
		return
	}
	global.Logger.Info("speaking filler", "elapsedMs", s.r.elapsedMs())
	s.r.say(pickFiller())
}

func (s *stream) spokeRealSentence() bool {
	return s.realSentences > 0
}
