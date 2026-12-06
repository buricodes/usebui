package memory

import (
	"errors"
	"regexp"
	"strings"

	"server-bui/internal/models"
)

var ErrOnlySecrets = errors.New("memory writer returned only secrets")

var (
	secretLabel = regexp.MustCompile(`(?i)\b(password|passcode|passwd|pin|cvv|cvc|security code|one time code|otp|2fa|verification code|api key|secret key|private key|access token|seed phrase|recovery phrase)\b`)
	digitRun    = regexp.MustCompile(`\d(?:[ -]?\d){12,18}`)
	cardPrefix  = regexp.MustCompile(`^(?:4\d{12}(?:\d{3})?|5[1-5]\d{14}|2[2-7]\d{14}|3[47]\d{13}|6(?:011|5\d\d)\d{12})$`)
)

func luhn(digits string) bool {
	sum, double := 0, false
	for i := len(digits) - 1; i >= 0; i-- {
		d := int(digits[i] - '0')
		if double {
			if d *= 2; d > 9 {
				d -= 9
			}
		}
		sum += d
		double = !double
	}
	return sum%10 == 0
}

func hasCardNumber(text string) bool {
	for _, run := range digitRun.FindAllString(text, -1) {
		digits := strings.NewReplacer(" ", "", "-", "").Replace(run)
		if cardPrefix.MatchString(digits) && luhn(digits) {
			return true
		}
	}
	return false
}

func looksSecret(draft models.MemoryDraft) bool {
	labels := []string{draft.Title}
	values := []string{draft.Content}
	for name, value := range draft.Data {
		labels, values = append(labels, name), append(values, value)
	}
	for _, label := range labels {
		if secretLabel.MatchString(label) {
			return true
		}
	}
	for _, value := range values {
		if hasCardNumber(value) {
			return true
		}
	}
	return false
}

func withoutSecrets(drafts []models.MemoryDraft) []models.MemoryDraft {
	kept := drafts[:0]
	for _, draft := range drafts {
		if !looksSecret(draft) {
			kept = append(kept, draft)
		}
	}
	return kept
}
