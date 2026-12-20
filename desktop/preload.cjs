const {contextBridge,ipcRenderer}=require('electron');
contextBridge.exposeInMainWorld('pagecommitSecrets',{
  load:()=>ipcRenderer.invoke('credentials:load'),
  save:token=>ipcRenderer.invoke('credentials:save',token)
});
