const { contextBridge, ipcRenderer } = require("electron");

// Lo único que la pantalla puede pedirle al sistema.
contextBridge.exposeInMainWorld("escritorio", {
  alCambiar: (hacer) => ipcRenderer.on("estado", (_e, estado) => hacer(estado)),
  estado: () => ipcRenderer.invoke("estado"),
  ver: (cual) => ipcRenderer.invoke("ver", cual),
  registrar: (operacion) => ipcRenderer.invoke("registrar", operacion),
  corregir: (id, datos) => ipcRenderer.invoke("corregir", id, datos),
  descartar: (id) => ipcRenderer.invoke("descartar", id),
  sincronizar: () => ipcRenderer.invoke("sincronizar"),
  abrirVersion: () => ipcRenderer.invoke("abrirVersion"),
  esMac: process.platform === "darwin",
});
