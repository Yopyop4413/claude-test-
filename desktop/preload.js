// The only thing the game can reach outside its page: is an update ready, and install it.
const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('desktop', { onUpdate: f => { ipcRenderer.on('update', (e, ...v) => f(...v)); ipcRenderer.invoke('update').then(v => v && f(...v)); }, install: () => ipcRenderer.send('install') });
