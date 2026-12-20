// Build an unsigned installer on a host with native makensis available.
// First run: npm run build && npx electron-builder --win --x64 --dir --publish never
import fs from 'node:fs/promises';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
const version=JSON.parse(await fs.readFile('package.json','utf8')).version;
const folder=path.resolve('release/win-unpacked');
const files=[],dirs=[];
async function walk(dir){
  for(const entry of await fs.readdir(dir,{withFileTypes:true})){
    const full=path.join(dir,entry.name);
    if(entry.isDirectory()){await walk(full);dirs.push(full);}
    else if(entry.isFile())files.push(full);
  }
}
await walk(folder);
if(!files.some(p=>p.endsWith('PageCommit.exe')))throw Error('Build the Windows app first.');
const relative=p=>path.relative(folder,p).replaceAll(path.sep,'\\');
const manifest=path.resolve('release/uninstall-manifest.nsh');
await fs.writeFile(manifest,[...files.map(p=>'Delete "$INSTDIR\\'+relative(p)+'"'),...dirs.map(p=>'RMDir "$INSTDIR\\'+relative(p)+'"'),'Delete "$INSTDIR\\Uninstall.exe"','RMDir "$INSTDIR"'].join('\n')+'\n');
const executable=process.env.MAKENSIS||'makensis';
const output=path.resolve('release/PageCommit-'+version+'-windows-x64-setup.exe');
const result=spawnSync(executable,['-DVERSION='+version,'-DAPPDIR='+folder,'-DOUTPUT='+output,'-DMANIFEST='+manifest,path.resolve('scripts/windows-installer.nsi')],{stdio:'inherit'});
if(result.error)throw result.error;
process.exitCode=result.status??1;
