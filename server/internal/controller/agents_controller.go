package controller

import (
	"context"
	"errors"
	"net/http"
	"strconv"
	"time"

	"github.com/gin-gonic/gin"

	"server-bui/global"
	"server-bui/internal/middlewares"
	"server-bui/internal/models"
	"server-bui/internal/repo"
	"server-bui/internal/service/agents"
	"server-bui/internal/service/plan"
	"server-bui/pkg/response"
)

const agentStreamPing = 20 * time.Second

type AgentsController struct {
	agents *agents.Service
	plans  *plan.Service
}

func NewAgentsController(agentService *agents.Service, plans *plan.Service) *AgentsController {
	return &AgentsController{agents: agentService, plans: plans}
}

func (ac *AgentsController) StartAgent(c *gin.Context) {
	var req models.AgentStartRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		response.Fail(c, http.StatusBadRequest, "invalid agent request: "+err.Error())
		return
	}
	user, ok := ac.spendingUser(c)
	if !ok {
		return
	}
	job, err := ac.agents.Start(c.Request.Context(), user.ID, req)
	if err != nil {
		failAgent(c, err)
		return
	}
	response.OK(c, job)
}

func (ac *AgentsController) ListAgents(c *gin.Context) {
	user, ok := signedInUser(c)
	if !ok {
		return
	}
	jobs, err := ac.agents.List(c.Request.Context(), user.ID)
	if err != nil {
		failAgent(c, err)
		return
	}
	response.OK(c, models.AgentJobList{Jobs: jobs})
}

func (ac *AgentsController) TellAgent(c *gin.Context) {
	var req models.AgentTellRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		response.Fail(c, http.StatusBadRequest, "invalid message: "+err.Error())
		return
	}
	user, ok := ac.spendingUser(c)
	if !ok {
		return
	}
	if err := ac.agents.Tell(c.Request.Context(), user.ID, c.Param("id"), req.Text); err != nil {
		failAgent(c, err)
		return
	}
	response.OK(c, gin.H{"ok": true})
}

func (ac *AgentsController) AgentResult(c *gin.Context) {
	var req models.AgentCallResult
	if err := c.ShouldBindJSON(&req); err != nil {
		response.Fail(c, http.StatusBadRequest, "invalid result: "+err.Error())
		return
	}
	user, ok := signedInUser(c)
	if !ok {
		return
	}
	if req.Context != nil {
		models.CapContext(req.Context)
	}
	if err := ac.agents.Result(c.Request.Context(), user.ID, c.Param("id"), req); err != nil {
		failAgent(c, err)
		return
	}
	response.OK(c, gin.H{"ok": true})
}

func (ac *AgentsController) CancelAgent(c *gin.Context) {
	user, ok := signedInUser(c)
	if !ok {
		return
	}
	if err := ac.agents.Cancel(c.Request.Context(), user.ID, c.Param("id")); err != nil {
		failAgent(c, err)
		return
	}
	response.OK(c, gin.H{"ok": true})
}

func (ac *AgentsController) AgentEvents(c *gin.Context) {
	user, ok := signedInUser(c)
	if !ok {
		return
	}
	after, _ := strconv.Atoi(c.Query("after"))
	past, live, stop, err := ac.agents.Events(c.Request.Context(), user.ID, c.Param("id"), after)
	if err != nil {
		failAgent(c, err)
		return
	}
	defer stop()
	startSSE(c)
	last := after
	for _, event := range past {
		emitSSE(c, models.AgentEventNameEvent, event)
		last = event.Seq
	}
	streamAgentEvents(c, live, last)
}

func streamAgentEvents(c *gin.Context, live <-chan models.AgentEvent, last int) {
	ping := time.NewTicker(agentStreamPing)
	defer ping.Stop()
	for {
		select {
		case <-c.Request.Context().Done():
			return
		case event := <-live:
			if event.Seq <= last {
				continue
			}
			emitSSE(c, models.AgentEventNameEvent, event)
			last = event.Seq
		case <-ping.C:
			_, _ = c.Writer.WriteString(": ping\n\n")
			c.Writer.Flush()
		}
	}
}

func (ac *AgentsController) spendingUser(c *gin.Context) (repo.User, bool) {
	user, ok := signedInUser(c)
	if !ok {
		return repo.User{}, false
	}
	if err := ac.plans.AgentStep(c.Request.Context(), user.ID); err != nil {
		middlewares.RefusePlan(c, err)
		return repo.User{}, false
	}
	return user, true
}

const statusClientClosed = 499

func failAgent(c *gin.Context, err error) {
	switch {
	case errors.Is(err, context.Canceled):
		c.Status(statusClientClosed)
	case errors.Is(err, agents.ErrNotFound):
		response.Fail(c, http.StatusNotFound, "helper not found")
	case errors.Is(err, agents.ErrTooMany):
		response.Fail(c, http.StatusTooManyRequests, "all your helpers are already working")
	case errors.Is(err, agents.ErrUnavailable):
		response.Fail(c, http.StatusServiceUnavailable, "helpers are not available right now")
	default:
		global.Logger.Error("agent request failed", "error", err.Error())
		response.Fail(c, http.StatusInternalServerError, "the helper request failed")
	}
}
