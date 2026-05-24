const {
  app, BrowserWindow, globalShortcut, ipcMain,
  shell, clipboard, Tray, Menu, nativeImage, screen
} = require('electron');
const nodePath = require('path');
const { exec, execSync, spawnSync } = require('child_process');
const os = require('os');
const fs = require('fs');

app.setName('Halcyon');

// ── Autostart ─────────────────────────────────────────────────────────────────

function registerAutostart() {
  if (process.platform !== 'win32') {
    app.setLoginItemSettings({ openAtLogin: true, name: 'Halcyon' });
    return;
  }

  const exePath = process.execPath;
  const logFile = nodePath.join(os.tmpdir(), 'halcyon-autostart.log');

  function log(msg) {
    try { fs.appendFileSync(logFile, `[${new Date().toISOString()}] ${msg}\n`); } catch {}
  }

  log(`registerAutostart called. exePath=${exePath}`);

  // ── Method 1: Startup folder shortcut ──────────────────────────────────────
  // Most reliable method — works for ALL account types including built-in
  // Administrator, bypasses Run key restrictions and UAC policies entirely.
  // %APPDATA%\Microsoft\Windows\Start Menu\Programs\Startup\Halcyon.lnk
  try {
    const startupDir = nodePath.join(
      os.homedir(),
      'AppData', 'Roaming', 'Microsoft', 'Windows',
      'Start Menu', 'Programs', 'Startup'
    );
    const lnkPath = nodePath.join(startupDir, 'Halcyon.lnk');

    // Use PowerShell WScript.Shell to create a proper .lnk shortcut
    const ps = `
$ws = New-Object -ComObject WScript.Shell
$s  = $ws.CreateShortcut('${lnkPath.replace(/\\/g, '\\\\')}')
$s.TargetPath       = '${exePath.replace(/\\/g, '\\\\')}' 
$s.WorkingDirectory = '${nodePath.dirname(exePath).replace(/\\/g, '\\\\')}'
$s.Description      = 'Halcyon Windows Action Center'
$s.Save()
`.trim();

    const r1 = spawnSync('powershell', [
      '-NoProfile', '-NonInteractive', '-WindowStyle', 'Hidden', '-Command', ps
    ], { windowsHide: true, timeout: 8000, encoding: 'utf8' });

    log(`startup shortcut: status=${r1.status} path=${lnkPath} stdout=${r1.stdout} stderr=${r1.stderr}`);

    if (r1.status === 0 && fs.existsSync(lnkPath)) {
      log('startup shortcut created successfully');
    }
  } catch (e) {
    log(`startup shortcut threw: ${e.message}`);
  }

  // ── Method 2: Registry Run key (belt-and-suspenders) ──────────────────────
  try {
    const r2 = spawnSync('reg', [
      'add',
      'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Run',
      '/v', 'Halcyon',
      '/t', 'REG_SZ',
      '/d', exePath,
      '/f'
    ], { windowsHide: true, timeout: 5000, encoding: 'utf8' });

    log(`reg add: status=${r2.status} stdout=${r2.stdout?.trim()} stderr=${r2.stderr?.trim()}`);
  } catch (e) {
    log(`reg add threw: ${e.message}`);
  }

  log('registerAutostart done');
  return logFile;
}

function unregisterAutostart() {
  if (process.platform !== 'win32') {
    app.setLoginItemSettings({ openAtLogin: false });
    return;
  }
  // Remove startup folder shortcut
  try {
    const lnkPath = nodePath.join(
      os.homedir(), 'AppData', 'Roaming', 'Microsoft', 'Windows',
      'Start Menu', 'Programs', 'Startup', 'Halcyon.lnk'
    );
    if (fs.existsSync(lnkPath)) fs.unlinkSync(lnkPath);
  } catch {}
  // Remove registry Run key
  spawnSync('reg', ['delete',
    'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Run',
    '/v', 'Halcyon', '/f'], { windowsHide: true });
}

function isAutostartEnabled() {
  if (process.platform !== 'win32') return app.getLoginItemSettings().openAtLogin;
  // Check startup folder first (primary method)
  try {
    const lnkPath = nodePath.join(
      os.homedir(), 'AppData', 'Roaming', 'Microsoft', 'Windows',
      'Start Menu', 'Programs', 'Startup', 'Halcyon.lnk'
    );
    if (fs.existsSync(lnkPath)) return true;
  } catch {}
  // Fallback: check registry
  const r = spawnSync('reg', ['query',
    'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Run',
    '/v', 'Halcyon'], { windowsHide: true });
  return r.status === 0;
}

// ── Icons ─────────────────────────────────────────────────────────────────────
function getIconPath(name) {
  const base = app.isPackaged
    ? nodePath.join(process.resourcesPath, 'assets')
    : nodePath.join(__dirname, '..', 'assets');
  return nodePath.join(base, name);
}

// ── Window ────────────────────────────────────────────────────────────────────
let mainWindow = null;
let tray = null;
const isDev = process.argv.includes('--dev');

function createWindow() {
  const iconPath = getIconPath('icon.png');
  mainWindow = new BrowserWindow({
    width: 700, height: 540,
    frame: false, transparent: true,
    resizable: false, show: false,
    skipTaskbar: true, alwaysOnTop: true,
    hasShadow: true, title: 'Halcyon',
    ...(process.platform === 'darwin'
      ? { vibrancy: 'under-window', visualEffectState: 'active' } : {}),
    icon: fs.existsSync(iconPath) ? iconPath : undefined,
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      preload: nodePath.join(__dirname, 'preload.js'),
    },
  });
  mainWindow.loadFile(nodePath.join(__dirname, 'index.html'));
  mainWindow.on('blur', () => { if (!isDev) hideWindow(); });
  mainWindow.on('close', (e) => { e.preventDefault(); hideWindow(); });
}

function showWindow() {
  if (!mainWindow) createWindow();
  const { width, height } = screen.getPrimaryDisplay().workAreaSize;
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

// ── Ready ─────────────────────────────────────────────────────────────────────
app.whenReady().then(() => {
  createWindow();
  registerAutostart();

  const shortcut = process.platform === 'darwin' ? 'Option+Space' : 'Alt+Space';
  if (!globalShortcut.register(shortcut, toggleWindow))
    globalShortcut.register('Alt+F1', toggleWindow);

  try {
    const iconPath = getIconPath('tray.png');
    let icon = fs.existsSync(iconPath)
      ? nativeImage.createFromPath(iconPath)
      : nativeImage.createEmpty();
    if (process.platform === 'win32') icon = icon.resize({ width: 16, height: 16 });

    tray = new Tray(icon);
    tray.setToolTip('Halcyon — Windows Action Center\nAlt+Space to open');
    tray.on('click', toggleWindow);
    tray.on('double-click', showWindow);
    tray.setContextMenu(Menu.buildFromTemplate([
      { label: 'Halcyon — Windows Action Center', enabled: false },
      { type: 'separator' },
      { label: '  Open  (Alt+Space)', click: showWindow },
      { type: 'separator' },
      { label: 'Launch on startup', type: 'checkbox',
        checked: isAutostartEnabled(),
        click: (i) => i.checked ? registerAutostart() : unregisterAutostart() },
      { type: 'separator' },
      { label: 'Show startup log', click: () => {
        const logFile = nodePath.join(os.tmpdir(), 'halcyon-autostart.log');
        if (fs.existsSync(logFile)) shell.openPath(logFile);
        else shell.openPath(os.tmpdir());
      }},
      { type: 'separator' },
      { label: 'Quit Halcyon', click: () => app.exit(0) },
    ]));
  } catch (e) { console.error('Tray error:', e.message); }
});

app.on('will-quit', () => globalShortcut.unregisterAll());

// ── IPC ───────────────────────────────────────────────────────────────────────
ipcMain.handle('hide-window', () => hideWindow());

ipcMain.handle('get-system-info', () => ({
  appName: 'Halcyon — Windows Action Center', version: app.getVersion(),
  platform: process.platform, hostname: os.hostname(),
  username: os.userInfo().username, homeDir: os.homedir(),
  arch: os.arch(), release: os.release(),
  totalMem: Math.round(os.totalmem() / 1024 / 1024 / 1024) + ' GB',
  freeMem:  Math.round(os.freemem()  / 1024 / 1024 / 1024) + ' GB',
}));

ipcMain.handle('run-command', async (_, cmd) =>
  new Promise(resolve =>
    exec(cmd, { timeout: 10000, shell: true }, (err, stdout, stderr) =>
      resolve({ success: !err, output: stdout || stderr || err?.message || '' })
    )
  )
);

ipcMain.handle('open-url', async (_, url) => {
  if (!url || (!url.startsWith('http://') && !url.startsWith('https://')))
    return { success: false, error: 'invalid url' };
  try {
    await shell.openExternal(url);
    return { success: true };
  } catch (e) {
    return new Promise(resolve => {
      exec(`cmd /c start "" "${url}"`, { windowsHide: false }, (err) => {
        if (!err) return resolve({ success: true });
        exec(`rundll32 url.dll,FileProtocolHandler "${url}"`, {}, (e2) =>
          resolve({ success: !e2 })
        );
      });
    });
  }
});

ipcMain.handle('open-path',         (_, p)    => shell.openPath(p));
ipcMain.handle('copy-to-clipboard', (_, text) => clipboard.writeText(text));
ipcMain.handle('get-clipboard',     ()        => clipboard.readText());

ipcMain.handle('search-files', async (_, query) =>
  new Promise(resolve => {
    const home = os.homedir();
    const cmd = process.platform === 'win32'
      ? `dir /s /b "${home}\\*${query}*" 2>nul`
      : `find "${home}" -iname "*${query}*" -maxdepth 6 2>/dev/null | head -20`;
    exec(cmd, { timeout: 5000, shell: true }, (_, stdout) =>
      resolve(stdout.split('\n').filter(Boolean).slice(0, 15)
        .map(f => ({ path: f.trim(), name: nodePath.basename(f.trim()) })))
    );
  })
);

ipcMain.handle('calc-expression', (_, expr) => {
  try {
    const s = expr.replace(/[^0-9+\-*/.()%\s]/g, '');
    if (!s || s.length < 2) return null;
    const r = Function('"use strict"; return (' + s + ')')();
    return isFinite(r) ? +r.toFixed(10).replace(/\.?0+$/, '') : null;
  } catch { return null; }
});

// Expose autostart log path to renderer for debugging
ipcMain.handle('get-autostart-log', () => {
  const logFile = nodePath.join(os.tmpdir(), 'halcyon-autostart.log');
  return fs.existsSync(logFile) ? fs.readFileSync(logFile, 'utf8') : 'No log yet';
});
