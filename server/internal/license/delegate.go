package license

import (
	"crypto/ed25519"
	"crypto/rand"
	"crypto/sha256"
	"encoding/base64"
	"encoding/binary"
	"encoding/hex"
	"encoding/json"
	"errors"
	"sync"
	"strings"
	"time"
)

// Admins. The owner makes an "admin key" for each reseller. It holds a private
// key of its own plus a certificate (id + public key) signed by the owner.
// Admins sign customer keys with it, and every app can check the whole chain
// with only the owner's public key.

const certLen = 4 + 32 + 64 // id | admin public key | owner's signature

// Revoked lists admin ids whose keys no longer count. It ships with the app, so
// a revocation takes effect when people update.
var Revoked = map[uint32]bool{}

// blocked is the live list from the owner's server: those admins can no longer
// make keys, but the customer keys they already sold keep working.
var (
	blockedMu sync.RWMutex
	blocked   = map[uint32]bool{}
)

// SetBlocked replaces the live list of blocked admin ids.
func SetBlocked(ids []uint32) {
	m := map[uint32]bool{}
	for _, id := range ids {
		m[id] = true
	}
	blockedMu.Lock()
	blocked = m
	blockedMu.Unlock()
}

// IsBlocked reports whether an admin id is blocked right now.
func IsBlocked(id uint32) bool {
	blockedMu.RLock()
	defer blockedMu.RUnlock()
	return blocked[id]
}

var ErrBadAdmin = errors.New("badadmin")

// Admin is a reseller's credential.
type Admin struct {
	ID   uint32
	Name string
	priv ed25519.PrivateKey
	cert []byte
}

func certMsg(id uint32, pub []byte) []byte {
	m := make([]byte, 0, 40)
	m = append(m, "swd1"...)
	var b [4]byte
	binary.BigEndian.PutUint32(b[:], id)
	m = append(m, b[:]...)
	return append(m, pub...)
}

func checkCert(cert []byte) (uint32, ed25519.PublicKey, error) {
	if len(cert) != certLen {
		return 0, nil, ErrBadAdmin
	}
	id := binary.BigEndian.Uint32(cert[0:4])
	pub := ed25519.PublicKey(cert[4:36])
	if !ed25519.Verify(publicKey(), certMsg(id, pub), cert[36:]) {
		return 0, nil, ErrBadAdmin
	}
	return id, pub, nil
}

func clean(s string) string {
	return strings.Map(func(r rune) rune {
		if r == '-' || r == ' ' || r == '\n' || r == '\r' || r == '\t' {
			return -1
		}
		return r
	}, strings.ToUpper(strings.TrimSpace(s)))
}

// NewAdmin makes a key for a reseller. Only the owner can call it.
func NewAdmin(ownerPriv ed25519.PrivateKey, name string) (key string, id uint32, err error) {
	name = strings.TrimSpace(name)
	if name == "" || len(name) > 24 {
		return "", 0, ErrBadAdmin
	}
	seed := make([]byte, ed25519.SeedSize)
	if _, err = rand.Read(seed); err != nil {
		return "", 0, err
	}
	var rb [4]byte
	_, _ = rand.Read(rb[:])
	id = binary.BigEndian.Uint32(rb[:]) | 1
	pub := ed25519.NewKeyFromSeed(seed).Public().(ed25519.PublicKey)
	sig := ed25519.Sign(ownerPriv, certMsg(id, pub))
	raw := []byte{1}
	raw = append(raw, rb[:]...)
	binary.BigEndian.PutUint32(raw[1:5], id)
	raw = append(raw, byte(len(name)))
	raw = append(raw, name...)
	raw = append(raw, seed...)
	raw = append(raw, sig...)
	enc := b32.EncodeToString(raw)
	var sb strings.Builder
	sb.WriteString("SWD")
	for i := 0; i < len(enc); i += 6 {
		end := i + 6
		if end > len(enc) {
			end = len(enc)
		}
		sb.WriteString("-" + enc[i:end])
	}
	return sb.String(), id, nil
}

// ParseAdmin reads and checks an admin key.
func ParseAdmin(s string) (*Admin, error) {
	k := clean(s)
	if !strings.HasPrefix(k, "SWD") {
		return nil, ErrBadAdmin
	}
	raw, err := b32.DecodeString(k[3:])
	if err != nil || len(raw) < 6 || raw[0] != 1 {
		return nil, ErrBadAdmin
	}
	id := binary.BigEndian.Uint32(raw[1:5])
	nl := int(raw[5])
	if len(raw) != 6+nl+ed25519.SeedSize+64 {
		return nil, ErrBadAdmin
	}
	name := string(raw[6 : 6+nl])
	seed := raw[6+nl : 6+nl+ed25519.SeedSize]
	sig := raw[6+nl+ed25519.SeedSize:]
	priv := ed25519.NewKeyFromSeed(seed)
	pub := priv.Public().(ed25519.PublicKey)
	if !ed25519.Verify(publicKey(), certMsg(id, pub), sig) || Revoked[id] || IsBlocked(id) {
		return nil, ErrBadAdmin
	}
	cert := make([]byte, 0, certLen)
	var b [4]byte
	binary.BigEndian.PutUint32(b[:], id)
	cert = append(cert, b[:]...)
	cert = append(cert, pub...)
	cert = append(cert, sig...)
	return &Admin{ID: id, Name: name, priv: priv, cert: cert}, nil
}

// GenerateAs makes a customer key signed by an admin.
func GenerateAs(a *Admin, machineCode string, now time.Time) (string, error) {
	id, err := parseMachine(machineCode)
	if err != nil {
		return "", err
	}
	payload := make([]byte, 20)
	payload[0] = 2
	binary.BigEndian.PutUint32(payload[1:5], a.ID)
	copy(payload[5:13], id[:])
	binary.BigEndian.PutUint32(payload[13:17], uint32(now.Unix()))
	_, _ = rand.Read(payload[17:20])
	raw := append(append(payload, ed25519.Sign(a.priv, payload)...), a.cert...)
	enc := b32.EncodeToString(raw)
	var sb strings.Builder
	sb.WriteString("SW")
	for i := 0; i < len(enc); i += 8 {
		end := i + 8
		if end > len(enc) {
			end = len(enc)
		}
		sb.WriteString("-" + enc[i:end])
	}
	return sb.String(), nil
}

// KeyAdmin tells which admin (0 = the owner) made a customer key; it does not
// check the machine. ok is false for a key that is not valid at all.
func KeyAdmin(key string) (uint32, bool) {
	k := strings.ToUpper(strings.TrimSpace(key))
	if len(k) > 2 && k[:2] == "SW" && (k[2] == '-' || k[2] == ' ') {
		k = k[3:]
	}
	raw, err := b32.DecodeString(clean(k))
	if err != nil || len(raw) == 0 {
		return 0, false
	}
	if raw[0] == 1 && len(raw) == 80 {
		return 0, ed25519.Verify(publicKey(), raw[:16], raw[16:])
	}
	if raw[0] == 2 && len(raw) == 20+64+certLen {
		id, pub, err := checkCert(raw[84:])
		return id, err == nil && ed25519.Verify(pub, raw[:20], raw[20:84])
	}
	return 0, false
}

// ---------- sales reports ----------

// Sale is one key an admin made.
type Sale struct {
	Machine string `json:"m"`
	Time    string `json:"t"`
	Hash    string `json:"h"` // short fingerprint of the key
}

func KeyHash(key string) string {
	h := sha256.Sum256([]byte(clean(key)))
	return hex.EncodeToString(h[:6])
}

type report struct {
	Cert  string `json:"c"`
	Sales string `json:"e"`
	Sig   string `json:"s"`
}

// ExportReport packs an admin's sales, signed so only that admin could have made it.
func ExportReport(a *Admin, sales []Sale) string {
	body, _ := json.Marshal(sales)
	r := report{
		Cert:  base64.RawURLEncoding.EncodeToString(a.cert),
		Sales: base64.RawURLEncoding.EncodeToString(body),
		Sig:   base64.RawURLEncoding.EncodeToString(ed25519.Sign(a.priv, body)),
	}
	b, _ := json.Marshal(r)
	return "SWR-" + base64.RawURLEncoding.EncodeToString(b)
}

// ImportReport checks a report and returns the admin id and the sales in it.
func ImportReport(s string) (uint32, []Sale, error) {
	s = strings.TrimSpace(s)
	if !strings.HasPrefix(s, "SWR-") {
		return 0, nil, ErrBadAdmin
	}
	raw, err := base64.RawURLEncoding.DecodeString(strings.TrimPrefix(s, "SWR-"))
	if err != nil {
		return 0, nil, ErrBadAdmin
	}
	var r report
	if json.Unmarshal(raw, &r) != nil {
		return 0, nil, ErrBadAdmin
	}
	cert, e1 := base64.RawURLEncoding.DecodeString(r.Cert)
	body, e2 := base64.RawURLEncoding.DecodeString(r.Sales)
	sig, e3 := base64.RawURLEncoding.DecodeString(r.Sig)
	if e1 != nil || e2 != nil || e3 != nil {
		return 0, nil, ErrBadAdmin
	}
	id, pub, err := checkCert(cert)
	if err != nil || !ed25519.Verify(pub, body, sig) {
		return 0, nil, ErrBadAdmin
	}
	var sales []Sale
	if json.Unmarshal(body, &sales) != nil {
		return 0, nil, ErrBadAdmin
	}
	return id, sales, nil
}
