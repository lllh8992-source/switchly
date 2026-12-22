//go:build !windows

package license

import "os"

func rawMachineGUID() string {
	if b, err := os.ReadFile("/etc/machine-id"); err == nil {
		return string(b)
	}
	h, _ := os.Hostname()
	return "host-" + h
}
