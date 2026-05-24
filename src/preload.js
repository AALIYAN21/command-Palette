const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('api', {
  hide:             ()    => ipcRenderer.invoke('hide-window'),
  getSystemInfo:    ()    => ipcRenderer.invoke('get-system-info'),
  runCommand:       (cmd) => ipcRenderer.invoke('run-command', cmd),
  openUrl:          (url) => ipcRenderer.invoke('open-url', url),
  openPath:         (p)   => ipcRenderer.invoke('open-path', p),
  copyToClipboard:  (t)   => ipcRenderer.invoke('copy-to-clipboard', t),
  getClipboard:     ()    => ipcRenderer.invoke('get-clipboard'),
  searchFiles:      (q)   => ipcRenderer.invoke('search-files', q),
  calcExpression:   (e)   => ipcRenderer.invoke('calc-expression', e),
  getAutostartLog:  ()    => ipcRenderer.invoke('get-autostart-log'),
  onWindowShown:    (cb)  => ipcRenderer.on('window-shown', cb),
  onWindowHidden:   (cb)  => ipcRenderer.on('window-hidden', cb),
});
