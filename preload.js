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
  notify: (title, body) => ipcRenderer.invoke("fk-app-desktop:notify", { title, body }),
  openExternal: url => ipcRenderer.invoke("fk-app-desktop:open-external", url)
});
