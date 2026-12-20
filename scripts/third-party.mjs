// Collect license notices for bundled browser dependencies.
import fs from 'node:fs/promises';
import path from 'node:path';
const lock=JSON.parse(await fs.readFile('package-lock.json','utf8'));
const sections=[];
for(const [location,entry] of Object.entries(lock.packages)){
  if(!location||entry.dev||!location.startsWith('node_modules/'))continue;
  const pkg=JSON.parse(await fs.readFile(path.join(location,'package.json'),'utf8'));
  const ls=await fs.readdir(location);
  const notices=ls.filter(n=>/^(licen[cs]e|copying|notice)(\.|$)/i.test(n));
  let text= '';
  for(const name of notices){try{text+='\n'+name+'\n'+await fs.readFile(path.join(location,name),'utf8');}catch{}}
  sections.push(pkg.name+' '+pkg.version+' ('+(pkg.license||entry.license||'See package')+')\n'+text);
}
await fs.writeFile('dist/THIRD_PARTY_LICENSES.txt',sections.join('\n\n'+'='.repeat(72)+'\n\n'));
