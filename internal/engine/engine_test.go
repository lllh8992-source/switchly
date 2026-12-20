package engine

import (
	"os"
	"path/filepath"
	"testing"
)

func TestCatalogLoads(t *testing.T) {
	c, err := LoadCatalog()
	if err != nil {
		t.Fatal(err)
	}
	if len(c) < 20 {
		t.Fatalf("expected the full catalogue, got %d", len(c))
	}
	for _, want := range []string{"Steam", "Riot Games", "Discord", "WhatsApp (Microsoft Store)"} {
		if _, ok := c[want]; !ok {
			t.Errorf("missing platform %s", want)
		}
	}
}

func TestSanitizeName(t *testing.T) {
	cases := map[string]string{
		`a/b\c`:       "a_b_c",
		"  ..name.. ": "name",
		"":            "",
		`con<>:"|?*`:  "con_______",
	}
	for in, want := range cases {
		if got := SanitizeName(in); got != want {
			t.Errorf("SanitizeName(%q)=%q want %q", in, got, want)
		}
	}
}

func TestSafeJoinBlocksEscape(t *testing.T) {
	base := t.TempDir()
	if _, ok := safeJoin(base, filepath.Join("..", "evil")); ok {
		t.Fatal("path escape was allowed")
	}
	if _, ok := safeJoin(base, filepath.Join("a", "b")); !ok {
		t.Fatal("normal path was refused")
	}
}

func TestValidID(t *testing.T) {
	if !validID("0123456789ab") {
		t.Error("good id refused")
	}
	for _, bad := range []string{"", "../x", "0123456789AB", "0123456789a", "0123456789abc", `..\..\x`} {
		if validID(bad) {
			t.Errorf("bad id accepted: %q", bad)
		}
	}
}

// Full round trip using a throw-away fake platform in a temp dir.
func TestSaveSwitchDelete(t *testing.T) {
	tmp := t.TempDir()
	live := filepath.Join(tmp, "live")
	os.MkdirAll(live, 0o700)
	loginFile := filepath.Join(live, "login.dat")

	e := &Engine{
		store: filepath.Join(tmp, "store"),
		cat: map[string]Platform{"Fake": {
			Name:       "Fake",
			LoginFiles: map[string]string{loginFile: "login.dat"},
		}},
	}

	os.WriteFile(loginFile, []byte("account-A"), 0o600)
	if err := e.SaveCurrent("Fake", "Alpha"); err != nil {
		t.Fatal(err)
	}
	os.WriteFile(loginFile, []byte("account-B"), 0o600)
	if err := e.SaveCurrent("Fake", "Beta"); err != nil {
		t.Fatal(err)
	}

	list, err := e.List("Fake")
	if err != nil || len(list) != 2 {
		t.Fatalf("list=%v err=%v", list, err)
	}
	var alpha, beta string
	for _, a := range list {
		if a.Name == "Alpha" {
			alpha = a.ID
		}
		if a.Name == "Beta" {
			beta = a.ID
		}
	}

	if err := e.Switch("Fake", alpha); err != nil {
		t.Fatal(err)
	}
	if b, _ := os.ReadFile(loginFile); string(b) != "account-A" {
		t.Fatalf("after switching to Alpha got %q", b)
	}
	if err := e.Switch("Fake", beta); err != nil {
		t.Fatal(err)
	}
	if b, _ := os.ReadFile(loginFile); string(b) != "account-B" {
		t.Fatalf("after switching to Beta got %q", b)
	}

	if err := e.Delete("Fake", alpha); err != nil {
		t.Fatal(err)
	}
	if list, _ := e.List("Fake"); len(list) != 1 {
		t.Fatalf("expected 1 account after delete, got %d", len(list))
	}
	if err := e.Switch("Fake", "../../etc/passwd"); err == nil {
		t.Fatal("malicious id was accepted")
	}
}

func TestSaveFailsWhenNotLoggedIn(t *testing.T) {
	tmp := t.TempDir()
	e := &Engine{store: filepath.Join(tmp, "s"), cat: map[string]Platform{"Fake": {
		Name: "Fake", LoginFiles: map[string]string{filepath.Join(tmp, "nope.dat"): "nope.dat"},
	}}}
	if err := e.SaveCurrent("Fake", "X"); err == nil {
		t.Fatal("saving with no login should fail")
	}
}

func TestPlatformVisibilityDefaultsAndPersistence(t *testing.T) {
	cat, err := LoadCatalog()
	if err != nil {
		t.Fatal(err)
	}
	path := filepath.Join(t.TempDir(), "settings.json")
	e := &Engine{cat: cat, settingsPath: path}

	if !e.isEnabled("Steam") || e.isEnabled("Discord") {
		t.Fatal("defaults should follow the catalogue: Steam shown, Discord hidden")
	}
	if err := e.SetEnabled("Discord", true); err != nil {
		t.Fatal(err)
	}
	if err := e.SetEnabled("Steam", false); err != nil {
		t.Fatal(err)
	}
	if err := e.SetEnabled("No Such Platform", true); err == nil {
		t.Fatal("unknown platform accepted")
	}

	// a fresh engine reading the same file sees the same choices
	e2 := &Engine{cat: cat, settingsPath: path}
	e2.loadSettings()
	if !e2.isEnabled("Discord") || e2.isEnabled("Steam") {
		t.Fatal("choices were not saved")
	}
	for _, p := range e2.Platforms() {
		if p.Name == "Discord" && !p.Enabled {
			t.Fatal("Platforms() does not report the saved choice")
		}
	}

	// a corrupt settings file must not break startup
	os.WriteFile(path, []byte("{not json"), 0o600)
	e3 := &Engine{cat: cat, settingsPath: path}
	e3.loadSettings()
	if !e3.isEnabled("Steam") {
		t.Fatal("corrupt file should fall back to defaults")
	}
}
