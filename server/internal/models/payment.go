package models

type CreatePayment struct {
	Plan string `json:"plan" binding:"required,oneof=plus pro"`
}
