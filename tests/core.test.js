import test from 'node:test';
import assert from 'node:assert/strict';
import {setText,setAttr,setStyle,removeElement,insertBlock,info} from '../src/source.js';
import {GitHub,repoName,base64Bytes,bytesBase64} from '../src/github.js';
const html='<!DOCTYPE html>\r\n<!-- untouched -->\r\n<h1 id=title class="big">Hello &amp; world</h1>\r\n<p>Keep <em>this</em></p>';
const h=html.indexOf('<h1'), p=html.indexOf('<p>');
test('text edits preserve surrounding source including CRLF and comments',()=>{
  assert.equal(setText(html,h,'New < title'),html.replace('Hello &amp; world','New &lt; title'));
  assert.throws(()=>setText(html,p,'bad'),/nested/);
});
test('attribute edits preserve existing name, spacing, quotes and unrelated markup',()=>{
  assert.equal(setAttr(html,h,'class','small & more'),html.replace('class="big"','class="small &amp; more"'));
  assert.equal(setAttr(html,h,'id','new id'),html.replace('id=title','id="new id"'));
  assert.equal(setAttr(html,h,'title','hi'),html.replace('class="big">','class="big" title="hi">'));
});
test('style, insertion and deletion are localized',()=>{
  let changed=setStyle(html,h,'color','red');
  assert.match(changed,/style="color:red"/);
  assert.equal(info(changed,h).attrs.style,'color:red');
  assert.match(insertBlock(html,h,'after','paragraph'),/<\/h1>\r\n<p>New paragraph<\/p>/);
  assert.equal(removeElement(html,h),html.replace('<h1 id=title class="big">Hello &amp; world</h1>',''));
});
test('path and byte encoding',()=>{
  assert.equal(repoName('https://github.com/example/project.git'),'example/project');
  assert.throws(()=>repoName('https://evil.com/example/project'));
  const data=new Uint8Array([0,255,80,10]);assert.deepEqual(base64Bytes(bytesBase64(data)),data);
});
test('publish sends one atomic tree and a non-force ref update',async()=>{
  const calls=[];
  const github=new GitHub('secret',async(url,options)=>{
    calls.push([url,options]);
    const payload=url.includes('/git/ref/heads/')?{object:{sha:'old'}}:url.endsWith('/git/trees')?{sha:'tree2'}:url.endsWith('/git/commits')?{sha:'new'}:{};
    return new Response(JSON.stringify(payload),{status:200});
  });
  const sha=await github.publish('owner/repo','main',{commit:'old',tree:'tree1',files:new Map()},new Map([['index.html','hi'],['style.css','p{}']]),'Update');
  assert.equal(sha,'new');
  assert.equal(JSON.parse(calls.find(([url])=>url.endsWith('/git/trees'))[1].body).tree.length,2);
  assert.deepEqual(JSON.parse(calls.at(-1)[1].body),{sha:'new',force:false});
  assert(calls.every(([url])=>url.startsWith('https://api.github.com/')));
});
test('publish fails before writes if branch advanced',async()=>{
  let n=0;
  const gh=new GitHub('secret',async()=>{n++;return new Response(JSON.stringify({object:{sha:'newer'}}));});
  await assert.rejects(gh.publish('a/b','main',{commit:'old',tree:'tree',files:new Map()},new Map([['a','b']]),'msg'),/changed/);
  assert.equal(n,1);
});
import {duplicateElement,directTextNodes,setTextNode} from '../src/source.js';
import {buildPreview,resolvePath} from '../src/preview.js';
test('duplicate the complete div, span and table row with 64 KiB upper bound',()=>{
  for(const tag of ['div','span','tr']){
    const block=tag==='tr'?'<tr><td>Row</td></tr>':'<'+tag+'>Text</'+tag+'>';
    const source=tag==='tr'?'<table>'+block+'</table>':block;
    assert.equal(duplicateElement(source,source.indexOf(block)),source.replace(block,block+block));
  }
  assert.throws(()=>duplicateElement('<div>'+'é'.repeat(32768)+'</div>',0),/64 KiB/);
  assert.throws(()=>duplicateElement('<p>text</p>',0),/div, span, or tr/);
});
test('edit direct text fragments without replacing nested markup',()=>{
  const source='<p>Hello <em>there</em>!</p>';
  const parts=directTextNodes(source,0);assert.equal(parts.length,2);
  assert.equal(setTextNode(source,0,parts[0].index,'Hi '),'<p>Hi <em>there</em>!</p>');
});
test('preview rewrites local resources and blocks external and executable content',async()=>{
  const fetched=[];
  const {html,warnings,dispose}=await buildPreview({
    source:'<!doctype html><head><script>fetch("https://evil.example")</script><meta http-equiv="refresh" content="0;url=https://evil.example"><link rel="stylesheet" href="/site.css"><link rel="stylesheet" href="https://evil.example/style.css"></head><body><img src="local.png" onerror="alert(1)"><iframe src="https://evil.example"></iframe><a href="https://evil.example">Link</a><img src="https://evil.example/track.png"></body>',
    path:'docs/index.html',root:'docs',readText:async p=>{fetched.push(p);return 'body{background-image:url("local.png")}';},
    readBytes:async p=>{fetched.push(p);return new Uint8Array([1,2,3]);}
  });
  assert(!html.includes('evil.example'));assert(!html.includes('<script'));assert(!html.includes('<iframe'));assert(!html.includes('onerror'));
  assert(html.includes('blob:'));assert(html.includes('script-src'));
  assert(fetched.every(p=>p.startsWith('docs/')));assert(warnings.length);
  await dispose();
});
test('site root path resolution',()=>{
  assert.equal(resolvePath('../images/a.png','docs/sub/page.html','docs'),'docs/images/a.png');
  assert.equal(resolvePath('/images/a.png','docs/sub/page.html','docs'),'docs/images/a.png');
  assert.equal(resolvePath('../../secret','docs/sub/page.html','docs'),null);
  assert.equal(resolvePath('https://evil.example/a.png','docs/index.html','docs'),null);
});
test('default fetch preserves the global receiver used by browser fetch', async()=>{
  const saved=globalThis.fetch;
  try {
    globalThis.fetch=function(_url){assert.equal(this,globalThis);return Promise.resolve(new Response('{"default_branch":"main"}'));};
    assert.deepEqual(await new GitHub('token').info('owner/repo'),{default_branch:'main'});
  } finally { globalThis.fetch=saved; }
});
