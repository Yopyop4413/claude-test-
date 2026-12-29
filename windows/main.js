// The Windows app: the same game in its own window. It works offline, keeps its own saves and updates itself (update.js).
const { app, BrowserWindow, Menu, shell } = require('electron'), path = require('path'), fs = require('fs');

app.commandLine.appendSwitch('force_high_performance_gpu');   // laptops with two graphics chips use the fast one
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');
Menu.setApplicationMenu(null);                                // the stock menu would close the window on Ctrl+W, and Ctrl is the throttle

let win;
if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });
  app.whenReady().then(() => {
    win = new BrowserWindow({ width: 1280, height: 800, minWidth: 480, minHeight: 560, show: false, backgroundColor: '#1b1d1f', title: 'Farpost', webPreferences: { spellcheck: false, preload: path.join(__dirname, 'preload.js') } });
    win.once('ready-to-show', () => { win.maximize(); win.show(); });
    win.webContents.on('before-input-event', (e, k) => { if (k.type === 'keyDown' && k.key === 'F11' && !k.isAutoRepeat) { e.preventDefault(); win.setFullScreen(!win.isFullScreen()); } });
    win.webContents.setWindowOpenHandler(({ url }) => { if (/^https:/.test(url)) shell.openExternal(url); return { action: 'deny' }; });
    win.webContents.on('will-navigate', e => e.preventDefault());
    win.loadFile(path.join(__dirname, 'game', 'index.html'));
    if (app.isPackaged && fs.existsSync(path.join(path.dirname(process.execPath), 'Uninstall Farpost.exe'))) require('./update.js')(win, require('electron-updater').autoUpdater);   // the zip copy has no installer, so it stays as it is
  });
  app.on('window-all-closed', () => app.quit());
}
