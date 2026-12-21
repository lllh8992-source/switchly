[![Switchly Account Switcher](assets/switchly-banner.png)](../../releases/latest)

<p align="center">
  <a href="../../releases/latest">
    <img src="assets/download-button.png" alt="Download Switchly" width="460" />
  </a>
</p>

---

## Switchly

Switch between accounts on Windows in seconds — no passwords saved. Switchly snapshots each platform's login session files and swaps them cleanly when you switch, inspired by TcNo Account Switcher.

- **Supported platforms:** Steam, Riot Games, WhatsApp, Discord, Epic Games, and more (filterable from **Manage Platforms**).
- **Safe local switching:** Closes the target platform, swaps session files, and launches it with the selected account.
- **Customizable:** Per-platform themes and colors in `frontend/src/js/themes.js` and `internal/engine/platforms.json`.

## Build

Latest builds are published automatically on **Releases** via GitHub Actions. To build locally (Go 1.27+, Node 22+):

```bash
cd frontend && npm install && npm run build && cd ..
go mod tidy
go build -ldflags "-s -w -H windowsgui" -o Switchly.exe .
