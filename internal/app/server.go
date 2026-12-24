package app

import (
	"bytes"
	_ "embed"
	"crypto/ed25519"
	"encoding/base64"
	"encoding/json"
	"io"
	"net/http"
	"strconv"
	"strings"
	"time"

	"switchly/internal/license"
)

// SERVER holds the address of the owner's control server (a Cloudflare Worker).
// Leave the file empty and the app works fully offline, as before.
//
//go:embed SERVER
var embeddedServer string

func serverURL() string {
	return strings.TrimRight(strings.TrimSpace(embeddedServer), "/")
}

var httpc = &http.Client{Timeout: 6 * time.Second}

func blockedPath() string { return dataDir() + "/blocked.json" }

// loadBlockedCache restores the last list the server gave us.
func loadBlockedCache() {
	var ids []uint32
	readJSON(blockedPath(), &ids)
	license.SetBlocked(ids)
}

// refreshBlocked asks the server which admins are blocked. It returns false if
// the server is set up but could not be reached.
func refreshBlocked() bool {
	base := serverURL()
	if base == "" {
		return true
	}
	resp, err := httpc.Get(base + "/api/blocked")
	if err != nil {
		return false
	}
	defer resp.Body.Close()
	if resp.StatusCode != 200 {
		return false
	}
	var r struct {
		Ids []string `json:"ids"`
	}
	if json.NewDecoder(io.LimitReader(resp.Body, 1<<20)).Decode(&r) != nil {
		return false
	}
	var ids []uint32
	for _, h := range r.Ids {
		if v, err := strconv.ParseUint(h, 16, 32); err == nil {
			ids = append(ids, uint32(v))
		}
	}
	license.SetBlocked(ids)
	_ = writeJSON(blockedPath(), ids)
	return true
}

// ownerCall sends a request signed with the owner key, so only the owner can use it.
func ownerCall(priv ed25519.PrivateKey, method, path string, body []byte) ([]byte, bool) {
	base := serverURL()
	if base == "" || priv == nil {
		return nil, false
	}
	ts := strconv.FormatInt(time.Now().Unix(), 10)
	sig := ed25519.Sign(priv, []byte(ts+"|"+method+"|"+path+"|"+string(body)))
	req, err := http.NewRequest(method, base+path, bytes.NewReader(body))
	if err != nil {
		return nil, false
	}
	req.Header.Set("X-TS", ts)
	req.Header.Set("X-Sig", base64.RawURLEncoding.EncodeToString(sig))
	req.Header.Set("Content-Type", "application/json")
	resp, err := httpc.Do(req)
	if err != nil {
		return nil, false
	}
	defer resp.Body.Close()
	out, _ := io.ReadAll(io.LimitReader(resp.Body, 4<<20))
	return out, resp.StatusCode == 200
}

// pushReport sends an admin's signed sales report to the server (best effort).
func pushReport(report string) {
	base := serverURL()
	if base == "" || report == "" {
		return
	}
	resp, err := httpc.Post(base+"/api/report", "text/plain", strings.NewReader(report))
	if err == nil {
		resp.Body.Close()
	}
}

// syncOwnerServer tells the server who the admins are and pulls new reports.
func (s *Service) syncOwnerServer() {
	priv := s.ownerPriv()
	if priv == nil || serverURL() == "" {
		return
	}
	type adm struct {
		ID      string `json:"id"`
		Name    string `json:"name"`
		Created string `json:"created"`
	}
	var list []adm
	for _, a := range loadAdmins() {
		list = append(list, adm{a.ID, a.Name, a.Created})
	}
	b, _ := json.Marshal(list)
	// admins deleted on the website disappear from the app too
	if out, ok := ownerCall(priv, "GET", "/api/owner/removed", nil); ok {
		var gone []string
		if json.Unmarshal(out, &gone) == nil && len(gone) > 0 {
			drop := map[string]bool{}
			for _, id := range gone {
				drop[id] = true
			}
			var keep []adminRec
			for _, a := range loadAdmins() {
				if !drop[a.ID] {
					keep = append(keep, a)
				}
			}
			if len(keep) != len(list) {
				_ = writeJSON(adminsPath(), keep)
				list = list[:0]
				for _, a := range keep {
					list = append(list, adm{a.ID, a.Name, a.Created})
				}
				b, _ = json.Marshal(list)
			}
		}
	}
	ownerCall(priv, "POST", "/api/owner/admins", b)
	if out, ok := ownerCall(priv, "GET", "/api/owner/reports", nil); ok {
		var rs []string
		if json.Unmarshal(out, &rs) == nil {
			for _, r := range rs {
				s.OwnerImportReport(r)
			}
		}
	}
}

// ServerOn tells the UI whether a control server is configured.
func (s *Service) ServerOn() bool { return serverURL() != "" }

// OwnerBlock blocks (or unblocks) an admin on the server at once.
func (s *Service) OwnerBlock(id string, block bool) string {
	priv := s.ownerPriv()
	if priv == nil {
		return "badkey||"
	}
	if serverURL() == "" {
		return "noserver||"
	}
	s.syncOwnerServer()
	b, _ := json.Marshal(map[string]any{"id": id, "blocked": block})
	if _, ok := ownerCall(priv, "POST", "/api/owner/block", b); !ok {
		return "offline||"
	}
	return ""
}

// OwnerSync pushes the admin list to the server and imports new reports.
func (s *Service) OwnerSync() string {
	if s.ownerPriv() == nil {
		return "badkey||"
	}
	if serverURL() == "" {
		return "noserver||"
	}
	s.syncOwnerServer()
	return ""
}

// OwnerBlocked returns the ids currently blocked on the server.
func (s *Service) OwnerBlocked() []string {
	out := []string{}
	if serverURL() == "" || s.ownerPriv() == nil {
		return out
	}
	resp, err := httpc.Get(serverURL() + "/api/blocked")
	if err != nil {
		return out
	}
	defer resp.Body.Close()
	var r struct {
		Ids []string `json:"ids"`
	}
	if json.NewDecoder(resp.Body).Decode(&r) == nil && r.Ids != nil {
		return r.Ids
	}
	return out
}
