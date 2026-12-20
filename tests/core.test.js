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
  assert.match(changed,/style="color: red"/);
  assert.equal(info(changed,h).attrs.style,'color: red');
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
