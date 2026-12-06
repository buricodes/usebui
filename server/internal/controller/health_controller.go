package controller

import (
	"github.com/gin-gonic/gin"

	"server-bui/internal/service"
	"server-bui/pkg/response"
)

type HealthController struct {
	service *service.HealthService
}

func NewHealthController() *HealthController {
	return &HealthController{service: service.NewHealthService()}
}

func (h *HealthController) Health(c *gin.Context) {
	response.OK(c, h.service.Check())
}
