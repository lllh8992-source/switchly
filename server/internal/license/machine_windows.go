//go:build windows

package license

import (
	"os/exec"
	"regexp"
	"strings"
	"syscall"
)

var guidRe = regexp.MustCompile(`(?i)MachineGuid\s+REG_SZ\s+([0-9a-f\-]{8,})`)

func rawMachineGUID() string {
	cmd := exec.Command("reg", "query", `HKLM\SOFTWARE\Microsoft\Cryptography`, "/v", "MachineGuid")
	cmd.SysProcAttr = &syscall.SysProcAttr{HideWindow: true}
	out, err := cmd.Output()
	if err == nil {
		if m := guidRe.FindStringSubmatch(string(out)); m != nil {
			return strings.ToLower(m[1])
		}
	}
	return "unknown-windows"
}
