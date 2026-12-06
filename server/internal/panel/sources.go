package panel

import (
	"encoding/json"
	"fmt"
	"net/url"
	"regexp"
	"strconv"
	"strings"

	"server-bui/internal/models"
)

var (
	citationMarker = regexp.MustCompile(`( ?)\[(s\d+(?:\s*,\s*s\d+)*)\]`)
	addressMarker  = regexp.MustCompile(`( ?)\[(https?://[^\]\s"]+)\]`)
)

const linkOrigin = "a link on this page"

type Sources struct {
	origin sourceOrigin
	list   []models.PanelCitation
	from   []string
	byID   map[string]models.PanelCitation
	byURL  map[string]string
	seen   map[string]bool
}

func SourceID(index int) string {
	return fmt.Sprintf("s%d", index+1)
}

type sourceOrigin struct {
	host string
	site string
	icon string
}

func hostOf(address string) string {
	parsed, err := url.Parse(address)
	if err != nil {
		return ""
	}
	return strings.TrimPrefix(parsed.Hostname(), "www.")
}

func (o sourceOrigin) describe(title, address string) (models.PanelCitation, bool) {
	host := hostOf(address)
	if host == "" || strings.TrimSpace(title) == "" {
		return models.PanelCitation{}, false
	}
	citation := models.PanelCitation{Title: title, URL: address, Site: host, Icon: "https://" + host + "/favicon.ico"}
	if host == o.host {
		if o.site != "" {
			citation.Site = o.site
		}
		if o.icon != "" {
			citation.Icon = o.icon
		}
	}
	return citation, true
}

func addressKey(address string) string {
	return strings.SplitN(address, "#", 2)[0]
}

func (s *Sources) add(from string, link models.PageLink) {
	citation, ok := s.origin.describe(link.Text, link.Href)
	key := addressKey(link.Href)
	if !ok || s.seen[key] {
		return
	}
	s.seen[key] = true
	citation.ID = SourceID(len(s.list))
	s.list = append(s.list, citation)
	s.from = append(s.from, from)
	s.byID[citation.ID] = citation
	s.byURL[key] = citation.ID
}

func (s *Sources) AddWeb(link models.PageLink) (models.PanelCitation, bool) {
	before := len(s.list)
	s.add("a page from the web", link)
	if len(s.list) == before {
		return models.PanelCitation{}, false
	}
	return s.list[len(s.list)-1], true
}

func NewSources(page models.PageRead, journey []models.JourneyPage) Sources {
	sources := Sources{
		origin: sourceOrigin{host: hostOf(page.URL), site: page.Site, icon: page.Icon},
		byID:   map[string]models.PanelCitation{},
		byURL:  map[string]string{},
		seen:   map[string]bool{},
	}
	sources.add("this page", models.PageLink{Text: page.Title, Href: page.URL})
	for i := len(journey) - 1; i >= 0; i-- {
		sources.add("a page the user visited", models.PageLink{Text: journey[i].Title, Href: journey[i].Address})
	}
	for _, link := range page.Links {
		sources.add(linkOrigin, link)
	}
	return sources
}

func (s Sources) Lines() []string {
	lines := make([]string, len(s.list))
	for i, citation := range s.list {
		lines[i] = fmt.Sprintf("%s: %s, %q (%s)", citation.ID, s.from[i], citation.Title, citation.Site)
	}
	return lines
}

func jsonText(raw string) string {
	text, err := strconv.Unquote(`"` + raw + `"`)
	if err != nil {
		return raw
	}
	return text
}

func (s Sources) addressesToIDs(part string) string {
	return addressMarker.ReplaceAllStringFunc(part, func(marker string) string {
		groups := addressMarker.FindStringSubmatch(marker)
		id, found := s.byURL[addressKey(jsonText(groups[2]))]
		if !found {
			return ""
		}
		return groups[1] + "[" + id + "]"
	})
}

func (s Sources) Cite(part json.RawMessage) (json.RawMessage, []models.PanelCitation) {
	var cited []models.PanelCitation
	seen := map[string]bool{}
	out := citationMarker.ReplaceAllStringFunc(s.addressesToIDs(string(part)), func(marker string) string {
		groups := citationMarker.FindStringSubmatch(marker)
		var kept []string
		for _, id := range strings.Split(groups[2], ",") {
			citation, found := s.byID[strings.TrimSpace(id)]
			if !found {
				continue
			}
			kept = append(kept, citation.ID)
			if !seen[citation.ID] {
				seen[citation.ID] = true
				cited = append(cited, citation)
			}
		}
		if len(kept) == 0 {
			return ""
		}
		return groups[1] + "[" + strings.Join(kept, ",") + "]"
	})
	return json.RawMessage(out), cited
}
