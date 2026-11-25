package agents

import (
	"context"
	"errors"
	"html"
	"io"
	"net"
	"net/http"
	"net/url"
	"regexp"
	"strings"
	"sync"
	"syscall"
	"time"

	"server-bui/internal/models"
)

const (
	maxPictures     = 6
	picturesTimeout = 4 * time.Second
	pageReadBytes   = 512 << 10
	pictureAgent    = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Safari/537.36 BuiPreview/1.0"
)

var (
	markdownLink = regexp.MustCompile(`\[([^\]\n]{1,120})\]\((https://[^)\s]+)\)`)
	metaTag      = regexp.MustCompile(`(?i)<meta\s[^>]*>`)
	metaKey      = regexp.MustCompile(`(?i)(?:property|name)\s*=\s*["'](og:image(?::secure_url)?|twitter:image)["']`)
	metaContent  = regexp.MustCompile(`(?i)content\s*=\s*["']([^"']+)["']`)
	errPrivate   = errors.New("agents: refusing a private address")
)

var pictureClient = &http.Client{
	Timeout: picturesTimeout,
	Transport: &http.Transport{
		DialContext: (&net.Dialer{Timeout: picturesTimeout, Control: publicOnly}).DialContext,
	},
	CheckRedirect: func(req *http.Request, via []*http.Request) error {
		if req.URL.Scheme != "https" || len(via) > 3 {
			return http.ErrUseLastResponse
		}
		return nil
	},
}

func publicOnly(_, address string, _ syscall.RawConn) error {
	host, _, err := net.SplitHostPort(address)
	if err != nil {
		return err
	}
	ip := net.ParseIP(host)
	if ip == nil || ip.IsLoopback() || ip.IsPrivate() || ip.IsLinkLocalUnicast() || ip.IsUnspecified() || ip.IsMulticast() {
		return errPrivate
	}
	return nil
}

type cited struct {
	title string
	url   string
}

func citedPages(report string) []cited {
	var pages []cited
	seen := map[string]bool{}
	for _, match := range markdownLink.FindAllStringSubmatch(report, -1) {
		if seen[match[2]] || len(pages) == maxPictures || isHomePage(match[2]) {
			continue
		}
		seen[match[2]] = true
		pages = append(pages, cited{title: strings.TrimSpace(match[1]), url: match[2]})
	}
	return pages
}

func isHomePage(link string) bool {
	parsed, err := url.Parse(link)
	return err != nil || strings.Trim(parsed.Path, "/") == ""
}

func pictureOf(page []byte, base *url.URL) string {
	for _, tag := range metaTag.FindAll(page, -1) {
		if !metaKey.Match(tag) {
			continue
		}
		content := metaContent.FindSubmatch(tag)
		if content == nil {
			continue
		}
		found, err := base.Parse(html.UnescapeString(string(content[1])))
		if err == nil && found.Scheme == "https" {
			return found.String()
		}
	}
	return ""
}

func fetchPicture(ctx context.Context, page cited) string {
	base, err := url.Parse(page.url)
	if err != nil {
		return ""
	}
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, page.url, nil)
	if err != nil {
		return ""
	}
	req.Header.Set("User-Agent", pictureAgent)
	req.Header.Set("Accept", "text/html,application/xhtml+xml")
	req.Header.Set("Accept-Language", "en-GB,en;q=0.9")
	resp, err := pictureClient.Do(req)
	if err != nil {
		return ""
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		return ""
	}
	body, _ := io.ReadAll(io.LimitReader(resp.Body, pageReadBytes))
	return pictureOf(body, base)
}

func reportPictures(ctx context.Context, report string) []models.AgentImage {
	pages := citedPages(report)
	ctx, cancel := context.WithTimeout(ctx, picturesTimeout)
	defer cancel()
	found := make([]string, len(pages))
	var wg sync.WaitGroup
	for i, page := range pages {
		wg.Add(1)
		go func() {
			defer wg.Done()
			found[i] = fetchPicture(ctx, page)
		}()
	}
	wg.Wait()
	var images []models.AgentImage
	for i, src := range found {
		if src != "" {
			images = append(images, models.AgentImage{Src: src, Title: pages[i].title, URL: pages[i].url})
		}
	}
	return images
}
