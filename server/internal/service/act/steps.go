package act

import (
	"cmp"
	"encoding/json"
	"net/url"
	"regexp"
	"strconv"
	"strings"

	"server-bui/internal/models"
)

const (
	scrollStepPx   = 600
	maxWaitSeconds = 5.0
	minWaitSeconds = 0.2
	defaultWait    = "1"
	maxClickCount  = 3
)

type stepBuilder func(fields, view) (models.ActStep, bool)

type stepKey struct {
	key   string
	build stepBuilder
}

var stepKeys = []stepKey{
	{"say", ignoreView(sayStep)},
	{"point", spotStep(models.ActKindPoint, "point")},
	{"click", clickStep("click", 1, false)},
	{"doubleClick", clickStep("doubleClick", 2, false)},
	{"rightClick", clickStep("rightClick", 1, true)},
	{"hover", spotStep(models.ActKindHover, "hover")},
	{"target", spotStep(models.ActKindTarget, "target")},
	{"drag", dragStep},
	{"fill", ignoreView(fillStep)},
	{"type", ignoreView(typeStep)},
	{"press", ignoreView(pressStep)},
	{"scroll", ignoreView(scrollStep)},
	{"open", ignoreView(urlStep(models.ActKindOpen, "open"))},
	{"newTab", ignoreView(urlStep(models.ActKindNewTab, "newTab"))},
	{"switchTab", switchTabStep},
	{"closeTab", closeTabStep},
	{"wait", ignoreView(waitStep)},
	{"back", ignoreView(markerStep(models.ActKindBack))},
	{"forward", ignoreView(markerStep(models.ActKindForward))},
	{"handoff", ignoreView(handOffStep)},
	{"draw", drawStep},
	{"next", ignoreView(textStep(models.ActKindNext))},
	{"done", ignoreView(textStep(models.ActKindDone))},
}

var handOffKinds = map[string]bool{"annotate": true, "panel": true}

var drawShapes = map[models.ActShape]bool{
	models.ActShapeUnderline: true, models.ActShapeHighlight: true,
	models.ActShapeBox: true, models.ActShapeArrow: true, models.ActShapeNote: true,
}

var shapeAliases = map[string]models.ActShape{"circle": models.ActShapeBox, "oval": models.ActShapeBox, "ring": models.ActShapeBox}

var scrollDirections = map[string]int{"down": scrollStepPx, "up": -scrollStepPx}

func stepFrom(object fields, shot view) (models.ActStep, bool) {
	for _, candidate := range stepKeys {
		if _, ok := object[candidate.key]; ok {
			return candidate.build(object, shot)
		}
	}
	return models.ActStep{}, false
}

func ignoreView(build func(fields) (models.ActStep, bool)) stepBuilder {
	return func(f fields, _ view) (models.ActStep, bool) {
		return build(f)
	}
}

func (f fields) text(key string) string {
	raw, ok := f[key]
	if !ok {
		return ""
	}
	var s string
	if json.Unmarshal(raw, &s) == nil {
		return strings.TrimSpace(s)
	}
	var n json.Number
	if json.Unmarshal(raw, &n) == nil {
		return n.String()
	}
	return ""
}

func (f fields) flag(key string) bool {
	var on bool
	return json.Unmarshal(f[key], &on) == nil && on
}

var (
	userCalledBuiAtEnd   = regexp.MustCompile(`,\s*(?i:bui|boo-ee)\s*([.!?])`)
	userCalledBuiAtStart = regexp.MustCompile(`^(?i:bui|boo-ee),\s*`)
)

func withoutCallingUserBui(text string) string {
	text = userCalledBuiAtEnd.ReplaceAllString(text, "$1")
	text = userCalledBuiAtStart.ReplaceAllString(text, "")
	if text == "" {
		return text
	}
	return strings.ToUpper(text[:1]) + text[1:]
}

func sayStep(f fields) (models.ActStep, bool) {
	text := withoutCallingUserBui(f.text("say"))
	return models.ActStep{Kind: models.ActKindSay, Text: text, Value: f.text("jot")}, text != ""
}

func textStep(kind models.ActKind) func(fields) (models.ActStep, bool) {
	return func(f fields) (models.ActStep, bool) {
		return models.ActStep{Kind: kind, Text: f.text(string(kind))}, true
	}
}

func markerStep(kind models.ActKind) func(fields) (models.ActStep, bool) {
	return func(fields) (models.ActStep, bool) {
		return models.ActStep{Kind: kind}, true
	}
}

func spotStep(kind models.ActKind, key string) stepBuilder {
	return func(f fields, shot view) (models.ActStep, bool) {
		at, ok := locate(f, key, "ref", shot)
		if !ok {
			return models.ActStep{}, false
		}
		return models.ActStep{Kind: kind, Ref: at.ref, X: at.x, Y: at.y, Text: f.text("label")}, true
	}
}

func clickStep(key string, count int, right bool) stepBuilder {
	place := spotStep(models.ActKindClick, key)
	return func(f fields, shot view) (models.ActStep, bool) {
		step, ok := place(f, shot)
		clicks := count
		if asked, err := strconv.Atoi(f.text("count")); err == nil && count == 1 {
			clicks = min(max(asked, 1), maxClickCount)
		}
		if clicks > 1 {
			step.Count = clicks
		}
		step.Right = right || f.flag("right")
		return step, ok
	}
}

func dragStep(f fields, shot view) (models.ActStep, bool) {
	from, fromOK := locate(f, "drag", "ref", shot)
	to, toOK := locate(f, "to", "toRef", shot)
	step := models.ActStep{Kind: models.ActKindDrag, Ref: from.ref, X: from.x, Y: from.y, ToRef: to.ref, ToX: to.x, ToY: to.y, Text: f.text("label")}
	return step, fromOK && toOK
}

func fillStep(f fields) (models.ActStep, bool) {
	ref := normaliseRef(f.text("fill"))
	value := f.text("text")
	if _, ok := f["text"]; !ok {
		value = f.text("value")
	}
	return models.ActStep{Kind: models.ActKindFill, Ref: ref, Value: value}, ref != ""
}

func typeStep(f fields) (models.ActStep, bool) {
	var text string
	if json.Unmarshal(f["type"], &text) != nil || text == "" {
		return models.ActStep{}, false
	}
	return models.ActStep{Kind: models.ActKindType, Value: text}, true
}

func pressStep(f fields) (models.ActStep, bool) {
	key := normaliseKey(f.text("press"))
	return models.ActStep{Kind: models.ActKindPress, Key: key, Ref: normaliseRef(f.text("ref"))}, key != ""
}

func scrollStep(f fields) (models.ActStep, bool) {
	value := f.text("scroll")
	if dy, ok := scrollDirections[strings.ToLower(value)]; ok {
		return models.ActStep{Kind: models.ActKindScroll, Dy: dy}, true
	}
	if dy, err := strconv.Atoi(value); err == nil && dy != 0 {
		return models.ActStep{Kind: models.ActKindScroll, Dy: dy}, true
	}
	ref := normaliseRef(value)
	return models.ActStep{Kind: models.ActKindScroll, Ref: ref}, ref != ""
}

func urlStep(kind models.ActKind, key string) func(fields) (models.ActStep, bool) {
	return func(f fields) (models.ActStep, bool) {
		link := f.text(key)
		if link != "" && !strings.Contains(link, "://") {
			link = "https://" + link
		}
		parsed, err := url.Parse(link)
		if err != nil || (parsed.Scheme != "http" && parsed.Scheme != "https") || parsed.Host == "" {
			return models.ActStep{}, false
		}
		return models.ActStep{Kind: kind, URL: parsed.String()}, true
	}
}

func switchTabStep(f fields, shot view) (models.ActStep, bool) {
	id, err := strconv.Atoi(f.text("switchTab"))
	return models.ActStep{Kind: models.ActKindSwitchTab, TabID: id}, err == nil && shot.knowsTab(id)
}

func closeTabStep(f fields, shot view) (models.ActStep, bool) {
	if f.flag("closeTab") {
		return models.ActStep{Kind: models.ActKindCloseTab}, true
	}
	id, err := strconv.Atoi(f.text("closeTab"))
	return models.ActStep{Kind: models.ActKindCloseTab, TabID: id}, err == nil && shot.knowsTab(id)
}

func waitStep(f fields) (models.ActStep, bool) {
	seconds, err := strconv.ParseFloat(f.text("wait"), 64)
	if err != nil {
		return models.ActStep{Kind: models.ActKindWait, Value: defaultWait}, true
	}
	seconds = min(max(seconds, minWaitSeconds), maxWaitSeconds)
	return models.ActStep{Kind: models.ActKindWait, Value: strconv.FormatFloat(seconds, 'f', -1, 64)}, true
}

func handOffStep(f fields) (models.ActStep, bool) {
	kind := strings.ToLower(f.text("handoff"))
	return models.ActStep{Kind: models.ActKindHandOff, Text: kind, Value: f.text("request")}, handOffKinds[kind]
}

func drawStep(f fields, shot view) (models.ActStep, bool) {
	name := strings.ToLower(f.text("draw"))
	shape := cmp.Or(shapeAliases[name], models.ActShape(name))
	note := f.text("text")
	step := models.ActStep{Kind: models.ActKindDraw, Text: string(shape), Value: note}
	fits := drawShapes[shape] && (shape != models.ActShapeNote || note != "")
	if box, ok := locateArea(f["on"], shot); ok {
		step.X, step.Y, step.ToX, step.ToY = box.left, box.top, box.right, box.bottom
		return step, fits
	}
	at, ok := locate(f, "on", "ref", shot)
	step.Ref, step.X, step.Y = at.ref, at.x, at.y
	return step, ok && fits
}
