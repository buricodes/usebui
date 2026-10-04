package global

import (
	"log/slog"
	"unicode/utf8"
)

func logsUserContent() bool {
	return Config != nil && Config.Logging.UserContent
}

func UserText(key, value string) slog.Attr {
	if logsUserContent() {
		return slog.String(key, value)
	}
	return slog.Int(key+"Runes", utf8.RuneCountInString(value))
}

func UserPreview(key, value string, limit int) slog.Attr {
	if logsUserContent() {
		runes := []rune(value)
		if len(runes) > limit {
			value = string(runes[:limit]) + "…"
		}
		return slog.String(key, value)
	}
	return slog.Int(key+"Runes", utf8.RuneCountInString(value))
}

func UserValue(key string, value any) slog.Attr {
	if logsUserContent() {
		return slog.Any(key, value)
	}
	return slog.Attr{}
}
