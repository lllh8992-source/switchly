package engine

import "strings"

// Errors that the UI translates are encoded as  code|argument|detail  so the
// interface can show them in the user's language (see frontend i18n.js).
type codedError struct{ code, arg, detail string }

func (e codedError) Error() string {
	clean := func(s string) string { return strings.ReplaceAll(s, "|", "/") }
	return e.code + "|" + clean(e.arg) + "|" + clean(e.detail)
}

func coded(code, arg, detail string) error { return codedError{code, arg, detail} }
