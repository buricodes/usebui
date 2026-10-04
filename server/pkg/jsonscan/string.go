package jsonscan

import (
	"strconv"
	"strings"
	"unicode/utf16"
	"unicode/utf8"
)

type StringDecoder struct {
	escaping  bool
	unicode   []byte
	surrogate rune
	closed    bool
}

func (d *StringDecoder) Closed() bool {
	return d.closed
}

func (d *StringDecoder) Feed(chunk string, out *strings.Builder) {
	for i := 0; i < len(chunk) && !d.closed; i++ {
		d.step(chunk[i], out)
	}
}

func (d *StringDecoder) step(c byte, out *strings.Builder) {
	if d.unicode != nil {
		d.unicode = append(d.unicode, c)
		if len(d.unicode) == 4 {
			d.writeUnicode(out)
		}
		return
	}
	if d.escaping {
		d.escaping = false
		switch c {
		case 'u':
			d.unicode = make([]byte, 0, 4)
			return
		case 'n':
			c = '\n'
		case 't':
			c = '\t'
		case 'r':
			c = '\r'
		case 'b':
			c = '\b'
		case 'f':
			c = '\f'
		}
		d.flushSurrogate(out)
		out.WriteByte(c)
		return
	}
	switch c {
	case '\\':
		d.escaping = true
	case '"':
		d.flushSurrogate(out)
		d.closed = true
	default:
		d.flushSurrogate(out)
		out.WriteByte(c)
	}
}

func (d *StringDecoder) writeUnicode(out *strings.Builder) {
	hex := string(d.unicode)
	d.unicode = nil
	code, err := strconv.ParseUint(hex, 16, 16)
	if err != nil {
		d.flushSurrogate(out)
		out.WriteString(`\u` + hex)
		return
	}
	r := rune(code)
	switch {
	case utf16.IsSurrogate(r) && r < 0xDC00:
		d.flushSurrogate(out)
		d.surrogate = r
	case utf16.IsSurrogate(r) && d.surrogate != 0:
		out.WriteRune(utf16.DecodeRune(d.surrogate, r))
		d.surrogate = 0
	default:
		d.flushSurrogate(out)
		out.WriteRune(r)
	}
}

func (d *StringDecoder) flushSurrogate(out *strings.Builder) {
	if d.surrogate != 0 {
		out.WriteRune(utf8.RuneError)
		d.surrogate = 0
	}
}
