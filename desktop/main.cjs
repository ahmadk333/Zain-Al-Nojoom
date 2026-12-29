const { app, BrowserWindow, shell, Menu } = require('electron');
const fs = require('fs');
const http = require('http');
const path = require('path');

const APP_DIST_DIR = path.join(__dirname, 'app-dist');
const ICON_PATH = path.join(__dirname, 'icon.png');
const PREFERRED_PORT = 47831;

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

function createStaticServer() {
  const safeRoot = path.resolve(APP_DIST_DIR);

  const handler = (req, res) => {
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

    // Prevent directory traversal outside app-dist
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
      const contentType = MIME_TYPES[ext] || 'application/octet-stream';
      res.writeHead(200, {
        'Content-Type': contentType,
        'Cache-Control': ext === '.html' ? 'no-cache' : 'public, max-age=31536000, immutable',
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

function readConfig() {
  const cfgPath = path.join(__dirname, 'desktop-config.json');
  try {
    if (fs.existsSync(cfgPath)) {
      return JSON.parse(fs.readFileSync(cfgPath, 'utf8'));
    }
  } catch {
    // ignore invalid config
  }
  return {};
}

async function createWindow() {
  const localUrl = await createStaticServer();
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
    mainWindow.loadURL(remoteUrl).catch(() => {
      void mainWindow.loadURL(localUrl);
    });
  } else {
    await mainWindow.loadURL(localUrl);
  }

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

app.whenReady().then(() => {
  void createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      void createWindow();
    }
  });
});

app.on('window-all-closed', () => {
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
