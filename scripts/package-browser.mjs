import fs from 'node:fs/promises';
const p=JSON.parse(await fs.readFile('package.json','utf8'));
const folder='release/PageCommit-'+p.version+'-browser';
await fs.rm(folder,{force:true,recursive:true});await fs.mkdir(folder,{recursive:true});
await fs.cp('dist',folder,{recursive:true});
await fs.copyFile('scripts/serve.mjs',folder+'/serve.mjs');
await fs.copyFile('LICENSE',folder+'/LICENSE');
await fs.writeFile(folder+'/README.txt','PageCommit '+p.version+'\n\nHost these static files on a trusted web origin or run node serve.mjs with Node.js 22+ and open http://127.0.0.1:4173. Do not double-click index.html.\nThe local server serves only these files. All repository requests go directly to GitHub.\n');
