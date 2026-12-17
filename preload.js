"use strict";

const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("FKAppDesktop", {
  isNativeDesktop: true,
  appKind: "webapp",
  platform: process.platform,
  getStatus: () => ipcRenderer.invoke("fk-app-desktop:status"),
  openView: page => ipcRenderer.invoke("fk-app-desktop:open-view", page),
  notify: (title, body) => ipcRenderer.invoke("fk-app-desktop:notify", { title, body }),
  openExternal: url => ipcRenderer.invoke("fk-app-desktop:open-external", url)
});
