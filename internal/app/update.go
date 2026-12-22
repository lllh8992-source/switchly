package app

import (
	"context"
	"crypto/sha256"
	_ "embed"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"os"
	"path/filepath"
	"strconv"
	"strings"
	"sync"
	"time"
)

// Version is stamped at build time:  -ldflags "-X switchly/internal/app.Version=1.2.3"
// Version is stamped by tag builds; otherwise the embedded VERSION file is used,
// so any build of this source reports the right number.
var Version = ""

//go:embed VERSION
var embeddedVersion string

func baseVersion() string {
	if Version != "" {
		return Version
	}
	return strings.TrimSpace(embeddedVersion)
}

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
	Tag        string `json:"tag_name"`
	Draft      bool   `json:"draft"`
	Prerelease bool   `json:"prerelease"`
	Assets     []struct {
		Name string `json:"name"`
		URL  string `json:"browser_download_url"`
	} `json:"assets"`
}

func (s *Service) AppVersion() string { return current() }

// versionFile remembers which release was installed by the updater. A build
// that was not stamped with its version (for example an exe uploaded by hand)
// would otherwise keep offering the same update forever.
type versionFile struct {
	Version string `json:"version"`
	SHA     string `json:"sha"`
	Pending bool   `json:"pending"`
}

func versionPath() string {
	base := os.Getenv("APPDATA")
	if base == "" {
		d, err := os.UserConfigDir()
		if err != nil {
			return ""
		}
		base = d
	}
	return filepath.Join(base, "Switchly", "version.json")
}

func fileSHA(path string) string {
	f, err := os.Open(path)
	if err != nil {
		return ""
	}
	defer f.Close()
	h := sha256.New()
	if _, err := io.Copy(h, f); err != nil {
		return ""
	}
	return hex.EncodeToString(h.Sum(nil))
}

func readVersionFile() (versionFile, bool) {
	var v versionFile
	b, err := os.ReadFile(versionPath())
	if err != nil || json.Unmarshal(b, &v) != nil {
		return v, false
	}
	return v, true
}

func writeVersionFile(v versionFile) {
	if p := versionPath(); p != "" {
		_ = os.MkdirAll(filepath.Dir(p), 0o700)
		b, _ := json.Marshal(v)
		_ = os.WriteFile(p, b, 0o600)
	}
}

// current is the version of the running program.
func current() string {
	if v, ok := readVersionFile(); ok && v.Version != "" && newer(v.Version, baseVersion()) {
		if self, err := selfPath(); err == nil && fileSHA(self) == v.SHA {
			return v.Version
		}
	}
	return baseVersion()
}

// JustUpdated returns the new version once, right after an update restarted
// the program ("" otherwise), so the UI can say the update worked.
func (s *Service) JustUpdated() string {
	v, ok := readVersionFile()
	if !ok || !v.Pending {
		return ""
	}
	v.Pending = false
	writeVersionFile(v)
	return v.Version
}

// CheckUpdate asks GitHub for the newest release. It looks at the recent
// releases and picks the highest version that has Switchly.exe attached, so it
// does not depend on which release GitHub happens to call "latest".
func (s *Service) CheckUpdate() UpdateInfo {
	info := UpdateInfo{Current: current()}
	ctx, cancel := context.WithTimeout(context.Background(), 15*time.Second)
	defer cancel()
	req, _ := http.NewRequestWithContext(ctx, "GET", "https://api.github.com/repos/"+repo+"/releases?per_page=20", nil)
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
	var list []ghRelease
	if err := json.NewDecoder(io.LimitReader(resp.Body, 8<<20)).Decode(&list); err != nil {
		info.Error = "network|" + err.Error()
		return info
	}
	best, newestAny := "", ""
	for _, r := range list {
		if r.Draft || r.Prerelease {
			continue
		}
		ver := cleanTag(r.Tag)
		if ver != "" && (newestAny == "" || newer(ver, newestAny)) {
			newestAny = ver
		}
		url := ""
		for _, a := range r.Assets {
			// only ever download from this repository's own release assets
			if a.Name == assetName && strings.HasPrefix(a.URL, "https://github.com/"+repo+"/releases/download/") {
				url = a.URL
			}
		}
		if url == "" || ver == "" {
			continue
		}
		if best == "" || newer(ver, best) {
			best, info.url = ver, url
		}
	}
	if best == "" {
		if newestAny != "" && newer(newestAny, info.Current) {
			info.Latest = newestAny
			info.Error = "noasset|" + newestAny
			return info
		}
		info.Error = "norelease|"
		return info
	}
	info.Latest = best
	info.Available = newer(info.Latest, info.Current)
	lastUpdate = info
	return info
}

// cleanTag turns "v1.0.6" (or "V1.0.6-beta") into "1.0.6".
func cleanTag(tag string) string {
	t := strings.TrimSpace(tag)
	t = strings.TrimPrefix(strings.TrimPrefix(t, "v"), "V")
	if i := strings.IndexAny(t, "-+ "); i >= 0 {
		t = t[:i]
	}
	return t
}

// DownloadInfo reports the progress of the background download.
type DownloadInfo struct {
	Downloaded int64  `json:"downloaded"`
	Total      int64  `json:"total"`
	Running    bool   `json:"running"`
	Finished   bool   `json:"finished"`
	Error      string `json:"error,omitempty"`
}

var (
	dlMu sync.Mutex
	dl   DownloadInfo
)

func selfPath() (string, error) {
	self, err := os.Executable()
	if err != nil {
		return "", err
	}
	if r, err := filepath.EvalSymlinks(self); err == nil {
		self = r
	}
	return self, nil
}

// StartDownload begins downloading the new Switchly.exe next to the running
// one. The UI polls DownloadStatus to show progress.
func (s *Service) StartDownload() string {
	dlMu.Lock()
	defer dlMu.Unlock()
	if dl.Running {
		return ""
	}
	if !lastUpdate.Available || lastUpdate.url == "" {
		return "noupdate|"
	}
	self, err := selfPath()
	if err != nil {
		return "update|" + err.Error()
	}
	dl = DownloadInfo{Running: true}
	go download(lastUpdate.url, self+".new")
	return ""
}

func setDL(f func(d *DownloadInfo)) { dlMu.Lock(); f(&dl); dlMu.Unlock() }

func fail(path, msg string) {
	os.Remove(path)
	setDL(func(d *DownloadInfo) { d.Running = false; d.Error = msg })
}

func download(url, newPath string) {
	ctx, cancel := context.WithTimeout(context.Background(), 15*time.Minute)
	defer cancel()
	req, _ := http.NewRequestWithContext(ctx, "GET", url, nil)
	req.Header.Set("User-Agent", "Switchly")
	resp, err := http.DefaultClient.Do(req)
	if err != nil {
		fail(newPath, "network|"+err.Error())
		return
	}
	defer resp.Body.Close()
	if resp.StatusCode != 200 {
		fail(newPath, fmt.Sprintf("network|HTTP %d", resp.StatusCode))
		return
	}
	setDL(func(d *DownloadInfo) { d.Total = resp.ContentLength })
	f, err := os.OpenFile(newPath, os.O_CREATE|os.O_TRUNC|os.O_WRONLY, 0o755)
	if err != nil {
		fail(newPath, "update|"+err.Error())
		return
	}
	buf := make([]byte, 64<<10)
	var n int64
	for {
		k, rerr := resp.Body.Read(buf)
		if k > 0 {
			if _, werr := f.Write(buf[:k]); werr != nil {
				f.Close()
				fail(newPath, "update|"+werr.Error())
				return
			}
			n += int64(k)
			if n > maxExeSize {
				f.Close()
				fail(newPath, "update|file too large")
				return
			}
			nn := n
			setDL(func(d *DownloadInfo) { d.Downloaded = nn })
		}
		if rerr == io.EOF {
			break
		}
		if rerr != nil {
			f.Close()
			fail(newPath, "network|"+rerr.Error())
			return
		}
	}
	f.Close()
	if n < 1<<20 || !isPE(newPath) {
		fail(newPath, "update|download is not a valid program")
		return
	}
	setDL(func(d *DownloadInfo) { d.Running = false; d.Finished = true; d.Downloaded = n; d.Total = n })
}

func (s *Service) DownloadStatus() DownloadInfo {
	dlMu.Lock()
	defer dlMu.Unlock()
	return dl
}

// ApplyUpdate swaps the downloaded file in place of the running one and
// restarts Switchly. Returns "" on success or an error text.
func (s *Service) ApplyUpdate() string {
	dlMu.Lock()
	ready := dl.Finished
	dlMu.Unlock()
	if !ready {
		return "noupdate|"
	}
	self, err := selfPath()
	if err != nil {
		return "update|" + err.Error()
	}
	newPath, old := self+".new", self+".old"
	if _, err := os.Stat(newPath); err != nil {
		return "update|" + err.Error()
	}
	os.Remove(old)
	writeVersionFile(versionFile{Version: lastUpdate.Latest, SHA: fileSHA(newPath), Pending: true})
	// a running exe can be renamed on Windows, just not overwritten
	if err := os.Rename(self, old); err != nil {
		return "update|" + err.Error()
	}
	if err := os.Rename(newPath, self); err != nil {
		_ = os.Rename(old, self) // put the working version back
		return "update|" + err.Error()
	}
	// Start the new one only after this process has exited, otherwise the
	// single-instance lock makes it quit immediately.
	if err := relaunchLater(self); err != nil {
		return "update|" + err.Error()
	}
	go func() { time.Sleep(500 * time.Millisecond); os.Exit(0) }()
	return ""
}

// cleanupOld removes the previous version left behind by an update.
func cleanupOld() {
	if self, err := selfPath(); err == nil {
		os.Remove(self + ".old")
	}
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
