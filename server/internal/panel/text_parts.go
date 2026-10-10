package panel

import (
	"encoding/json"
	"fmt"

	"server-bui/internal/models"
)

const (
	maxListItems   = 30
	maxChoices     = 8
	maxSuggestions = 6
)

func checkHeading(raw json.RawMessage, _ Material) (any, error) {
	var p models.HeadingPart
	if err := decodeStrict(raw, &p); err != nil {
		return nil, err
	}
	return p, required("text", p.Text)
}

func checkParagraph(raw json.RawMessage, _ Material) (any, error) {
	var p models.ParagraphPart
	if err := decodeStrict(raw, &p); err != nil {
		return nil, err
	}
	return p, required("text", p.Text)
}

func checkList(raw json.RawMessage, _ Material) (any, error) {
	var p models.ListPart
	if err := decodeStrict(raw, &p); err != nil {
		return nil, err
	}
	p.Items = nonEmpty(p.Items)
	return p, within("items", len(p.Items), 1, maxListItems)
}

func checkPoints(raw json.RawMessage, _ Material) (any, error) {
	var p models.PointsPart
	if err := decodeStrict(raw, &p); err != nil {
		return nil, err
	}
	if err := within("items", len(p.Items), 1, maxListItems); err != nil {
		return nil, err
	}
	for i, point := range p.Items {
		if err := required(fmt.Sprintf("items[%d].label", i), point.Label); err != nil {
			return nil, err
		}
		if err := required(fmt.Sprintf("items[%d].text", i), point.Text); err != nil {
			return nil, err
		}
	}
	return p, nil
}

func checkCallout(raw json.RawMessage, _ Material) (any, error) {
	var p models.CalloutPart
	if err := decodeStrict(raw, &p); err != nil {
		return nil, err
	}
	if err := oneOf("tone", p.Tone, models.CalloutToneTip, models.CalloutToneNote, models.CalloutToneWarning); err != nil {
		return nil, err
	}
	return p, required("text", p.Text)
}

func checkChoices(raw json.RawMessage, _ Material) (any, error) {
	var p models.ChoicesPart
	if err := decodeStrict(raw, &p); err != nil {
		return nil, err
	}
	if err := required("question", p.Question); err != nil {
		return nil, err
	}
	p.Options = nonEmpty(p.Options)
	return p, within("options", len(p.Options), 2, maxChoices)
}

func checkSuggestions(raw json.RawMessage, _ Material) (any, error) {
	var p models.SuggestionsPart
	if err := decodeStrict(raw, &p); err != nil {
		return nil, err
	}
	p.Items = nonEmpty(p.Items)
	return p, within("items", len(p.Items), 1, maxSuggestions)
}
