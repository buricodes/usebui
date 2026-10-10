package panel

import (
	"encoding/json"
	"fmt"
	"strings"

	"server-bui/internal/models"
)

const (
	maxItems         = 24
	maxItemFacts     = 8
	maxGalleryImages = 24
)

func resolveItem(item models.PanelItem, material Material) models.PanelItem {
	image, found := material.Image(item.Image)
	item.Image = ""
	if found {
		item.Image = image.Src
		if item.URL == "" {
			item.URL = image.Link
		}
	}
	if item.URL != "" && !material.KnownLink(item.URL) {
		item.URL = ""
	}
	return item
}

func spreadFacts(labels []string, item models.PanelItem) (models.PanelItem, error) {
	if len(labels) == 0 {
		return item, nil
	}
	if len(item.Values) > len(labels) {
		return item, fmt.Errorf("%d values for %d facts", len(item.Values), len(labels))
	}
	item.Facts = nil
	for i, value := range item.Values {
		if strings.TrimSpace(value) != "" {
			item.Facts = append(item.Facts, models.MetricFigure{Label: labels[i], Value: value})
		}
	}
	item.Values = nil
	return item, nil
}

func checkItems(raw json.RawMessage, material Material) (any, error) {
	var p models.ItemsPart
	if err := decodeStrict(raw, &p); err != nil {
		return nil, err
	}
	if err := within("items", len(p.Items), 1, maxItems); err != nil {
		return nil, err
	}
	if err := within("facts", len(p.Facts), 0, maxItemFacts); err != nil {
		return nil, err
	}
	for i, item := range p.Items {
		if err := required(fmt.Sprintf("items[%d].title", i), item.Title); err != nil {
			return nil, err
		}
		item, err := spreadFacts(p.Facts, item)
		if err != nil {
			return nil, fmt.Errorf("items[%d]: %w", i, err)
		}
		if err := within(fmt.Sprintf("items[%d].facts", i), len(item.Facts), 0, maxItemFacts); err != nil {
			return nil, err
		}
		p.Items[i] = resolveItem(item, material)
	}
	p.Facts = nil
	return p, nil
}

func checkGallery(raw json.RawMessage, material Material) (any, error) {
	var p models.GalleryPart
	if err := decodeStrict(raw, &p); err != nil {
		return nil, err
	}
	kept := make([]models.PanelImage, 0, len(p.Images))
	for _, entry := range p.Images {
		image, found := material.Image(entry.Src)
		if !found {
			continue
		}
		entry.Src = image.Src
		entry.URL = image.Link
		kept = append(kept, entry)
	}
	p.Images = kept
	return p, within("images", len(p.Images), 1, maxGalleryImages)
}
