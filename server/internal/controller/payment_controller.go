package controller

import (
	"net/http"

	"github.com/gin-gonic/gin"

	"server-bui/global"
	"server-bui/internal/middlewares"
	"server-bui/internal/models"
	"server-bui/internal/service/payment_service"
	"server-bui/pkg/response"
)

type PaymentController struct {
	paymentService *payment_service.PaymentService
}

func NewPaymentController(paymentService *payment_service.PaymentService) *PaymentController {
	return &PaymentController{
		paymentService: paymentService,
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

	resp, err := p.paymentService.CreatePayment(c.Request.Context(), &payment_service.CreatePaymentRequest{
		UserID: dbUser.ID,
		Email:  dbUser.Email,
		Plan:   req.Plan,
		Period: req.Period,
	})
	if err != nil {
		global.Logger.Error("failed to create checkout session", "error", err, "userId", dbUser.ID)
		response.Fail(c, http.StatusInternalServerError, "could not create your payment")
		return
	}

	response.OK(c, resp)
}
