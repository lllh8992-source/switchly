package app

import "testing"

func TestNewer(t *testing.T) {
	cases := []struct {
		a, b string
		want bool
	}{{"1.0.1", "1.0.0", true}, {"1.0.0", "1.0.0", false}, {"1.10.0", "1.9.9", true}, {"0.9", "1.0.0", false}, {"2", "1.5.5", true}, {"", "1.0.0", false}}
	for _, c := range cases {
		if got := newer(c.a, c.b); got != c.want {
			t.Errorf("newer(%q,%q)=%v", c.a, c.b, got)
		}
	}
}

func TestCurrentUsesStoredVersionOnlyForSameFile(t *testing.T) {
	t.Setenv("APPDATA", t.TempDir())
	if current() != baseVersion() {
		t.Fatal("no stored version: expected the built-in one")
	}
	self, _ := selfPath()
	writeVersionFile(versionFile{Version: "9.9.9", SHA: fileSHA(self)})
	if current() != "9.9.9" {
		t.Fatalf("expected stored version, got %s", current())
	}
	writeVersionFile(versionFile{Version: "9.9.9", SHA: "other"})
	if current() != baseVersion() {
		t.Fatal("stored version must be ignored for a different file")
	}
}

func TestCleanTag(t *testing.T) {
	for in, want := range map[string]string{"v1.0.6": "1.0.6", "1.2.3": "1.2.3", "V2.0.0-beta": "2.0.0", " v1.0.7 ": "1.0.7"} {
		if got := cleanTag(in); got != want {
			t.Errorf("cleanTag(%q)=%q want %q", in, got, want)
		}
	}
}
