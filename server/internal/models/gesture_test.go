package models

import (
	"bytes"
	"encoding/base64"
	"image"
	"image/jpeg"
	"testing"
)

func tinyJPEG(t *testing.T) []byte {
	var out bytes.Buffer
	if err := jpeg.Encode(&out, image.NewGray(image.Rect(0, 0, 4, 4)), nil); err != nil {
		t.Fatal(err)
	}
	return out.Bytes()
}

func TestCapGesturePictures(t *testing.T) {
	whole := tinyJPEG(t)
	good := base64.StdEncoding.EncodeToString(whole)
	cut := base64.StdEncoding.EncodeToString(whole[:len(whole)/2])
	gestures := []Gesture{
		{CloseUp: good, Overview: good},
		{CloseUp: good, Overview: good},
		{CloseUp: cut, Overview: good},
		{CloseUp: good, Overview: good},
	}
	capGesturePictures(gestures)
	kept := []bool{false, true, false, true}
	for i, want := range kept {
		if gestures[i].HasPictures() != want {
			t.Fatalf("gesture %d pictures kept = %v, want %v", i, gestures[i].HasPictures(), want)
		}
	}
	if gestures[2].CloseUp != "" || gestures[2].Overview != "" {
		t.Fatal("a gesture with a cut off picture kept the other one")
	}
}
