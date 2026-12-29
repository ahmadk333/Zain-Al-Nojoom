# Zain Al Nojoom Desktop Software (.exe)

This repository automatically builds installable **Windows desktop software** AND a fast **live in-app update feed** using GitHub Actions whenever code is pushed to GitHub.

## 1. Download & Install (Once)
1. Open this repository on GitHub.
2. Click **Releases** on the right side of the repo page (or **Actions → latest green run → Artifacts**).
3. Download either executable:
   - **`Zain-Al-Nojoom-Setup-1.0.0-x64.exe`** — full Windows installer (Desktop & Start Menu shortcuts)
   - **`Zain-Al-Nojoom-Portable-1.0.0-x64.exe`** — standalone portable app (no install needed)

## 2. Automatic Updates Without Reinstalling
After installing the desktop software once, **you do not need to reinstall the `.exe` for future changes**:
1. Make your changes and push them to GitHub (`main` / `master`).
2. GitHub Actions automatically builds a small live update bundle (`zain-web-update.zip` + `latest-web-version.json`) in ~30 seconds and publishes it to the **`web-update-latest`** release.
3. Your installed desktop app checks GitHub automatically (on startup, every 15 minutes, or anytime via **Settings → Check for updates**).
4. When a new version is found, an **Update available** popup appears — click **Update now** and it downloads, swaps the app files safely (keeping all your data, trips, documents, and settings untouched), and reloads automatically.

> **Important:** The GitHub repository must be **Public** so the desktop software can check and download updates from GitHub Releases without requiring a token. Your business data (trips, trucks, drivers, documents) is stored securely in Firebase and your local PC — never inside GitHub.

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
