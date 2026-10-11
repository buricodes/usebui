package anthropic

import "context"

type modelKey struct{}

func WithModel(ctx context.Context, model string) context.Context {
	return context.WithValue(ctx, modelKey{}, model)
}

func withChosenModel(ctx context.Context, req Request) Request {
	model, ok := ctx.Value(modelKey{}).(string)
	if !ok || model == "" {
		return req
	}
	req.Model = model
	if !SupportsEffort(model) {
		req.OutputConfig = nil
	}
	return req
}
