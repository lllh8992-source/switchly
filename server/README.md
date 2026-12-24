# Switchly control server

A free Cloudflare Worker. It lets you block an admin instantly and see sales live.

1. Install Node, then in this folder run: `npx wrangler login`
2. `npx wrangler kv namespace create SW`  → copy the `id` into `wrangler.toml`
3. `npx wrangler deploy`  → it prints your address, e.g. `https://switchly-control.YOURNAME.workers.dev`
4. Put that address (one line, no slash at the end) in `internal/app/SERVER`, push, and release a new version.

Open the address in a browser, paste your owner key, and you get the control panel.
The owner key never leaves your browser or the app: every request is signed with it.
