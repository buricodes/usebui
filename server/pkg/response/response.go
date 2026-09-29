package response

import (
	"github.com/gin-gonic/gin"

	"server-bui/pkg/apperr"
)

type Body struct {
	Code    int          `json:"code"`
	Message string       `json:"message"`
	Data    any          `json:"data,omitempty"`
	Error   *apperr.Info `json:"error,omitempty"`
}

func OK(c *gin.Context, data any) {
	c.JSON(200, Body{Code: 200, Message: "ok", Data: data})
}

func Fail(c *gin.Context, status int, detail string) {
	e := apperr.FromStatus(status, detail)
	c.JSON(status, Body{Code: status, Message: e.Message, Error: &e.Info})
}

func Error(c *gin.Context, e *apperr.Error) {
	c.JSON(e.Status, Body{Code: e.Status, Message: e.Message, Error: &e.Info})
}
