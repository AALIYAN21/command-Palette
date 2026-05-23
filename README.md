# ⌨️ Command Palette v2 — Glass UI Launcher

Raycast-inspired launcher with full glassmorphism UI, custom icon, tray support.

---

## 🚀 Setup

```bash
npm install
npm start          # Run normally
npm run dev        # Dev mode (no auto-hide on blur)
```

---

## 📦 Building the .exe

### ❗ FIX: The symlink error you got

The error:
> `Cannot create symbolic link : A required privilege is not held by the client`

**Two ways to fix — pick ONE:**

### Fix A (Recommended) — Run as Administrator
1. Open **Windows Terminal** or **CMD** as Administrator  
   (Right-click → "Run as administrator")
2. Navigate to your project folder:
   ```
   cd D:\Code-Playground\raycast-clone
   ```
3. Run:
   ```
   npm run build:win
   ```

### Fix B — Enable Developer Mode (no admin needed)
1. Open **Windows Settings**
2. Go to **System → For developers**
3. Turn **ON** "Developer Mode"
4. Re-run `npm run build:win` in any terminal

### Fix C — Delete the corrupt cache and rebuild
```
rmdir /s /q "%LOCALAPPDATA%\electron-builder\Cache\winCodeSign"
npm run build:win
```
(Run CMD as Admin first)

---

## Build Output

```
dist/
├── Command Palette Setup 1.0.0.exe   ← Installer (share this)
└── CommandPalette-Portable.exe        ← No-install portable version
```

Share either one with your mates — no Node.js required!

---

## 🎨 Features

| Feature | Detail |
|---------|--------|
| **Shortcut** | `Alt+Space` (Win/Linux) · `Option+Space` (Mac) |
| **Glass UI** | backdrop-filter blur + noise texture overlay |
| **Custom icon** | Purple ⌘ icon, embedded in app + tray |
| **Calculator** | Type `2+2`, `15%*200`, `sqrt` expressions |
| **File search** | Real-time local file search |
| **Tray** | Lives in system tray, right-click for menu |
| **Scroll** | Mouse wheel scrolls results |
| **Auto-start** | Right-click tray → "Launch on startup" |

---

## Keyboard

| Key | Action |
|-----|--------|
| `Alt+Space` | Toggle palette |
| `↑` `↓` | Navigate |
| `Enter` | Open / Run |
| `Ctrl+K` | Copy subtitle/path |
| `Esc` | Close |
| Mouse wheel | Scroll results |

---

## Adding Custom Commands

In `src/index.html`, find `const COMMANDS = [` and add:

```js
{
  id: 'myapp',
  title: 'My App',
  subtitle: 'Launch my custom app',
  icon: '🚀',
  badge: 'command',
  cat: 'Apps',
  action: () => window.api?.runCommand('myapp.exe')
}
```

---

## Project Structure

```
raycast-v2/
├── src/
│   ├── main.js       ← Electron main (window, shortcuts, IPC)
│   ├── preload.js    ← Secure bridge
│   └── index.html    ← Full glass UI
├── assets/
│   ├── icon.ico      ← Windows app icon
│   ├── icon.png      ← macOS/Linux icon  
│   └── tray.png      ← System tray icon (16×16)
├── package.json
└── README.md
```
