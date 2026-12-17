"use strict";

const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("FKSplash", {
  onStatus: cb => {
    if (typeof cb !== "function") return () => {};
    const handler = (_ev, text) => cb(String(text || ""));
    ipcRenderer.on("fk-splash:status", handler);
    return () => ipcRenderer.removeListener("fk-splash:status", handler);
  },
  onProgress: cb => {
    if (typeof cb !== "function") return () => {};
    const handler = (_ev, payload) => cb(payload);
    ipcRenderer.on("fk-splash:progress", handler);
    return () => ipcRenderer.removeListener("fk-splash:progress", handler);
  }
});
