package prompt

import "server-bui/internal/models"

var deviceNames = map[models.Device]string{
	models.DeviceMac:      "a Mac",
	models.DeviceWindows:  "Windows",
	models.DeviceLinux:    "Linux",
	models.DeviceChromeOS: "a Chromebook",
}
