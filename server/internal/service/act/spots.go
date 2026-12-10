package act

import (
	"cmp"
	"encoding/json"
	"math"
	"strings"
	"unicode/utf8"

	"server-bui/internal/models"
)

type view struct {
	width  float64
	height float64
	tabs   map[int]bool
}

func viewOf(req models.ActRequest) view {
	tabs := make(map[int]bool, len(req.Tabs))
	for _, tab := range req.Tabs {
		tabs[tab.ID] = true
	}
	return view{width: float64(req.ShotWidth), height: float64(req.ShotHeight), tabs: tabs}
}

func (v view) knowsTab(id int) bool {
	return id > 0 && (len(v.tabs) == 0 || v.tabs[id])
}

type spot struct {
	ref string
	x   float64
	y   float64
}

var modifierNames = map[string]string{
	"cmd": "Meta", "command": "Meta", "meta": "Meta", "super": "Meta", "win": "Meta",
	"ctrl": "Control", "control": "Control",
	"alt": "Alt", "option": "Alt", "opt": "Alt",
	"shift": "Shift",
}

var modifierOrder = []string{"Meta", "Control", "Alt", "Shift"}

var keyNames = map[string]string{
	"enter": "Enter", "return": "Enter", "esc": "Escape", "escape": "Escape", "tab": "Tab",
	"space": "Space", "spacebar": "Space", "backspace": "Backspace", "delete": "Delete", "del": "Delete",
	"up": "ArrowUp", "arrowup": "ArrowUp", "down": "ArrowDown", "arrowdown": "ArrowDown",
	"left": "ArrowLeft", "arrowleft": "ArrowLeft", "right": "ArrowRight", "arrowright": "ArrowRight",
	"home": "Home", "end": "End", "pageup": "PageUp", "pagedown": "PageDown",
}

func normaliseRef(raw string) string {
	digits := strings.TrimSpace(strings.TrimPrefix(strings.TrimSpace(raw), "#"))
	if digits == "" {
		return ""
	}
	for _, r := range digits {
		if r < '0' || r > '9' {
			return ""
		}
	}
	return "#" + digits
}

func locate(f fields, key, refKey string, shot view) (spot, bool) {
	raw := f[key]
	if ref := cmp.Or(refFrom(raw), refFrom(f[refKey])); ref != "" {
		return spot{ref: ref}, true
	}
	var pair []json.Number
	if json.Unmarshal(raw, &pair) != nil || len(pair) != 2 {
		return spot{}, false
	}
	x, errX := pair[0].Float64()
	y, errY := pair[1].Float64()
	if errX != nil || errY != nil || !shot.holds(x, y) {
		return spot{}, false
	}
	return spot{x: x, y: y}, true
}

type area struct {
	left, top, right, bottom float64
}

func locateArea(raw json.RawMessage, shot view) (area, bool) {
	var corners []float64
	if json.Unmarshal(raw, &corners) != nil || len(corners) != 4 {
		return area{}, false
	}
	box := area{left: min(corners[0], corners[2]), top: min(corners[1], corners[3]), right: max(corners[0], corners[2]), bottom: max(corners[1], corners[3])}
	fits := shot.holds(box.left, box.top) && shot.holds(box.right, box.bottom)
	return box, fits && box.right > box.left && box.bottom > box.top
}

func refFrom(raw json.RawMessage) string {
	var text string
	if json.Unmarshal(raw, &text) == nil {
		return normaliseRef(text)
	}
	var number json.Number
	if json.Unmarshal(raw, &number) == nil {
		return normaliseRef(number.String())
	}
	return ""
}

func (b view) holds(x, y float64) bool {
	if math.IsNaN(x) || math.IsNaN(y) || math.IsInf(x, 0) || math.IsInf(y, 0) || x < 0 || y < 0 {
		return false
	}
	return (b.width <= 0 || x <= b.width) && (b.height <= 0 || y <= b.height)
}

func normaliseKey(raw string) string {
	parts := strings.Split(strings.TrimSpace(raw), "+")
	if len(parts) > 1 && parts[len(parts)-1] == "" {
		parts = append(parts[:len(parts)-2], "+")
	}
	held := map[string]bool{}
	key := ""
	for _, part := range parts {
		part = strings.TrimSpace(part)
		if modifier, ok := modifierNames[strings.ToLower(part)]; ok {
			held[modifier] = true
			continue
		}
		key = keyName(part)
	}
	if key == "" {
		return ""
	}
	combo := make([]string, 0, len(parts))
	for _, modifier := range modifierOrder {
		if held[modifier] {
			combo = append(combo, modifier)
		}
	}
	return strings.Join(append(combo, key), "+")
}

func keyName(part string) string {
	if named, ok := keyNames[strings.ToLower(part)]; ok {
		return named
	}
	if utf8.RuneCountInString(part) == 1 {
		return strings.ToUpper(part)
	}
	return part
}
