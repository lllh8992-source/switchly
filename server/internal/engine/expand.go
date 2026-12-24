package engine

import (
	"os"
	"path/filepath"
	"regexp"
	"strings"
)

var envRe = regexp.MustCompile(`%([A-Za-z0-9_()]+)%`)

// Expand resolves %AppData%, %LocalAppData%, %ProgramFiles% and friends.
// Unknown variables are left untouched so a bad catalogue entry can never
// silently turn into a different, wider path.
func Expand(s string) string {
	return envRe.ReplaceAllStringFunc(s, func(m string) string {
		name := strings.Trim(m, "%")
		switch strings.ToLower(name) {
		case "appdata":
			return os.Getenv("APPDATA")
		case "localappdata":
			return os.Getenv("LOCALAPPDATA")
		case "programfiles":
			return os.Getenv("ProgramFiles")
		case "programfiles(x86)":
			return os.Getenv("ProgramFiles(x86)")
		case "programdata":
			return os.Getenv("ProgramData")
		case "documents":
			return filepath.Join(os.Getenv("USERPROFILE"), "Documents")
		case "userprofile":
			return os.Getenv("USERPROFILE")
		}
		if v := os.Getenv(name); v != "" {
			return v
		}
		return m
	})
}

// safeJoin joins base and rel and refuses anything that escapes base.
func safeJoin(base, rel string) (string, bool) {
	p := filepath.Join(base, rel)
	b := filepath.Clean(base) + string(os.PathSeparator)
	if !strings.HasPrefix(p+string(os.PathSeparator), b) {
		return "", false
	}
	return p, true
}

// SanitizeName turns a user-typed account name into a safe folder name.
func SanitizeName(n string) string {
	n = strings.TrimSpace(n)
	var b strings.Builder
	for _, r := range n {
		switch {
		case r < 32, strings.ContainsRune(`<>:"/\|?*`, r):
			b.WriteRune('_')
		default:
			b.WriteRune(r)
		}
	}
	out := strings.Trim(b.String(), ". ")
	if len(out) > 60 {
		out = out[:60]
	}
	return out
}
