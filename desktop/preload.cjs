const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('zainDesktop', {
  isDesktop: true,
  getInfo: () => ipcRenderer.invoke('zain:get-info'),
  checkForUpdates: () => ipcRenderer.invoke('zain:check-updates'),
  applyUpdate: () => ipcRenderer.invoke('zain:apply-update'),
  onUpdateStatus: (callback) => {
    if (typeof callback !== 'function') return () => {};
    const listener = (_event, payload) => callback(payload);
    ipcRenderer.on('zain:update-status', listener);
    return () => ipcRenderer.removeListener('zain:update-status', listener);
  },
});
