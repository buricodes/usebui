package deepgram

import (
	"context"
	"fmt"
	"io"
	"net/http"
	"sync"
	"time"

	"server-bui/pkg/apperr"
	"server-bui/pkg/httpx"
	"server-bui/pkg/setting"
)

const (
	defaultBaseURL = "https://api.deepgram.com"
	warmEvery      = 30 * time.Second
	warmTimeout    = 5 * time.Second
)

var ErrNoKey = fmt.Errorf("deepgram: DEEPGRAM_KEY is not set: %w", apperr.ErrUnavailable)

type limits struct {
	timeout time.Duration
	sem     chan struct{}
}

func newLimits(timeoutSeconds, maxConcurrent int) limits {
	return limits{timeout: time.Duration(timeoutSeconds) * time.Second, sem: make(chan struct{}, maxConcurrent)}
}

type Client struct {
	apiKey  string
	baseURL string

	warmMu   sync.Mutex
	warmedAt time.Time

	speechModel  string
	speed        float64
	expressivity float64
	speech       limits

	listenModel  string
	tokenSeconds int
	listen       limits
}

func New(apiKey string, cfg setting.DeepgramSettings) *Client {
	return &Client{
		apiKey:       apiKey,
		baseURL:      defaultBaseURL,
		speechModel:  cfg.Model,
		speed:        cfg.Speed,
		expressivity: cfg.Expressivity,
		speech:       newLimits(cfg.TimeoutSeconds, cfg.MaxConcurrent),
		listenModel:  cfg.ListenModel,
		tokenSeconds: cfg.TokenSeconds,
		listen:       newLimits(cfg.TimeoutSeconds, cfg.MaxConcurrent),
	}
}

func (c *Client) Warm() {
	if c.apiKey == "" || !c.warmDue() {
		return
	}
	go func() {
		ctx, cancel := context.WithTimeout(context.Background(), warmTimeout)
		defer cancel()
		resp, err := c.send(ctx, http.MethodGet, c.baseURL+"/v1/auth/token", "", nil)
		if err != nil {
			return
		}
		_, _ = io.Copy(io.Discard, resp.Body)
		resp.Body.Close()
	}()
}

func (c *Client) warmDue() bool {
	c.warmMu.Lock()
	defer c.warmMu.Unlock()
	if time.Since(c.warmedAt) < warmEvery {
		return false
	}
	c.warmedAt = time.Now()
	return true
}

func (c *Client) post(ctx context.Context, url, contentType string, body []byte) (*http.Response, error) {
	return c.send(ctx, http.MethodPost, url, contentType, body)
}

func (c *Client) send(ctx context.Context, method, url, contentType string, body []byte) (*http.Response, error) {
	header := map[string]string{"Authorization": "Token " + c.apiKey}
	if contentType != "" {
		header["Content-Type"] = contentType
	}
	return httpx.Do(ctx, httpx.Request{
		Provider: apperr.ProviderDeepgram,
		Method:   method,
		URL:      url,
		Header:   header,
		Body:     body,
	})
}
