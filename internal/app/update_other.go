//go:build !windows

package app

import "os/exec"

func relaunchLater(self string) error { return exec.Command("sh", "-c", "sleep 2; exec "+self).Start() }
