package engine

import (
	"crypto/rand"
	"encoding/hex"
	"encoding/json"
	"errors"
	"os"
	"path/filepath"
	"sort"
	"strconv"
	"strings"
	"sync"
	"time"
)

// Account is one saved login of a platform.
type Account struct {
	ID      string `json:"id"`
	Name    string `json:"name"`
	Note    string `json:"note,omitempty"`
	Current bool   `json:"current"`
	Saved   string `json:"saved,omitempty"`
	// LastUsed is when this account was last made active (unix seconds, 0 = never).
	LastUsed int64 `json:"lastUsed,omitempty"`
}

type meta struct {
	Name     string `json:"name"`
	Note     string `json:"note,omitempty"`
	Saved    string `json:"saved"`
	LastUsed int64  `json:"lastUsed,omitempty"`
}

// Engine saves and restores login state for every platform in the catalogue.
type Engine struct {
	mu    sync.Mutex // one switch at a time, never two
	cat   map[string]Platform
	store string

	smu          sync.RWMutex    // guards the platform on/off choices below
	settingsPath string          // empty in tests: nothing is written
	enabled      map[string]bool // the user's choices; missing = catalogue default

	// Limit returns how many accounts may be saved in total (0 = unlimited).
	Limit func() int
}

// Total counts every saved account on every platform.
func (e *Engine) Total() int {
	n := 0
	for name := range e.cat {
		if l, err := e.List(name); err == nil {
			n += len(l)
		}
	}
	return n
}

// full reports the "limit" error once the free account allowance is used up.
func (e *Engine) full() error {
	if e.Limit == nil {
		return nil
	}
	if lim := e.Limit(); lim > 0 && e.Total() >= lim {
		return coded("limit", strconv.Itoa(lim), "")
	}
	return nil
}

// New creates an engine whose data lives under %AppData%\Switchly.
func New() (*Engine, error) {
	cat, err := LoadCatalog()
	if err != nil {
		return nil, err
	}
	base := os.Getenv("APPDATA")
	if base == "" {
		d, e := os.UserConfigDir()
		if e != nil {
			return nil, e
		}
		base = d
	}
	store := filepath.Join(base, "Switchly", "accounts")
	if err := os.MkdirAll(store, 0o700); err != nil {
		return nil, err
	}
	e := &Engine{cat: cat, store: store, settingsPath: filepath.Join(base, "Switchly", "settings.json")}
	e.loadSettings()
	return e, nil
}

// PlatformInfo is what the UI needs to draw the side rail.
type PlatformInfo struct {
	Name      string `json:"name"`
	Installed bool   `json:"installed"`
	Enabled   bool   `json:"enabled"`
}

func (e *Engine) Platforms() []PlatformInfo {
	out := []PlatformInfo{}
	for _, n := range SortedNames(e.cat) {
		out = append(out, PlatformInfo{Name: n, Installed: e.installed(e.cat[n]), Enabled: e.isEnabled(n)})
	}
	return out
}

func (e *Engine) installed(p Platform) bool {
	x := p.ExePath()
	if x == "" {
		return false
	}
	_, err := os.Stat(x)
	return err == nil
}

func (e *Engine) platform(name string) (Platform, error) {
	p, ok := e.cat[name]
	if !ok {
		return Platform{}, coded("unknown", name, "")
	}
	return p, nil
}

func (e *Engine) dir(platform string) string {
	return filepath.Join(e.store, SanitizeName(platform))
}

func newID() string {
	b := make([]byte, 6)
	_, _ = rand.Read(b)
	return hex.EncodeToString(b)
}

// List returns every saved account for a platform.
func (e *Engine) List(platform string) ([]Account, error) {
	if _, err := e.platform(platform); err != nil {
		return nil, err
	}
	cur := e.readCurrent(platform)
	ents, err := os.ReadDir(e.dir(platform))
	if err != nil {
		if errors.Is(err, os.ErrNotExist) {
			return []Account{}, nil
		}
		return nil, err
	}
	out := []Account{}
	for _, d := range ents {
		if !d.IsDir() {
			continue
		}
		var m meta
		b, err := os.ReadFile(filepath.Join(e.dir(platform), d.Name(), "meta.json"))
		if err != nil || json.Unmarshal(b, &m) != nil {
			continue
		}
		out = append(out, Account{ID: d.Name(), Name: m.Name, Note: m.Note, Saved: m.Saved, LastUsed: m.LastUsed, Current: d.Name() == cur})
	}
	sort.Slice(out, func(i, j int) bool { return strings.ToLower(out[i].Name) < strings.ToLower(out[j].Name) })
	return out, nil
}

// SaveCurrent stores whatever login is active right now under a new name.
func (e *Engine) SaveCurrent(platform, name string) error {
	e.mu.Lock()
	defer e.mu.Unlock()
	p, err := e.platform(platform)
	if err != nil {
		return err
	}
	var hint steamHint
	closed := false
	if p.isSteam() {
		// Let Steam quit cleanly so its list of accounts is complete, then add
		// every account in it that Switchly does not have yet.
		hint = readSteamHint()
		steamLog("save: hint active=%q auto=%q", hint.ID, hint.Auto)
		if err := steamShutdown(p, false); err != nil {
			steamLog("save: Steam did not close cleanly: %v", err)
			return err
		}
		err := e.saveSteamLocked(p, platform, name, hint)
		_ = launch(p)
		if err != nil {
			return err
		}
		return nil
	} else if p.ExitBeforeSave {
		if err := closePlatform(p); err != nil {
			return err
		}
		closed = true
	}
	_, serr := e.saveLocked(p, platform, name)
	if closed {
		_ = launch(p) // we closed it to copy the files: open it again
	}
	return serr
}

// BeginAdd prepares adding a new account: it closes the platform, signs it out
// by clearing its local login files (never by logging out, which would
// invalidate the saved sessions) and reopens it on the login screen. The user
// signs in, comes back and presses "Save account" (SaveCurrent).
func (e *Engine) BeginAdd(platform string) error {
	e.mu.Lock()
	defer e.mu.Unlock()
	if err := e.full(); err != nil {
		return err
	}
	p, err := e.platform(platform)
	if err != nil {
		return err
	}
	if err := closePlatform(p); err != nil {
		return err
	}
	if cur := e.readCurrent(platform); cur != "" && validID(cur) {
		e.refreshLocked(p, platform, cur) // keep the old account's tokens fresh
	}
	if err := e.signOutLocked(p); err != nil {
		return err
	}
	e.writeCurrent(platform, "")
	return launch(p)
}

// isShared reports whether a path lives in %ProgramData% (machine-wide).
func isShared(path string) bool {
	pd := Expand("%ProgramData%")
	if pd == "" || strings.Contains(pd, "%") {
		return false
	}
	return strings.HasPrefix(strings.ToLower(filepath.Clean(path)), strings.ToLower(filepath.Clean(pd)))
}

// refreshLocked copies the live login back into a saved account.
func (e *Engine) refreshLocked(p Platform, platform, id string) {
	if p.isSteam() {
		return // Steam keeps its own tokens
	}
	leave := filepath.Join(e.dir(platform), id, "files")
	if _, err := os.Stat(leave); err != nil {
		return
	}
	for s, rel := range p.LoginFiles {
		if strings.Contains(s, "REG:") {
			continue
		}
		_, _ = copyAny(p.X(s), leave, rel, true)
	}
}

// signOutLocked makes the platform show its login screen on next start.
func (e *Engine) signOutLocked(p Platform) error {
	if p.isSteam() {
		return steamApply(p, "", "")
	}
	for s := range p.LoginFiles {
		if strings.Contains(s, "REG:") {
			continue
		}
		removeMatches(p.X(s))
	}
	return nil
}

// saveLocked copies the live login into a new store entry. Caller holds e.mu
// and has already closed the platform when that is needed.
func (e *Engine) saveLocked(p Platform, platform, name string) (string, error) {
	if err := e.full(); err != nil {
		return "", err
	}
	name = strings.TrimSpace(name)
	if name == "" || SanitizeName(name) == "" {
		return "", coded("name", "", "")
	}
	if len(p.LoginFiles) == 0 {
		return "", coded("nofiles", p.Name, "")
	}
	id := newID()
	dst := filepath.Join(e.dir(platform), id)
	if err := os.MkdirAll(dst, 0o700); err != nil {
		return "", err
	}
	files := filepath.Join(dst, "files")
	found := 0
	for src, rel := range p.LoginFiles {
		if strings.Contains(src, "REG:") {
			continue // registry values are not handled yet
		}
		n, err := copyAny(p.X(src), files, rel, true)
		if err != nil {
			if isShared(p.X(src)) {
				continue // machine-wide folder we may not read: not part of the login
			}
			os.RemoveAll(dst)
			return "", err
		}
		found += n
	}
	// Some platforms list optional files, so a save only fails when literally
	// nothing was found.
	if found == 0 {
		os.RemoveAll(dst)
		return "", coded("nologin", p.Name, "")
	}
	m, _ := json.MarshalIndent(meta{Name: name, Saved: time.Now().Format(time.RFC3339)}, "", " ")
	if err := os.WriteFile(filepath.Join(dst, "meta.json"), m, 0o600); err != nil {
		os.RemoveAll(dst)
		return "", err
	}
	e.writeCurrent(platform, id)
	return id, nil
}

// Switch makes the chosen saved account the active one and relaunches the app.
func (e *Engine) Switch(platform, id string) error {
	e.mu.Lock()
	defer e.mu.Unlock()
	p, err := e.platform(platform)
	if err != nil {
		return err
	}
	if !validID(id) {
		return coded("badid", "", "")
	}
	src := filepath.Join(e.dir(platform), id, "files")
	if _, err := os.Stat(src); err != nil {
		return coded("notfound", "", "")
	}
	if p.isSteam() {
		if err := steamShutdown(p, true); err != nil {
			return err
		}
	} else if err := closePlatform(p); err != nil {
		return err
	}
	if p.isSteam() {
		r, ok := readSteamRecord(src)
		if !ok {
			return coded("notfound", "", "")
		}
		if err := steamApply(p, r.SteamID, r.Account); err != nil {
			return err
		}
		e.writeCurrent(platform, id)
		return launch(p)
	}

	// 1. refresh the stored copy of the account we are leaving, so tokens that
	//    renewed while it was open are not lost
	if cur := e.readCurrent(platform); cur != "" && cur != id && validID(cur) {
		e.refreshLocked(p, platform, cur)
	}
	// 2. clear live login so two accounts never mix
	if err := e.signOutLocked(p); err != nil {
		return err
	}
	// 3. restore the chosen account
	for live, rel := range p.LoginFiles {
		if strings.Contains(live, "REG:") {
			continue
		}
		if err := restoreOne(src, rel, p.X(live)); err != nil {
			if isShared(p.X(live)) {
				continue
			}
			return err
		}
	}
	e.writeCurrent(platform, id)
	return launch(p)
}

func restoreOne(storeFiles, rel, live string) error {
	rel = strings.ReplaceAll(rel, `\`, "/")
	live = filepath.FromSlash(strings.ReplaceAll(live, `\`, "/"))
	storedRel := strings.TrimSuffix(rel, "/")
	if strings.HasSuffix(rel, "/") && !strings.ContainsAny(live, "*?") {
		// "put it inside this folder" entries were stored as <rel>/<name of live item>
		storedRel = filepath.ToSlash(filepath.Join(storedRel, filepath.Base(filepath.Clean(live))))
	}
	from, ok := safeJoin(storeFiles, filepath.FromSlash(storedRel))
	if !ok {
		return coded("generic", "", "blocked unsafe path")
	}
	if strings.ContainsAny(live, "*?") {
		// wildcard entries were stored flat inside their folder
		dir := filepath.Dir(live)
		if st, err := os.Stat(from); err == nil && st.IsDir() {
			return copyTree(from, dir)
		}
		return nil
	}
	st, err := os.Stat(from)
	if err != nil {
		return nil // file simply wasn't part of this account
	}
	if st.IsDir() {
		return copyTree(from, live)
	}
	return copyFile(from, live)
}

// Delete removes only Switchly's saved copy, never the real account.
func (e *Engine) Delete(platform, id string) error {
	e.mu.Lock()
	defer e.mu.Unlock()
	if _, err := e.platform(platform); err != nil {
		return err
	}
	if !validID(id) {
		return coded("badid", "", "")
	}
	if e.readCurrent(platform) == id {
		e.writeCurrent(platform, "")
	}
	if r, ok := readSteamRecord(filepath.Join(e.dir(platform), id, "files")); ok {
		ig := e.steamIgnored(platform) // do not auto-add it again
		ig[r.SteamID] = true
		e.steamSetIgnored(platform, ig)
	}
	return os.RemoveAll(filepath.Join(e.dir(platform), id))
}

func (e *Engine) curFile(platform string) string {
	return filepath.Join(e.dir(platform), "current.txt")
}

func (e *Engine) readCurrent(platform string) string {
	b, err := os.ReadFile(e.curFile(platform))
	if err != nil {
		return ""
	}
	return strings.TrimSpace(string(b))
}

func (e *Engine) writeCurrent(platform, id string) {
	_ = os.MkdirAll(e.dir(platform), 0o700)
	_ = os.WriteFile(e.curFile(platform), []byte(id), 0o600)
	if id != "" {
		e.touch(platform, id)
	}
}

// touch records "last opened" for an account.
func (e *Engine) touch(platform, id string) {
	path := filepath.Join(e.dir(platform), id, "meta.json")
	var m meta
	if b, err := os.ReadFile(path); err != nil || json.Unmarshal(b, &m) != nil {
		return
	}
	m.LastUsed = time.Now().Unix()
	if b, err := json.MarshalIndent(m, "", " "); err == nil {
		_ = os.WriteFile(path, b, 0o600)
	}
}

// Rename changes the name an account is shown under.
func (e *Engine) Rename(platform, id, name string) error {
	e.mu.Lock()
	defer e.mu.Unlock()
	if _, err := e.platform(platform); err != nil {
		return err
	}
	if !validID(id) {
		return coded("badid", "", "")
	}
	name = SanitizeName(name)
	if name == "" {
		return coded("noname", "", "")
	}
	list, _ := e.List(platform)
	for _, a := range list {
		if a.ID != id && strings.EqualFold(a.Name, name) {
			return coded("nameused", name, "")
		}
	}
	path := filepath.Join(e.dir(platform), id, "meta.json")
	var m meta
	b, err := os.ReadFile(path)
	if err != nil || json.Unmarshal(b, &m) != nil {
		return coded("notfound", "", "")
	}
	m.Name = name
	out, _ := json.MarshalIndent(m, "", " ")
	return os.WriteFile(path, out, 0o600)
}

// validID accepts only the 12-character hex ids this engine creates, so an id
// coming from the UI can never be used to reach outside the store.
func validID(id string) bool {
	if len(id) != 12 {
		return false
	}
	for _, c := range id {
		if !(c >= '0' && c <= '9' || c >= 'a' && c <= 'f') {
			return false
		}
	}
	return true
}

// steamDuplicate returns the name of the saved account that already has this SteamID.
func (e *Engine) steamDuplicate(platform, steamID string) string {
	list, _ := e.List(platform)
	for _, a := range list {
		if r, ok := readSteamRecord(filepath.Join(e.dir(platform), a.ID, "files")); ok && r.SteamID == steamID {
			return a.Name
		}
	}
	return ""
}

func (e *Engine) savedSteamIDs(platform string) map[string]bool {
	out := map[string]bool{}
	list, _ := e.List(platform)
	for _, a := range list {
		if r, ok := readSteamRecord(filepath.Join(e.dir(platform), a.ID, "files")); ok {
			out[r.SteamID] = true
		}
	}
	return out
}
