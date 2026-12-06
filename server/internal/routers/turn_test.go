package routers

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/gin-gonic/gin"
)

func TestTheOldTurnRouteAsksTheUserToUpdate(t *testing.T) {
	gin.SetMode(gin.TestMode)
	router := gin.New()
	registerOldTurnRoute(router.Group("/api/v1"))
	recorder := httptest.NewRecorder()
	router.ServeHTTP(recorder, httptest.NewRequest(http.MethodPost, "/api/v1/turn", nil))
	if recorder.Code != http.StatusBadRequest {
		t.Fatalf("status %d", recorder.Code)
	}
	var body struct {
		Message string `json:"message"`
		Error   struct {
			Reason    string `json:"reason"`
			Retryable bool   `json:"retryable"`
		} `json:"error"`
	}
	if err := json.Unmarshal(recorder.Body.Bytes(), &body); err != nil {
		t.Fatal(err)
	}
	if body.Message != updateLine || body.Error.Reason == "" || body.Error.Retryable {
		t.Fatalf("body %s", recorder.Body.String())
	}
}
