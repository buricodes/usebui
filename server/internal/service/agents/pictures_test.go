package agents

import (
	"net/url"
	"testing"
)

func TestCitedPagesTakesHttpsLinksOnce(t *testing.T) {
	report := "Pick [Moonstone](https://shop.test/m) over [Blizzard](https://shop.test/b).\n[Moonstone again](https://shop.test/m) [old](http://shop.test/x) [the shop](https://shop.test/)"
	pages := citedPages(report)
	if len(pages) != 2 || pages[0].title != "Moonstone" || pages[1].url != "https://shop.test/b" {
		t.Fatalf("pages %+v", pages)
	}
}

func TestPictureOfReadsTheSharePicture(t *testing.T) {
	base, _ := url.Parse("https://shop.test/products/m")
	page := []byte(`<head><meta name="description" content="x"><meta content="/img/m.jpg?v=1&amp;w=800" property="og:image"></head>`)
	if got := pictureOf(page, base); got != "https://shop.test/img/m.jpg?v=1&w=800" {
		t.Fatalf("got %q", got)
	}
	if got := pictureOf([]byte(`<meta property="og:image" content="http://plain.test/a.jpg">`), base); got != "" {
		t.Fatalf("plain http picture kept: %q", got)
	}
}

func TestPublicOnlyRefusesPrivateAddresses(t *testing.T) {
	for _, address := range []string{"127.0.0.1:443", "10.0.0.5:443", "192.168.1.2:443", "169.254.169.254:443", "[::1]:443"} {
		if publicOnly("tcp", address, nil) == nil {
			t.Errorf("%s allowed", address)
		}
	}
	if err := publicOnly("tcp", "93.184.216.34:443", nil); err != nil {
		t.Errorf("public address refused: %v", err)
	}
}
