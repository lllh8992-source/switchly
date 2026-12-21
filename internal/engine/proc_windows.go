//go:build windows

package engine

import (
	"fmt"
	"os"
	"os/exec"
	"path/filepath"
	"strconv"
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
	deniedSet := map[string]bool{}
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
			// Background services (for example EABackgroundService) run with
			// higher rights and cannot be ended, but they do not hold the
			// login files, so they must not stop the switch.
			var stuck []string
			for _, exe := range left {
				if !deniedSet[strings.ToLower(exe)] {
					stuck = append(stuck, exe)
				}
			}
			if len(stuck) == 0 {
				return nil
			}
			if len(deniedSet) > 0 {
				return coded("denied", p.Name, strings.Join(stuck, ", "))
			}
			return coded("close", p.Name, strings.Join(stuck, ", "))
		}
		for _, exe := range left {
			cmd := exec.Command("taskkill", "/F", "/T", "/IM", exe)
			cmd.SysProcAttr = &syscall.SysProcAttr{HideWindow: true, CreationFlags: createNoWindow}
			out, _ := cmd.CombinedOutput()
			if strings.Contains(strings.ToLower(string(out)), "access is denied") {
				deniedSet[strings.ToLower(exe)] = true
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
		return coded("launch", p.Name, "program not found: "+exe)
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

// setSteamAutoLogin writes the two registry values Steam reads on start-up.
func setSteamAutoLogin(account string) error {
	if account != "" && !steamSafe.MatchString(account) {
		return coded("generic", "", "bad account name")
	}
	key := `HKCU\Software\Valve\Steam`
	rem := "0"
	if account != "" {
		rem = "1"
	}
	for _, kv := range [][3]string{
		{"AutoLoginUser", "REG_SZ", account},
		{"RememberPassword", "REG_DWORD", rem},
	} {
		cmd := exec.Command("reg", "add", key, "/v", kv[0], "/t", kv[1], "/d", kv[2], "/f")
		cmd.SysProcAttr = &syscall.SysProcAttr{HideWindow: true, CreationFlags: createNoWindow}
		if out, err := cmd.CombinedOutput(); err != nil {
			return coded("generic", "", fmt.Sprintf("registry: %v %s", err, strings.TrimSpace(string(out))))
		}
	}
	return nil
}

// regString reads one REG_SZ value through the reg tool.
func regString(key, name string) string {
	cmd := exec.Command("reg", "query", key, "/v", name)
	cmd.SysProcAttr = &syscall.SysProcAttr{HideWindow: true, CreationFlags: createNoWindow}
	out, err := cmd.Output()
	if err != nil {
		return ""
	}
	for _, line := range strings.Split(string(out), "\n") {
		if i := strings.Index(line, "REG_SZ"); i >= 0 && strings.Contains(line, name) {
			return strings.TrimSpace(line[i+len("REG_SZ"):])
		}
	}
	return ""
}

// steamInstallPath asks the registry where Steam really is installed.
func steamInstallPath() string {
	if v := regString(`HKCU\Software\Valve\Steam`, "SteamPath"); v != "" {
		return filepath.FromSlash(v)
	}
	return ""
}

// regDWORD reads a REG_DWORD value (0 when missing).
func regDWORD(key, name string) uint64 {
	cmd := exec.Command("reg", "query", key, "/v", name)
	cmd.SysProcAttr = &syscall.SysProcAttr{HideWindow: true, CreationFlags: createNoWindow}
	out, err := cmd.Output()
	if err != nil {
		return 0
	}
	for _, line := range strings.Split(string(out), "\n") {
		if i := strings.Index(line, "REG_DWORD"); i >= 0 && strings.Contains(line, name) {
			v, _ := strconv.ParseUint(strings.TrimPrefix(strings.ToLower(strings.TrimSpace(line[i+len("REG_DWORD"):])), "0x"), 16, 64)
			return v
		}
	}
	return 0
}

// steamActiveUser is the SteamID64 of the account signed in right now ("" = none).
func steamActiveUser() string {
	v := regDWORD(`HKCU\Software\Valve\Steam\ActiveProcess`, "ActiveUser")
	if v == 0 {
		return ""
	}
	return strconv.FormatUint(76561197960265728+v, 10)
}

// steamShutdown asks Steam to quit cleanly so it writes its login files. If it
// does not quit in time, force ends it (force=true) or reports an error, since
// ending Steam abruptly can lose a login that was just made.
func steamShutdown(p Platform, force bool) error {
	if len(running([]string{"steam.exe"})) == 0 {
		return nil
	}
	if exe := p.ExePath(); exe != "" {
		if _, err := os.Stat(exe); err == nil {
			cmd := exec.Command(exe, "-shutdown")
			cmd.SysProcAttr = &syscall.SysProcAttr{HideWindow: true, CreationFlags: createNoWindow}
			_ = cmd.Run()
		}
	}
	for i := 0; i < 90; i++ { // up to ~45 s
		if len(running([]string{"steam.exe"})) == 0 {
			time.Sleep(1500 * time.Millisecond) // let it finish writing
			return nil
		}
		time.Sleep(500 * time.Millisecond)
	}
	if force {
		return closePlatform(p)
	}
	return coded("steamclose", p.Name, "")
}

func steamAutoLoginUser() string { return regString(`HKCU\Software\Valve\Steam`, "AutoLoginUser") }
