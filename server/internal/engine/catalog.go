package engine

import (
	"embed"
	"encoding/json"
	"fmt"
	"os"
	"path/filepath"
	"sort"
	"strings"
	"time"
)

//go:embed platforms.json
var catalogFS embed.FS

// Platform mirrors the fields of the catalogue that the engine understands.
type Platform struct {
	Name               string
	Identifiers        []string          `json:"Identifiers"`
	ExeLocationDefault StringList        `json:"ExeLocationDefault"`
	ExeExtraArgs       string            `json:"ExeExtraArgs"`
	ExesToEnd          []string          `json:"ExesToEnd"`
	PathListToClear    []string          `json:"PathListToClear"`
	LoginFiles         map[string]string `json:"LoginFiles"`
	AllFilesRequired   bool              `json:"AllFilesRequired"`
	ExitBeforeInteract bool              `json:"ExitBeforeInteract"`
	ExitBeforeSave     bool              `json:"ExitBeforeSave"`
	UniqueIDFile       string            `json:"UniqueIdFile"`
	UniqueIDMethod     string            `json:"UniqueIdMethod"`
	DisabledByDefault  bool              `json:"DisabledByDefault"`
}

// StringList accepts either "text" or ["text", "text"] from the catalogue.
type StringList []string

func (l *StringList) UnmarshalJSON(b []byte) error {
	var one string
	if err := json.Unmarshal(b, &one); err == nil {
		*l = StringList{one}
		return nil
	}
	var many []string
	if err := json.Unmarshal(b, &many); err != nil {
		return fmt.Errorf("expected text or list of text: %w", err)
	}
	*l = many
	return nil
}

// ExePath returns the first install location that exists, or the first one
// listed when none exists yet. Empty when the catalogue gives none.
func (p Platform) ExePath() string {
	if p.isSteam() {
		if s := steamInstallPath(); s != "" {
			x := filepath.Join(s, "steam.exe")
			if _, err := os.Stat(x); err == nil {
				return x
			}
		}
	}
	if p.Name == "Roblox" {
		// the player lives in a version-named folder: Versions\version-xxxx\
		ms, _ := filepath.Glob(Expand(`%LocalAppData%\Roblox\Versions\*\RobloxPlayerBeta.exe`))
		best, bt := "", time.Time{}
		for _, m := range ms {
			if st, err := os.Stat(m); err == nil && st.ModTime().After(bt) {
				best, bt = m, st.ModTime()
			}
		}
		if best != "" {
			return best
		}
	}
	first := ""
	for _, c := range p.ExeLocationDefault {
		x := Expand(c)
		if first == "" {
			first = x
		}
		if _, err := os.Stat(x); err == nil {
			return x
		}
	}
	if p.Name == "Riot Games" {
		if r := riotClientPath(); r != "" {
			return r
		}
	}
	return first
}

// riotClientPath reads the install list that Riot's own installer maintains,
// which works wherever the client was installed.
func riotClientPath() string {
	b, err := os.ReadFile(Expand(`%ProgramData%\Riot Games\RiotClientInstalls.json`))
	if err != nil {
		return ""
	}
	var v map[string]any
	if json.Unmarshal(b, &v) != nil {
		return ""
	}
	for _, k := range []string{"rc_default", "rc_live", "rc_beta"} {
		if s, ok := v[k].(string); ok && s != "" {
			if _, err := os.Stat(s); err == nil {
				return s
			}
		}
	}
	return ""
}

type catalogFile struct {
	Platforms map[string]Platform `json:"Platforms"`
}

// LoadCatalog reads the embedded platform list.
func LoadCatalog() (map[string]Platform, error) {
	b, err := catalogFS.ReadFile("platforms.json")
	if err != nil {
		return nil, err
	}
	var cf catalogFile
	if err := json.Unmarshal(b, &cf); err != nil {
		return nil, fmt.Errorf("platforms.json: %w", err)
	}
	for name, p := range cf.Platforms {
		p.Name = name
		cf.Platforms[name] = p
	}
	return cf.Platforms, nil
}

// SortedNames returns platform names in a stable order.
func SortedNames(m map[string]Platform) []string {
	out := make([]string, 0, len(m))
	for k := range m {
		out = append(out, k)
	}
	sort.Strings(out)
	return out
}

// folder is the install folder of the platform (used for %Platform_Folder%).
func (p Platform) folder() string {
	if p.isSteam() {
		if s := steamInstallPath(); s != "" {
			return s
		}
	}
	if x := p.ExePath(); x != "" {
		return filepath.Dir(x)
	}
	return ""
}

// X expands a catalogue path, including the platform's own install folder.
func (p Platform) X(s string) string {
	if strings.Contains(s, "%Platform_Folder%") {
		s = strings.ReplaceAll(s, "%Platform_Folder%", p.folder())
	}
	return Expand(s)
}
