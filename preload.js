"use strict";

const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("FKAppDesktop", {
  isNativeDesktop: true,
  appKind: "webapp",
  platform: process.platform,
  getAppVersion: () => ipcRenderer.invoke("fk-app-desktop:version"),
  getStatus: () => ipcRenderer.invoke("fk-app-desktop:status"),
  openFolder: target => ipcRenderer.invoke("fk-app-desktop:open-folder", target),
  openView: page => ipcRenderer.invoke("fk-app-desktop:open-view", page),
  importCloudConfig: () => ipcRenderer.invoke("fk-app-desktop:import-cloud-config"),
  saveCloudApiKey: apiKey => ipcRenderer.invoke("fk-app-desktop:save-cloud-api-key", apiKey),
  checkForUpdates: () => ipcRenderer.invoke("fk-app-desktop:check-updates"),
  installAppUpdate: () => ipcRenderer.invoke("fk-app-desktop:install-update"),
  notify: (title, body) => ipcRenderer.invoke("fk-app-desktop:notify", { title, body }),
  openExternal: url => ipcRenderer.invoke("fk-app-desktop:open-external", url),
  onUpdateProgress: cb => {
    if (typeof cb !== "function") return () => {};
    const handler = (_ev, payload) => cb(payload);
    ipcRenderer.on("fk-app-desktop:update-progress", handler);
    return () => ipcRenderer.removeListener("fk-app-desktop:update-progress", handler);
  },
  onUpdateAvailable: cb => {
    if (typeof cb !== "function") return () => {};
    const handler = (_ev, payload) => cb(payload);
    ipcRenderer.on("fk-app-desktop:update-available", handler);
    return () => ipcRenderer.removeListener("fk-app-desktop:update-available", handler);
  }
});
