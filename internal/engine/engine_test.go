package engine

import (
	"os"
	"path/filepath"
	"strings"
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

const sampleVDF = "\"users\"\r\n{\r\n\t\"76561198000000001\"\r\n\t{\r\n\t\t\"AccountName\"\t\t\"alice\"\r\n\t\t\"RememberPassword\"\t\t\"1\"\r\n\t\t\"MostRecent\"\t\t\"1\"\r\n\t}\r\n\t\"76561198000000002\"\r\n\t{\r\n\t\t\"AccountName\"\t\t\"bob\"\r\n\t\t\"RememberPassword\"\t\t\"0\"\r\n\t\t\"MostRecent\"\t\t\"0\"\r\n\t}\r\n}\r\n"

func TestSteamVDF(t *testing.T) {
	u := parseLoginUsers(sampleVDF)
	if len(u) != 2 || u[0].Account != "alice" || !u[0].Recent || u[1].Account != "bob" || u[1].Recent {
		t.Fatalf("parse: %+v", u)
	}
	out := setMostRecent(sampleVDF, "76561198000000002")
	u = parseLoginUsers(out)
	if u[0].Recent || !u[1].Recent {
		t.Fatalf("setMostRecent: %+v", u)
	}
	if !strings.Contains(out, "\"RememberPassword\"\t\t\"1\"") || strings.Count(out, "\r\n") != strings.Count(sampleVDF, "\r\n") {
		t.Fatal("format not preserved")
	}
	none := parseLoginUsers(setMostRecent(sampleVDF, ""))
	if none[0].Recent || none[1].Recent {
		t.Fatal("clearing failed")
	}
}

func TestPlatformFolderToken(t *testing.T) {
	p := Platform{Name: "X", ExeLocationDefault: StringList{filepath.Join(os.TempDir(), "zz", "x.exe")}}
	if got := p.X(`%Platform_Folder%\config`); !strings.Contains(got, "zz") {
		t.Fatalf("token not expanded: %s", got)
	}
}

func TestRestoreFolderEntryNotNested(t *testing.T) {
	store := t.TempDir()
	live := filepath.Join(t.TempDir(), "EA Desktop")
	// stored the way copyAny stores a "put inside this folder" entry
	if err := os.MkdirAll(filepath.Join(store, "ProgramData", "EA Desktop"), 0o700); err != nil {
		t.Fatal(err)
	}
	os.WriteFile(filepath.Join(store, "ProgramData", "EA Desktop", "a.txt"), []byte("x"), 0o600)
	if err := restoreOne(store, `ProgramData\`, live+string(os.PathSeparator)); err != nil {
		t.Fatal(err)
	}
	if _, err := os.Stat(filepath.Join(live, "a.txt")); err != nil {
		t.Fatal("file not restored in place: ", err)
	}
	if _, err := os.Stat(filepath.Join(live, "EA Desktop")); err == nil {
		t.Fatal("folder was nested")
	}
}

func TestSteamAutoImportAndIgnore(t *testing.T) {
	tmp := t.TempDir()
	cfg := filepath.Join(tmp, "Steam", "config")
	os.MkdirAll(cfg, 0o755)
	os.WriteFile(filepath.Join(tmp, "Steam", "steam.exe"), []byte("x"), 0o755)
	vdf := strings.ReplaceAll(sampleVDF, "\"AccountName\"\t\t\"bob\"", "\"AccountName\"\t\t\"bob\"\r\n\t\t\"PersonaName\"\t\t\"Bobby\"")
	os.WriteFile(filepath.Join(cfg, "loginusers.vdf"), []byte(vdf), 0o644)
	e := &Engine{store: filepath.Join(tmp, "s"), cat: map[string]Platform{"Steam": {
		Name: "Steam", ExeLocationDefault: StringList{filepath.Join(tmp, "Steam", "steam.exe")}}}}
	added, err := e.SyncSteam("Steam", "")
	if err != nil || len(added) != 2 {
		t.Fatalf("added=%v err=%v", added, err)
	}
	list, _ := e.List("Steam")
	if len(list) != 2 || list[0].Name != "alice" || list[1].Name != "Bobby" {
		t.Fatalf("list: %+v", list)
	}
	if again, _ := e.SyncSteam("Steam", ""); len(again) != 0 {
		t.Fatal("imported twice")
	}
	if err := e.Delete("Steam", list[0].ID); err != nil {
		t.Fatal(err)
	}
	if again, _ := e.SyncSteam("Steam", ""); len(again) != 0 {
		t.Fatal("removed account came back")
	}
}

func TestSteamExplicitSaveIgnoresRemovedList(t *testing.T) {
	tmp := t.TempDir()
	cfg := filepath.Join(tmp, "Steam", "config")
	os.MkdirAll(cfg, 0o755)
	os.WriteFile(filepath.Join(tmp, "Steam", "steam.exe"), []byte("x"), 0o755)
	os.WriteFile(filepath.Join(cfg, "loginusers.vdf"), []byte(sampleVDF), 0o644)
	p := Platform{Name: "Steam", ExeLocationDefault: StringList{filepath.Join(tmp, "Steam", "steam.exe")}}
	e := &Engine{store: filepath.Join(tmp, "s"), cat: map[string]Platform{"Steam": p}}
	if _, err := e.SyncSteam("Steam", ""); err != nil {
		t.Fatal(err)
	}
	list, _ := e.List("Steam")
	for _, a := range list { // user deletes both while testing
		e.Delete("Steam", a.ID)
	}
	if err := e.saveSteamLocked(p, "Steam", "Second", steamHint{ID: "76561198000000002"}); err != nil {
		t.Fatal(err)
	}
	list, _ = e.List("Steam")
	if len(list) != 1 || list[0].Name != "Second" {
		t.Fatalf("list: %+v", list)
	}
	if err := e.saveSteamLocked(p, "Steam", "Again", steamHint{ID: "76561198000000002"}); err == nil {
		t.Fatal("duplicate save should fail")
	}
}

func TestSteamStaleIgnoreListIsResetOnce(t *testing.T) {
	tmp := t.TempDir()
	cfg := filepath.Join(tmp, "Steam", "config")
	os.MkdirAll(cfg, 0o755)
	os.WriteFile(filepath.Join(tmp, "Steam", "steam.exe"), []byte("x"), 0o755)
	os.WriteFile(filepath.Join(cfg, "loginusers.vdf"), []byte(sampleVDF), 0o644)
	e := &Engine{store: filepath.Join(tmp, "s"), cat: map[string]Platform{"Steam": {
		Name: "Steam", ExeLocationDefault: StringList{filepath.Join(tmp, "Steam", "steam.exe")}}}}
	// an old ignore list from an earlier version
	os.MkdirAll(e.dir("Steam"), 0o700)
	os.WriteFile(e.steamIgnorePath("Steam"), []byte(`["76561198000000001","76561198000000002"]`), 0o600)
	added, _ := e.SyncSteam("Steam", "")
	if len(added) != 2 {
		t.Fatalf("stale ignore list still hides accounts: %v", added)
	}
}

func TestFreeLimitStopsSteamImport(t *testing.T) {
	tmp := t.TempDir()
	cfg := filepath.Join(tmp, "Steam", "config")
	os.MkdirAll(cfg, 0o755)
	os.WriteFile(filepath.Join(tmp, "Steam", "steam.exe"), []byte("x"), 0o755)
	os.WriteFile(filepath.Join(cfg, "loginusers.vdf"), []byte(sampleVDF), 0o644)
	e := &Engine{store: filepath.Join(tmp, "s"), cat: map[string]Platform{"Steam": {
		Name: "Steam", ExeLocationDefault: StringList{filepath.Join(tmp, "Steam", "steam.exe")}}}}
	e.Limit = func() int { return 1 }
	added, err := e.SyncSteam("Steam", "")
	if err != nil || len(added) != 1 || e.Total() != 1 {
		t.Fatalf("added=%d total=%d err=%v", len(added), e.Total(), err)
	}
	if err := e.BeginAdd("Steam"); err == nil || !strings.HasPrefix(err.Error(), "limit|") {
		t.Fatalf("BeginAdd should refuse at the limit, got %v", err)
	}
}

func TestRenameAndLastUsed(t *testing.T) {
	tmp := t.TempDir()
	cfg := filepath.Join(tmp, "Steam", "config")
	os.MkdirAll(cfg, 0o755)
	os.WriteFile(filepath.Join(tmp, "Steam", "steam.exe"), []byte("x"), 0o755)
	os.WriteFile(filepath.Join(cfg, "loginusers.vdf"), []byte(sampleVDF), 0o644)
	e := &Engine{store: filepath.Join(tmp, "s"), cat: map[string]Platform{"Steam": {
		Name: "Steam", ExeLocationDefault: StringList{filepath.Join(tmp, "Steam", "steam.exe")}}}}
	e.SyncSteam("Steam", "")
	list, _ := e.List("Steam")
	if len(list) != 2 {
		t.Fatal(list)
	}
	if err := e.Rename("Steam", list[0].ID, "  New<name> "); err != nil {
		t.Fatal(err)
	}
	if err := e.Rename("Steam", list[1].ID, "new_name_"); err == nil {
		t.Log("(sanitised names differ, fine)")
	}
	if err := e.Rename("Steam", list[1].ID, ""); err == nil {
		t.Fatal("empty name accepted")
	}
	list, _ = e.List("Steam")
	found := false
	for _, a := range list {
		if strings.HasPrefix(a.Name, "New_name") {
			found = true
		}
	}
	if !found {
		t.Fatalf("rename lost: %+v", list)
	}
	e.writeCurrent("Steam", list[0].ID)
	list, _ = e.List("Steam")
	if list[0].LastUsed == 0 && list[1].LastUsed == 0 {
		t.Fatal("last used not recorded")
	}
}
