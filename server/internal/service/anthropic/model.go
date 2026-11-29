package anthropic

import "context"

type modelKey struct{}

func WithModel(ctx context.Context, model string) context.Context {
	return context.WithValue(ctx, modelKey{}, model)
}

func ChosenModel(ctx context.Context) (string, bool) {
	model, ok := ctx.Value(modelKey{}).(string)
	return model, ok && model != ""
}

func withChosenModel(ctx context.Context, req Request) Request {
	model, ok := ChosenModel(ctx)
	if !ok {
		return req
	}
	req.Model = model
	if !SupportsEffort(model) {
		req.OutputConfig = nil
	}
	return req
}
