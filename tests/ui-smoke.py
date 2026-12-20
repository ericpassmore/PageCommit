from playwright.sync_api import sync_playwright
import json, base64, pathlib, hashlib, os
repo=pathlib.Path(os.environ.get('HAPPYMUSIK_FIXTURE','../happymusik-test'))
files={str(p.relative_to(repo)):p.read_bytes() for p in [repo/'index.html',repo/'static/BigCello.png',repo/'static/hm_logo.svg']}
blobs={hashlib.sha1(v).hexdigest():v for v in files.values()}
entries=[{'path':k,'sha':hashlib.sha1(v).hexdigest(),'mode':'100644','type':'blob','size':len(v)} for k,v in files.items()]
calls=[]; published=[]
def handle(route):
 req=route.request
 if req.method=='OPTIONS':
  route.fulfill(status=204,headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'*','Access-Control-Allow-Methods':'GET, POST, PATCH, OPTIONS'});return
 url=req.url;calls.append((req.method,url))
 assert req.headers.get('authorization')=='Bearer fake-token'
 if url.endswith('/repos/ericpassmore/happymusik'):data={'default_branch':'main'}
 elif '/git/ref/heads/' in url:data={'object':{'sha':'old'}}
 elif url.endswith('/git/commits/old'):data={'tree':{'sha':'tree1'}}
 elif url.endswith('/git/trees/tree1?recursive=1'):data={'tree':entries,'truncated':False}
 elif '/git/blobs/' in url:data={'encoding':'base64','content':base64.b64encode(blobs[url.split('/')[-1]]).decode()}
 elif req.method=='POST' and url.endswith('/git/trees'):
  published.append(req.post_data_json);data={'sha':'tree2'}
 elif req.method=='POST' and url.endswith('/git/commits'):data={'sha':'new'}
 elif req.method=='PATCH' and '/git/refs/heads/' in url:
  assert req.post_data_json=={'sha':'new','force':False};data={}
 else: raise Exception(url)
 route.fulfill(status=200,json=data,headers={'Access-Control-Allow-Origin':'*'})
with sync_playwright() as p:
 browser=p.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH'),headless=True,args=['--no-sandbox','--disable-gpu','--no-proxy-server'])
 page=browser.new_page(viewport={'width':1440,'height':900})
 page.route('https://api.github.com/**',handle)
 outside=[]
 page.on('request',lambda r: outside.append(r.url) if r.url.startswith('http') and not r.url.startswith((os.environ.get('PAGECOMMIT_URL','http://127.0.0.1:4181'),'https://api.github.com/')) else None)
 page.on('pageerror',lambda e: print('PAGEERROR',e))
 page.goto(os.environ.get('PAGECOMMIT_URL','http://127.0.0.1:4181'))
 page.locator('#connect').click()
 page.locator('#token').fill('fake-token')
 page.locator('#repo').fill('ericpassmore/happymusik')
 page.locator('#branch').fill('pagecommit/v0.1.0-smoke-test')
 page.locator('#remember').check()
 page.locator('#connect-submit').click()
 f=page.frame_locator('#preview')
 page.locator('#connection-dialog').wait_for(state='hidden',timeout=12000); f.get_by_text('Our Mission — PageCommit test',exact=True).wait_for(timeout=10000)
 assert 'Our Mission' in f.locator('h2').first.inner_text()
 assert f.locator('img').first.get_attribute('src').startswith('blob:')
 assert page.evaluate("localStorage.getItem('pagecommit-token')")=='fake-token'
 f.locator('h2').first.click()
 page.get_by_role('textbox',name='Text',exact=True).fill('Browser validation')
 page.get_by_role('button',name='Apply',exact=True).first.click()
 f.get_by_text('Browser validation',exact=True).wait_for()
 page.on('dialog',lambda d:d.accept())
 f.locator('.event-title').first.click()
 page.get_by_role('button',name='Duplicate',exact=True).click()
 assert f.locator('.event-title').count()>=2
 page.locator('#undo').click()
 page.locator('#review').click()
 assert 'Browser validation' in page.locator('#diff-files').inner_text()
 page.locator('#publish-submit').click()
 page.locator('#publish-dialog').wait_for(state='hidden')
 assert published and 'Browser validation' in published[0]['tree'][0]['content']
 assert not outside,outside
 print('PASS: live fixture mock GitHub connect, token retention, local image, text, duplication, undo, diff, atomic publish, no external network.')
 browser.close()
