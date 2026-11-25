package controller

import (
	"net/http"

	"github.com/gin-gonic/gin"

	"server-bui/internal/middlewares"
	"server-bui/internal/repo"
	"server-bui/pkg/response"
)

func signedInUser(c *gin.Context) (repo.User, bool) {
	user, ok := middlewares.UserFromContext(c)
	if !ok {
		response.Fail(c, http.StatusInternalServerError, "internal auth error")
	}
	return user, ok
}
