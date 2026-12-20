[![Switchly Account Switcher](assets/switchly-banner.png)](../../releases/latest)

<p align="center">
  <a href="../../releases/latest">
    <img src="assets/download-button.png" alt="Download Switchly" width="460" />
  </a>
</p>

---

## Switchly

Switch between accounts on Windows in seconds — **no passwords saved**. Switchly keeps a copy of each platform's own login session files and swaps them cleanly when you switch. Inspired by [TcNo Account Switcher](https://github.com/TcNobo/TcNo-Acc-Switcher).

- **Platforms:** Steam, Riot Games, Epic Games, EA Desktop, Roblox, WhatsApp, Discord and more. Show only the ones you use from **Manage Platforms**.
- **Safe local switching:** closes the platform, swaps the session files, and starts it again with the chosen account. Everything stays on your PC.
- **Looks:** every platform has its own colours and logo, with smooth animations. Choose **Orbs** or **Cards** for your accounts.
- **Languages:** العربية · English · Français (open **⚙ Settings**).

## Download

1. Open the **[latest release](../../releases/latest)**.
2. Get **`Switchly-Setup.exe`** and follow the setup wizard (Next → Install → Finish).
   Prefer no installation? Take **`Switchly.exe`** instead — it runs from any folder.
3. Windows needs Microsoft WebView2, which is already included in Windows 10/11.

> Windows SmartScreen may warn about an unknown publisher because the app is not code-signed. Choose **More info → Run anyway**.

## How to use

1. Sign in to the platform (for example Riot) normally.
2. In Switchly open the platform and press **＋ Add account**, then give the account a name.
3. Sign in with your next account, and repeat.
4. To switch, pick an account and press **Switch to this account**.

### Known limits

Platforms that keep their login in the Windows registry or Credential Manager (notably **Steam's auto-login** and the new Epic launcher) are not fully handled yet. Support is being added platform by platform.

## Build

Builds are published automatically on **Releases** by GitHub Actions. To build locally (Go 1.27+, Node 22+, Windows):

```bash
cd frontend && npm install && npm run build && cd ..
go mod tidy
go build -ldflags "-s -w -H windowsgui" -o Switchly.exe .
```

Colours live in `frontend/src/js/themes.js` and the platform list in `internal/engine/platforms.json`.

## License

GPLv3, like the project that inspired it. See [LICENSE](LICENSE).
