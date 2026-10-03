package controller

import (
	"io"
	"net/http"

	"github.com/gin-gonic/gin"

	"server-bui/pkg/response"
)

type uploadedFile struct {
	data        []byte
	contentType string
}

func readFormFile(c *gin.Context, field string, maxBytes int64) (uploadedFile, bool) {
	header, err := c.FormFile(field)
	if err != nil {
		response.Fail(c, http.StatusBadRequest, "missing "+field+" file")
		return uploadedFile{}, false
	}
	if maxBytes > 0 && header.Size > maxBytes {
		response.Fail(c, http.StatusRequestEntityTooLarge, field+" too large")
		return uploadedFile{}, false
	}
	file, err := header.Open()
	if err != nil {
		response.Fail(c, http.StatusBadRequest, "could not open "+field+" file")
		return uploadedFile{}, false
	}
	defer file.Close()
	data, err := io.ReadAll(file)
	if err != nil {
		response.Fail(c, http.StatusBadRequest, "could not read "+field+" file")
		return uploadedFile{}, false
	}
	return uploadedFile{data: data, contentType: header.Header.Get("Content-Type")}, true
}
