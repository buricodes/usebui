package anthropic

import "strings"

type price struct {
	input     float64
	output    float64
	cacheRead float64
}

var pricesPerMillion = map[string]price{
	"claude-haiku-5-5":  {input: 0.10, output: 0.50, cacheRead: 0.01},
	"claude-sonnet-5":   {input: 2.00, output: 10.00, cacheRead: 0.20},
	"claude-sonnet-5-5": {input: 2.00, output: 10.00, cacheRead: 0.10},
	"claude-opus-5-5":   {input: 4.00, output: 20.00, cacheRead: 0.20},
}

const (
	cacheWriteRate   = 1.25
	hourWriteRate    = 2.0
	webSearchCostUSD = 0.01
)

func CostUSD(model string, u Usage) float64 {
	p, ok := pricesPerMillion[strings.TrimPrefix(model, "anthropic.")]
	if !ok {
		return 0
	}
	input := float64(u.InputTokens) + cacheWrites(u)
	tokens := (input*p.input + float64(u.CacheReadInputTokens)*p.cacheRead + float64(u.OutputTokens)*p.output) / 1_000_000
	return tokens + float64(u.searches())*webSearchCostUSD
}

func cacheWrites(u Usage) float64 {
	if u.CacheCreation == nil {
		return float64(u.CacheCreationInputTokens) * cacheWriteRate
	}
	return float64(u.CacheCreation.FiveMinutes)*cacheWriteRate + float64(u.CacheCreation.OneHour)*hourWriteRate
}
