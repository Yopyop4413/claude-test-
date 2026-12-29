// The Windows app: the same game in its own window. It works offline and keeps its own saves.
const { app, BrowserWindow, Menu, shell } = require('electron'), path = require('path');

app.commandLine.appendSwitch('force_high_performance_gpu');   // laptops with two graphics chips use the fast one
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');
Menu.setApplicationMenu(null);                                // the stock menu would close the window on Ctrl+W, and Ctrl is the throttle

let win;
if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });
  app.whenReady().then(() => {
    win = new BrowserWindow({ width: 1280, height: 800, minWidth: 480, minHeight: 560, show: false, backgroundColor: '#1b1d1f', title: 'Farpost', webPreferences: { spellcheck: false } });
    win.once('ready-to-show', () => { win.maximize(); win.show(); });
    win.webContents.on('before-input-event', (e, k) => { if (k.type === 'keyDown' && k.key === 'F11' && !k.isAutoRepeat) { e.preventDefault(); win.setFullScreen(!win.isFullScreen()); } });
    win.webContents.setWindowOpenHandler(({ url }) => { if (/^https:/.test(url)) shell.openExternal(url); return { action: 'deny' }; });
    win.webContents.on('will-navigate', e => e.preventDefault());
    win.loadFile(path.join(__dirname, 'game', 'index.html'));
  });
  app.on('window-all-closed', () => app.quit());
}
