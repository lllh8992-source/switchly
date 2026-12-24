// Package license checks Switchly Pro keys without any server.
//
// A key is an Ed25519 signature made by the owner over "this one computer".
// The app only contains the PUBLIC key, so nobody can forge a key from the
// source code, and a key made for one PC does not open Pro on another PC.
// The owner's ADMIN key is the private key itself: typing it in the app
// unlocks the admin panel that makes customer keys.
package license

import (
	"crypto/ed25519"
	"crypto/rand"
	"crypto/sha256"
	"encoding/base32"
	"encoding/binary"
	"encoding/hex"
	"errors"
	"strings"
	"time"
)

// PublicKeyHex is the owner's public key. The matching private key (the admin
// key) is never stored in the project.
const PublicKeyHex = "c710c8a819e4f59ddb91d3aa10c440b9da260b44e854c5f35a76a16bc2e09bb4"

const FreeLimit = 5 // accounts allowed without a key

var b32 = base32.StdEncoding.WithPadding(base32.NoPadding)

var (
	ErrBadKey  = errors.New("badkey")
	ErrWrongPC = errors.New("wrongpc")
	ErrMachine = errors.New("badmachine")
)

// testPub lets tests use their own key pair.
var testPub ed25519.PublicKey

func publicKey() ed25519.PublicKey {
	if testPub != nil {
		return testPub
	}
	b, _ := hex.DecodeString(PublicKeyHex)
	return ed25519.PublicKey(b)
}

// MachineCode is shown to the buyer; it identifies this PC (16 hex characters).
func MachineCode() string {
	id := machineID()
	h := strings.ToUpper(hex.EncodeToString(id[:]))
	return h[0:4] + "-" + h[4:8] + "-" + h[8:12] + "-" + h[12:16]
}

func machineID() [8]byte {
	sum := sha256.Sum256([]byte("switchly-pc|" + rawMachineGUID()))
	var id [8]byte
	copy(id[:], sum[:8])
	return id
}

func parseMachine(code string) ([8]byte, error) {
	var id [8]byte
	c := strings.Map(func(r rune) rune {
		if r == '-' || r == ' ' {
			return -1
		}
		return r
	}, strings.TrimSpace(code))
	b, err := hex.DecodeString(c)
	if err != nil || len(b) != 8 {
		return id, ErrMachine
	}
	copy(id[:], b)
	return id, nil
}

// ---------- customer keys ----------

// Generate makes a key for one machine code. priv is the admin (private) key.
func Generate(priv ed25519.PrivateKey, machineCode string, now time.Time) (string, error) {
	id, err := parseMachine(machineCode)
	if err != nil {
		return "", err
	}
	payload := make([]byte, 16)
	payload[0] = 1
	copy(payload[1:9], id[:])
	binary.BigEndian.PutUint32(payload[9:13], uint32(now.Unix()))
	_, _ = rand.Read(payload[13:16])
	sig := ed25519.Sign(priv, payload)
	raw := append(payload, sig...)
	enc := b32.EncodeToString(raw) // 128 characters
	var sb strings.Builder
	sb.WriteString("SW")
	for i := 0; i < len(enc); i += 8 {
		sb.WriteString("-" + enc[i:i+8])
	}
	return sb.String(), nil
}

// Verify checks a key for THIS computer.
func Verify(key string) error { return verifyFor(key, machineID()) }

func verifyFor(key string, mid [8]byte) error {
	k := strings.ToUpper(strings.TrimSpace(key))
	if len(k) > 2 && k[:2] == "SW" && (k[2] == '-' || k[2] == ' ') {
		k = k[3:]
	}
	k = strings.Map(func(r rune) rune {
		if r == '-' || r == ' ' || r == '\n' || r == '\r' || r == '\t' {
			return -1
		}
		return r
	}, k)
	raw, err := b32.DecodeString(k)
	if err != nil || len(raw) == 0 {
		return ErrBadKey
	}
	var got [8]byte
	switch {
	case raw[0] == 1 && len(raw) == 16+ed25519.SignatureSize:
		// made directly by the owner
		if !ed25519.Verify(publicKey(), raw[:16], raw[16:]) {
			return ErrBadKey
		}
		copy(got[:], raw[1:9])
	case raw[0] == 2 && len(raw) == 20+ed25519.SignatureSize+certLen:
		// made by an admin who holds a certificate signed by the owner
		payload, sig, cert := raw[:20], raw[20:84], raw[84:]
		id, pub, err := checkCert(cert)
		if err != nil {
			return ErrBadKey
		}
		if binary.BigEndian.Uint32(payload[1:5]) != id || !ed25519.Verify(pub, payload, sig) {
			return ErrBadKey
		}
		if Revoked[id] {
			return ErrBadKey
		}
		copy(got[:], payload[5:13])
	default:
		return ErrBadKey
	}
	if got != mid {
		return ErrWrongPC
	}
	return nil
}

// ---------- admin key ----------

// FormatOwnerKey turns the private seed into the key the owner types in.
func FormatOwnerKey(seed []byte) string {
	enc := b32.EncodeToString(seed) // 52 characters
	var sb strings.Builder
	sb.WriteString("SWA")
	for i := 0; i < len(enc); i += 4 {
		end := i + 4
		if end > len(enc) {
			end = len(enc)
		}
		sb.WriteString("-" + enc[i:end])
	}
	return sb.String()
}

// OwnerPrivate returns the private key if s is the real owner key, else nil.
func OwnerPrivate(s string) ed25519.PrivateKey {
	k := strings.ToUpper(strings.TrimSpace(s))
	if !strings.HasPrefix(k, "SWA-") {
		return nil
	}
	k = strings.Map(func(r rune) rune {
		if r == '-' || r == ' ' || r == '\n' || r == '\r' || r == '\t' {
			return -1
		}
		return r
	}, strings.TrimPrefix(k, "SWA-"))
	seed, err := b32.DecodeString(k)
	if err != nil || len(seed) != ed25519.SeedSize {
		return nil
	}
	priv := ed25519.NewKeyFromSeed(seed)
	pub := priv.Public().(ed25519.PublicKey)
	if !pub.Equal(publicKey()) {
		return nil
	}
	return priv
}
