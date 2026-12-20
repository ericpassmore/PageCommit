import {parse} from 'parse5';
import postcss from 'postcss';

export function documentTree(source) { return parse(source, {sourceCodeLocationInfo:true}); }
export function walk(node, visitor) {
  visitor(node);
  for (const child of node.childNodes || []) walk(child, visitor);
}
export function findElement(source, offset) {
  let found;
  walk(documentTree(source), n => {
    if (n.tagName && n.sourceCodeLocation?.startTag?.startOffset === Number(offset)) found=n;
  });
  if (!found) throw new Error('Select an element in the current preview.');
  return found;
}
export const escapeText = value => String(value).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
export const escapeAttribute = value => escapeText(value).replace(/"/g,'&quot;').replace(/'/g,'&#39;');
function replace(source, start, end, value) { return source.slice(0,start)+value+source.slice(end); }
export function info(source, offset) {
  const node = findElement(source,offset);
  const location = node.sourceCodeLocation;
  const attrs = Object.fromEntries(node.attrs.map(a=>[a.name,a.value]));
  const textOnly = !!location.endTag && node.childNodes.every(c=>c.nodeName==='#text');
  return {tag:node.tagName, attrs, textOnly, text:textOnly?node.childNodes.map(c=>c.value).join(''):'', removable:!!location.endTag || ['img','input','hr','br','source','wbr','area','col','embed','param','track'].includes(node.tagName), container:!!location.endTag};
}
export function setText(source, offset, text) {
  const node = findElement(source,offset);
  if (!info(source,offset).textOnly) throw new Error('Select a text-only element to avoid overwriting nested markup.');
  const loc=node.sourceCodeLocation;
  return replace(source,loc.startTag.endOffset,loc.endTag.startOffset,escapeText(text));
}
export function setAttr(source,offset,name,value) {
  if (!/^[a-z][a-z0-9:-]*$/.test(name)) throw new Error('Invalid attribute.');
  const node=findElement(source,offset), loc=node.sourceCodeLocation, old=loc.attrs?.[name];
  if (old) {
    const original=source.slice(old.startOffset,old.endOffset);
    if (value === null) return replace(source,old.startOffset,old.endOffset,'');
    const quoted=original.match(/^([^=]+?\s*=\s*)(["'])([\s\S]*)\2$/);
    if (quoted) return replace(source,old.startOffset,old.endOffset,quoted[1]+quoted[2]+escapeAttribute(value)+quoted[2]);
    const bare=original.match(/^([^=]+?\s*=\s*)([^\s]+)$/);
    return replace(source,old.startOffset,old.endOffset,(bare?bare[1]:name+'=')+'"'+escapeAttribute(value)+'"');
  }
  if (value===null) return source;
  let pos=loc.startTag.endOffset-1;
  if(source[pos-1]==='/') pos--;
  return replace(source,pos,pos,' '+name+'="'+escapeAttribute(value)+'"');
}
export function setStyle(source,offset,property,value) {
  if (!/^[-a-z]+$/.test(property)) throw new Error('Invalid CSS property.');
  const style=info(source,offset).attrs.style || '';
  let root;
  try { root=postcss.parse('x{'+style+'}'); } catch { throw new Error('Existing inline CSS could not be parsed. Use source mode.'); }
  const rule=root.first;
  if (value.trim()) {
    const parsed=postcss.parse('x{'+property+':'+value+'}').first;
    if(parsed.nodes.length!==1 || parsed.first.type!=='decl' || parsed.first.prop!==property) throw new Error('Enter a single CSS value.');
    const matches=rule.nodes.filter(n=>n.type==='decl'&&n.prop===property);
    if(matches.length) { const last=matches.at(-1); last.value=parsed.first.value; last.important=parsed.first.important; }
    else rule.append(parsed.first.clone());
  } else {
    rule.nodes.filter(n=>n.type==='decl'&&n.prop===property).forEach(n=>n.remove());
  }
  const output=rule.toString();
  return setAttr(source,offset,'style',output.slice(output.indexOf('{')+1,-1).trim() || null);
}
const blocks = {
  paragraph:'<p>New paragraph</p>', heading:'<h2>New heading</h2>',
  link:'<a href="#">New link</a>', image:'<img src="" alt="New image">', divider:'<hr>',
  section:'<section><h2>New section</h2><p>Add your content here.</p></section>'
};
export function insertBlock(source,offset,position,kind) {
  if (!Object.hasOwn(blocks,kind)) throw new Error('Unknown block.');
  const loc=findElement(source,offset).sourceCodeLocation;
  const pos=position==='before'?loc.startOffset:position==='after'?loc.endOffset:position==='inside'?loc.endTag?.startOffset:undefined;
  if(pos===undefined) throw new Error('This element cannot contain new content.');
  const line=source.lastIndexOf('\n',loc.startOffset-1);
  const indent=source.slice(line+1,loc.startOffset).match(/^\s*$/)?.[0]||'';
  const eol=source.includes('\r\n')?'\r\n':'\n';
  const text=position==='before'?blocks[kind]+eol+indent:position==='inside'?eol+indent+'  '+blocks[kind]+eol+indent:eol+indent+blocks[kind];
  return replace(source,pos,pos,text);
}
export function removeElement(source,offset) {
  const node=findElement(source,offset);
  if (['html','head','body'].includes(node.tagName) || !info(source,offset).removable) throw new Error('This element cannot be deleted safely in visual mode.');
  return replace(source,node.sourceCodeLocation.startOffset,node.sourceCodeLocation.endOffset,'');
}
export function duplicateElement(source,offset,limit=65536) {
  const node=findElement(source,offset);
  if(!['div','span','tr'].includes(node.tagName)||!node.sourceCodeLocation.endTag)throw new Error('Select a complete div, span, or tr to duplicate.');
  const {startOffset,endOffset}=node.sourceCodeLocation;
  const markup=source.slice(startOffset,endOffset);
  if(new TextEncoder().encode(markup).length>limit)throw new Error('This element exceeds the 64 KiB duplication limit.');
  const lineStart=source.lastIndexOf('\n',startOffset-1)+1;
  const indent=source.slice(lineStart,startOffset);
  const separator=node.tagName!=='span'&&lineStart>0&&/^\s*$/.test(indent)?(source.includes('\r\n')?'\r\n':'\n')+indent:'';
  return replace(source,endOffset,endOffset,separator+markup);
}
export function directTextNodes(source,offset) {
  return findElement(source,offset).childNodes.map((n,index)=>({n,index})).filter(({n})=>n.nodeName==='#text' && n.value.trim() && n.sourceCodeLocation).map(({n,index})=>({index,text:n.value}));
}
export function setTextNode(source,offset,index,text) {
  const n=findElement(source,offset).childNodes[index];
  if(n?.nodeName!=='#text'||!n.sourceCodeLocation)throw new Error('Select a current text fragment.');
  return replace(source,n.sourceCodeLocation.startOffset,n.sourceCodeLocation.endOffset,escapeText(text));
}
