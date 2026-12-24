package engine

import (
	"encoding/json"
	"errors"
	"os"
	"path/filepath"
)

type settingsFile struct {
	Enabled map[string]bool `json:"enabled"`
}

// isEnabled says whether a platform is shown. Until the user changes it, the
// catalogue decides: platforms marked DisabledByDefault start hidden.
func (e *Engine) isEnabled(name string) bool {
	e.smu.RLock()
	defer e.smu.RUnlock()
	if v, ok := e.enabled[name]; ok {
		return v
	}
	return e.defaultOn(name)
}

// defaultOn is what a platform shows as before the user chooses: platforms the
// catalogue hides stay hidden, and when some are found installed on this PC
// only those (plus ones whose install path cannot be checked) are shown. With
// nothing detected, the catalogue's own defaults apply so the screen is never empty.
func (e *Engine) defaultOn(name string) bool {
	p := e.cat[name]
	if p.DisabledByDefault {
		return false
	}
	for _, q := range e.cat {
		if !q.DisabledByDefault && len(q.ExeLocationDefault) > 0 && e.installed(q) {
			return e.installed(p) || len(p.ExeLocationDefault) == 0
		}
	}
	return true
}

// SetEnabled shows or hides a platform and remembers the choice.
func (e *Engine) SetEnabled(name string, on bool) error {
	if _, err := e.platform(name); err != nil {
		return err
	}
	e.smu.Lock()
	defer e.smu.Unlock()
	if e.enabled == nil {
		e.enabled = map[string]bool{}
	}
	prev, had := e.enabled[name]
	e.enabled[name] = on
	if err := e.saveSettingsLocked(); err != nil {
		if had {
			e.enabled[name] = prev
		} else {
			delete(e.enabled, name)
		}
		return err
	}
	return nil
}

func (e *Engine) loadSettings() {
	if e.settingsPath == "" {
		return
	}
	b, err := os.ReadFile(e.settingsPath)
	if err != nil {
		return // first run: nothing saved yet
	}
	var sf settingsFile
	if json.Unmarshal(b, &sf) != nil {
		return // a damaged file must never stop the app starting
	}
	e.smu.Lock()
	e.enabled = map[string]bool{}
	for k, v := range sf.Enabled {
		if _, ok := e.cat[k]; ok { // ignore names we no longer know
			e.enabled[k] = v
		}
	}
	e.smu.Unlock()
}

// saveSettingsLocked writes via a temp file so a crash never leaves half a file.
func (e *Engine) saveSettingsLocked() error {
	if e.settingsPath == "" {
		return nil
	}
	if err := os.MkdirAll(filepath.Dir(e.settingsPath), 0o700); err != nil {
		return err
	}
	b, err := json.MarshalIndent(settingsFile{Enabled: e.enabled}, "", " ")
	if err != nil {
		return err
	}
	tmp := e.settingsPath + ".tmp"
	if err := os.WriteFile(tmp, b, 0o600); err != nil {
		return err
	}
	_ = os.Remove(e.settingsPath) // Windows rename will not overwrite
	if err := os.Rename(tmp, e.settingsPath); err != nil {
		return errors.New("could not save settings: " + err.Error())
	}
	return nil
}
