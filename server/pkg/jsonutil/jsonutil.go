// Package jsonutil recovers JSON from raw LLM completion text, since
// claude-cli doesn't strictly enforce structured output.
package jsonutil

import "strings"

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
	inString := false
	depth := 0

	for i := 0; i < len(jsonLike); i++ {
		b := jsonLike[i]

		if inString {
			result = append(result, b)
			if b == '\\' && i+1 < len(jsonLike) {
				result = append(result, jsonLike[i+1])
				i++
			} else if b == '"' {
				inString = false
			}
			continue
		}

		switch b {
		case '"':
			inString = true
		case '{', '[':
			depth++
		case '}', ']':
			if depth == 1 {
				next := i + 1
				for next < len(jsonLike) && strings.ContainsRune(" \t\n\r", rune(jsonLike[next])) {
					next++
				}
				if next < len(jsonLike) && jsonLike[next] == ',' {
					continue
				}
			}
			depth--
		}
		result = append(result, b)
	}

	return result
}

func ExtractFirstObject(raw string) []byte {
	start := strings.IndexByte(raw, '{')
	if start == -1 {
		return nil
	}
	depth := 0
	inString := false
	escaping := false
	for i := start; i < len(raw); i++ {
		b := raw[i]
		if inString {
			switch {
			case escaping:
				escaping = false
			case b == '\\':
				escaping = true
			case b == '"':
				inString = false
			}
			continue
		}
		switch b {
		case '"':
			inString = true
		case '{':
			depth++
		case '}':
			depth--
			if depth == 0 {
				return []byte(raw[start : i+1])
			}
		}
	}
	return nil
}
