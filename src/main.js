const {
  app, BrowserWindow, globalShortcut, ipcMain,
  shell, clipboard, Tray, Menu, nativeImage, screen
} = require('electron');
const path = require('path');
const { exec } = require('child_process');
const os = require('os');
const fs = require('fs');

// ── App identity ──────────────────────────────────────────────────────────────
app.setName('Halcyon');

let mainWindow = null;
let tray = null;
const isDev = process.argv.includes('--dev');

// ── Icon helper ───────────────────────────────────────────────────────────────
function getIconPath(name) {
  const base = app.isPackaged
    ? path.join(process.resourcesPath, 'assets')
    : path.join(__dirname, '..', 'assets');
  return path.join(base, name);
}

// ── Window ────────────────────────────────────────────────────────────────────
function createWindow() {
  const iconPath = getIconPath('icon.png');

  mainWindow = new BrowserWindow({
    width: 700,
    height: 540,
    frame: false,
    transparent: true,
    resizable: false,
    show: false,
    skipTaskbar: true,
    alwaysOnTop: true,
    hasShadow: true,
    title: 'Halcyon',
    ...(process.platform === 'darwin'
      ? { vibrancy: 'under-window', visualEffectState: 'active' }
      : {}),
    icon: fs.existsSync(iconPath) ? iconPath : undefined,
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      preload: path.join(__dirname, 'preload.js'),
    },
  });

  mainWindow.loadFile(path.join(__dirname, 'index.html'));

  mainWindow.on('blur', () => { if (!isDev) hideWindow(); });
  mainWindow.on('close', (e) => { e.preventDefault(); hideWindow(); });
}

function showWindow() {
  if (!mainWindow) createWindow();
  const display = screen.getPrimaryDisplay();
  const { width, height } = display.workAreaSize;
  mainWindow.setPosition(Math.round((width - 700) / 2), Math.round(height * 0.20));
  mainWindow.show();
  mainWindow.focus();
  mainWindow.webContents.send('window-shown');
}

function hideWindow() {
  if (mainWindow) {
    mainWindow.hide();
    mainWindow.webContents.send('window-hidden');
  }
}

function toggleWindow() {
  if (mainWindow && mainWindow.isVisible()) hideWindow();
  else showWindow();
}

// ── App Ready ─────────────────────────────────────────────────────────────────
app.whenReady().then(() => {
  createWindow();

  // ── Auto-start with Windows (guaranteed) ──
  // This runs every launch so it re-registers if user clears startup
  if (process.platform === 'win32' && app.isPackaged) {
    app.setLoginItemSettings({
      openAtLogin: true,
      name: 'Halcyon',
      path: process.execPath,
      args: [],
    });
  }

  // ── Global shortcut: Alt+Space ──
  const shortcut = process.platform === 'darwin' ? 'Option+Space' : 'Alt+Space';
  if (!globalShortcut.register(shortcut, toggleWindow)) {
    // Fallback if Alt+Space is taken
    globalShortcut.register('Alt+F1', toggleWindow);
  }

  // ── System Tray ──
  try {
    const iconPath = getIconPath('tray.png');
    let icon;
    if (fs.existsSync(iconPath)) {
      icon = nativeImage.createFromPath(iconPath);
      if (process.platform === 'win32') icon = icon.resize({ width: 16, height: 16 });
    } else {
      icon = nativeImage.createEmpty();
    }

    tray = new Tray(icon);
    tray.setToolTip('Halcyon — Windows Action Center\nAlt+Space to open');
    tray.on('click', toggleWindow);
    tray.on('double-click', showWindow);

    const menu = Menu.buildFromTemplate([
      { label: 'Halcyon — Windows Action Center', enabled: false },
      { type: 'separator' },
      { label: '⌘  Open  (Alt+Space)',  click: showWindow },
      { type: 'separator' },
      {
        label: 'Launch on startup',
        type: 'checkbox',
        // Reflect current state
        checked: (() => {
          try {
            return app.getLoginItemSettings().openAtLogin;
          } catch { return false; }
        })(),
        click: (item) => {
          app.setLoginItemSettings({ openAtLogin: item.checked, name: 'Halcyon' });
        }
      },
      { type: 'separator' },
      { label: 'About Halcyon v1.0.0',  enabled: false },
      { label: 'Quit Halcyon',           click: () => app.exit(0) },
    ]);

    tray.setContextMenu(menu);
  } catch (e) {
    console.error('Tray init error:', e.message);
  }
});

app.on('will-quit', () => globalShortcut.unregisterAll());

// ── IPC handlers ──────────────────────────────────────────────────────────────
ipcMain.handle('hide-window', () => hideWindow());

ipcMain.handle('get-system-info', () => ({
  appName:  'Halcyon — Windows Action Center',
  version:  app.getVersion(),
  platform: process.platform,
  hostname: os.hostname(),
  username: os.userInfo().username,
  homeDir:  os.homedir(),
  arch:     os.arch(),
  release:  os.release(),
  totalMem: Math.round(os.totalmem() / 1024 / 1024 / 1024) + ' GB',
  freeMem:  Math.round(os.freemem()  / 1024 / 1024 / 1024) + ' GB',
}));

ipcMain.handle('run-command', async (_, cmd) => {
  return new Promise((resolve) => {
    exec(cmd, { timeout: 10000, shell: true }, (err, stdout, stderr) => {
      resolve({ success: !err, output: stdout || stderr || err?.message || '' });
    });
  });
});

ipcMain.handle('open-url',          (_, url)  => shell.openExternal(url));
ipcMain.handle('open-path',         (_, p)    => shell.openPath(p));
ipcMain.handle('copy-to-clipboard', (_, text) => clipboard.writeText(text));
ipcMain.handle('get-clipboard',     ()        => clipboard.readText());

ipcMain.handle('search-files', async (_, query) => {
  return new Promise((resolve) => {
    const home = os.homedir();
    const cmd = process.platform === 'win32'
      ? `dir /s /b "${home}\\*${query}*" 2>nul`
      : process.platform === 'darwin'
        ? `mdfind -name "${query}" 2>/dev/null | head -20`
        : `find "${home}" -iname "*${query}*" -maxdepth 6 2>/dev/null | head -20`;

    exec(cmd, { timeout: 5000, shell: true }, (err, stdout) => {
      const files = stdout.split('\n').filter(Boolean).slice(0, 15)
        .map(f => ({ path: f.trim(), name: path.basename(f.trim()) }));
      resolve(files);
    });
  });
});

ipcMain.handle('calc-expression', (_, expr) => {
  try {
    const sanitized = expr.replace(/[^0-9+\-*/.()%\s]/g, '');
    if (!sanitized || sanitized.length < 2) return null;
    const result = Function('"use strict"; return (' + sanitized + ')')();
    return isFinite(result) ? +result.toFixed(10).replace(/\.?0+$/, '') : null;
  } catch { return null; }
});
