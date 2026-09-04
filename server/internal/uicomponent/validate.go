package uicomponent

import (
	"bytes"
	"encoding/json"
	"fmt"
)

func decodeStrict(data json.RawMessage, dst any) (map[string]json.RawMessage, error) {
	dec := json.NewDecoder(bytes.NewReader(data))
	dec.DisallowUnknownFields()
	if err := dec.Decode(dst); err != nil {
		return nil, fmt.Errorf("decoding: %w", err)
	}
	var raw map[string]json.RawMessage
	if err := json.Unmarshal(data, &raw); err != nil {
		return nil, fmt.Errorf("decoding: %w", err)
	}
	return raw, nil
}

func isJSONNull(v json.RawMessage) bool {
	return bytes.Equal(bytes.TrimSpace(v), []byte("null"))
}

func requirePresent(raw map[string]json.RawMessage, key, path string) error {
	v, ok := raw[key]
	if !ok || isJSONNull(v) {
		return fmt.Errorf("%s is required", path)
	}
	return nil
}

func requireNonEmptyString(path, val string) error {
	if val == "" {
		return fmt.Errorf("%s must not be empty", path)
	}
	return nil
}

type fieldCheck struct{ path, val string }

func requireAllNonEmptyStrings(fields ...fieldCheck) error {
	for _, f := range fields {
		if err := requireNonEmptyString(f.path, f.val); err != nil {
			return err
		}
	}
	return nil
}

func requireOneOf(path, val string, allowed ...string) error {
	for _, a := range allowed {
		if val == a {
			return nil
		}
	}
	return fmt.Errorf("%s has invalid value %q, expected one of %v", path, val, allowed)
}

func requireSlicePresent[T any](raw map[string]json.RawMessage, key, path string, s []T) error {
	if err := requirePresent(raw, key, path); err != nil {
		return err
	}
	if s == nil {
		return fmt.Errorf("%s must not be null", path)
	}
	return nil
}
