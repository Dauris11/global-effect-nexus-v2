const { contextBridge, ipcRenderer } = require("electron");

// Lo único que el selector de pantalla puede pedir.
contextBridge.exposeInMainWorld("pantalla", {
  fuentes: () => ipcRenderer.invoke("pantalla:fuentes"),
  elegir: (id) => ipcRenderer.invoke("pantalla:elegir", id),
});
