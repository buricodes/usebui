package svix

import (
	"crypto/hmac"
	"crypto/sha256"
	"encoding/base64"
	"errors"
	"strconv"
	"testing"
	"time"
)

func sign(key []byte, id, timestamp string, payload []byte) string {
	mac := hmac.New(sha256.New, key)
	mac.Write([]byte(id + "." + timestamp + "." + string(payload)))
	return "v1," + base64.StdEncoding.EncodeToString(mac.Sum(nil))
}

func TestVerify(t *testing.T) {
	key := []byte("a test signing key of some length")
	secret := "whsec_" + base64.StdEncoding.EncodeToString(key)
	payload := []byte(`{"type":"user.created"}`)
	now := strconv.FormatInt(time.Now().Unix(), 10)
	old := strconv.FormatInt(time.Now().Add(-time.Hour).Unix(), 10)

	cases := []struct {
		name      string
		secret    string
		timestamp string
		signature string
		want      error
	}{
		{"valid signature", secret, now, sign(key, "msg_1", now, payload), nil},
		{"valid among several signatures", secret, now, "v1,bm9wZQ== " + sign(key, "msg_1", now, payload), nil},
		{"wrong key", secret, now, sign([]byte("another key"), "msg_1", now, payload), ErrNoMatch},
		{"expired timestamp", secret, old, sign(key, "msg_1", old, payload), ErrInvalidTimestamp},
		{"empty secret is rejected", "", now, sign([]byte{}, "msg_1", now, payload), ErrInvalidSecret},
		{"prefix only secret is rejected", "whsec_", now, sign([]byte{}, "msg_1", now, payload), ErrInvalidSecret},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			err := Verify(payload, "msg_1", tc.timestamp, tc.signature, tc.secret)
			if !errors.Is(err, tc.want) && !(tc.want == nil && err == nil) {
				t.Errorf("got %v, want %v", err, tc.want)
			}
		})
	}
}
