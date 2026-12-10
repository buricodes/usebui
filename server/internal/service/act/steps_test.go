package act

import (
	"encoding/json"
	"testing"

	"server-bui/internal/models"
)

var stepCases = []struct {
	line string
	want models.ActStep
	ok   bool
}{
	{`{"say":" Hello "}`, models.ActStep{Kind: models.ActKindSay, Text: "Hello"}, true},
	{`{"say":""}`, models.ActStep{}, false},
	{`{"say":"It's 449 99.","jot":" £449.99 "}`, models.ActStep{Kind: models.ActKindSay, Text: "It's 449 99.", Value: "£449.99"}, true},
	{`{"point":"# 12","label":"Inbox"}`, models.ActStep{Kind: models.ActKindPoint, Ref: "#12", Text: "Inbox"}, true},
	{`{"point":[100,200],"label":"Dot"}`, models.ActStep{Kind: models.ActKindPoint, X: 100, Y: 200, Text: "Dot"}, true},
	{`{"click":"#4"}`, models.ActStep{Kind: models.ActKindClick, Ref: "#4"}, true},
	{`{"click":"the button"}`, models.ActStep{}, false},
	{`{"click":[10,20]}`, models.ActStep{Kind: models.ActKindClick, X: 10, Y: 20}, true},
	{`{"click":[801,20]}`, models.ActStep{}, false},
	{`{"click":[-1,20]}`, models.ActStep{}, false},
	{`{"click":[10]}`, models.ActStep{}, false},
	{`{"click":["a","b"]}`, models.ActStep{}, false},
	{`{"click":[10,20],"ref":"#9"}`, models.ActStep{Kind: models.ActKindClick, Ref: "#9"}, true},
	{`{"click":"#4","count":2}`, models.ActStep{Kind: models.ActKindClick, Ref: "#4", Count: 2}, true},
	{`{"click":"#4","count":9}`, models.ActStep{Kind: models.ActKindClick, Ref: "#4", Count: maxClickCount}, true},
	{`{"doubleClick":[5,6]}`, models.ActStep{Kind: models.ActKindClick, X: 5, Y: 6, Count: 2}, true},
	{`{"rightClick":"#8"}`, models.ActStep{Kind: models.ActKindClick, Ref: "#8", Right: true}, true},
	{`{"click":"#8","right":true}`, models.ActStep{Kind: models.ActKindClick, Ref: "#8", Right: true}, true},
	{`{"target":"#12","label":"Settings"}`, models.ActStep{Kind: models.ActKindTarget, Ref: "#12", Text: "Settings"}, true},
	{`{"target":[640,80],"label":"Avatar"}`, models.ActStep{Kind: models.ActKindTarget, X: 640, Y: 80, Text: "Avatar"}, true},
	{`{"target":[640,800]}`, models.ActStep{}, false},
	{`{"goal":"book a flight"}`, models.ActStep{}, false},
	{`{"draw":"circle","on":"#12","text":"Start here"}`, models.ActStep{Kind: models.ActKindDraw, Text: "box", Ref: "#12", Value: "Start here"}, true},
	{`{"draw":"Arrow","on":[300,40]}`, models.ActStep{Kind: models.ActKindDraw, Text: "arrow", X: 300, Y: 40}, true},
	{`{"draw":"underline","ref":"#5"}`, models.ActStep{Kind: models.ActKindDraw, Text: "underline", Ref: "#5"}, true},
	{`{"draw":"note","on":"#5"}`, models.ActStep{}, false},
	{`{"draw":"star","on":"#5"}`, models.ActStep{}, false},
	{`{"draw":"box"}`, models.ActStep{}, false},
	{`{"draw":"box","on":[400,300,120,180],"text":"cost"}`, models.ActStep{Kind: models.ActKindDraw, Text: "box", X: 120, Y: 180, ToX: 400, ToY: 300, Value: "cost"}, true},
	{`{"draw":"box","on":[120,180,120,300]}`, models.ActStep{}, false},
	{`{"hover":"#3"}`, models.ActStep{Kind: models.ActKindHover, Ref: "#3"}, true},
	{`{"hover":[30,40]}`, models.ActStep{Kind: models.ActKindHover, X: 30, Y: 40}, true},
	{`{"drag":"#12","to":"#40"}`, models.ActStep{Kind: models.ActKindDrag, Ref: "#12", ToRef: "#40"}, true},
	{`{"drag":[1,2],"to":[3,4]}`, models.ActStep{Kind: models.ActKindDrag, X: 1, Y: 2, ToX: 3, ToY: 4}, true},
	{`{"drag":"#12","to":[300,40]}`, models.ActStep{Kind: models.ActKindDrag, Ref: "#12", ToX: 300, ToY: 40}, true},
	{`{"drag":"#12"}`, models.ActStep{}, false},
	{`{"drag":"#12","to":[900,40]}`, models.ActStep{}, false},
	{`{"fill":"33","text":"hello"}`, models.ActStep{Kind: models.ActKindFill, Ref: "#33", Value: "hello"}, true},
	{`{"fill":"#33","value":"x"}`, models.ActStep{Kind: models.ActKindFill, Ref: "#33", Value: "x"}, true},
	{`{"fill":"#33","text":""}`, models.ActStep{Kind: models.ActKindFill, Ref: "#33"}, true},
	{`{"type":" hi there"}`, models.ActStep{Kind: models.ActKindType, Value: " hi there"}, true},
	{`{"type":""}`, models.ActStep{}, false},
	{`{"press":"Escape"}`, models.ActStep{Kind: models.ActKindPress, Key: "Escape"}, true},
	{`{"press":"cmd+a"}`, models.ActStep{Kind: models.ActKindPress, Key: "Meta+A"}, true},
	{`{"press":"Shift + Option + command + k"}`, models.ActStep{Kind: models.ActKindPress, Key: "Meta+Alt+Shift+K"}, true},
	{`{"press":"ctrl+return","ref":"#2"}`, models.ActStep{Kind: models.ActKindPress, Key: "Control+Enter", Ref: "#2"}, true},
	{`{"press":"down"}`, models.ActStep{Kind: models.ActKindPress, Key: "ArrowDown"}, true},
	{`{"press":"Control++"}`, models.ActStep{Kind: models.ActKindPress, Key: "Control++"}, true},
	{`{"press":"shift"}`, models.ActStep{}, false},
	{`{"press":""}`, models.ActStep{}, false},
	{`{"scroll":"up"}`, models.ActStep{Kind: models.ActKindScroll, Dy: -scrollStepPx}, true},
	{`{"scroll":"#9"}`, models.ActStep{Kind: models.ActKindScroll, Ref: "#9"}, true},
	{`{"scroll":250}`, models.ActStep{Kind: models.ActKindScroll, Dy: 250}, true},
	{`{"open":"mail.google.com/mail/?view=cm"}`, models.ActStep{Kind: models.ActKindOpen, URL: "https://mail.google.com/mail/?view=cm"}, true},
	{`{"open":"javascript:alert(1)"}`, models.ActStep{}, false},
	{`{"wait":30}`, models.ActStep{Kind: models.ActKindWait, Value: "5"}, true},
	{`{"wait":"1.5"}`, models.ActStep{Kind: models.ActKindWait, Value: "1.5"}, true},
	{`{"wait":"soon"}`, models.ActStep{Kind: models.ActKindWait, Value: defaultWait}, true},
	{`{"newTab":"amazon.co.uk/s?k=desk"}`, models.ActStep{Kind: models.ActKindNewTab, URL: "https://amazon.co.uk/s?k=desk"}, true},
	{`{"newTab":"javascript:void(0)"}`, models.ActStep{}, false},
	{`{"switchTab":12}`, models.ActStep{Kind: models.ActKindSwitchTab, TabID: 12}, true},
	{`{"switchTab":"15"}`, models.ActStep{Kind: models.ActKindSwitchTab, TabID: 15}, true},
	{`{"switchTab":99}`, models.ActStep{}, false},
	{`{"switchTab":"Gmail"}`, models.ActStep{}, false},
	{`{"closeTab":true}`, models.ActStep{Kind: models.ActKindCloseTab}, true},
	{`{"closeTab":15}`, models.ActStep{Kind: models.ActKindCloseTab, TabID: 15}, true},
	{`{"closeTab":false}`, models.ActStep{}, false},
	{`{"closeTab":0}`, models.ActStep{}, false},
	{`{"background":""}`, models.ActStep{}, false},
	{`{"back":true}`, models.ActStep{Kind: models.ActKindBack}, true},
	{`{"forward":1}`, models.ActStep{Kind: models.ActKindForward}, true},
	{`{"handoff":"Annotate"}`, models.ActStep{Kind: models.ActKindHandOff, Text: "annotate"}, true},
	{`{"handoff":"email"}`, models.ActStep{Kind: models.ActKindHandOff, Text: "email"}, false},
	{`{"handoff":"research"}`, models.ActStep{Kind: models.ActKindHandOff, Text: "research"}, false},
	{`{"handoff":"discover"}`, models.ActStep{Kind: models.ActKindHandOff, Text: "discover"}, false},
	{`{"handoff":"panel","request":"Summarise the price table with a bar chart"}`, models.ActStep{Kind: models.ActKindHandOff, Text: "panel", Value: "Summarise the price table with a bar chart"}, true},
	{`{"next":"look at results"}`, models.ActStep{Kind: models.ActKindNext, Text: "look at results"}, true},
	{`{"done":"finished"}`, models.ActStep{Kind: models.ActKindDone, Text: "finished"}, true},
	{`{"label":"orphan"}`, models.ActStep{}, false},
}

func TestStepFromMapsEachAction(t *testing.T) {
	shot := view{width: 800, height: 500, tabs: map[int]bool{12: true, 15: true}}
	for _, c := range stepCases {
		var object fields
		if err := json.Unmarshal([]byte(c.line), &object); err != nil {
			t.Fatal(err)
		}
		got, ok := stepFrom(object, shot)
		if ok != c.ok || (ok && got != c.want) {
			t.Errorf("%s: got %+v %v, want %+v %v", c.line, got, ok, c.want, c.ok)
		}
	}
}

func TestCoordinatesWithoutShotSize(t *testing.T) {
	var object fields
	_ = json.Unmarshal([]byte(`{"click":[1900,1200]}`), &object)
	if step, ok := stepFrom(object, view{}); !ok || step.X != 1900 {
		t.Fatalf("without a size any non negative point is kept: %+v %v", step, ok)
	}
}

func TestScreenshotData(t *testing.T) {
	cases := []struct{ in, mediaType, data string }{
		{"abc", "image/jpeg", "abc"},
		{"data:image/png;base64,xyz", "image/png", "xyz"},
		{"data:text/html;base64,xyz", "image/jpeg", "xyz"},
		{"data:broken", "image/jpeg", ""},
	}
	for _, c := range cases {
		mediaType, data := screenshotData(c.in)
		if mediaType != c.mediaType || data != c.data {
			t.Errorf("%q: got %q %q", c.in, mediaType, data)
		}
	}
}

func TestTabsWithoutAListAcceptAnyPositiveID(t *testing.T) {
	var object fields
	_ = json.Unmarshal([]byte(`{"switchTab":7}`), &object)
	if step, ok := stepFrom(object, view{}); !ok || step.TabID != 7 {
		t.Fatalf("without a tabs list the id is passed on: %+v %v", step, ok)
	}
	tabs := viewOf(models.ActRequest{Tabs: []models.ActTab{{ID: 3}, {ID: 4}}})
	if !tabs.knowsTab(3) || tabs.knowsTab(5) {
		t.Fatal("with a tabs list only its ids are accepted")
	}
}

func TestBuiNeverCallsTheUserBui(t *testing.T) {
	cases := map[string]string{
		"Glad that helped, Bui. There's more below.": "Glad that helped. There's more below.",
		"Bui, want me to keep going?":                "Want me to keep going?",
		"I'm Bui, not Beatrice.":                     "I'm Bui, not Beatrice.",
		"Hey! I'm Bui, happy to help.":               "Hey! I'm Bui, happy to help.",
	}
	for in, want := range cases {
		if got := withoutCallingUserBui(in); got != want {
			t.Errorf("%q: got %q, want %q", in, got, want)
		}
	}
}
