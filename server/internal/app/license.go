package app

import (
	"crypto/ed25519"
	"encoding/json"
	"os"
	"path/filepath"
	"sort"
	"sync"
	"time"

	"switchly/internal/license"
)

// LicenseInfo is what the UI needs to know about the current plan.
type LicenseInfo struct {
	Tier    string `json:"tier"` // free | pro | admin | owner
	Name    string `json:"name,omitempty"`
	Machine string `json:"machine"`
	Limit   int    `json:"limit"` // 0 = unlimited
	Used    int    `json:"used"`
}

type licFile struct {
	Key   string `json:"key,omitempty"`   // customer key (bound to this PC)
	Admin string `json:"admin,omitempty"` // reseller's admin key
	Owner string `json:"owner,omitempty"` // the owner key
}

// Issued is one key made on this PC (by the owner or an admin).
type Issued struct {
	Machine string `json:"machine"`
	Key     string `json:"key"`
	Date    string `json:"date"`
}

// KeyResult is returned when a key is made.
type KeyResult struct {
	Key   string `json:"key"`
	Error string `json:"error"`
}

// AdminInfo is one reseller as the owner sees them.
type AdminInfo struct {
	ID      string   `json:"id"`
	Name    string   `json:"name"`
	Created string   `json:"created"`
	Key     string   `json:"key"`
	Sales   []Issued `json:"sales"`
}

// ImportResult is returned by OwnerImportReport.
type ImportResult struct {
	Admin string `json:"admin"`
	Added int    `json:"added"`
	Error string `json:"error"`
}

type licState struct {
	mu    sync.RWMutex
	tier  string
	owner ed25519.PrivateKey
	admin *license.Admin
}

const stamp = "2006-01-02 15:04:05"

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
func adminsPath() string { return filepath.Join(dataDir(), "admins.json") }

func readJSON(path string, v any) {
	b, err := os.ReadFile(path)
	if err == nil {
		_ = json.Unmarshal(b, v)
	}
}
func writeJSON(path string, v any) error {
	if err := os.MkdirAll(filepath.Dir(path), 0o700); err != nil {
		return err
	}
	b, err := json.MarshalIndent(v, "", " ")
	if err != nil {
		return err
	}
	return os.WriteFile(path, b, 0o600)
}

func (s *Service) loadLicense() {
	loadBlockedCache()
	s.lic.mu.Lock()
	defer s.lic.mu.Unlock()
	s.lic.tier, s.lic.owner, s.lic.admin = "free", nil, nil
	var f licFile
	readJSON(licPath(), &f)
	// Everything is re-checked on every start, so editing the file grants nothing.
	if priv := license.OwnerPrivate(f.Owner); priv != nil {
		s.lic.tier, s.lic.owner = "owner", priv
		return
	}
	if a, err := license.ParseAdmin(f.Admin); err == nil {
		s.lic.tier, s.lic.admin = "admin", a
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
	s.lic.mu.RLock()
	name := ""
	if s.lic.admin != nil {
		name = s.lic.admin.Name
	}
	s.lic.mu.RUnlock()
	return LicenseInfo{Tier: s.tier(), Name: name, Machine: license.MachineCode(), Limit: s.accountLimit(), Used: s.eng.Total()}
}

// Activate accepts a customer key, an admin key or the owner key.
// It returns "" on success or an error code the UI translates.
func (s *Service) Activate(key string) string {
	var f licFile
	switch {
	case license.OwnerPrivate(key) != nil:
		f.Owner = key
	default:
		if _, err := license.ParseAdmin(key); err == nil {
			f.Admin = key
			break
		}
		switch err := license.Verify(key); err {
		case nil:
			f.Key = key
		case license.ErrWrongPC:
			return "wrongpc||"
		default:
			return "badkey||"
		}
	}
	if err := writeJSON(licPath(), f); err != nil {
		return "generic||" + err.Error()
	}
	s.loadLicense()
	return ""
}

// Deactivate goes back to the free plan on this PC.
func (s *Service) Deactivate() string {
	_ = os.Remove(licPath())
	s.loadLicense()
	return ""
}

func (s *Service) canMake() bool { t := s.tier(); return t == "owner" || t == "admin" }

// AdminGenerate makes a customer key for a buyer's machine code. Owner or admin.
func (s *Service) AdminGenerate(machine string) KeyResult {
	s.lic.mu.RLock()
	owner, admin := s.lic.owner, s.lic.admin
	s.lic.mu.RUnlock()
	var key string
	var err error
	now := time.Now()
	switch {
	case owner != nil:
		key, err = license.Generate(owner, machine, now)
	case admin != nil:
		if !refreshBlocked() {
			return KeyResult{Error: "offline||"}
		}
		if license.IsBlocked(admin.ID) {
			s.loadLicense()
			return KeyResult{Error: "revoked||"}
		}
		key, err = license.GenerateAs(admin, machine, now)
	default:
		return KeyResult{Error: "badkey||"}
	}
	if err != nil {
		return KeyResult{Error: "badmachine||"}
	}
	list := s.AdminHistory()
	list = append([]Issued{{Machine: machine, Key: key, Date: now.Format(stamp)}}, list...)
	_ = writeJSON(issuedPath(), list)
	if admin != nil {
		go pushReport(s.AdminExportReport())
	}
	return KeyResult{Key: key}
}

// AdminHistory lists the keys made on this PC.
func (s *Service) AdminHistory() []Issued {
	out := []Issued{}
	if s.canMake() {
		readJSON(issuedPath(), &out)
	}
	return out
}

// AdminExportReport is what an admin sends to the owner: a signed list of sales.
func (s *Service) AdminExportReport() string {
	s.lic.mu.RLock()
	a := s.lic.admin
	s.lic.mu.RUnlock()
	if a == nil {
		return ""
	}
	var sales []license.Sale
	for _, x := range s.AdminHistory() {
		sales = append(sales, license.Sale{Machine: x.Machine, Time: x.Date, Hash: license.KeyHash(x.Key)})
	}
	return license.ExportReport(a, sales)
}

// ---------- owner only ----------

type adminRec struct {
	ID      string   `json:"id"`
	Name    string   `json:"name"`
	Created string   `json:"created"`
	Key     string   `json:"key"`
	Sales   []Issued `json:"sales"`
}

func (s *Service) ownerPriv() ed25519.PrivateKey {
	s.lic.mu.RLock()
	defer s.lic.mu.RUnlock()
	return s.lic.owner
}

func loadAdmins() []adminRec {
	var l []adminRec
	readJSON(adminsPath(), &l)
	return l
}

// OwnerCreateAdmin makes a new reseller key with a name.
func (s *Service) OwnerCreateAdmin(name string) KeyResult {
	priv := s.ownerPriv()
	if priv == nil {
		return KeyResult{Error: "badkey||"}
	}
	key, id, err := license.NewAdmin(priv, name)
	if err != nil {
		return KeyResult{Error: "badname||"}
	}
	l := append(loadAdmins(), adminRec{ID: idStr(id), Name: name, Created: time.Now().Format(stamp), Key: key})
	if err := writeJSON(adminsPath(), l); err != nil {
		return KeyResult{Error: "generic||" + err.Error()}
	}
	return KeyResult{Key: key}
}

// OwnerAdmins lists every reseller with the keys they have sold.
func (s *Service) OwnerAdmins() []AdminInfo {
	out := []AdminInfo{}
	if s.ownerPriv() == nil {
		return out
	}
	for _, a := range loadAdmins() {
		sales := a.Sales
		sort.Slice(sales, func(i, j int) bool { return sales[i].Date > sales[j].Date })
		out = append(out, AdminInfo{ID: a.ID, Name: a.Name, Created: a.Created, Key: a.Key, Sales: sales})
	}
	return out
}

// OwnerRemoveAdmin deletes a reseller. With a control server the admin's key is
// blocked first, so it stops working right away; if that fails nothing is removed.
func (s *Service) OwnerRemoveAdmin(id string) string {
	if s.ownerPriv() == nil {
		return "badkey||"
	}
	if serverURL() != "" {
		if e := s.OwnerBlock(id, true); e != "" {
			return e
		}
	}
	var keep []adminRec
	for _, a := range loadAdmins() {
		if a.ID != id {
			keep = append(keep, a)
		}
	}
	_ = writeJSON(adminsPath(), keep)
	if serverURL() != "" {
		s.syncOwnerServer()
	}
	return ""
}

// OwnerImportReport adds the sales from a report an admin sent.
func (s *Service) OwnerImportReport(text string) ImportResult {
	if s.ownerPriv() == nil {
		return ImportResult{Error: "badkey||"}
	}
	id, sales, err := license.ImportReport(text)
	if err != nil {
		return ImportResult{Error: "badreport||"}
	}
	l := loadAdmins()
	for i := range l {
		if l[i].ID != idStr(id) {
			continue
		}
		seen := map[string]bool{}
		for _, x := range l[i].Sales {
			seen[x.Key] = true
		}
		added := 0
		for _, x := range sales {
			if seen[x.Hash] {
				continue
			}
			l[i].Sales = append(l[i].Sales, Issued{Machine: x.Machine, Key: x.Hash, Date: x.Time})
			added++
		}
		_ = writeJSON(adminsPath(), l)
		return ImportResult{Admin: l[i].Name, Added: added}
	}
	return ImportResult{Error: "unknownadmin||"}
}

func idStr(id uint32) string {
	const hexd = "0123456789ABCDEF"
	b := make([]byte, 8)
	for i := 7; i >= 0; i-- {
		b[i] = hexd[id&15]
		id >>= 4
	}
	return string(b)
}
