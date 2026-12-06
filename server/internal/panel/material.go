package panel

import (
	"fmt"

	"server-bui/internal/models"
)

type Material struct {
	images map[string]models.PageImage
	tables map[string]models.PageTable
	links  map[string]bool
}

func ImageID(index int) string {
	return fmt.Sprintf("img%d", index+1)
}

func TableID(index int) string {
	return fmt.Sprintf("t%d", index+1)
}

func NewMaterial(page models.PageRead) Material {
	material := Material{
		images: map[string]models.PageImage{},
		tables: map[string]models.PageTable{},
		links:  map[string]bool{},
	}
	if page.URL != "" {
		material.links[page.URL] = true
	}
	for i, image := range page.Images {
		material.images[ImageID(i)] = image
		if image.Link != "" {
			material.links[image.Link] = true
		}
	}
	for i, table := range page.Tables {
		material.tables[TableID(i)] = table
	}
	return material
}

func (m Material) Image(id string) (models.PageImage, bool) {
	image, ok := m.images[id]
	return image, ok
}

func (m Material) Table(id string) (models.PageTable, bool) {
	table, ok := m.tables[id]
	return table, ok
}

func (m Material) KnownLink(url string) bool {
	return m.links[url]
}
