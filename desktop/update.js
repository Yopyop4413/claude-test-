// Keeps the installed app up to date: looks on GitHub, downloads in the background, installs when the game closes (or right away from the button in the game).
// Being offline, or GitHub being down, just means trying again later.
const { ipcMain, shell } = require('electron'), HOURS = 3600e3;
module.exports = (win, updater) => {
  let ready = null, page = false, busy = false;
  const look = () => { if (ready || busy) return; busy = true; updater.checkForUpdates().then(r => r && r.downloadPromise).catch(e => console.log('No update:', e.message.split('\n')[0])).finally(() => { busy = false; }); };
  updater.autoDownload = true; updater.autoInstallOnAppQuit = true; updater.allowDowngrade = false; updater.on('error', () => {});
  updater.on('update-downloaded', v => { ready = v.version; page = !!v.page; if (!win.isDestroyed()) win.webContents.send('update', ready, page); });
  ipcMain.handle('update', () => ready && [ready, page]);                      // the page asks once it has loaded
  ipcMain.on('install', () => { if (page) shell.openExternal('https://github.com/yopyop4413/claude-test-/releases/latest'); else if (ready) updater.quitAndInstall(true, true); });
  look(); setInterval(look, 4 * HOURS);
};
