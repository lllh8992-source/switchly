//go:build windows

package engine

import (
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"syscall"
	"time"
)

const createNoWindow = 0x08000000

// closePlatform ends the platform's processes and waits until they are really
// gone, because files that are still open cannot be swapped safely. Launchers
// such as Epic restart helper processes, so the kill is repeated for a while.
func closePlatform(p Platform) error {
	if len(p.ExesToEnd) == 0 {
		return nil
	}
	denied := false
	deadline := time.Now().Add(20 * time.Second)
	for {
		left := running(p.ExesToEnd)
		if len(left) == 0 {
			time.Sleep(500 * time.Millisecond) // let file handles release
			if len(running(p.ExesToEnd)) == 0 {
				return nil
			}
			continue
		}
		if time.Now().After(deadline) {
			if denied {
				return coded("denied", p.Name, strings.Join(left, ", "))
			}
			return coded("close", p.Name, strings.Join(left, ", "))
		}
		for _, exe := range left {
			cmd := exec.Command("taskkill", "/F", "/T", "/IM", exe)
			cmd.SysProcAttr = &syscall.SysProcAttr{HideWindow: true, CreationFlags: createNoWindow}
			out, _ := cmd.CombinedOutput()
			if strings.Contains(strings.ToLower(string(out)), "access is denied") {
				denied = true
			}
		}
		time.Sleep(700 * time.Millisecond)
	}
}

// running returns the names from exes that currently have a live process.
func running(exes []string) []string {
	var out []string
	for _, exe := range exes {
		if !safeExeName(exe) {
			continue
		}
		cmd := exec.Command("tasklist", "/FI", "IMAGENAME eq "+exe, "/NH", "/FO", "CSV")
		cmd.SysProcAttr = &syscall.SysProcAttr{HideWindow: true, CreationFlags: createNoWindow}
		b, err := cmd.Output()
		if err == nil && strings.Contains(strings.ToLower(string(b)), strings.ToLower(`"`+exe+`"`)) {
			out = append(out, exe)
		}
	}
	return out
}

// safeExeName allows only plain file names, never paths or switches.
func safeExeName(n string) bool {
	return n != "" && !strings.ContainsAny(n, `/\:*?"<>|`) && strings.HasSuffix(strings.ToLower(n), ".exe")
}

// launch starts the platform again after the swap.
func launch(p Platform) error {
	exe := p.ExePath()
	if exe == "" || strings.Contains(exe, "%") {
		return nil // path unknown; the swap itself already succeeded
	}
	if _, err := os.Stat(exe); err != nil {
		return nil
	}
	args := []string{}
	if p.ExeExtraArgs != "" {
		args = strings.Fields(p.ExeExtraArgs)
	}
	cmd := exec.Command(exe, args...)
	cmd.Dir = filepath.Dir(exe)
	cmd.SysProcAttr = &syscall.SysProcAttr{CreationFlags: 0x00000008} // DETACHED_PROCESS
	if err := cmd.Start(); err != nil {
		return coded("launch", p.Name, err.Error())
	}
	return cmd.Process.Release()
}
