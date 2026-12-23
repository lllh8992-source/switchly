// Package app is the thin layer the UI talks to. Every method that changes
// something returns a plain error string ("" means success) so the UI can show
// it directly.
package app

import "switchly/internal/engine"

// Service is registered with Wails; its exported methods become callable from JS.
type Service struct {
	eng *engine.Engine
	lic licState
}

func NewService(e *engine.Engine) *Service {
	go cleanupOld()
	s := &Service{eng: e}
	s.loadLicense()
	go func() {
		if refreshBlocked() && serverURL() != "" {
			s.loadLicense()
		}
	}()
	e.Limit = s.accountLimit
	return s
}

func (s *Service) ListPlatforms() []engine.PlatformInfo { return s.eng.Platforms() }

// SetPlatformEnabled shows or hides a platform on the home screen.
func (s *Service) SetPlatformEnabled(platform string, enabled bool) string {
	return msg(s.eng.SetEnabled(platform, enabled))
}

func (s *Service) ListAccounts(platform string) ([]engine.Account, error) {
	_, _ = s.eng.SyncSteam(platform, "") // Steam: pick up the accounts Steam already remembers
	return s.eng.List(platform)
}

func (s *Service) SaveCurrent(platform, name string) string {
	return msg(s.eng.SaveCurrent(platform, name))
}

// BeginAdd signs the platform out and reopens it on its login screen. After
// the user has signed in, SaveCurrent stores the new account.
func (s *Service) BeginAdd(platform string) string {
	return msg(s.eng.BeginAdd(platform))
}

func (s *Service) Switch(platform, id string) string {
	return msg(s.eng.Switch(platform, id))
}

func (s *Service) Rename(platform, id, name string) string {
	return msg(s.eng.Rename(platform, id, name))
}

func (s *Service) Delete(platform, id string) string {
	return msg(s.eng.Delete(platform, id))
}

func msg(err error) string {
	if err == nil {
		return ""
	}
	return err.Error()
}
