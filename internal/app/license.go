package app

import (
	"crypto/ed25519"
	"encoding/json"
	"os"
	"path/filepath"
	"sync"
	"time"

	"switchly/internal/license"
)

// LicenseInfo is what the UI needs to know about the current plan.
type LicenseInfo struct {
	Tier    string `json:"tier"` // free | pro | admin
	Machine string `json:"machine"`
	Limit   int    `json:"limit"` // 0 = unlimited
	Used    int    `json:"used"`
}

type licFile struct {
	Key   string `json:"key,omitempty"`   // customer key (bound to this PC)
	Admin string `json:"admin,omitempty"` // owner's admin key
}

// Issued is one key the owner has made (kept only on the owner's PC).
type Issued struct {
	Machine string `json:"machine"`
	Key     string `json:"key"`
	Date    string `json:"date"`
}

// KeyResult is returned by AdminGenerate.
type KeyResult struct {
	Key   string `json:"key"`
	Error string `json:"error"`
}

type licState struct {
	mu    sync.RWMutex
	tier  string
	admin ed25519.PrivateKey
}

func dataDir() string {
	base := os.Getenv("APPDATA")
	if base == "" {
		d, err := os.UserConfigDir()
		if err != nil {
			d = os.TempDir()
		}
		base = d
	}
	return filepath.Join(base, "Switchly")
}

func licPath() string    { return filepath.Join(dataDir(), "license.json") }
func issuedPath() string { return filepath.Join(dataDir(), "issued.json") }

func (s *Service) loadLicense() {
	s.lic.mu.Lock()
	defer s.lic.mu.Unlock()
	s.lic.tier, s.lic.admin = "free", nil
	b, err := os.ReadFile(licPath())
	if err != nil {
		return
	}
	var f licFile
	if json.Unmarshal(b, &f) != nil {
		return
	}
	// Everything is re-checked on every start, so editing the file grants nothing.
	if priv := license.AdminPrivate(f.Admin); priv != nil {
		s.lic.tier, s.lic.admin = "admin", priv
		return
	}
	if f.Key != "" && license.Verify(f.Key) == nil {
		s.lic.tier = "pro"
	}
}

func (s *Service) tier() string {
	s.lic.mu.RLock()
	defer s.lic.mu.RUnlock()
	return s.lic.tier
}

func (s *Service) accountLimit() int {
	if s.tier() == "free" {
		return license.FreeLimit
	}
	return 0
}

func (s *Service) LicenseStatus() LicenseInfo {
	return LicenseInfo{Tier: s.tier(), Machine: license.MachineCode(), Limit: s.accountLimit(), Used: s.eng.Total()}
}

func saveLic(f licFile) error {
	if err := os.MkdirAll(dataDir(), 0o700); err != nil {
		return err
	}
	b, _ := json.Marshal(f)
	return os.WriteFile(licPath(), b, 0o600)
}

// Activate accepts either a customer key or the owner's admin key.
// It returns "" on success or an error code the UI translates.
func (s *Service) Activate(key string) string {
	if priv := license.AdminPrivate(key); priv != nil {
		if err := saveLic(licFile{Admin: key}); err != nil {
			return "generic||" + err.Error()
		}
		s.loadLicense()
		return ""
	}
	switch err := license.Verify(key); err {
	case nil:
		if err := saveLic(licFile{Key: key}); err != nil {
			return "generic||" + err.Error()
		}
		s.loadLicense()
		return ""
	case license.ErrWrongPC:
		return "wrongpc||"
	default:
		return "badkey||"
	}
}

// Deactivate goes back to the free plan on this PC.
func (s *Service) Deactivate() string {
	_ = os.Remove(licPath())
	s.loadLicense()
	return ""
}

// AdminGenerate makes a key for a buyer's machine code. Admin only.
func (s *Service) AdminGenerate(machine string) KeyResult {
	s.lic.mu.RLock()
	priv := s.lic.admin
	s.lic.mu.RUnlock()
	if priv == nil {
		return KeyResult{Error: "badkey||"}
	}
	key, err := license.Generate(priv, machine, time.Now())
	if err != nil {
		return KeyResult{Error: "badmachine||"}
	}
	list := s.AdminHistory()
	list = append([]Issued{{Machine: machine, Key: key, Date: time.Now().Format("2006-01-02 15:04")}}, list...)
	if b, err := json.Marshal(list); err == nil {
		_ = os.WriteFile(issuedPath(), b, 0o600)
	}
	return KeyResult{Key: key}
}

// AdminHistory lists the keys made on this PC. Admin only.
func (s *Service) AdminHistory() []Issued {
	out := []Issued{}
	if s.tier() != "admin" {
		return out
	}
	if b, err := os.ReadFile(issuedPath()); err == nil {
		_ = json.Unmarshal(b, &out)
	}
	return out
}
