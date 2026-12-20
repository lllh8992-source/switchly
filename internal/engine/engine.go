package engine

import (
	"crypto/rand"
	"encoding/hex"
	"encoding/json"
	"errors"
	"os"
	"path/filepath"
	"sort"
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
}

type meta struct {
	Name  string `json:"name"`
	Note  string `json:"note,omitempty"`
	Saved string `json:"saved"`
}

// Engine saves and restores login state for every platform in the catalogue.
type Engine struct {
	mu    sync.Mutex // one switch at a time, never two
	cat   map[string]Platform
	store string

	smu          sync.RWMutex    // guards the platform on/off choices below
	settingsPath string          // empty in tests: nothing is written
	enabled      map[string]bool // the user's choices; missing = catalogue default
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
		out = append(out, Account{ID: d.Name(), Name: m.Name, Note: m.Note, Saved: m.Saved, Current: d.Name() == cur})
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
	name = strings.TrimSpace(name)
	if name == "" || SanitizeName(name) == "" {
		return coded("name", "", "")
	}
	if len(p.LoginFiles) == 0 {
		return coded("nofiles", p.Name, "")
	}
	if p.ExitBeforeSave {
		if err := closePlatform(p); err != nil {
			return err
		}
	}
	id := newID()
	dst := filepath.Join(e.dir(platform), id)
	if err := os.MkdirAll(dst, 0o700); err != nil {
		return err
	}
	files := filepath.Join(dst, "files")
	found := 0
	for src, rel := range p.LoginFiles {
		if strings.Contains(src, "REG:") {
			continue // registry values are not handled yet
		}
		n, err := copyAny(Expand(src), files, rel, true)
		if err != nil {
			os.RemoveAll(dst)
			return err
		}
		found += n
	}
	// Some platforms list optional files, so a save only fails when literally
	// nothing was found.
	if found == 0 {
		os.RemoveAll(dst)
		return coded("nologin", p.Name, "")
	}
	m, _ := json.MarshalIndent(meta{Name: name, Saved: time.Now().Format(time.RFC3339)}, "", " ")
	if err := os.WriteFile(filepath.Join(dst, "meta.json"), m, 0o600); err != nil {
		os.RemoveAll(dst)
		return err
	}
	e.writeCurrent(platform, id)
	if p.ExitBeforeSave {
		_ = launch(p) // we closed it to copy the files: open it again
	}
	return nil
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
	if err := closePlatform(p); err != nil {
		return err
	}

	// 1. refresh the stored copy of the account we are leaving, so tokens that
	//    renewed while it was open are not lost
	if cur := e.readCurrent(platform); cur != "" && cur != id && validID(cur) {
		leave := filepath.Join(e.dir(platform), cur, "files")
		if _, err := os.Stat(leave); err == nil {
			for s, rel := range p.LoginFiles {
				if strings.Contains(s, "REG:") {
					continue
				}
				_, _ = copyAny(Expand(s), leave, rel, true)
			}
		}
	}
	// 2. clear live login so two accounts never mix
	for s := range p.LoginFiles {
		if strings.Contains(s, "REG:") {
			continue
		}
		removeMatches(Expand(s))
	}
	// 3. restore the chosen account
	for live, rel := range p.LoginFiles {
		if strings.Contains(live, "REG:") {
			continue
		}
		if err := restoreOne(src, rel, Expand(live)); err != nil {
			return err
		}
	}
	e.writeCurrent(platform, id)
	return launch(p)
}

func restoreOne(storeFiles, rel, live string) error {
	rel = strings.ReplaceAll(rel, `\`, "/")
	from, ok := safeJoin(storeFiles, filepath.FromSlash(strings.TrimSuffix(rel, "/")))
	if !ok {
		return errors.New("blocked unsafe path")
	}
	live = filepath.FromSlash(strings.ReplaceAll(live, `\`, "/"))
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
