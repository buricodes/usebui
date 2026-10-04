package jsonutil

import (
	"encoding/json"
	"errors"
	"strings"

	"server-bui/pkg/jsonscan"
)

var ErrNoJSON = errors.New("jsonutil: no JSON object in the text")

func DecodeLenient(raw string, dest any) error {
	extracted := ExtractJSON(raw)
	if extracted == nil {
		return ErrNoJSON
	}
	repaired := RepairUnescapedQuotes(extracted)
	candidates := [][]byte{extracted, repaired, RepairPrematureClose(repaired), ExtractFirstObject(raw)}
	var err error
	for _, candidate := range candidates {
		if err = json.Unmarshal(candidate, dest); err == nil {
			return nil
		}
	}
	return err
}

func ExtractJSON(raw string) []byte {
	start := strings.IndexByte(raw, '{')
	end := strings.LastIndexByte(raw, '}')
	if start == -1 || end == -1 || end < start {
		return nil
	}
	return []byte(raw[start : end+1])
}

func RepairUnescapedQuotes(jsonLike []byte) []byte {
	var result []byte
	inString := false

	for i := 0; i < len(jsonLike); i++ {
		b := jsonLike[i]

		if b == '\\' && inString {
			result = append(result, b)
			if i+1 < len(jsonLike) {
				result = append(result, jsonLike[i+1])
				i++
			}
			continue
		}

		if b != '"' {
			result = append(result, b)
			continue
		}

		if !inString {
			inString = true
			result = append(result, b)
			continue
		}

		next := i + 1
		for next < len(jsonLike) && (jsonLike[next] == ' ' || jsonLike[next] == '\t' || jsonLike[next] == '\n' || jsonLike[next] == '\r') {
			next++
		}
		isRealEnd := next >= len(jsonLike) || strings.ContainsRune(",:}]", rune(jsonLike[next]))

		if isRealEnd {
			inString = false
			result = append(result, b)
		} else {
			result = append(result, '\\', '"')
		}
	}

	return result
}

func RepairPrematureClose(jsonLike []byte) []byte {
	result := make([]byte, 0, len(jsonLike))
	var scanner jsonscan.Scanner
	for i, b := range jsonLike {
		if !scanner.InString() && (b == '}' || b == ']') && scanner.Depth() == 1 && closesBeforeComma(jsonLike, i) {
			continue
		}
		scanner.Step(b)
		result = append(result, b)
	}
	return result
}

func closesBeforeComma(jsonLike []byte, i int) bool {
	next := i + 1
	for next < len(jsonLike) && strings.ContainsRune(" \t\n\r", rune(jsonLike[next])) {
		next++
	}
	return next < len(jsonLike) && jsonLike[next] == ','
}

func ExtractFirstObject(raw string) []byte {
	start := strings.IndexByte(raw, '{')
	if start == -1 {
		return nil
	}
	end := jsonscan.ValueEnd(raw, start)
	if end == -1 {
		return nil
	}
	return []byte(raw[start:end])
}
