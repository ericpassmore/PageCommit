import {parse,serialize} from 'parse5';
import postcss from 'postcss';
import valueParser from 'postcss-value-parser';

const imageTypes={png:'image/png',jpg:'image/jpeg',jpeg:'image/jpeg',gif:'image/gif',webp:'image/webp',avif:'image/avif',svg:'image/svg+xml',ico:'image/x-icon',bmp:'image/bmp'};
const fontTypes={woff:'font/woff',woff2:'font/woff2',ttf:'font/ttf',otf:'font/otf'};
export const assetType=path=>({...imageTypes,...fontTypes})[path.split('.').at(-1).toLowerCase()];
const banned=new Set(['script','iframe','frame','frameset','object','embed','base','meta','noscript','template','portal','audio','video','source','track','svg','math']);
const selectable=new Set(['a','abbr','address','article','aside','b','blockquote','br','button','caption','cite','code','dd','details','div','dl','dt','em','figcaption','figure','footer','h1','h2','h3','h4','h5','h6','header','hr','i','img','label','li','main','mark','nav','ol','p','pre','q','s','section','small','span','strong','sub','summary','sup','table','tbody','td','th','thead','tr','u','ul']);
const attrNames=new Set(['id','class','title','alt','width','height','align','valign','colspan','rowspan','scope','lang','dir','role','open','hidden','type','value','name','checked','disabled','placeholder','for','tabindex','aria-label','aria-hidden','aria-expanded','aria-current','aria-describedby','aria-labelledby','loading','decoding','start','reversed']);
const attr=(node,name)=>node.attrs?.find(a=>a.name===name)?.value;
const set=(node,name,value)=>{node.attrs=node.attrs.filter(a=>a.name!==name);node.attrs.push({name,value});};
export function resolvePath(value, from, root='') {
  value=value.trim();
  if(!value || value.startsWith('#') || value.startsWith('//') || /^[a-z][a-z0-9+.-]*:/i.test(value) || value.includes('\\')) return null;
  const raw=value.split(/[?#]/)[0];
  const base=(value.startsWith('/')?root:from.split('/').slice(0,-1).join('/')).split('/').filter(Boolean);
  for(const part of raw.split('/')) {
    let segment;
    try{segment=decodeURIComponent(part);}catch{return null;}
    if(segment.includes('/')||segment.includes('\\')||segment.includes('\0')) return null;
    if(segment==='..'){if(!base.length)return null;base.pop();}
    else if(segment && segment!=='.')base.push(segment);
  }
  const path=base.join('/');
  if (root && path!==root && !path.startsWith(root+'/')) return null;
  return path || null;
}

const previewCsp="default-src 'none'; script-src 'none'; style-src 'unsafe-inline'; img-src blob: data:; font-src blob: data:; connect-src 'none'; frame-src 'none'; object-src 'none'; media-src 'none'; form-action 'none'; base-uri 'none'";
const textNode=value=>({nodeName:'#text',value,parentNode:null});
function element(tag,attrs=[],children=[]) {
  const n={nodeName:tag,tagName:tag,attrs,namespaceURI:'http://www.w3.org/1999/xhtml',childNodes:children,parentNode:null};
  children.forEach(c=>c.parentNode=n);return n;
}
export async function buildPreview({source,path,root='',readText,readBytes}) {
  const urls=new Map(), warnings=new Set();
  async function asset(url,from) {
    if (/^data:image\/(png|jpeg|gif|webp|avif);base64,[a-z0-9+/=\s]+$/i.test(url)) return url;
    const local=resolvePath(url,from,root), mime=local&&assetType(local);
    if(!local||!mime){if(url&&!url.startsWith('#'))warnings.add('External or unsupported resources are blocked.');return '';}
    if(!urls.has(local)) urls.set(local,(async()=>{
      try{return URL.createObjectURL(new Blob([await readBytes(local)],{type:mime}));}
      catch{warnings.add('Missing resource: '+local);return '';}
    })());
    return await urls.get(local);
  }
  async function css(text,from,seen=new Set()) {
    let ast;
    try{ast=postcss.parse(text);}catch{warnings.add('Could not parse stylesheet: '+from);return '';}
    const imports=[];ast.walkAtRules('import',r=>imports.push(r));
    for(const r of imports) {
      const parsed=valueParser(r.params);const first=parsed.nodes[0];
      const value=first?.type==='string'?first.value:first?.type==='function'&&first.value.toLowerCase()==='url'?first.nodes[0]?.value:'';
      const local=value&&resolvePath(value,from,root);
      if(local&&!seen.has(local)&&seen.size<15) {
        try{
          const imported=await css(await readText(local),local,new Set([...seen,local]));
          const nodes=postcss.parse(imported).nodes;
          const suffix=valueParser.stringify(parsed.nodes.slice(1)).trim();
          if(suffix && !/^(layer|supports)\b/i.test(suffix)){const wrapper=postcss.atRule({name:'media',params:suffix});wrapper.append(nodes);r.replaceWith(wrapper);}
          else if(!suffix)r.replaceWith(...nodes);
          else {warnings.add('Complex CSS imports are not rendered.');r.remove();}
        }catch{warnings.add('Missing stylesheet: '+local);r.remove();}
      }else{warnings.add('External or cyclic CSS imports are blocked.');r.remove();}
    }
    const declarations=[];ast.walkDecls(d=>declarations.push(d));
    await Promise.all(declarations.map(async d=>{
      const parsed=valueParser(d.value), jobs=[];
      parsed.walk(n=>{if(n.type==='function'&&n.value.toLowerCase()==='url'){
        const original=n.nodes[0]?.value||'';
        if(original.startsWith('blob:'))return false;
        jobs.push((async()=>{const mapped=await asset(original,from);n.nodes=[{type:'string',quote:'"',value:mapped||'data:,'}];})());
        return false;
      }});
      await Promise.all(jobs);d.value=parsed.toString();
    }));
    return ast.toString();
  }
  async function sanitize(node) {
    if (node.nodeName==='#comment')return null;
    if(node.tagName){
      if(node.namespaceURI!=='http://www.w3.org/1999/xhtml'||banned.has(node.tagName))return null;
      if(node.tagName==='link'){
        if(!(attr(node,'rel')||'').toLowerCase().split(/\s+/).includes('stylesheet'))return null;
        const local=resolvePath(attr(node,'href')||'',path,root);
        if(!local){warnings.add('External stylesheets are blocked.');return null;}
        try{return element('style',attr(node,'media')?[{name:'media',value:attr(node,'media')}]:[],[textNode((await css(await readText(local),local,new Set([local]))).replace(/<\/style/gi,'<\\/style'))]);}
        catch{warnings.add('Missing stylesheet: '+local);return null;}
      }
      if(node.tagName==='style'){
        const value=node.childNodes.map(c=>c.value||'').join('');
        node.attrs=[];node.childNodes=[textNode((await css(value,path)).replace(/<\/style/gi,'<\\/style'))];return node;
      }
      const original=node.attrs;node.attrs=original.filter(a=>attrNames.has(a.name)||(/^data-[a-z0-9_-]+$/.test(a.name)&&a.name!=='data-pc-offset')||/^aria-[a-z-]+$/.test(a.name));
      if (selectable.has(node.tagName)&&node.sourceCodeLocation?.startTag) set(node,'data-pc-offset',String(node.sourceCodeLocation.startTag.startOffset));
      const inline=original.find(a=>a.name==='style')?.value;
      if(inline){const wrapped=await css('x{'+inline+'}',path);if(wrapped.startsWith('x{'))set(node,'style',wrapped.slice(2,-1));}
      if(node.tagName==='img') {
        const src=original.find(a=>a.name==='src')?.value;
        if(src){const mapped=await asset(src,path);if(mapped)set(node,'src',mapped);}
      }
      if(node.tagName==='a')set(node,'href','#');
      if(['input','textarea','select','button'].includes(node.tagName))set(node,'tabindex','-1');
    }
    if(node.childNodes){
      const children=await Promise.all(node.childNodes.map(sanitize));
      node.childNodes=children.filter(Boolean);node.childNodes.forEach(c=>c.parentNode=node);
    }
    return node;
  }
  try {
    const doc=await sanitize(parse(source,{sourceCodeLocationInfo:true}));
    const html=doc.childNodes.find(n=>n.tagName==='html');
    const head=html.childNodes.find(n=>n.tagName==='head');
    const meta=element('meta',[{name:'http-equiv',value:'Content-Security-Policy'},{name:'content',value:previewCsp}]);
    const charset=element('meta',[{name:'charset',value:'utf-8'}]);
    const selection=element('style',[],[textNode('[data-pc-offset]{cursor:pointer!important} [data-pc-selected]{outline:2px solid #347bf7!important;outline-offset:2px!important} [data-pc-offset]:hover{outline:1px dashed #347bf7!important;outline-offset:2px!important}')]);
    head.childNodes.unshift(charset,meta);head.childNodes.push(selection);
    const output=serialize(doc);
    return {html:output,warnings:[...warnings],dispose:async()=>{for(const p of urls.values()){const u=await p;if(u)URL.revokeObjectURL(u);}}};
  }catch(e){for(const p of urls.values()){const u=await p;if(u)URL.revokeObjectURL(u);}throw e;}
}
