package prompt

import (
	"embed"
	"strings"
)

//go:embed text
var texts embed.FS

func text(name string, values ...string) string {
	raw, err := texts.ReadFile("text/" + name)
	if err != nil {
		panic(err)
	}
	out := string(raw)
	for i := 0; i+1 < len(values); i += 2 {
		out = strings.ReplaceAll(out, "{{"+values[i]+"}}", values[i+1])
	}
	return out
}
