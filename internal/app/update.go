package app

import (
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"os"
	"os/exec"
	"path/filepath"
	"strconv"
	"strings"
	"time"
)

// Version is stamped at build time:  -ldflags "-X switchly/internal/app.Version=1.2.3"
var Version = "1.0.0"

const (
	repo       = "lllh8992-source/switchly"
	assetName  = "Switchly.exe"
	maxExeSize = 200 << 20
)

// UpdateInfo is what the UI shows after pressing "Check for updates".
type UpdateInfo struct {
	Current   string `json:"current"`
	Latest    string `json:"latest"`
	Available bool   `json:"available"`
	Error     string `json:"error,omitempty"`
	url       string
}

var lastUpdate UpdateInfo

type ghRelease struct {
	Tag    string `json:"tag_name"`
	Assets []struct {
		Name string `json:"name"`
		URL  string `json:"browser_download_url"`
	} `json:"assets"`
}

func (s *Service) AppVersion() string { return Version }

// CheckUpdate asks GitHub for the newest release.
func (s *Service) CheckUpdate() UpdateInfo {
	info := UpdateInfo{Current: Version}
	ctx, cancel := context.WithTimeout(context.Background(), 15*time.Second)
	defer cancel()
	req, _ := http.NewRequestWithContext(ctx, "GET", "https://api.github.com/repos/"+repo+"/releases/latest", nil)
	req.Header.Set("Accept", "application/vnd.github+json")
	req.Header.Set("User-Agent", "Switchly")
	resp, err := http.DefaultClient.Do(req)
	if err != nil {
		info.Error = "network|" + err.Error()
		return info
	}
	defer resp.Body.Close()
	if resp.StatusCode == 404 {
		info.Error = "norelease|"
		return info
	}
	if resp.StatusCode != 200 {
		info.Error = fmt.Sprintf("network|HTTP %d", resp.StatusCode)
		return info
	}
	var r ghRelease
	if err := json.NewDecoder(io.LimitReader(resp.Body, 4<<20)).Decode(&r); err != nil {
		info.Error = "network|" + err.Error()
		return info
	}
	info.Latest = strings.TrimPrefix(r.Tag, "v")
	for _, a := range r.Assets {
		// only ever download from this repository's own release assets
		if a.Name == assetName && strings.HasPrefix(a.URL, "https://github.com/"+repo+"/releases/download/") {
			info.url = a.URL
		}
	}
	info.Available = newer(info.Latest, Version) && info.url != ""
	lastUpdate = info
	return info
}

// ApplyUpdate downloads the new Switchly.exe, swaps it in place of the running
// one, starts it and quits. Returns "" on success or an error text.
func (s *Service) ApplyUpdate() string {
	if !lastUpdate.Available || lastUpdate.url == "" {
		return "noupdate|"
	}
	self, err := os.Executable()
	if err != nil {
		return "update|" + err.Error()
	}
	self, _ = filepath.EvalSymlinks(self)
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Minute)
	defer cancel()
	req, _ := http.NewRequestWithContext(ctx, "GET", lastUpdate.url, nil)
	req.Header.Set("User-Agent", "Switchly")
	resp, err := http.DefaultClient.Do(req)
	if err != nil {
		return "network|" + err.Error()
	}
	defer resp.Body.Close()
	if resp.StatusCode != 200 {
		return fmt.Sprintf("network|HTTP %d", resp.StatusCode)
	}
	newPath := self + ".new"
	f, err := os.OpenFile(newPath, os.O_CREATE|os.O_TRUNC|os.O_WRONLY, 0o755)
	if err != nil {
		return "update|" + err.Error()
	}
	n, err := io.Copy(f, io.LimitReader(resp.Body, maxExeSize))
	f.Close()
	if err != nil || n < 1<<20 || !isPE(newPath) {
		os.Remove(newPath)
		return "update|download is not a valid program"
	}
	old := self + ".old"
	os.Remove(old)
	// a running exe can be renamed on Windows, just not overwritten
	if err := os.Rename(self, old); err != nil {
		os.Remove(newPath)
		return "update|" + err.Error()
	}
	if err := os.Rename(newPath, self); err != nil {
		_ = os.Rename(old, self) // put the working version back
		return "update|" + err.Error()
	}
	cmd := exec.Command(self)
	cmd.Dir = filepath.Dir(self)
	if err := cmd.Start(); err != nil {
		return "update|" + err.Error()
	}
	go func() { time.Sleep(400 * time.Millisecond); os.Exit(0) }()
	return ""
}

func isPE(path string) bool {
	f, err := os.Open(path)
	if err != nil {
		return false
	}
	defer f.Close()
	b := make([]byte, 2)
	_, err = io.ReadFull(f, b)
	return err == nil && b[0] == 'M' && b[1] == 'Z'
}

// newer reports whether version a is higher than b (dotted numbers).
func newer(a, b string) bool {
	pa, pb := strings.Split(a, "."), strings.Split(b, ".")
	for i := 0; i < 3; i++ {
		x, y := 0, 0
		if i < len(pa) {
			x, _ = strconv.Atoi(strings.TrimSpace(pa[i]))
		}
		if i < len(pb) {
			y, _ = strconv.Atoi(strings.TrimSpace(pb[i]))
		}
		if x != y {
			return x > y
		}
	}
	return false
}
