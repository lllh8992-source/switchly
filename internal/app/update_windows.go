//go:build windows

package app

import (
	"os/exec"
	"syscall"
)

// relaunchLater starts Switchly again about two seconds from now, from a
// hidden helper that outlives this process.
func relaunchLater(self string) error {
	cmd := exec.Command("cmd.exe")
	cmd.SysProcAttr = &syscall.SysProcAttr{
		CmdLine:       `cmd.exe /C ping -n 3 127.0.0.1 >NUL & start "" "` + self + `"`,
		CreationFlags: 0x08000000 | 0x00000200, // CREATE_NO_WINDOW | CREATE_NEW_PROCESS_GROUP
	}
	return cmd.Start()
}
