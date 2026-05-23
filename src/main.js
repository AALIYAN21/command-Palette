const { app, BrowserWindow, globalShortcut, ipcMain, shell, clipboard, Tray, Menu, nativeImage, screen } = require('electron');
const path = require('path');
const { exec } = require('child_process');
const os = require('os');
const fs = require('fs');

let mainWindow = null;
let tray = null;
const isDev = process.argv.includes('--dev');

// ─── Icon helper ──────────────────────────────────────────────────────────────
function getIconPath(name) {
  // Works both in dev and in packaged app
  const base = app.isPackaged
    ? path.join(process.resourcesPath, 'assets')
    : path.join(__dirname, '..', 'assets');
  return path.join(base, name);
}

// ─── Window Creation ──────────────────────────────────────────────────────────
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
    // Vibrancy on macOS
    ...(process.platform === 'darwin' ? { vibrancy: 'under-window', visualEffectState: 'active' } : {}),
    icon: fs.existsSync(iconPath) ? iconPath : undefined,
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      preload: path.join(__dirname, 'preload.js'),
    },
  });

  mainWindow.loadFile(path.join(__dirname, 'index.html'));

  mainWindow.on('blur', () => {
    if (!isDev) hideWindow();
  });

  mainWindow.on('close', (e) => {
    e.preventDefault();
    hideWindow();
  });
}

function showWindow() {
  if (!mainWindow) createWindow();
  const display = screen.getPrimaryDisplay();
  const { width, height } = display.workAreaSize;
  mainWindow.setPosition(
    Math.round((width - 700) / 2),
    Math.round(height * 0.20)
  );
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

// ─── App Ready ────────────────────────────────────────────────────────────────
app.whenReady().then(() => {
  createWindow();

  // Global shortcut
  const shortcut = process.platform === 'darwin' ? 'Option+Space' : 'Alt+Space';
  const registered = globalShortcut.register(shortcut, toggleWindow);
  if (!registered) {
    // Fallback shortcut
    globalShortcut.register('Alt+F1', toggleWindow);
  }

  // Tray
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
    tray.setToolTip('Command Palette  •  Alt+Space');
    tray.on('click', toggleWindow);
    tray.on('double-click', showWindow);

    const menu = Menu.buildFromTemplate([
      { label: '⌘  Show  (Alt+Space)', click: showWindow },
      { type: 'separator' },
      {
        label: 'Launch on startup', type: 'checkbox', checked: false,
        click: (item) => app.setLoginItemSettings({
          openAtLogin: true,
          path: process.execPath
        })
      },
      { type: 'separator' },
      { label: 'Quit', click: () => app.exit(0) },
    ]);
    tray.setContextMenu(menu);
  } catch (e) {
    console.error('Tray error:', e.message);
  }
});

app.on('will-quit', () => globalShortcut.unregisterAll());

// ─── IPC ──────────────────────────────────────────────────────────────────────
ipcMain.handle('hide-window', () => hideWindow());

ipcMain.handle('get-system-info', () => ({
  platform: process.platform,
  hostname: os.hostname(),
  username: os.userInfo().username,
  homeDir: os.homedir(),
  arch: os.arch(),
  release: os.release(),
  totalMem: Math.round(os.totalmem() / 1024 / 1024 / 1024) + ' GB',
  freeMem: Math.round(os.freemem() / 1024 / 1024 / 1024) + ' GB',
}));

ipcMain.handle('run-command', async (_, cmd) => {
  return new Promise((resolve) => {
    exec(cmd, { timeout: 10000, shell: true }, (err, stdout, stderr) => {
      resolve({ success: !err, output: stdout || stderr || err?.message || '' });
    });
  });
});

ipcMain.handle('open-url', (_, url) => shell.openExternal(url));
ipcMain.handle('open-path', (_, p) => shell.openPath(p));
ipcMain.handle('copy-to-clipboard', (_, text) => clipboard.writeText(text));
ipcMain.handle('get-clipboard', () => clipboard.readText());

ipcMain.handle('search-files', async (_, query) => {
  return new Promise((resolve) => {
    const home = os.homedir();
    let cmd;
    if (process.platform === 'win32') {
      cmd = `dir /s /b "${home}\\*${query}*" 2>nul | head -20`;
    } else if (process.platform === 'darwin') {
      cmd = `mdfind -name "${query}" 2>/dev/null | head -20`;
    } else {
      cmd = `find "${home}" -iname "*${query}*" -maxdepth 6 2>/dev/null | head -20`;
    }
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

ipcMain.handle('scroll-results', (_, delta) => {
  mainWindow?.webContents.sendInputEvent({ type: 'mouseWheel', x: 350, y: 300, deltaX: 0, deltaY: delta * -120 });
});
