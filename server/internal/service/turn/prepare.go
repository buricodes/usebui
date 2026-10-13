package turn

import (
	"server-bui/global"
	"server-bui/internal/models"
	"server-bui/internal/prompt"
	"server-bui/internal/service/job"
)

type ackResult struct {
	text    string
	haikuMs int64
}

func (r *run) transcribe() (string, bool) {
	switch {
	case r.req.Proactive:
		global.Logger.Info("proactive turn, skipping STT", "elapsedMs", r.elapsedMs())
		return "", true
	case r.req.Transcript != "":
		global.Logger.Info("stt streamed by the client", "elapsedMs", r.elapsedMs(), "finalTextAfterStopMs", r.req.ClientSttMs, global.UserText("transcript", r.req.Transcript))
		r.out.Emit(models.TurnEventNameTranscript, models.TranscriptEvent{Text: r.req.Transcript})
		return r.req.Transcript, true
	}
	transcript, _, err := r.elevenLabs.Transcribe(r.ctx, r.req.Audio, r.req.AudioContentType)
	if err != nil {
		r.out.Error(models.ErrorStageSTT, err)
		return "", false
	}
	global.Logger.Info("stt done", "elapsedMs", r.elapsedMs(), "audioBytes", len(r.req.Audio), global.UserText("transcript", transcript))
	r.out.Emit(models.TurnEventNameTranscript, models.TranscriptEvent{Text: transcript})
	return transcript, true
}

func (r *run) nothingHeard() {
	global.Logger.Info("empty transcript, not calling the model", "elapsedMs", r.elapsedMs(), "audioBytes", len(r.req.Audio))
	r.say(didNotCatchLine)
	r.out.Emit(models.TurnEventNameDone, models.DoneEvent{TotalSentences: 1})
}

func (r *run) startAcknowledgment(transcript string) <-chan ackResult {
	acks := make(chan ackResult, 1)
	if transcript == "" || r.ack == nil || !r.ack.Available() {
		return acks
	}
	go func() {
		text, haikuMs, err := r.ack.Generate(r.ctx, transcript)
		if err != nil {
			global.Logger.Warn("dynamic acknowledgment failed", "error", err.Error())
			return
		}
		select {
		case acks <- ackResult{text: text, haikuMs: haikuMs}:
		default:
		}
	}()
	return acks
}

func (r *run) loadPendingJob() *models.PendingJob {
	if r.req.PendingJobID == 0 {
		return nil
	}
	j, err := r.jobs.GetForUser(r.ctx, r.req.UserID, r.req.PendingJobID)
	if err != nil {
		global.Logger.Warn("pendingJobId not found for this user", "jobId", r.req.PendingJobID, "error", err.Error())
		return nil
	}
	r.pendingJob = &models.PendingJobStatus{JobID: j.ID, Status: models.JobStatus(j.Status)}
	return &models.PendingJob{
		AgentName: j.AgentName,
		Status:    j.Status,
		Result:    job.ResultText(j),
		Error:     j.Error.String,
	}
}

func (r *run) composePrompt(transcript string, pendingJob *models.PendingJob) (string, int) {
	req := r.req
	agentsBusy := !r.jobs.AgentLikelyFree()
	activity, journeyShrunk := prompt.FitSpokenActivity(req.Activity, global.Config.Turn.JourneyBudgetChars)
	message, prefixLen := prompt.ComposeActionPrompt(prompt.ActionPromptInput{
		Message:           transcript,
		Context:           req.BrowserContext,
		HistorySummary:    req.HistorySummary,
		RecentTurns:       req.RecentTurns,
		Last:              req.LastInteraction,
		GestureCandidates: req.GestureCandidates,
		Activity:          activity,
		PendingReply:      req.PendingReply,
		PendingJob:        pendingJob,
		FollowUp:          req.FollowUp,
		AgentsBusy:        agentsBusy,
		Panels:            req.Panels,
		Memories:          r.recallMemories(transcript),
		Plan:              req.Plan,
		Device:            req.Device,
		WebFindings:       r.web,
	})
	contextBytes := len(req.ContextRaw)
	global.Logger.Info("composed turn prompt",
		"elapsedMs", r.elapsedMs(),
		"promptVersion", prompt.TurnActionPromptVersion,
		"contextBytes", contextBytes,
		"promptBytes", len(message),
		"contextPrefixLen", prefixLen,
		"gestureCandidateCount", len(req.GestureCandidates),
		"historySummaryBytes", len(req.HistorySummary),
		"recentTurnCount", len(req.RecentTurns),
		"hasPendingReply", req.PendingReply != nil,
		"pageChanges", len(req.Activity.PageChanges),
		global.UserText("page", req.BrowserContext.Title),
		"journeyPages", len(req.Activity.Journey),
		global.UserText("journeyTitles", req.Activity.JourneyTitles()),
		"journeyPassedThrough", req.Activity.PassedThrough(),
		"journeyShrunk", journeyShrunk,
		"activityBytes", len(prompt.FormatSpokenActivity(activity)),
		"proactive", req.Proactive,
		"followUp", req.FollowUp != nil,
		"keptPanels", len(req.Panels),
		"memoriesRecalled", len(r.recalled),
	)
	if contextBytes > global.Config.Turn.LargeContextWarnBytes {
		global.Logger.Warn("context payload larger than expected",
			"contextBytes", contextBytes,
			global.UserText("url", req.BrowserContext.URL),
			global.UserText("title", req.BrowserContext.Title),
		)
	}
	return message, prefixLen
}

func (r *run) say(written string) {
	text, refs := splitPointers(written)
	text, keys := splitShortcuts(text)
	if text == "" {
		return
	}
	mime, b64, ttsMs, err := r.elevenLabs.SynthesizeBase64(r.ctx, text)
	if r.spoken == 0 {
		global.Logger.Info("first tts done", "ttsMs", ttsMs, "elapsedMs", r.elapsedMs())
	}
	index := r.spoken
	r.spoken++
	global.Logger.Info("bui said", "index", index, "refs", refs, "keys", keys, global.UserText("text", text))
	r.out.Emit(models.TurnEventNameSentence, models.ReplySentenceEvent{Index: index, Text: text, Refs: refs, Keys: keys})
	if err != nil {
		r.out.Error(models.ErrorStageTTS, err)
		return
	}
	r.out.Emit(models.TurnEventNameAudioChunk, models.AudioChunkEvent{SentenceIndex: index, Seq: 0, Mime: mime, B64: b64})
}

func (r *run) acknowledge(ack ackResult) {
	global.Logger.Info("speaking dynamic acknowledgment", "elapsedMs", r.elapsedMs())
	mime, b64, ttsMs, err := r.elevenLabs.SynthesizeBase64(r.ctx, ack.text)
	global.Logger.Info("first tts done", "ttsMs", ttsMs, "elapsedMs", r.elapsedMs())
	r.spoken++
	if err != nil {
		r.out.Error(models.ErrorStageTTS, err)
	} else {
		r.out.Emit(models.TurnEventNameAcknowledgment, models.AcknowledgmentEvent{Text: ack.text, Mime: mime, B64: b64})
	}
	global.Logger.Info("dynamic acknowledgment timing", "haikuMs", ack.haikuMs, "ttsMs", ttsMs, "totalMs", ack.haikuMs+ttsMs)
}
