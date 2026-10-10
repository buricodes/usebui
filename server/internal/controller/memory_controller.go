package controller

import (
	"net/http"
	"strconv"

	"github.com/gin-gonic/gin"

	"server-bui/global"
	"server-bui/internal/middlewares"
	"server-bui/internal/models"
	"server-bui/internal/service/memory"
	"server-bui/pkg/response"
)

type MemoryController struct {
	memories *memory.Service
}

func NewMemoryController(memories *memory.Service) *MemoryController {
	return &MemoryController{memories: memories}
}

func (mc *MemoryController) ListMemories(c *gin.Context) {
	user, ok := middlewares.UserFromContext(c)
	if !ok {
		response.Fail(c, http.StatusInternalServerError, "internal auth error")
		return
	}
	memories, err := mc.memories.List(c.Request.Context(), user.ID)
	if err != nil {
		global.Logger.Error("memory list failed", "error", err.Error())
		response.Fail(c, http.StatusInternalServerError, "could not load memories")
		return
	}
	response.OK(c, models.MemoryList{Memories: memories})
}

func (mc *MemoryController) DeleteMemory(c *gin.Context) {
	id, err := strconv.ParseInt(c.Param("id"), 10, 64)
	if err != nil {
		response.Fail(c, http.StatusBadRequest, "invalid memory id")
		return
	}
	user, ok := middlewares.UserFromContext(c)
	if !ok {
		response.Fail(c, http.StatusInternalServerError, "internal auth error")
		return
	}
	removed, err := mc.memories.Delete(c.Request.Context(), user.ID, id)
	if err != nil {
		global.Logger.Error("memory delete failed", "memoryId", id, "error", err.Error())
		response.Fail(c, http.StatusInternalServerError, "could not delete the memory")
		return
	}
	if !removed {
		response.Fail(c, http.StatusNotFound, "memory not found")
		return
	}
	response.OK(c, gin.H{"deleted": id})
}
