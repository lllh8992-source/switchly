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
	return ed25519.NewKeyFromSeed(seed), FormatOwnerKey(seed)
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
	if OwnerPrivate(ak) == nil {
		t.Fatal("real admin key refused")
	}
	if OwnerPrivate("SWA-AAAA-AAAA") != nil || OwnerPrivate("nonsense") != nil {
		t.Fatal("fake admin key accepted")
	}
	if _, err := Generate(priv, "zz", time.Now()); err != ErrMachine {
		t.Fatal("bad machine code accepted")
	}
}

func TestAdminChain(t *testing.T) {
	owner, _ := testAdmin(t)
	testPub = owner.Public().(ed25519.PublicKey)
	defer func() { testPub = nil }()
	key, id, err := NewAdmin(owner, "Ahmed")
	if err != nil || !strings.HasPrefix(key, "SWD-") {
		t.Fatal(err, key)
	}
	a, err := ParseAdmin(strings.ToLower(key))
	if err != nil || a.ID != id || a.Name != "Ahmed" {
		t.Fatalf("admin key: %v %+v", err, a)
	}
	// a key from some other owner is not an admin key
	other := ed25519.NewKeyFromSeed(make([]byte, 32))
	fk, _, _ := NewAdmin(other, "Fake")
	if _, err := ParseAdmin(fk); err == nil {
		t.Fatal("admin key from a stranger accepted")
	}
	ck, err := GenerateAs(a, MachineCode(), time.Now())
	if err != nil {
		t.Fatal(err)
	}
	if err := Verify(ck); err != nil {
		t.Fatal("admin-made key rejected:", err)
	}
	if aid, ok := KeyAdmin(ck); !ok || aid != id {
		t.Fatalf("KeyAdmin: %d %v", aid, ok)
	}
	if err := verifyFor(ck, [8]byte{9, 9, 9, 9, 9, 9, 9, 9}); err != ErrWrongPC {
		t.Fatal("other PC allowed:", err)
	}
	// forged: admin signature by an unauthorised key must fail
	rogue := &Admin{ID: id, Name: "x", priv: ed25519.NewKeyFromSeed(make([]byte, 32)), cert: a.cert}
	bad, _ := GenerateAs(rogue, MachineCode(), time.Now())
	if err := Verify(bad); err == nil {
		t.Fatal("forged key accepted")
	}
	// revocation
	Revoked[id] = true
	defer delete(Revoked, id)
	if err := Verify(ck); err == nil {
		t.Fatal("revoked admin's key still works")
	}
	delete(Revoked, id)
	// report round trip
	rep := ExportReport(a, []Sale{{Machine: "AAAA-BBBB-CCCC-DDDD", Time: "2026-12-23 06:00:01", Hash: KeyHash(ck)}})
	rid, sales, err := ImportReport(rep)
	if err != nil || rid != id || len(sales) != 1 {
		t.Fatal("report:", err)
	}
	if _, _, err := ImportReport(rep[:len(rep)-3] + "AAA"); err == nil {
		t.Fatal("tampered report accepted")
	}
}
