package anthropic

import "strings"

type price struct {
	input  float64
	output float64
}

var pricesPerMillion = map[string]price{
	"claude-haiku-5-5":  {input: 0.10, output: 0.50},
	"claude-sonnet-5":   {input: 2.00, output: 10.00},
	"claude-sonnet-5-5": {input: 2.00, output: 10.00},
	"claude-opus-5-5":   {input: 4.00, output: 20.00},
}

const (
	cacheWriteRate   = 1.25
	cacheReadRate    = 0.10
	webSearchCostUSD = 0.01
)

func costUSD(model string, u Usage) float64 {
	p, ok := pricesPerMillion[strings.TrimPrefix(model, "anthropic.")]
	if !ok {
		return 0
	}
	input := float64(u.InputTokens) + float64(u.CacheCreationInputTokens)*cacheWriteRate + float64(u.CacheReadInputTokens)*cacheReadRate
	tokens := (input*p.input + float64(u.OutputTokens)*p.output) / 1_000_000
	return tokens + float64(u.searches())*webSearchCostUSD
}
