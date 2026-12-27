const { contextBridge, ipcRenderer } = require("electron");

// Lo único que la pantalla puede pedirle al sistema.
contextBridge.exposeInMainWorld("escritorio", {
  alCambiar: (hacer) => ipcRenderer.on("estado", (_e, estado) => hacer(estado)),
  estado: () => ipcRenderer.invoke("estado"),
  ver: (cual) => ipcRenderer.invoke("ver", cual),
  registrar: (operacion) => ipcRenderer.invoke("registrar", operacion),
  corregir: (id, datos, foto) => ipcRenderer.invoke("corregir", id, datos, foto),
  descartar: (id) => ipcRenderer.invoke("descartar", id),
  sincronizar: () => ipcRenderer.invoke("sincronizar"),
  completa: () => ipcRenderer.invoke("completa"),
  abrirVersion: () => ipcRenderer.invoke("abrirVersion"),
  buscar: (texto, sigue, adelante) => ipcRenderer.invoke("buscar", texto, sigue, adelante),
  alBuscar: (hacer) => ipcRenderer.on("buscar", () => hacer()),
  alHallar: (hacer) => ipcRenderer.on("hallado", (_e, r) => hacer(r)),
  menu: () => ipcRenderer.invoke("menu"),
  esMac: process.platform === "darwin",
});
