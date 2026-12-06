package analytics

import (
	"context"
	"net/url"
	"strings"

	"github.com/posthog/posthog-go"
)

type Props = map[string]any

type sink interface {
	Enqueue(posthog.Message) error
	Close() error
}

type userKey struct{}

var (
	client      sink
	environment string
)

func Init(key, host, env string) error {
	if key == "" {
		return nil
	}
	created, err := posthog.NewWithConfig(key, posthog.Config{Endpoint: host})
	if err != nil {
		return err
	}
	client, environment = created, env
	return nil
}

func Close() {
	if client != nil {
		_ = client.Close()
	}
}

func WithUser(ctx context.Context, distinctID string) context.Context {
	return context.WithValue(ctx, userKey{}, distinctID)
}

func UserOf(ctx context.Context) string {
	id, _ := ctx.Value(userKey{}).(string)
	return id
}

func Capture(ctx context.Context, event string, props Props) {
	CaptureFor(UserOf(ctx), event, props)
}

func CaptureFor(distinctID, event string, props Props) {
	if client == nil || distinctID == "" {
		return
	}
	properties := posthog.NewProperties().Set("environment", environment).Set("source", "server")
	for name, value := range props {
		properties.Set(name, value)
	}
	_ = client.Enqueue(posthog.Capture{DistinctId: distinctID, Event: event, Properties: properties})
}

func SiteOf(address string) string {
	parsed, err := url.Parse(address)
	if err != nil {
		return ""
	}
	return strings.TrimPrefix(parsed.Hostname(), "www.")
}
