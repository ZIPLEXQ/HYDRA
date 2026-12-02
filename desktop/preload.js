/* Мост между программой и страницей: только обновления и номер версии. */
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('pgDesktop', {
  platform: process.platform,
  version: () => ipcRenderer.invoke('app:version'),
  install: () => ipcRenderer.invoke('upd:install'),
  check: () => ipcRenderer.invoke('upd:check'),
  on: (ch, fn) => {
    if (!['upd:available', 'upd:progress', 'upd:ready', 'upd:none', 'upd:error'].includes(ch)) return;
    ipcRenderer.on(ch, (_e, data) => fn(data));
  },
});
