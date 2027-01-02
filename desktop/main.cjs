const { app, BrowserWindow, shell, Menu, ipcMain, session } = require('electron');
const { execFile } = require('child_process');
const fs = require('fs');
const http = require('http');
const https = require('https');
const path = require('path');

const APP_DIST_DIR = path.join(__dirname, 'app-dist');
const ICON_PATH = path.join(__dirname, 'icon.png');
const PRELOAD_PATH = path.join(__dirname, 'preload.cjs');
const PREFERRED_PORT = 47831;
const UPDATE_CHECK_INTERVAL_MS = 5 * 60 * 1000;
const INITIAL_UPDATE_CHECK_DELAY_MS = 3000;
const FOCUS_CHECK_THROTTLE_MS = 60 * 1000;
const MAX_REDIRECTS = 6;
const REQUEST_TIMEOUT_MS = 20000;
const DOWNLOAD_TIMEOUT_MS = 120000;

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.ico': 'image/x-icon',
  '.pdf': 'application/pdf',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.txt': 'text/plain; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
};

let server = null;
let mainWindow = null;
let localUrlGlobal = '';
let updateTimer = null;
let isApplyingUpdate = false;
let latestRemoteUpdate = null;
let autoApplyAttemptedBuildId = '';
let lastCheckAt = 0;

function getLiveDistDir() {
  return path.join(app.getPath('userData'), 'live-dist');
}

function getActiveDistDir() {
  const liveDir = getLiveDistDir();
  if (fs.existsSync(path.join(liveDir, 'index.html'))) {
    return liveDir;
  }
  return APP_DIST_DIR;
}

function readJsonFile(filePath, fallback) {
  try {
    if (fs.existsSync(filePath)) {
      return JSON.parse(fs.readFileSync(filePath, 'utf8'));
    }
  } catch {
    // ignore malformed JSON
  }
  return fallback;
}

function readConfig() {
  return readJsonFile(path.join(__dirname, 'desktop-config.json'), {});
}

function getCurrentVersionInfo() {
  const activeDir = getActiveDistDir();
  const activeMeta = readJsonFile(path.join(activeDir, 'version.json'), null);
  const bundledMeta = readJsonFile(path.join(APP_DIST_DIR, 'version.json'), null);
  const meta = activeMeta || bundledMeta || {};
  const cfg = readConfig();
  return {
    version: typeof meta.version === 'string' ? meta.version : app.getVersion(),
    buildId: typeof meta.buildId === 'string' ? meta.buildId : '',
    shortSha: typeof meta.shortSha === 'string' ? meta.shortSha : '',
    builtAt: typeof meta.builtAt === 'string' ? meta.builtAt : '',
    notes: typeof meta.notes === 'string' ? meta.notes : '',
    githubRepo: typeof cfg.githubRepo === 'string' ? cfg.githubRepo.trim() : '',
    updateChannel:
      typeof cfg.updateChannel === 'string' && cfg.updateChannel.trim()
        ? cfg.updateChannel.trim()
        : 'web-update-latest',
    hasLiveBundle: activeDir === getLiveDistDir(),
  };
}

function getFeedUrls() {
  const cfg = readConfig();
  if (typeof cfg.updateFeedUrl === 'string' && /^https:\/\//i.test(cfg.updateFeedUrl.trim())) {
    const manifestUrl = cfg.updateFeedUrl.trim();
    const zipUrl = manifestUrl.replace(/[^/]+$/, 'zain-web-update.zip');
    return { manifestUrl, zipUrl };
  }
  const repo = typeof cfg.githubRepo === 'string' ? cfg.githubRepo.trim() : '';
  if (!/^[a-zA-Z0-9._-]+\/[a-zA-Z0-9._-]+$/.test(repo)) {
    return null;
  }
  const tag =
    typeof cfg.updateChannel === 'string' && /^[a-zA-Z0-9._-]+$/.test(cfg.updateChannel.trim())
      ? cfg.updateChannel.trim()
      : 'web-update-latest';
  return {
    manifestUrl: `https://github.com/${repo}/releases/download/${tag}/latest-web-version.json`,
    zipUrl: `https://github.com/${repo}/releases/download/${tag}/zain-web-update.zip`,
  };
}

function sendUpdateStatus(payload) {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('zain:update-status', payload);
  }
}

function httpsGetJson(rawUrl, redirectsLeft = MAX_REDIRECTS) {
  return new Promise((resolve, reject) => {
    let parsed;
    try {
      parsed = new URL(rawUrl);
    } catch {
      reject(new Error('Invalid update URL'));
      return;
    }
    if (parsed.protocol !== 'https:') {
      reject(new Error('Only HTTPS update URLs are allowed'));
      return;
    }
    const req = https.get(
      parsed,
      {
        headers: {
          'User-Agent': 'ZainAlNojoomDesktop/' + app.getVersion(),
          Accept: 'application/json',
          'Cache-Control': 'no-cache',
        },
        timeout: REQUEST_TIMEOUT_MS,
      },
      (res) => {
        const status = res.statusCode || 0;
        if ([301, 302, 303, 307, 308].includes(status) && res.headers.location) {
          res.resume();
          if (redirectsLeft <= 0) {
            reject(new Error('Too many redirects'));
            return;
          }
          const nextUrl = new URL(res.headers.location, parsed).toString();
          resolve(httpsGetJson(nextUrl, redirectsLeft - 1));
          return;
        }
        if (status < 200 || status >= 300) {
          res.resume();
          const err = new Error(`HTTP ${status}`);
          err.statusCode = status;
          reject(err);
          return;
        }
        let body = '';
        res.setEncoding('utf8');
        res.on('data', (chunk) => {
          body += chunk;
          if (body.length > 512 * 1024) {
            req.destroy(new Error('Update manifest too large'));
          }
        });
        res.on('end', () => {
          try {
            resolve(JSON.parse(body));
          } catch {
            reject(new Error('Invalid update manifest JSON'));
          }
        });
      }
    );
    req.on('timeout', () => {
      req.destroy(new Error('Update check timed out'));
    });
    req.on('error', reject);
  });
}

function downloadFile(rawUrl, destPath, onProgress, redirectsLeft = MAX_REDIRECTS) {
  return new Promise((resolve, reject) => {
    let parsed;
    try {
      parsed = new URL(rawUrl);
    } catch {
      reject(new Error('Invalid download URL'));
      return;
    }
    if (parsed.protocol !== 'https:') {
      reject(new Error('Only HTTPS downloads are allowed'));
      return;
    }
    const req = https.get(
      parsed,
      {
        headers: {
          'User-Agent': 'ZainAlNojoomDesktop/' + app.getVersion(),
          'Cache-Control': 'no-cache',
        },
        timeout: DOWNLOAD_TIMEOUT_MS,
      },
      (res) => {
        const status = res.statusCode || 0;
        if ([301, 302, 303, 307, 308].includes(status) && res.headers.location) {
          res.resume();
          if (redirectsLeft <= 0) {
            reject(new Error('Too many redirects while downloading update'));
            return;
          }
          const nextUrl = new URL(res.headers.location, parsed).toString();
          resolve(downloadFile(nextUrl, destPath, onProgress, redirectsLeft - 1));
          return;
        }
        if (status < 200 || status >= 300) {
          res.resume();
          reject(new Error(`Download failed (HTTP ${status})`));
          return;
        }
        const total = Number(res.headers['content-length'] || 0);
        let received = 0;
        let lastPct = -1;
        const file = fs.createWriteStream(destPath);
        res.on('data', (chunk) => {
          received += chunk.length;
          if (total > 0 && typeof onProgress === 'function') {
            const pct = Math.min(99, Math.round((received / total) * 100));
            if (pct !== lastPct) {
              lastPct = pct;
              onProgress(pct);
            }
          }
        });
        res.pipe(file);
        file.on('finish', () => {
          file.close(() => resolve());
        });
        file.on('error', (err) => {
          fs.unlink(destPath, () => {});
          reject(err);
        });
      }
    );
    req.on('timeout', () => {
      req.destroy(new Error('Download timed out'));
    });
    req.on('error', (err) => {
      fs.unlink(destPath, () => {});
      reject(err);
    });
  });
}

function escapePowerShellSingleQuoted(value) {
  return String(value).replace(/'/g, "''");
}

function extractZip(zipPath, destDir) {
  return new Promise((resolve, reject) => {
    if (process.platform === 'win32') {
      const psCmd = `Expand-Archive -LiteralPath '${escapePowerShellSingleQuoted(zipPath)}' -DestinationPath '${escapePowerShellSingleQuoted(destDir)}' -Force`;
      execFile(
        'powershell.exe',
        ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', psCmd],
        { windowsHide: true, timeout: 120000 },
        (err) => (err ? reject(err) : resolve())
      );
    } else {
      execFile('unzip', ['-o', '-q', zipPath, '-d', destDir], { timeout: 120000 }, (err) =>
        err ? reject(err) : resolve()
      );
    }
  });
}

function findIndexHtmlRoot(extractDir) {
  if (fs.existsSync(path.join(extractDir, 'index.html'))) {
    return extractDir;
  }
  const entries = fs.readdirSync(extractDir, { withFileTypes: true });
  for (const entry of entries) {
    if (entry.isDirectory()) {
      const candidate = path.join(extractDir, entry.name);
      if (fs.existsSync(path.join(candidate, 'index.html'))) {
        return candidate;
      }
    }
  }
  return null;
}

function isUpdateNewer(current, remote) {
  if (!remote || typeof remote !== 'object') return false;
  const remoteBuild = typeof remote.buildId === 'string' ? remote.buildId.trim() : '';
  if (!remoteBuild) return false;
  if (current.buildId && remoteBuild === current.buildId) return false;
  if (current.builtAt && typeof remote.builtAt === 'string') {
    const curMs = Date.parse(current.builtAt);
    const remMs = Date.parse(remote.builtAt);
    if (!Number.isNaN(curMs) && !Number.isNaN(remMs) && remMs <= curMs) {
      return false;
    }
  }
  return true;
}

async function checkForUpdatesInternal(silent = false) {
  if (isApplyingUpdate) {
    return { status: 'downloading', remote: latestRemoteUpdate };
  }
  const feeds = getFeedUrls();
  if (!feeds) {
    return {
      status: 'not-configured',
      message: 'GitHub update repo is not configured in this build.',
    };
  }
  lastCheckAt = Date.now();
  try {
    const urlWithBust = `${feeds.manifestUrl}${feeds.manifestUrl.includes('?') ? '&' : '?'}t=${Date.now()}`;
    const remote = await httpsGetJson(urlWithBust);
    const current = getCurrentVersionInfo();
    if (isUpdateNewer(current, remote)) {
      latestRemoteUpdate = {
        version: typeof remote.version === 'string' ? remote.version : current.version,
        buildId: remote.buildId,
        shortSha:
          typeof remote.shortSha === 'string' ? remote.shortSha : String(remote.buildId).slice(0, 7),
        builtAt: typeof remote.builtAt === 'string' ? remote.builtAt : '',
        notes: typeof remote.notes === 'string' ? remote.notes : '',
        zipUrl:
          typeof remote.zipUrl === 'string' && /^https:\/\//i.test(remote.zipUrl)
            ? remote.zipUrl
            : feeds.zipUrl,
      };
      sendUpdateStatus({ status: 'available', remote: latestRemoteUpdate });
      // Automatically download, apply, and reload in-window (keeping active login intact).
      // Guard by buildId so a transient network error never triggers a tight retry loop.
      if (latestRemoteUpdate.buildId && latestRemoteUpdate.buildId !== autoApplyAttemptedBuildId && !isApplyingUpdate) {
        autoApplyAttemptedBuildId = latestRemoteUpdate.buildId;
        setTimeout(() => {
          if (!isApplyingUpdate && latestRemoteUpdate) {
            void applyUpdateInternal();
          }
        }, 1200);
      }
      return { status: 'available', remote: latestRemoteUpdate };
    }
    latestRemoteUpdate = null;
    if (!silent) {
      sendUpdateStatus({ status: 'up-to-date' });
    }
    return { status: 'up-to-date' };
  } catch (err) {
    const statusCode = err && err.statusCode;
    const message =
      statusCode === 404
        ? 'No web update release found yet (or repository is private).'
        : err instanceof Error
          ? err.message
          : 'Could not check GitHub for updates.';
    if (!silent) {
      sendUpdateStatus({ status: 'error', message });
    }
    return { status: 'error', message };
  }
}

async function clearWebAssetCaches() {
  // Clear ONLY Service Worker registrations, Cache Storage, and HTTP asset cache.
  // Never touches localStorage, sessionStorage, IndexedDB, cookies, or user login/data.
  try {
    await session.defaultSession.clearStorageData({
      storages: ['serviceworkers', 'cachestorage'],
    });
  } catch {
    // ignore
  }
  try {
    await session.defaultSession.clearCache();
  } catch {
    // ignore
  }
}

async function applyUpdateInternal() {
  if (isApplyingUpdate) return { ok: false, message: 'Update is already in progress.' };
  const feeds = getFeedUrls();
  if (!feeds) return { ok: false, message: 'Update feed is not configured.' };

  if (!latestRemoteUpdate) {
    const check = await checkForUpdatesInternal(true);
    if (check.status !== 'available' || !latestRemoteUpdate) {
      return { ok: false, message: check.message || 'Already up to date.' };
    }
  }

  isApplyingUpdate = true;
  const userData = app.getPath('userData');
  const tempZip = path.join(app.getPath('temp'), `zain-web-update-${Date.now()}.zip`);
  const stagingDir = path.join(userData, 'live-dist-staging');
  const liveDir = getLiveDistDir();
  const prevDir = path.join(userData, 'live-dist-prev');

  try {
    sendUpdateStatus({ status: 'downloading', progress: 0, remote: latestRemoteUpdate });
    const zipUrl = `${latestRemoteUpdate.zipUrl}${latestRemoteUpdate.zipUrl.includes('?') ? '&' : '?'}t=${Date.now()}`;
    await downloadFile(zipUrl, tempZip, (pct) => {
      sendUpdateStatus({ status: 'downloading', progress: pct, remote: latestRemoteUpdate });
    });

    sendUpdateStatus({ status: 'applying', progress: 100, remote: latestRemoteUpdate });
    fs.rmSync(stagingDir, { recursive: true, force: true });
    fs.mkdirSync(stagingDir, { recursive: true });
    await extractZip(tempZip, stagingDir);

    const extractedRoot = findIndexHtmlRoot(stagingDir);
    if (!extractedRoot) {
      throw new Error('Downloaded update archive did not contain index.html');
    }

    // Ensure version.json exists inside the updated bundle
    const versionFile = path.join(extractedRoot, 'version.json');
    if (!fs.existsSync(versionFile)) {
      fs.writeFileSync(versionFile, JSON.stringify(latestRemoteUpdate, null, 2), 'utf8');
    }

    // Atomic-style directory swap so a failed update never breaks the existing app
    fs.rmSync(prevDir, { recursive: true, force: true });
    if (fs.existsSync(liveDir)) {
      fs.renameSync(liveDir, prevDir);
    }
    try {
      fs.renameSync(extractedRoot, liveDir);
    } catch (swapErr) {
      if (fs.existsSync(prevDir) && !fs.existsSync(liveDir)) {
        fs.renameSync(prevDir, liveDir);
      }
      throw swapErr;
    }
    fs.rmSync(prevDir, { recursive: true, force: true });
    fs.rmSync(stagingDir, { recursive: true, force: true });
    fs.rmSync(tempZip, { force: true });

    latestRemoteUpdate = null;

    await clearWebAssetCaches();

    isApplyingUpdate = false;
    if (mainWindow && !mainWindow.isDestroyed() && localUrlGlobal) {
      const currentUrl = mainWindow.webContents.getURL() || '';
      mainWindow.webContents.once('did-finish-load', () => {
        sendUpdateStatus({ status: 'up-to-date' });
      });
      if (currentUrl.startsWith(localUrlGlobal)) {
        // Same-origin cache-bypassing reload keeps sessionStorage (active login) intact
        mainWindow.webContents.reloadIgnoringCache();
      } else {
        await mainWindow.loadURL(localUrlGlobal, {
          extraHeaders: 'pragma: no-cache\nCache-Control: no-cache, no-store, must-revalidate\n',
        });
      }
    }
    return { ok: true };
  } catch (err) {
    isApplyingUpdate = false;
    fs.rmSync(tempZip, { force: true });
    fs.rmSync(stagingDir, { recursive: true, force: true });
    const message = err instanceof Error ? err.message : 'Failed to apply update.';
    sendUpdateStatus({ status: 'error', message });
    return { ok: false, message };
  }
}

function createStaticServer() {
  const handler = (req, res) => {
    const safeRoot = path.resolve(getActiveDistDir());
    const rawUrl = (req.url || '/').split('?')[0].split('#')[0];
    let decodedPath;
    try {
      decodedPath = decodeURIComponent(rawUrl);
    } catch {
      res.writeHead(400);
      res.end('Bad Request');
      return;
    }

    const relPath = decodedPath === '/' ? 'index.html' : decodedPath.replace(/^\/+/, '');
    let filePath = path.resolve(safeRoot, relPath);

    // Prevent directory traversal outside active dist folder
    if (filePath !== safeRoot && !filePath.startsWith(safeRoot + path.sep)) {
      res.writeHead(403);
      res.end('Forbidden');
      return;
    }

    fs.stat(filePath, (err, stats) => {
      if (err || !stats.isFile()) {
        // SPA fallback to index.html for routes without a file extension
        if (!path.extname(relPath)) {
          filePath = path.join(safeRoot, 'index.html');
        } else {
          res.writeHead(404);
          res.end('Not Found');
          return;
        }
      }

      const ext = path.extname(filePath).toLowerCase();
      const baseName = path.basename(filePath).toLowerCase();
      const normalizedRel = path.relative(safeRoot, filePath).replace(/\\/g, '/').toLowerCase();
      const isHashedAsset = normalizedRel.startsWith('assets/');
      const contentType = MIME_TYPES[ext] || 'application/octet-stream';
      const noCache =
        !isHashedAsset ||
        ext === '.html' ||
        ext === '.webmanifest' ||
        baseName === 'version.json' ||
        baseName === 'sw.js' ||
        baseName === 'registersw.js' ||
        baseName.startsWith('workbox-');
      res.writeHead(200, {
        'Content-Type': contentType,
        'Cache-Control': noCache
          ? 'no-cache, no-store, must-revalidate'
          : 'public, max-age=31536000, immutable',
      });
      fs.createReadStream(filePath).pipe(res);
    });
  };

  return new Promise((resolve, reject) => {
    const srv = http.createServer(handler);
    srv.on('error', (err) => {
      if (err.code === 'EADDRINUSE') {
        const fallback = http.createServer(handler);
        fallback.listen(0, '127.0.0.1', () => {
          server = fallback;
          const addr = fallback.address();
          resolve(`http://127.0.0.1:${addr.port}`);
        });
        fallback.on('error', reject);
      } else {
        reject(err);
      }
    });
    srv.listen(PREFERRED_PORT, '127.0.0.1', () => {
      server = srv;
      const addr = srv.address();
      resolve(`http://127.0.0.1:${addr.port}`);
    });
  });
}

function registerIpcHandlers() {
  ipcMain.handle('zain:get-info', () => ({
    ...getCurrentVersionInfo(),
    updateAvailable: Boolean(latestRemoteUpdate),
    remoteUpdate: latestRemoteUpdate,
  }));

  ipcMain.handle('zain:check-updates', () => checkForUpdatesInternal(false));
  ipcMain.handle('zain:apply-update', () => applyUpdateInternal());
}

async function createWindow() {
  const localUrl = await createStaticServer();
  localUrlGlobal = localUrl;
  const cfg = readConfig();
  const remoteUrl =
    typeof cfg.remoteUrl === 'string' && /^https?:\/\//i.test(cfg.remoteUrl.trim())
      ? cfg.remoteUrl.trim()
      : '';

  mainWindow = new BrowserWindow({
    width: 1360,
    height: 860,
    minWidth: 900,
    minHeight: 600,
    title: 'Zain Al Nojoom',
    icon: fs.existsSync(ICON_PATH) ? ICON_PATH : undefined,
    backgroundColor: '#143042',
    autoHideMenuBar: true,
    webPreferences: {
      preload: fs.existsSync(PRELOAD_PATH) ? PRELOAD_PATH : undefined,
      nodeIntegration: false,
      contextIsolation: true,
      webSecurity: true,
      sandbox: true,
    },
  });

  Menu.setApplicationMenu(null);

  // Open external links (Google Maps, Google Sheets, PDFs on external domains) in the system browser
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//i.test(url) && !url.startsWith(localUrl)) {
      void shell.openExternal(url);
      return { action: 'deny' };
    }
    return { action: 'allow' };
  });

  if (remoteUrl) {
    mainWindow.loadURL(remoteUrl).catch(async () => {
      await clearWebAssetCaches();
      void mainWindow.loadURL(localUrl);
    });
  } else {
    await clearWebAssetCaches();
    await mainWindow.loadURL(localUrl);
  }

  // Silently check GitHub Releases for a newer live app bundle shortly after startup and periodically
  if (!remoteUrl) {
    setTimeout(() => {
      void checkForUpdatesInternal(true);
    }, INITIAL_UPDATE_CHECK_DELAY_MS);
    if (updateTimer) clearInterval(updateTimer);
    updateTimer = setInterval(() => {
      void checkForUpdatesInternal(true);
    }, UPDATE_CHECK_INTERVAL_MS);
    mainWindow.on('focus', () => {
      if (Date.now() - lastCheckAt >= FOCUS_CHECK_THROTTLE_MS) {
        void checkForUpdatesInternal(true);
      }
    });
  }

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

app.whenReady().then(() => {
  registerIpcHandlers();
  void createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      void createWindow();
    }
  });
});

app.on('window-all-closed', () => {
  if (updateTimer) {
    clearInterval(updateTimer);
    updateTimer = null;
  }
  if (server) {
    try {
      server.close();
    } catch {
      // ignore
    }
    server = null;
  }
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
