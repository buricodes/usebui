package controller

import (
	"encoding/json"
	"errors"
	"net/http"
	"strconv"

	"github.com/gin-gonic/gin"
	"github.com/jackc/pgx/v5"

	"server-bui/global"
	"server-bui/internal/models"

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

	j, err := jc.jobService.GetForUser(c.Request.Context(), authedUser.ID, id)
	if errors.Is(err, pgx.ErrNoRows) {
		response.Fail(c, http.StatusNotFound, "job not found")
		return
	}
	if err != nil {
		global.Logger.Error("job status lookup failed", "jobId", id, "error", err.Error())
		response.Fail(c, http.StatusInternalServerError, "could not load the job")
		return
	}

	response.OK(c, models.JobStatusResponse{
		ID:        j.ID,
		AgentName: models.AgentName(j.AgentName),
		Type:      models.TaskType(j.Type),
		Status:    models.JobStatus(j.Status),
		Result:    json.RawMessage(j.Result),
		Error:     j.Error.String,
		Progress:  json.RawMessage(j.Progress),
	})
}
