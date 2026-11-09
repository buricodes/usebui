package initialize

import (
	"os"

	"server-bui/global"
	"server-bui/internal/service/ai"
	"server-bui/pkg/setting"
)

func AI() *ai.AIService {
	return &ai.AIService{
		Turn:  ai.NewTextModel("turn", os.Getenv("ANTHROPIC_API_KEY"), global.Config.Anthropic),
		Fast:  ai.NewTextModel("fast", os.Getenv("ANTHROPIC_API_KEY"), fastAnthropic()),
		Panel: ai.NewTextModel("panel", os.Getenv("ANTHROPIC_API_KEY"), global.Config.Panel.AnthropicSettings),
	}
}

func fastAnthropic() setting.AnthropicSettings {
	fast := global.Config.Anthropic
	if fast.FastModel != "" {
		fast.Model = fast.FastModel
	}
	fast.Effort = ""
	fast.DisableThinking = true
	return fast
}

func Acknowledgment() *ai.AcknowledgmentService {
	return ai.NewAcknowledgmentService(os.Getenv("ANTHROPIC_API_KEY"), fastAnthropic().Model, global.Config.Acknowledgment)
}

func Annotate() *ai.AnnotateService {
	return ai.NewAnnotateService(os.Getenv("ANTHROPIC_API_KEY"), global.Config.Annotate)
}

func Jev() *ai.JevService {
	navigator := ai.NewNavigator(os.Getenv("ANTHROPIC_API_KEY"), global.Config.Navigator)
	return ai.NewJevService(os.Getenv("OPEN_ROUTER_KEY"), global.Config.Jev).WithNavigator(navigator)
}
