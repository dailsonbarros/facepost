// preload.js
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('api', {

  // ===============================
  // POSTAGEM EM GRUPOS
  // ===============================
  postarEmGrupo: data =>
  ipcRenderer.invoke('postar-em-grupo', data),


  // ===============================
  // CONTROLE DA JANELA
  // ===============================
  minimizeWindow: () => ipcRenderer.invoke('minimize-window'),
  maximizeWindow: () => ipcRenderer.invoke('maximize-window'),
  closeWindow: () => ipcRenderer.invoke('close-window'),

  // ===============================
  // FACEBOOK VIEW
  // ===============================
  toggleFacebookView: () => ipcRenderer.invoke('toggle-facebook-view'),
  hideFacebookView: () => ipcRenderer.invoke('hide-facebook-view'),

  onFacebookViewShown: callback =>
    ipcRenderer.on('facebook-view-shown', callback),

  onFacebookViewHidden: callback =>
    ipcRenderer.on('facebook-view-hidden', callback),

  // ===============================
  // GRUPOS
  // ===============================
  buscarGruposFacebook: () =>
    ipcRenderer.invoke('buscar-grupos-facebook'),

  // ===============================
  // POSTAGEM
  // ===============================
  iniciarPostagemGrupos: config =>
    ipcRenderer.invoke('iniciar-postagem-grupos', config),

  onPostagemStatus: callback =>
    ipcRenderer.on('postagem-status', (_, data) => callback(data))
});
