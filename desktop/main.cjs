const {app,BrowserWindow,protocol,net,session,ipcMain,safeStorage} = require('electron');
const path = require('node:path');
const fs = require('node:fs/promises');
const {pathToFileURL} = require('node:url');
protocol.registerSchemesAsPrivileged([{scheme:'pagecommit',privileges:{standard:true,secure:true,supportFetchAPI:true,corsEnabled:true}}]);
app.commandLine.appendSwitch('disable-background-networking');
app.commandLine.appendSwitch('disable-component-update');
app.commandLine.appendSwitch('disable-domain-reliability');
const origin='pagecommit://app';
let window;
function credentialPath(){return path.join(app.getPath('userData'),'github-token.bin');}
function trusted(event){return window&&!window.isDestroyed()&&event.sender===window.webContents&&event.senderFrame===window.webContents.mainFrame&&event.senderFrame.url.startsWith(origin+'/');}
app.whenReady().then(async()=>{
  const dist=path.join(__dirname,'..','dist');
  protocol.handle('pagecommit',async request=>{
    const url=new URL(request.url);
    if(url.host!=='app')return new Response('Not found',{status:404});
    let decoded;
    try{decoded=decodeURIComponent(url.pathname);}catch{return new Response('Bad request',{status:400});}
    if(decoded==='/'||decoded==='')decoded='/index.html';
    const target=path.resolve(dist,'.'+decoded);
    if(!target.startsWith(dist+path.sep))return new Response('Not found',{status:404});
    try{return await net.fetch(pathToFileURL(target).href);}catch{return new Response('Not found',{status:404});}
  });
  const ses=session.defaultSession;
  ses.webRequest.onBeforeRequest((details,callback)=>{
    const u=new URL(details.url);
    const allowed=(u.protocol==='https:'&&u.hostname==='api.github.com'&&(!u.port||u.port==='443'))||
      (u.protocol==='pagecommit:'&&u.host==='app')||
      ['blob:','data:','about:'].includes(u.protocol)||
      (u.protocol==='file:'&&details.url.startsWith(pathToFileURL(dist+path.sep).href));
    callback({cancel:!allowed});
  });
  ses.setPermissionRequestHandler((_web,_permission,callback)=>callback(false));
  ses.setPermissionCheckHandler(()=>false);
  ipcMain.handle('credentials:load',async event=>{
    if(!trusted(event))throw new Error('Untrusted credential request.');
    if(!safeStorage.isEncryptionAvailable())return null;
    try{return safeStorage.decryptString(await fs.readFile(credentialPath()));}catch{return null;}
  });
  ipcMain.handle('credentials:save',async (event,token)=>{
    if(!trusted(event))throw new Error('Untrusted credential request.');
    if(token===null){await fs.rm(credentialPath(),{force:true});return;}
    if(typeof token!=='string'||token.length>2048)throw new Error('Invalid token.');
    if(!safeStorage.isEncryptionAvailable())throw new Error('OS credential encryption is unavailable.');
    await fs.writeFile(credentialPath(),safeStorage.encryptString(token),{mode:0o600});
  });
  window=new BrowserWindow({width:1450,height:930,minWidth:900,minHeight:600,backgroundColor:'#f4f6f9',autoHideMenuBar:true,
    webPreferences:{preload:path.join(__dirname,'preload.cjs'),contextIsolation:true,nodeIntegration:false,sandbox:true,webSecurity:true}});
  window.webContents.setWindowOpenHandler(()=>({action:'deny'}));
  window.webContents.on('will-navigate',e=>e.preventDefault());
  window.webContents.on('will-attach-webview',e=>e.preventDefault());
  window.loadURL(origin+'/');
});
app.on('window-all-closed',()=>app.quit());
