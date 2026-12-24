//go:build !windows

package engine

// On non-Windows systems (used only for development and tests) the process
// helpers do nothing, so the file logic can still be exercised safely.
func closePlatform(p Platform) error { return nil }
func launch(p Platform) error        { return nil }

func setSteamAutoLogin(account string) error { return nil }
func steamInstallPath() string               { return "" }

func steamAutoLoginUser() string { return "" }

func steamActiveUser() string                    { return "" }
func steamShutdown(p Platform, force bool) error { return nil }
