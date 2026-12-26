const { contextBridge, ipcRenderer } = require("electron");

// Lo único que la ventana de actualización puede pedir.
contextBridge.exposeInMainWorld("version", {
  alCambiar: (hacer) => ipcRenderer.on("version", (_e, estado) => hacer(estado)),
  estado: () => ipcRenderer.invoke("version:estado"),
  cerrar: () => ipcRenderer.invoke("version:cerrar"),
  instalar: () => ipcRenderer.invoke("version:instalar"),
  reintentar: () => ipcRenderer.invoke("version:reintentar"),
});
