// The Windows and Mac app: the same game in its own window. It works offline, keeps its own saves and updates itself (update.js).
const { app, BrowserWindow, Menu, shell, dialog } = require('electron'), path = require('path'), fs = require('fs'), MAC = process.platform === 'darwin';
app.commandLine.appendSwitch('enable-unsafe-swiftshader');   // no usable graphics chip: draw slowly rather than not at all. Only the game's own files ever run here.

app.commandLine.appendSwitch('force_high_performance_gpu');   // laptops with two graphics chips use the fast one
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');
Menu.setApplicationMenu(!MAC ? null : Menu.buildFromTemplate([{ role: 'appMenu' }, { label: 'Edit', submenu: [{ role: 'cut' }, { role: 'copy' }, { role: 'paste' }, { role: 'selectAll' }] }, { label: 'Window', submenu: [{ role: 'minimize' }, { role: 'togglefullscreen' }] }]));                                // the stock menu would close the window on Ctrl+W, and Ctrl is the throttle

let win;
if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });
  app.whenReady().then(async () => {
    if (MAC && app.isPackaged && !app.isInApplicationsFolder()) {   // updates need the app in one fixed place
      const { response } = await dialog.showMessageBox({ message: 'Move Farpost to your Applications folder?', detail: 'It can only update itself from there.', buttons: ['Move', 'Not now'], cancelId: 1 });
      if (response === 0) try { if (app.moveToApplicationsFolder()) return; } catch (e) { console.log('Could not move:', e.message); }
    }
    win = new BrowserWindow({ width: 1280, height: 800, minWidth: 480, minHeight: 560, show: false, backgroundColor: '#1b1d1f', title: 'Farpost', webPreferences: { spellcheck: false, preload: path.join(__dirname, 'preload.js') } });
    win.once('ready-to-show', () => { win.maximize(); win.show(); });
    win.webContents.on('before-input-event', (e, k) => { if (k.type === 'keyDown' && k.key === 'F11' && !k.isAutoRepeat) { e.preventDefault(); win.setFullScreen(!win.isFullScreen()); } });
    win.webContents.setWindowOpenHandler(({ url }) => { if (/^https:/.test(url)) shell.openExternal(url); return { action: 'deny' }; });
    win.webContents.on('will-navigate', e => e.preventDefault());
    win.loadFile(path.join(__dirname, 'game', 'index.html'));
    if (app.isPackaged && fs.existsSync(path.join(path.dirname(process.execPath), 'Uninstall Farpost.exe'))) require('./update.js')(win, require('electron-updater').autoUpdater);   // the zip copy has no installer, so it stays as it is
    if (MAC && app.isPackaged && app.isInApplicationsFolder()) require('./update.js')(win, new (require('./mac-updater.js'))());
  });
  app.on('window-all-closed', () => app.quit());
}
