package engine

import (
	"encoding/json"
	"fmt"
	"os"
	"path/filepath"
	"regexp"
	"sort"
	"strings"
	"time"
)

// Steam keeps every remembered account inside config\loginusers.vdf and decides
// who signs in automatically with the registry value AutoLoginUser. So Switchly
// does not copy files for Steam: it remembers which account is which and flips
// those two switches. No password or token is ever stored by Switchly.

const steamPlatform = "Steam"

type steamUser struct {
	ID, Account string
	Recent      bool
	Persona     string
	Remembered  bool
}

type steamRecord struct {
	SteamID string `json:"steamid"`
	Account string `json:"account"`
}

var (
	vdfIDRe   = regexp.MustCompile(`^\s*"(\d{17})"\s*$`)
	vdfKVRe   = regexp.MustCompile(`^(\s*)"([^"]+)"(\s+)"([^"]*)"\s*$`)
	steamSafe = regexp.MustCompile(`^[A-Za-z0-9_.\-]{1,64}$`)
)

// parseLoginUsers reads the accounts out of loginusers.vdf text.
func parseLoginUsers(text string) []steamUser {
	var out []steamUser
	cur := -1
	for _, line := range strings.Split(text, "\n") {
		line = strings.TrimRight(line, "\r")
		if m := vdfIDRe.FindStringSubmatch(line); m != nil {
			out = append(out, steamUser{ID: m[1]})
			cur = len(out) - 1
			continue
		}
		if cur < 0 {
			continue
		}
		if m := vdfKVRe.FindStringSubmatch(line); m != nil {
			switch strings.ToLower(m[2]) {
			case "accountname":
				out[cur].Account = m[4]
			case "mostrecent":
				out[cur].Recent = m[4] == "1"
			case "personaname":
				out[cur].Persona = m[4]
			case "rememberpassword":
				out[cur].Remembered = m[4] == "1"
			}
		}
	}
	return out
}

// setMostRecent marks one account (or none, when id is "") as the one Steam
// signs in with. For the chosen account it also keeps "remember" switched on.
func setMostRecent(text, id string) string {
	lines := strings.Split(text, "\n")
	cur := ""
	for i, line := range lines {
		raw := strings.TrimRight(line, "\r")
		cr := line[len(raw):]
		if m := vdfIDRe.FindStringSubmatch(raw); m != nil {
			cur = m[1]
			continue
		}
		m := vdfKVRe.FindStringSubmatch(raw)
		if m == nil || cur == "" {
			continue
		}
		on := id != "" && cur == id
		switch strings.ToLower(m[2]) {
		case "mostrecent":
			lines[i] = m[1] + `"` + m[2] + `"` + m[3] + `"` + b2s(on) + `"` + cr
		case "rememberpassword", "allowautologin":
			if on {
				lines[i] = m[1] + `"` + m[2] + `"` + m[3] + `"1"` + cr
			}
		}
	}
	return strings.Join(lines, "\n")
}

func b2s(b bool) string {
	if b {
		return "1"
	}
	return "0"
}

func (p Platform) isSteam() bool { return p.Name == steamPlatform }

// steamVDFCandidates lists every place loginusers.vdf may live.
func (p Platform) steamVDFCandidates() []string {
	var out []string
	add := func(dir string) {
		if dir != "" && !strings.Contains(dir, "%") {
			out = append(out, filepath.Join(dir, "config", "loginusers.vdf"))
		}
	}
	add(steamInstallPath())
	add(p.folder())
	add(Expand(`%ProgramFiles(x86)%\Steam`))
	add(Expand(`%ProgramFiles%\Steam`))
	add(Expand(`%LocalAppData%\Steam`))
	return out
}

// steamVDFs lists every loginusers.vdf that exists, newest first.
func (p Platform) steamVDFs() []string {
	type f struct {
		path string
		mod  time.Time
	}
	var found []f
	seen := map[string]bool{}
	for _, x := range p.steamVDFCandidates() {
		k := strings.ToLower(filepath.Clean(x))
		if seen[k] {
			continue
		}
		seen[k] = true
		if st, err := os.Stat(x); err == nil {
			found = append(found, f{x, st.ModTime()})
		}
	}
	sort.SliceStable(found, func(i, j int) bool { return found[i].mod.After(found[j].mod) })
	out := make([]string, len(found))
	for i, x := range found {
		out[i] = x.path
	}
	return out
}

// steamVDF returns the loginusers.vdf Steam wrote last (or the first guess).
func (p Platform) steamVDF() string {
	if v := p.steamVDFs(); len(v) > 0 {
		return v[0]
	}
	if c := p.steamVDFCandidates(); len(c) > 0 {
		return c[0]
	}
	return ""
}

// steamUsers reads the accounts from every loginusers.vdf found, like TcNo does:
// each account Steam remembers (the "Who's playing?" list). Returns a note on
// what was read, for error messages.
func steamUsers(p Platform) ([]steamUser, string) {
	var out []steamUser
	seen := map[string]bool{}
	var notes []string
	for _, path := range p.steamVDFs() {
		b, err := os.ReadFile(path)
		if err != nil {
			continue
		}
		n := 0
		for _, u := range parseLoginUsers(string(b)) {
			if u.Account == "" || !steamSafe.MatchString(u.Account) || seen[u.ID] {
				continue
			}
			seen[u.ID] = true
			out = append(out, u)
			n++
		}
		notes = append(notes, fmt.Sprintf("%s (%d)", path, n))
	}
	if len(notes) == 0 {
		return nil, "no loginusers.vdf found, looked in: " + strings.Join(p.steamVDFCandidates(), "; ")
	}
	return out, strings.Join(notes, "; ")
}

// steamHint is what the registry says about the signed-in account. It must be
// read while Steam is still running (it is cleared when Steam closes).
type steamHint struct{ ID, Auto string }

func readSteamHint() steamHint {
	return steamHint{ID: steamActiveUser(), Auto: steamAutoLoginUser()}
}

// steamCurrent finds the account Steam is signed in with. The second result is
// a short note on why it could not, for the error message.
func steamCurrent(p Platform, h steamHint, saved map[string]bool) (steamUser, string) {
	valid, note := steamUsers(p)
	if len(valid) == 0 {
		return steamUser{}, note
	}
	for _, u := range valid { // 1. the account Steam itself reports as active
		if h.ID != "" && u.ID == h.ID {
			return u, ""
		}
	}
	for _, u := range valid { // 2. the auto-login account
		if h.Auto != "" && strings.EqualFold(u.Account, h.Auto) {
			return u, ""
		}
	}
	for _, u := range valid { // 3. Steam's own "most recent" flag
		if u.Recent {
			return u, ""
		}
	}
	// 4. the only account in the file that Switchly has not saved yet is the new one
	var fresh []steamUser
	for _, u := range valid {
		if !saved[u.ID] {
			fresh = append(fresh, u)
		}
	}
	if len(fresh) == 1 {
		return fresh[0], ""
	}
	names := make([]string, 0, len(valid))
	for _, u := range valid {
		names = append(names, u.Account)
	}
	return steamUser{}, fmt.Sprintf("active=%q auto-login=%q accounts: %s; files: %s",
		h.ID, h.Auto, strings.Join(names, ", "), note)
}

func writeSteamRecord(dir string, r steamRecord) error {
	if err := os.MkdirAll(dir, 0o700); err != nil {
		return err
	}
	b, _ := json.Marshal(r)
	return os.WriteFile(filepath.Join(dir, "steam.json"), b, 0o600)
}

func readSteamRecord(dir string) (steamRecord, bool) {
	var r steamRecord
	b, err := os.ReadFile(filepath.Join(dir, "steam.json"))
	if err != nil || json.Unmarshal(b, &r) != nil {
		return r, false
	}
	return r, steamSafe.MatchString(r.Account) && len(r.SteamID) == 17
}

// steamApply makes Steam sign in as the given account ("" = show the login screen).
func steamApply(p Platform, id, account string) error {
	path := p.steamVDF()
	b, err := os.ReadFile(path)
	if err != nil {
		if id == "" {
			return nil
		}
		return coded("nologin", p.Name, "")
	}
	tmp := path + ".switchly"
	if err := os.WriteFile(tmp, []byte(setMostRecent(string(b), id)), 0o600); err != nil {
		return err
	}
	if err := os.Rename(tmp, path); err != nil {
		os.Remove(tmp)
		return err
	}
	return setSteamAutoLogin(account)
}

// steamLog appends a line to %AppData%\Switchly\steam-debug.log. It only holds
// account names and ids (never passwords) and helps to diagnose a failed save.
func steamLog(format string, args ...any) {
	base := os.Getenv("APPDATA")
	if base == "" {
		return
	}
	dir := filepath.Join(base, "Switchly")
	_ = os.MkdirAll(dir, 0o700)
	f, err := os.OpenFile(filepath.Join(dir, "steam-debug.log"), os.O_CREATE|os.O_APPEND|os.O_WRONLY, 0o600)
	if err != nil {
		return
	}
	defer f.Close()
	fmt.Fprintf(f, time.Now().Format("2006-01-02 15:04:05 ")+format+"\n", args...)
}

func (e *Engine) steamIgnorePath(platform string) string {
	return filepath.Join(e.dir(platform), "ignored.json")
}

func (e *Engine) steamIgnored(platform string) map[string]bool {
	out := map[string]bool{}
	// One-time reset: earlier versions kept accounts removed while testing in
	// this list forever, which hid accounts Steam still remembers.
	marker := filepath.Join(e.dir(platform), "ignored.v2")
	if _, err := os.Stat(marker); err != nil {
		_ = os.Remove(e.steamIgnorePath(platform))
		_ = os.MkdirAll(e.dir(platform), 0o700)
		_ = os.WriteFile(marker, []byte("1"), 0o600)
	}
	var ids []string
	if b, err := os.ReadFile(e.steamIgnorePath(platform)); err == nil && json.Unmarshal(b, &ids) == nil {
		for _, id := range ids {
			out[id] = true
		}
	}
	return out
}

func (e *Engine) steamSetIgnored(platform string, set map[string]bool) {
	ids := make([]string, 0, len(set))
	for id := range set {
		ids = append(ids, id)
	}
	sort.Strings(ids)
	b, _ := json.Marshal(ids)
	_ = os.MkdirAll(e.dir(platform), 0o700)
	_ = os.WriteFile(e.steamIgnorePath(platform), b, 0o600)
}

// importSteam stores one Steam account (just a name and an id, no secrets).
func (e *Engine) importSteam(platform string, u steamUser, name string) error {
	if err := e.full(); err != nil {
		return err
	}
	id := newID()
	dst := filepath.Join(e.dir(platform), id)
	if err := writeSteamRecord(filepath.Join(dst, "files"), steamRecord{SteamID: u.ID, Account: u.Account}); err != nil {
		os.RemoveAll(dst)
		return err
	}
	m, _ := json.MarshalIndent(meta{Name: name, Saved: time.Now().Format(time.RFC3339)}, "", " ")
	if err := os.WriteFile(filepath.Join(dst, "meta.json"), m, 0o600); err != nil {
		os.RemoveAll(dst)
		return err
	}
	return nil
}

// SyncSteam adds every account in Steam's own "Who's playing?" list that
// Switchly does not know yet, the way TcNo finds them. It returns the accounts
// it added. Accounts the user removed in Switchly are not added again.
func (e *Engine) SyncSteam(platform string, nameForNew string) ([]steamUser, error) {
	e.mu.Lock()
	defer e.mu.Unlock()
	return e.syncSteamLocked(platform, nameForNew)
}

func (e *Engine) syncSteamLocked(platform, nameForNew string) ([]steamUser, error) {
	p, err := e.platform(platform)
	if err != nil || !p.isSteam() {
		return nil, err
	}
	users, note := steamUsers(p)
	saved := e.savedSteamIDs(platform)
	ignored := e.steamIgnored(platform)
	if len(users) == 0 || len(users) != len(saved) {
		steamLog("sync: read %d account(s) from %s; saved=%d ignored=%d", len(users), note, len(saved), len(ignored))
	}
	var fresh []steamUser
	for _, u := range users {
		if !saved[u.ID] && !ignored[u.ID] {
			fresh = append(fresh, u)
		}
	}
	var added []steamUser
	for _, u := range fresh {
		name := u.Persona
		if name == "" {
			name = u.Account
		}
		if len(fresh) == 1 && strings.TrimSpace(nameForNew) != "" {
			name = strings.TrimSpace(nameForNew)
		}
		if err := e.importSteam(platform, u, SanitizeName(name)); err != nil {
			if strings.HasPrefix(err.Error(), "limit|") {
				steamLog("sync: stopped, free account limit reached")
				return added, nil
			}
			return added, err
		}
		added = append(added, u)
	}
	return added, nil
}

// saveSteamLocked is the "Save account" button for Steam. Unlike the automatic
// list sync it ignores the "removed" list: when the user presses Save, they
// want the account they just signed in with, even if they deleted an account
// with the same login earlier.
func (e *Engine) saveSteamLocked(p Platform, platform, name string, hint steamHint) error {
	users, _ := steamUsers(p)
	saved := e.savedSteamIDs(platform)
	name = SanitizeName(strings.TrimSpace(name))
	cur, why := steamCurrent(p, hint, saved)
	steamLog("save: current=%q (%s) saved=%d users=%d", cur.Account, why, len(saved), len(users))
	var target []steamUser
	switch {
	case cur.ID != "":
		if saved[cur.ID] {
			return coded("exists", p.Name, e.steamDuplicate(platform, cur.ID))
		}
		target = []steamUser{cur}
	default:
		for _, u := range users {
			if !saved[u.ID] {
				target = append(target, u)
			}
		}
	}
	if len(target) == 0 {
		return coded("nosteam", p.Name, why)
	}
	ig := e.steamIgnored(platform)
	for _, u := range target {
		n := name
		if n == "" || len(target) > 1 {
			n = u.Persona
			if n == "" {
				n = u.Account
			}
			n = SanitizeName(n)
		}
		if err := e.importSteam(platform, u, n); err != nil {
			return err
		}
		delete(ig, u.ID)
	}
	e.steamSetIgnored(platform, ig)
	// pick up the other remembered accounts too (respecting the removed list)
	_, _ = e.syncSteamLocked(platform, "")
	return nil
}
