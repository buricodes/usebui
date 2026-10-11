package prompt

import "server-bui/internal/models"

var deviceNames = map[models.Device]string{
	models.DeviceMac:      "a Mac",
	models.DeviceWindows:  "Windows",
	models.DeviceLinux:    "Linux",
	models.DeviceChromeOS: "a Chromebook",
}

func FormatDevice(device models.Device) string {
	name, ok := deviceNames[device]
	if !ok {
		return ""
	}
	return "The user's device (§14): " + name + ".\n\n"
}
