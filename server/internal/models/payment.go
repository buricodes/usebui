package models

type CreatePayment struct {
	Plan   string `json:"plan" binding:"required,oneof=plus pro"`
	Period string `json:"period" binding:"required,oneof=monthly yearly"`
}
