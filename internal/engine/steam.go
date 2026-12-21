package engine

import (
	"encoding/json"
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

func (p Platform) steamVDF() string {
	return filepath.Join(p.folder(), "config", "loginusers.vdf")
}

// steamCurrent finds the account Steam is signed in with right now.
func steamCurrent(p Platform) (steamUser, bool) {
	b, err := os.ReadFile(p.steamVDF())
	if err != nil {
		return steamUser{}, false
	}
	for _, u := range parseLoginUsers(string(b)) {
		if u.Recent && u.Account != "" && steamSafe.MatchString(u.Account) {
			return u, true
		}
	}
	return steamUser{}, false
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
