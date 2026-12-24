[![Switchly Account Switcher](assets/switchly-banner.png)](../../releases/latest)

<p align="center">
  <a href="../../releases/latest">
    <img src="assets/download-button.png" alt="Download Switchly" width="460" />
  </a>
</p>

---

## Switchly

Switch between accounts on Windows in seconds — **no passwords saved**. Switchly keeps a copy of each platform's own login session files and swaps them cleanly when you switch.

- **Platforms:** Steam, Riot Games, Epic Games, EA Desktop, Roblox, WhatsApp, Discord and more. Show only the ones you use from **Manage Platforms**.
- **Safe local switching:** closes the platform, swaps the session files, and starts it again with the chosen account. Everything stays on your PC.
- **Looks:** every platform has its own colours and logo, with smooth animations. Choose **Orbs** or **Cards** for your accounts.
- **Interface:** choose how the home screen looks — *Quick switch*, *Orbit*, *Bento*, *Posters* or *Classic* — in **⚙ Settings → Interface**. Switch accounts straight from the home screen.
- **Backgrounds:** pick *Default*, *Aurora*, *Space* or *Neon grid*, or add your own picture, from **⚙ Settings → Backgrounds**.
- **Languages:** العربية · English · Français (open **⚙ Settings**).
- **Automatic updates:** Switchly checks GitHub when it starts. If a newer release exists it downloads it by itself and offers a one-click restart. You can also use **⚙ Settings → Check for updates**.

## Free and Pro

Switchly is free with up to **5 accounts** and one home screen. **Switchly Pro** removes the limit and unlocks all home screens, backgrounds and a richer animated look. A Pro key works on **one PC only**: open **⚙ Settings → Plan → Enter key**, send your *machine code* to the seller, and paste the key you get back.

## Download

1. Open the **[latest release](../../releases/latest)**.
2. Get **`Switchly-Setup.exe`** and follow the setup wizard (Next → Install → Finish).
   Prefer no installation? Take **`Switchly.exe`** instead — it runs from any folder.
3. Windows needs Microsoft WebView2, which is already included in Windows 10/11.

> Windows SmartScreen may warn about an unknown publisher because the app is not code-signed. Choose **More info → Run anyway**.

## How to use

1. In Switchly open the platform and press **＋ Add account**. The platform restarts on its login screen.
2. Sign in with the account you want to add, then come back to Switchly and press **Save account** and give it a name.
3. Repeat for every account. To switch, pick an account and press **Switch to this account**.
4. For **Steam**, tick *Remember me* when you sign in so Steam keeps the account.

### Known limits

Platforms that keep their login in the Windows registry or Credential Manager (for example the new Epic launcher) are not fully handled yet. Steam accounts rely on Steam's own *Remember me*. Support is being added platform by platform.

## Build

Builds are published automatically on **Releases** by GitHub Actions. To build locally (Go 1.27+, Node 22+, Windows):

```bash
cd frontend && npm install && npm run build && cd ..
go mod tidy
go build -ldflags "-s -w -H windowsgui" -o Switchly.exe .
```

The version number comes from `internal/app/VERSION`. Tag builds (`v1.0.7`) write it automatically.

## License keys (for the owner)

The app contains only a **public** key, so keys cannot be forged from the source. The private **admin key** is never stored in this repository. Enter it once under **⚙ Settings → Plan → Enter key** to open the **Admin panel**, paste a buyer's machine code and press **Generate key**.

## Control server (optional)
`server/` holds a free Cloudflare Worker that lets the owner block an admin instantly and see sales live. Setup steps are in `server/README.md`. Put its address in `internal/app/SERVER`; leave the file empty to run fully offline.
