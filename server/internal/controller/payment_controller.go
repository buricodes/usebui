package controller

import (
	"net/http"

	"github.com/gin-gonic/gin"

	"server-bui/global"
	"server-bui/internal/middlewares"
	"server-bui/internal/models"
	"server-bui/internal/service/payment_service"
	"server-bui/internal/service/plan"
	"server-bui/pkg/response"
)

type PaymentController struct {
	paymentService *payment_service.PaymentService
	plans          *plan.Service
}

func NewPaymentController(paymentService *payment_service.PaymentService, plans *plan.Service) *PaymentController {
	return &PaymentController{
		paymentService: paymentService,
		plans:          plans,
	}
}

func (p *PaymentController) Checkout(c *gin.Context) {
	var req models.CreatePayment
	if err := c.ShouldBindJSON(&req); err != nil {
		response.Fail(c, http.StatusBadRequest, "invalid request body")
		return
	}

	dbUser, ok := middlewares.UserFromContext(c)
	if !ok {
		response.Fail(c, http.StatusUnauthorized, "missing authenticated user")
		return
	}

	paid, err := p.plans.Paid(c.Request.Context(), dbUser.ID)
	if err != nil {
		global.Logger.Error("checkout plan check failed", "error", err, "userId", dbUser.ID)
		response.Fail(c, http.StatusServiceUnavailable, "could not check your plan")
		return
	}
	if paid {
		response.Fail(c, http.StatusConflict, "you already have a paid plan")
		return
	}

	resp, err := p.paymentService.CreatePayment(c.Request.Context(), &payment_service.CreatePaymentRequest{
		UserID: dbUser.ID,
		Email:  dbUser.Email,
		Plan:   req.Plan,
	})
	if err != nil {
		global.Logger.Error("failed to create checkout session", "error", err, "userId", dbUser.ID)
		response.Fail(c, http.StatusInternalServerError, "could not create your payment")
		return
	}

	response.OK(c, resp)
}
