package controller

import (
	"encoding/json"
	"net/http"
	"strconv"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/jackc/pgx/v5/pgtype"

	"server-bui/internal/middlewares"
	"server-bui/internal/service/job"
	"server-bui/pkg/response"
)

type JobController struct {
	jobService *job.JobService
}

func NewJobController(jobService *job.JobService) *JobController {
	return &JobController{jobService: jobService}
}

func (jc *JobController) GetStatus(c *gin.Context) {
	id, err := strconv.ParseInt(c.Param("id"), 10, 64)
	if err != nil {
		response.Fail(c, http.StatusBadRequest, "invalid job id")
		return
	}

	authedUser, ok := middlewares.UserFromContext(c)
	if !ok {
		response.Fail(c, http.StatusInternalServerError, "internal auth error")
		return
	}

	j, err := jc.jobService.GetByID(c.Request.Context(), id)
	if err != nil || j.UserID != authedUser.ID {
		response.Fail(c, http.StatusNotFound, "job not found")
		return
	}

	response.OK(c, gin.H{
		"id":          j.ID,
		"agentName":   j.AgentName,
		"type":        j.Type,
		"status":      j.Status,
		"result":      json.RawMessage(j.Result),
		"error":       j.Error.String,
		"progress":    json.RawMessage(j.Progress),
		"deliveredAt": nullableTime(j.DeliveredAt),
	})
}

// Deliver records that the user actually consumed a finished job's result
// (downloaded it, or dismissed it). Distinct from the job itself finishing:
// a job reaching "succeeded" only means the work is done and a deliverable
// is waiting, this is what a client calls once the user has actually acted
// on it, so the card can finally stop showing.
func (jc *JobController) Deliver(c *gin.Context) {
	id, err := strconv.ParseInt(c.Param("id"), 10, 64)
	if err != nil {
		response.Fail(c, http.StatusBadRequest, "invalid job id")
		return
	}

	authedUser, ok := middlewares.UserFromContext(c)
	if !ok {
		response.Fail(c, http.StatusInternalServerError, "internal auth error")
		return
	}

	existing, err := jc.jobService.GetByID(c.Request.Context(), id)
	if err != nil || existing.UserID != authedUser.ID {
		response.Fail(c, http.StatusNotFound, "job not found")
		return
	}
	if !job.IsTerminal(existing.Status) {
		response.Fail(c, http.StatusConflict, "job has not finished yet")
		return
	}

	j, err := jc.jobService.MarkDelivered(c.Request.Context(), id)
	if err != nil {
		response.Fail(c, http.StatusInternalServerError, "failed to mark job delivered")
		return
	}

	response.OK(c, gin.H{
		"id":          j.ID,
		"status":      j.Status,
		"deliveredAt": nullableTime(j.DeliveredAt),
	})
}

func nullableTime(t pgtype.Timestamptz) *time.Time {
	if !t.Valid {
		return nil
	}
	return &t.Time
}
