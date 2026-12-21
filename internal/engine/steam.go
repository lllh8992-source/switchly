package engine

import (
	"encoding/json"
	"fmt"
	"os"
	"path/filepath"
	"regexp"
	"strings"
)

// Steam keeps every remembered account inside config\loginusers.vdf and decides
// who signs in automatically with the registry value AutoLoginUser. So Switchly
// does not copy files for Steam: it remembers which account is which and flips
// those two switches. No password or token is ever stored by Switchly.

const steamPlatform = "Steam"

type steamUser struct {
	ID, Account string
	Recent      bool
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

// steamVDF returns the first loginusers.vdf that exists (or the first guess).
func (p Platform) steamVDF() string {
	c := p.steamVDFCandidates()
	for _, x := range c {
		if _, err := os.Stat(x); err == nil {
			return x
		}
	}
	if len(c) > 0 {
		return c[0]
	}
	return ""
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
	path := p.steamVDF()
	b, err := os.ReadFile(path)
	if err != nil {
		return steamUser{}, "no loginusers.vdf at " + path
	}
	var valid []steamUser
	for _, u := range parseLoginUsers(string(b)) {
		if u.Account != "" && steamSafe.MatchString(u.Account) {
			valid = append(valid, u)
		}
	}
	if len(valid) == 0 {
		return steamUser{}, "no accounts in " + path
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
	// 4. Steam itself says who is signed in, but has not written them to the
	//    file yet: the registry holds both the SteamID and the account name
	if h.ID != "" && steamSafe.MatchString(h.Auto) && !saved[h.ID] {
		return steamUser{ID: h.ID, Account: h.Auto}, ""
	}
	// 5. the only account in the file that Switchly has not saved yet is the new one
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
	return steamUser{}, fmt.Sprintf("Steam did not say who is signed in; active=%q auto-login=%q accounts in file: %s",
		h.ID, h.Auto, strings.Join(names, ", "))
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
	if err := os.WriteFile(tmp, []byte(setMostRecent(ensureUserIf(string(b), id, account), id)), 0o600); err != nil {
		return err
	}
	if err := os.Rename(tmp, path); err != nil {
		os.Remove(tmp)
		return err
	}
	return setSteamAutoLogin(account)
}

// ensureUser adds a minimal entry for the account when Steam's file does not
// list it yet, so Steam shows it and can sign in with the stored token.
func ensureUser(text, id, account string) string {
	for _, u := range parseLoginUsers(text) {
		if u.ID == id {
			return text
		}
	}
	i := strings.LastIndex(text, "}")
	if i < 0 {
		return text
	}
	nl := "\n"
	if strings.Contains(text, "\r\n") {
		nl = "\r\n"
	}
	block := "\t\"" + id + "\"" + nl + "\t{" + nl +
		"\t\t\"AccountName\"\t\t\"" + account + "\"" + nl +
		"\t\t\"PersonaName\"\t\t\"" + account + "\"" + nl +
		"\t\t\"RememberPassword\"\t\t\"1\"" + nl +
		"\t\t\"WantsOfflineMode\"\t\t\"0\"" + nl +
		"\t\t\"SkipOfflineModeWarning\"\t\t\"0\"" + nl +
		"\t\t\"AllowAutoLogin\"\t\t\"1\"" + nl +
		"\t\t\"MostRecent\"\t\t\"0\"" + nl +
		"\t}" + nl
	return text[:i] + block + text[i:]
}

func ensureUserIf(text, id, account string) string {
	if id == "" || account == "" {
		return text
	}
	return ensureUser(text, id, account)
}
