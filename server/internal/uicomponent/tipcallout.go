package uicomponent

import "encoding/json"

type TipCalloutData struct {
	Text string `json:"text"`
}

func validateTipCallout(data json.RawMessage) (json.RawMessage, error) {
	var d TipCalloutData
	_, err := decodeStrict(data, &d)
	if err != nil {
		return nil, err
	}
	if err := requireNonEmptyString("text", d.Text); err != nil {
		return nil, err
	}
	return data, nil
}
