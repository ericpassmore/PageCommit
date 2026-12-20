import './style.css';
import {GitHub,repoName,base64Bytes,bytesBase64} from './github.js';
import {info,setText,setAttr,setStyle,insertBlock,removeElement,duplicateElement,directTextNodes,setTextNode} from './source.js';
import {buildPreview,assetType} from './preview.js';
import {demoFiles} from './demo.js';
import {createTwoFilesPatch} from 'diff';

const $=id=>document.getElementById(id);
const el=(tag,cls,text)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(text!==undefined)e.textContent=text;return e;};
const textFile=p=>/\.(html?|css)$/i.test(p);
const htmlFile=p=>/\.html?$/i.test(p);
const imageFile=p=>assetType(p)?.startsWith('image/');
const editable=p=>textFile(p)||imageFile(p);
const decoder=new TextDecoder('utf-8',{fatal:true,ignoreBOM:true});
const encoder=new TextEncoder();
const maxText=2*1024*1024,maxImage=8*1024*1024;
const state={client:null,repo:'',branch:'main',root:'',snapshot:{commit:'demo',files:new Map([...demoFiles.keys()].map(path=>[path,{mode:'100644'}]))},originals:new Map(demoFiles),changes:new Map(),history:new Map(),file:'index.html',mode:'visual',selected:null,preview:null,renderID:0,busy:false};
const allPaths=()=>[...new Set([...state.snapshot.files.keys(),...state.changes.keys()])].filter(p=>!state.root||p.startsWith(state.root+'/')).sort();
const within=p=>!state.root||p.startsWith(state.root+'/');
const validPath=p=>typeof p==='string'&&p.length<=1024&&!p.includes('\\')&&!p.split('/').some(x=>!x||x==='.'||x==='..'||x.toLowerCase()==='.git'||x.startsWith('.'))&&within(p);
function report(message,error=false){$('status').textContent=message;$('status').classList.toggle('error',error);}
function err(e){report(e.message||String(e),true);}
function equal(a,b){if(a===b)return true;if(a instanceof Uint8Array&&b instanceof Uint8Array&&a.length===b.length)return a.every((v,i)=>v===b[i]);return false;}
async function original(path){
  if(state.originals.has(path))return state.originals.get(path);
  const current=state.snapshot,client=state.client,repo=state.repo;
  const entry=current.files.get(path);
  if(!entry)return undefined;
  if(!client)throw new Error('File unavailable: '+path);
  if(entry.size>(textFile(path)?maxText:maxImage))throw new Error('File exceeds the preview size limit: '+path);
  const bytes=await client.blob(repo,entry.sha);
  const val=textFile(path)?decoder.decode(bytes):bytes;
  if(state.snapshot===current)state.originals.set(path,val);
  return val;
}
async function current(path){return state.changes.has(path)?state.changes.get(path):await original(path);}
async function readText(path){const v=await current(path);if(v===undefined)throw new Error('Missing '+path);return typeof v==='string'?v:decoder.decode(v);}
async function readBytes(path){const v=await current(path);if(v===undefined)throw new Error('Missing '+path);return typeof v==='string'?encoder.encode(v):v;}
function value(){return state.changes.get(state.file)??state.originals.get(state.file);}
function history(path){if(!state.history.has(path))state.history.set(path,{undo:[],redo:[]});return state.history.get(path);}
function setChange(path,next,record=true){
  if(state.busy)throw new Error('Wait for the current operation.');
  const before=state.changes.get(path)??state.originals.get(path);
  if(equal(before,next))return;
  if(record){const h=history(path);h.undo.push(before);if(h.undo.length>100)h.undo.shift();h.redo=[];}
  if(equal(state.originals.get(path),next)||next===undefined)state.changes.delete(path);else state.changes.set(path,next);
  updateChrome();
}
function undo(redo=false){
  const h=history(state.file), from=redo?h.redo:h.undo,to=redo?h.undo:h.redo;
  if(!from.length)return;
  to.push(value());setChange(state.file,from.pop(),false);state.selected=null;showFile();
}
function updateChrome(){
  const count=state.changes.size, dirty=state.changes.has(state.file);
  $('repo-label').textContent=state.repo||'Sample website';
  $('branch-label').textContent=state.branch+(state.client?' · GitHub':' · local demo');
  $('connection-label').innerHTML='<i></i>';$('connection-label').append(document.createTextNode(state.client?' Connected to GitHub':' Demo · no GitHub connection'));$('connection-label').classList.toggle('connected',!!state.client);
  $('change-count').textContent=count?count+' changed '+(count===1?'file':'files'):'No changes';
  $('file-name').textContent=state.file||'No file';$('file-state').textContent=dirty?'Modified':'Unchanged';$('file-state').classList.toggle('modified',dirty);
  $('review').disabled=!count||state.busy;$('review').textContent=state.client?'Review & publish →':'Review changes →';
  $('export').disabled=!count;$('undo').disabled=!history(state.file).undo.length||state.busy;$('redo').disabled=!history(state.file).redo.length||state.busy;
  $('refresh').disabled=!state.client||state.busy;$('connect').textContent=state.client?'Change repository':'Connect GitHub';
  $('project-caption').textContent=(state.root||'/')+' · '+allPaths().filter(editable).length+' editable files';
  renderFiles();
}
function renderFiles(){
  const search=$('search').value.toLowerCase(),list=$('file-list');list.replaceChildren();
  let folder=null;
  for(const path of allPaths().filter(p=>editable(p)&&p.toLowerCase().includes(search))){
    const parts=path.split('/'),name=parts.pop(),group=parts.join('/');
    if(group!==folder){folder=group;list.append(el('div','folder',group||'ROOT'));}
    const b=el('button','file'+(path===state.file?' active':''));b.type='button';b.title=path;
    b.append(el('span','file-icon',htmlFile(path)?'‹›':textFile(path)?'#':'▧'),el('span','filename',name));
    if(state.changes.has(path))b.append(el('span','dirty','•'));
    b.onclick=()=>openFile(path);list.append(b);
  }
  if(!list.children.length)list.append(el('p','empty-inspector','No matching HTML, CSS or image files.'));
}
let fileRequest=0,assetURL='';
async function openFile(path){
  const req=++fileRequest;
  try{await current(path);if(req!==fileRequest)return;state.file=path;state.selected=null;state.mode=htmlFile(path)||imageFile(path)?'visual':'source';showFile();}
  catch(e){err(e);}
}
function showFile(){
  ++state.renderID; updateChrome();const html=htmlFile(state.file),image=imageFile(state.file);
  $('visual-mode').disabled=!html&&!image;$('source-mode').disabled=!textFile(state.file);
  $('visual-mode').classList.toggle('active',state.mode==='visual');$('source-mode').classList.toggle('active',state.mode==='source');
  $('source').hidden=state.mode!=='source';$('canvas').hidden=state.mode==='source';$('preview-notice').hidden=true;
  $('preview-path').textContent='/'+state.file;
  if(state.mode==='source'){$('source').value=typeof value()==='string'?value():'';state.selected=null;renderInspector();return;}
  if(image){showImage();renderInspector();}else{renderPreview();renderInspector();}
}
async function showImage(){
  const id=++state.renderID;
  $('preview').hidden=true;$('asset-preview').hidden=false;$('asset-preview').replaceChildren();
  if(assetURL)URL.revokeObjectURL(assetURL);
  try{const bytes=await readBytes(state.file);if(id!==state.renderID)return;assetURL=URL.createObjectURL(new Blob([bytes],{type:assetType(state.file)}));const img=el('img');img.src=assetURL;img.alt=state.file;$('asset-preview').append(img);}
  catch(e){err(e);}
}
async function renderPreview(){
  const id=++state.renderID,path=state.file,source=value();if(typeof source!=='string')return;
  $('preview').hidden=false;$('asset-preview').hidden=true;
  try{
    const rendered=await buildPreview({source,path,root:state.root,readText,readBytes});
    if(id!==state.renderID){await rendered.dispose();return;}
    const old=state.preview;state.preview=rendered;
    $('preview-notice').textContent=rendered.warnings.join(' · ');$('preview-notice').hidden=!rendered.warnings.length;
    $('preview').onload=()=>{
      if(id!==state.renderID)return;
      old?.dispose();
      const doc=$('preview').contentDocument;if(!doc)return;
      doc.addEventListener('click',e=>{e.preventDefault();e.stopPropagation();const target=e.target.closest?.('[data-pc-offset]');if(target){state.selected=Number(target.getAttribute('data-pc-offset'));renderInspector();highlight();report('Selected <'+target.tagName.toLowerCase()+'>.');}},true);
      doc.addEventListener('submit',e=>e.preventDefault(),true);
      highlight();
    };
    $('preview').srcdoc=rendered.html;
  }catch(e){err(e);}
}
function highlight(){
  const doc=$('preview').contentDocument;if(!doc)return;
  doc.querySelectorAll('[data-pc-selected]').forEach(n=>n.removeAttribute('data-pc-selected'));
  if(state.selected!==null)doc.querySelector('[data-pc-offset="'+state.selected+'"]')?.setAttribute('data-pc-selected','');
}
function edit(fn,clear=false){
  try{const next=fn(value(),state.selected);if(encoder.encode(next).length>maxText)throw new Error('Edited HTML exceeds the 2 MiB limit.');
    setChange(state.file,next);if(clear)state.selected=null;renderInspector();renderPreview();report('Draft updated. Review changes before publishing.');
  }catch(e){err(e);}
}
function section(title){const s=el('section','inspector-section');s.append(el('h3','',title));return s;}
function field(label,val,apply,{multiline=false,placeholder='',button='Apply',help=''}={}){
  const f=el('div','field'),l=el('label','',label),input=el(multiline?'textarea':'input');
  input.value=val??'';input.placeholder=placeholder;input.setAttribute('aria-label',label);l.append(input);f.append(l);
  const b=el('button','button outline',button);b.onclick=()=>apply(input.value);f.append(b);
  if(!multiline)input.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();apply(input.value);}};
  if(help)f.append(el('small','',help));
  return f;
}
function emptyInspector(title,message){const div=el('div','empty-inspector');div.append(el('div','empty-symbol','↖'),el('strong','',title),el('p','',message));return div;}
function renderInspector(){
  const box=$('inspector-content');box.replaceChildren();
  if(state.mode==='source'){box.append(emptyInspector('Source editing','Edit the HTML or CSS directly. Return to Visual to see your page.'));return;}
  if(imageFile(state.file)){box.append(emptyInspector('Image asset','Use Add image to upload or replace an image in the repository.'));return;}
  if(state.selected===null){box.append(emptyInspector('Select an element','Click text, an image, or another element in the preview to edit its content and appearance.'));return;}
  let data;try{data=info(value(),state.selected);}catch{state.selected=null;renderInspector();return;}
  const label=el('div','selected-label','<'+data.tag+'>');if(data.attrs.id)label.append(el('span','','#'+data.attrs.id));box.append(label);
  const content=section('Content');
  if(data.textOnly)content.append(field('Text',data.text,v=>edit((s,o)=>setText(s,o,v)),{multiline:true}));
  else { const fragments=directTextNodes(value(),state.selected); for(const [i,fragment] of fragments.entries()) content.append(field('Text fragment '+(i+1),fragment.text,v=>edit((s,o)=>setTextNode(s,o,fragment.index,v)),{multiline:true})); if(!fragments.length)content.append(el('p','muted','Select a nested text element to edit its text without replacing its markup.')); }
  if(data.tag==='a')content.append(field('Link destination',data.attrs.href,v=>edit((s,o)=>setAttr(s,o,'href',v)),{placeholder:'about.html or https://…'}));
  if(data.tag==='img'){
    content.append(field('Image path',data.attrs.src,v=>edit((s,o)=>setAttr(s,o,'src',v)),{placeholder:'images/photo.jpg'}));
    content.append(field('Alt text',data.attrs.alt,v=>edit((s,o)=>setAttr(s,o,'alt',v))));
    const images=allPaths().filter(imageFile);
    if(images.length){const select=el('select');select.setAttribute('aria-label','Choose repository image');select.append(new Option('Choose repository image…',''));for(const path of images)select.append(new Option(path,path));select.onchange=()=>{if(select.value)edit((s,o)=>setAttr(s,o,'src',relativePath(state.file,select.value)));};const f=el('div','field');f.append(select);content.append(f);}
  }
  box.append(content);
  const appearance=section('Appearance');
  appearance.append(field('CSS classes',data.attrs.class,v=>edit((s,o)=>setAttr(s,o,'class',v))));
  const property=el('select');property.setAttribute('aria-label','CSS property');
  for(const p of ['color','background-color','font-size','font-weight','font-family','text-align','line-height','padding','margin','width','height','max-width','display','gap','border','border-radius','opacity'])property.append(new Option(p,p));
  const wrap=el('div','field');wrap.append(el('label','','CSS property'),property);appearance.append(wrap);
  const existingValue=p=>{try{return data.attrs.style?.split(';').map(x=>x.split(':')).find(([k])=>k.trim()===p)?.slice(1).join(':').trim()||'';}catch{return '';}};
  const cssField=field('CSS value',existingValue(property.value),v=>edit((s,o)=>setStyle(s,o,property.value,v)),{placeholder:'e.g. #175ce5 or 20px',help:'Adds an inline declaration. An empty value removes it.'});
  property.onchange=()=>cssField.querySelector('input').value=existingValue(property.value);
  appearance.append(cssField);box.append(appearance);
  const structure=section('Structure');
  const kind=el('select');kind.setAttribute('aria-label','Block type');for(const [v,t] of Object.entries({paragraph:'Paragraph',heading:'Heading',link:'Link',image:'Image',divider:'Divider',section:'Section'}))kind.append(new Option(t,v));
  const position=el('select');position.setAttribute('aria-label','Insert position');position.append(new Option('After selected','after'),new Option('Before selected','before'));if(data.container)position.append(new Option('Inside selected','inside'));
  const row=el('div','field-row');for(const control of [kind,position]){const f=el('div','field');f.append(control);row.append(f);}structure.append(row);
  const insert=el('button','button outline full','+ Insert block');insert.onclick=()=>edit((s,o)=>insertBlock(s,o,position.value,kind.value),true);structure.append(insert);
  const actions=el('div','section-actions');
  if(['div','span','tr'].includes(data.tag)&&data.container){const dupe=el('button','button outline','Duplicate');dupe.onclick=()=>{if(confirm('Duplicate this element and its contents? IDs and links are copied as-is.'))edit((s,o)=>duplicateElement(s,o),true);};actions.append(dupe);}
  if(data.removable){const del=el('button','button outline danger','Delete');del.onclick=()=>{if(confirm('Delete this element and its contents?'))edit((s,o)=>removeElement(s,o),true);};actions.append(del);}
  structure.append(actions);box.append(structure);
}
function relativePath(from,to){const a=from.split('/');a.pop();const b=to.split('/');while(a.length&&b.length&&a[0]===b[0]){a.shift();b.shift();}return '../'.repeat(a.length)+b.join('/');}
function confirmDiscard(){return !state.changes.size||confirm('Discard unpublished changes? Export a draft first if you want to keep them.');}
async function savedToken(){try{return window.pagecommitSecrets?await window.pagecommitSecrets.load():localStorage.getItem('pagecommit-token');}catch{return null;}}
async function rememberToken(token){if(window.pagecommitSecrets)await window.pagecommitSecrets.save(token);else if(token)localStorage.setItem('pagecommit-token',token);else localStorage.removeItem('pagecommit-token');}
async function openConnect(){
  if(state.busy)return;
  $('connect-error').textContent='';$('repo').value=state.repo||localStorage.getItem('pagecommit-repo')||'';$('branch').value=state.client?state.branch:localStorage.getItem('pagecommit-branch')||'';$('root').value=state.root||localStorage.getItem('pagecommit-root')||'';
  const token=await savedToken();$('token').value=token||'';$('remember').checked=!!token;
  if(window.pagecommitSecrets)$('storage-note').textContent='Desktop credentials are encrypted using the operating system.';
  $('connection-dialog').showModal();
}
$('connect').onclick=openConnect;
$('connection-form').onsubmit=async e=>{
  e.preventDefault();if(state.busy||!confirmDiscard())return;
  const token=$('token').value.trim(),keep=$('remember').checked;
  const client=new GitHub(token);state.busy=true;$('connect-submit').disabled=true;$('connect-error').textContent='';
  try{
    const repo=repoName($('repo').value),meta=await client.info(repo);
    const branch=$('branch').value.trim()||meta.default_branch,root=$('root').value.trim().replace(/^\/+|\/+$/g,'');
    if(root&&root.split('/').some(p=>!p||p==='.'||p==='..'))throw new Error('Enter a repository-relative website root.');
    const snap=await client.snapshot(repo,branch);
    if(![...snap.files.keys()].some(p=>(!root||p.startsWith(root+'/'))&&htmlFile(p)))throw new Error('No HTML files found in that website root.');
    ++state.renderID;state.client=client;state.repo=repo;state.branch=branch;state.root=root;state.snapshot=snap;state.originals=new Map();state.changes=new Map();state.history=new Map();
    try{await rememberToken(keep?token:null);localStorage.setItem('pagecommit-repo',repo);localStorage.setItem('pagecommit-branch',branch);localStorage.setItem('pagecommit-root',root);}catch(e){report('Connected; token could not be saved: '+e.message,true);}
    $('token').value='';$('connection-dialog').close();state.busy=false;
    const paths=allPaths();await openFile(paths.find(p=>p===(root?root+'/':'')+'index.html')||paths.find(htmlFile));
    report('Connected to '+repo+' / '+branch+'.');
  }catch(e){$('connect-error').textContent=e.message;}finally{state.busy=false;$('connect-submit').disabled=false;updateChrome();}
};
$('refresh').onclick=async()=>{
  if(!state.client||state.busy||!confirmDiscard())return;
  state.busy=true;updateChrome();
  try{const snap=await state.client.snapshot(state.repo,state.branch);state.snapshot=snap;state.originals=new Map();state.changes=new Map();state.history=new Map();state.busy=false;await openFile(snap.files.has(state.file)?state.file:allPaths().find(htmlFile));report('Repository refreshed.');}catch(e){err(e);}finally{state.busy=false;updateChrome();}
};
$('search').oninput=renderFiles;
$('visual-mode').onclick=()=>{state.mode='visual';showFile();};
$('source-mode').onclick=()=>{state.mode='source';showFile();};
$('source').oninput=()=>{try{const prev=value();const next=typeof prev==='string'&&prev.includes('\r\n')&&!prev.replace(/\r\n/g,'').includes('\n')?$('source').value.replace(/\n/g,'\r\n'):$('source').value;if(encoder.encode(next).length>maxText)throw Error('File exceeds 2 MiB.');setChange(state.file,next);}catch(e){err(e);$('source').value=value();}};
$('source').onfocus=()=>{};
$('undo').onclick=()=>undo();$('redo').onclick=()=>undo(true);
document.querySelectorAll('.device').forEach(b=>b.onclick=()=>{document.querySelectorAll('.device').forEach(x=>x.classList.toggle('active',x===b));$('viewport').style.maxWidth=b.dataset.width;});
document.querySelectorAll('.close-dialog').forEach(b=>b.onclick=()=>{if(!state.busy){if(b.closest('dialog')===$('connection-dialog'))$('token').value='';b.closest('dialog').close();}});
$('connection-dialog').addEventListener('close',()=>{$('token').value='';});
$('publish-dialog').addEventListener('cancel',e=>{if(state.busy)e.preventDefault();});
$('connection-dialog').addEventListener('cancel',e=>{if(state.busy)e.preventDefault();});
$('review').onclick=async()=>{
  $('publish-error').textContent='';$('diff-files').replaceChildren();
  $('publish-target').textContent=state.client?state.repo+' → '+state.branch:'Sample website · local changes only';
  $('publish-submit').hidden=!state.client;
  for(const [path,next] of state.changes){
    const details=el('details','diff-file'),old=await original(path);details.open=true;details.append(el('summary','',path));
    const pre=el('pre','diff');if(typeof next==='string'){
      const patch=createTwoFilesPatch('a/'+path,'b/'+path,typeof old==='string'?old:'',next,'','',{context:3});
      for(const line of patch.split('\n'))pre.append(el('span',line.startsWith('+')?'add':line.startsWith('-')?'del':line.startsWith('@@')?'pos':'',line||' '));
    }else pre.append(el('span','', 'Binary image · '+next.length.toLocaleString()+' bytes'+(old?' (replacement)':' (new file)')));
    details.append(pre);$('diff-files').append(details);
  }
  $('publish-dialog').showModal();
};
$('publish-form').onsubmit=async e=>{
  e.preventDefault();if(state.busy||!state.client)return;
  state.busy=true;$('publish-submit').disabled=true;$('publish-error').textContent='';updateChrome();
  try{
    const sha=await state.client.publish(state.repo,state.branch,state.snapshot,state.changes,$('commit-message').value);
    const previous=new Map(state.changes);state.changes.clear();state.history.clear();
    for(const [p,v] of previous)state.originals.set(p,v);
    $('publish-dialog').close();
    try{state.snapshot=await state.client.snapshot(state.repo,state.branch);state.originals.clear();await original(state.file);}
    catch(e){state.client=null;report('Commit '+sha.slice(0,8)+' published. Reconnect to refresh repository state.',true);}
    if(state.client)report('Published commit '+sha.slice(0,8)+'. Your deployment pipeline now controls when it goes live.');
    showFile();
  }catch(e){$('publish-error').textContent=e.message;}
  finally{state.busy=false;$('publish-submit').disabled=false;updateChrome();}
};
function download(name,content,type){const url=URL.createObjectURL(new Blob([content],{type}));const a=el('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),5000);}
$('export').onclick=()=>download('pagecommit-draft.json',JSON.stringify({version:1,repo:state.repo,branch:state.branch,base:state.snapshot.commit,files:[...state.changes].map(([path,value])=>({path,encoding:typeof value==='string'?'utf8':'base64',content:typeof value==='string'?value:bytesBase64(value)}))},null,2),'application/json');
$('import').onclick=()=>$('draft-file').click();
$('draft-file').onchange=async e=>{
  try{const file=e.target.files[0];if(!file)return;if(file.size>50*1024*1024)throw Error('Draft exceeds 50 MiB.');
    const d=JSON.parse(await file.text());if(d.version!==1||d.repo!==state.repo||d.branch!==state.branch||d.base!==state.snapshot.commit||!Array.isArray(d.files))throw Error('Connect to the same repository, branch and base commit before importing this draft.');
    if(!confirmDiscard())return;
    const pending=new Map();for(const f of d.files){if(!validPath(f.path)||!editable(f.path)||!['utf8','base64'].includes(f.encoding)||typeof f.content!=='string'||(f.encoding==='utf8'&&!textFile(f.path))||(f.encoding==='base64'&&!imageFile(f.path)))throw Error('Draft contains an unsupported file.');const v=f.encoding==='utf8'?f.content:base64Bytes(f.content);if((typeof v==='string'?encoder.encode(v).length:v.length)>(textFile(f.path)?maxText:maxImage))throw Error('Draft file is too large.');await original(f.path);pending.set(f.path,v);}
    state.changes=new Map();state.history=new Map();for(const [p,v] of pending)setChange(p,v);showFile();report('Draft imported.');
  }catch(e){err(e);}finally{e.target.value='';}
};
$('upload-asset').onclick=()=>$('image-file').click();
$('image-file').onchange=async e=>{
  try{const file=e.target.files[0];if(!file)return;if(file.size>maxImage)throw Error('Images must be at most 8 MiB.');
    const path=prompt('Repository path for this image:',(state.root?state.root+'/':'')+'images/'+file.name.replace(/[^a-zA-Z0-9_.-]/g,'-'));
    if(path===null)return;if(!validPath(path)||!imageFile(path))throw Error('Choose a valid image path within the website root.');
    if((state.snapshot.files.has(path)||state.changes.has(path))&&!confirm('Replace '+path+'?'))return;
    await original(path);setChange(path,new Uint8Array(await file.arrayBuffer()));
    if(htmlFile(state.file)&&state.selected!==null&&info(value(),state.selected).tag==='img'){edit((s,o)=>setAttr(s,o,'src',relativePath(state.file,path)));}else await openFile(path);
    report('Image staged. Publish to upload it to GitHub.');
  }catch(e){err(e);}finally{e.target.value='';}
};
window.addEventListener('beforeunload',e=>{if(state.changes.size){e.preventDefault();e.returnValue='';}});
showFile();
