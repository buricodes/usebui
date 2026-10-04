package svix

import (
	"crypto/hmac"
	"crypto/sha256"
	"encoding/base64"
	"errors"
	"fmt"
	"strconv"
	"strings"
	"time"
)

const tolerance = 5 * time.Minute

var (
	ErrInvalidSecret    = errors.New("svix: invalid signing secret")
	ErrInvalidTimestamp = errors.New("svix: invalid or expired timestamp")
	ErrNoMatch          = errors.New("svix: no matching signature")
)

func Verify(payload []byte, svixID, svixTimestamp, svixSignature, secret string) error {
	secretBytes, err := decodeSecret(secret)
	if err != nil {
		return err
	}

	ts, err := strconv.ParseInt(svixTimestamp, 10, 64)
	if err != nil {
		return fmt.Errorf("%w: %v", ErrInvalidTimestamp, err)
	}
	if age := time.Since(time.Unix(ts, 0)); age > tolerance || age < -tolerance {
		return fmt.Errorf("%w: timestamp outside %s tolerance", ErrInvalidTimestamp, tolerance)
	}

	signedContent := svixID + "." + svixTimestamp + "." + string(payload)
	mac := hmac.New(sha256.New, secretBytes)
	mac.Write([]byte(signedContent))
	expected := mac.Sum(nil)

	for _, part := range strings.Fields(svixSignature) {
		version, sig, ok := strings.Cut(part, ",")
		if !ok || version != "v1" {
			continue
		}
		got, err := base64.StdEncoding.DecodeString(sig)
		if err != nil {
			continue
		}
		if hmac.Equal(got, expected) {
			return nil
		}
	}
	return ErrNoMatch
}

func CheckSecret(secret string) error {
	_, err := decodeSecret(secret)
	return err
}

func decodeSecret(secret string) ([]byte, error) {
	secret = strings.TrimPrefix(secret, "whsec_")
	decoded, err := base64.StdEncoding.DecodeString(secret)
	if err != nil {
		return nil, fmt.Errorf("%w: %v", ErrInvalidSecret, err)
	}
	if len(decoded) == 0 {
		return nil, fmt.Errorf("%w: empty", ErrInvalidSecret)
	}
	return decoded, nil
}
