package license

import (
	"crypto/ed25519"
	"strings"
	"testing"
	"time"
)

func testAdmin(t *testing.T) (ed25519.PrivateKey, string) {
	t.Helper()
	seed := make([]byte, 32)
	for i := range seed {
		seed[i] = byte(i + 7)
	}
	return ed25519.NewKeyFromSeed(seed), FormatAdminKey(seed)
}

func TestGenerateAndVerifyForOnePC(t *testing.T) {
	priv, _ := testAdmin(t)
	testPub = priv.Public().(ed25519.PublicKey)
	defer func() { testPub = nil }()
	mine := machineID()
	code := MachineCode()
	key, err := Generate(priv, code, time.Now())
	if err != nil {
		t.Fatal(err)
	}
	if !strings.HasPrefix(key, "SW-") || len(strings.ReplaceAll(key, "-", "")) != 130 {
		t.Fatalf("key shape: %q", key)
	}
	if err := verifyFor(key, mine); err != nil {
		t.Fatal("valid key rejected:", err)
	}
	other := [8]byte{1, 2, 3, 4, 5, 6, 7, 8}
	if err := verifyFor(key, other); err != ErrWrongPC {
		t.Fatalf("other PC should be refused, got %v", err)
	}
	// typing with lowercase / spaces still works, a changed character does not
	if err := verifyFor(strings.ToLower(strings.ReplaceAll(key, "-", " ")), mine); err != nil {
		t.Fatal("formatting should not matter:", err)
	}
	bad := key[:20] + "A" + key[21:]
	if bad != key {
		if err := verifyFor(bad, mine); err == nil {
			t.Fatal("tampered key accepted")
		}
	}
}

func TestAdminKey(t *testing.T) {
	priv, ak := testAdmin(t)
	testPub = priv.Public().(ed25519.PublicKey)
	defer func() { testPub = nil }()
	if AdminPrivate(ak) == nil {
		t.Fatal("real admin key refused")
	}
	if AdminPrivate("SWA-AAAA-AAAA") != nil || AdminPrivate("nonsense") != nil {
		t.Fatal("fake admin key accepted")
	}
	if _, err := Generate(priv, "zz", time.Now()); err != ErrMachine {
		t.Fatal("bad machine code accepted")
	}
}
