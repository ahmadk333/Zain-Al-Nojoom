# Download Zain Al Nojoom Desktop Software (.exe)

This repository automatically builds installable **Windows desktop software** using GitHub Actions whenever code is pushed to GitHub.

## 1. Download from GitHub (Easiest — no coding needed)
1. Open this repository on GitHub.
2. Click the **Actions** tab at the top.
3. Click the latest **Build Zain Al Nojoom Desktop Software** workflow run (wait ~2–3 minutes until it turns green).
4. Scroll down to **Artifacts** and download **Zain-Al-Nojoom-Windows-Software**.
5. Unzip it and run either:
   - **`Zain-Al-Nojoom-Setup-1.0.0-x64.exe`** — full Windows installer (Desktop & Start Menu shortcuts)
   - **`Zain-Al-Nojoom-Portable-1.0.0-x64.exe`** — standalone portable app (no install needed)

## 2. Optional: Live Online Updates Inside the Installed Software
By default, the desktop app runs completely offline from its built-in bundle and still syncs your data to Firebase whenever internet is available.

If you want the installed app to load your published web URL when online (so app updates arrive automatically without re-downloading), put your published URL into `desktop/desktop-config.json`:

```json
{
  "remoteUrl": "https://your-published-url"
}
```

When offline, it automatically falls back to the built-in offline app.

## 3. Build Locally on Windows
```bash
npm install
npm run build
xcopy /E /I /Y dist desktop\app-dist
copy /Y public\pwa-512x512.png desktop\icon.png
cd desktop
npm install
npm run dist:win
```
Your `.exe` files will appear in `desktop/release/`.
