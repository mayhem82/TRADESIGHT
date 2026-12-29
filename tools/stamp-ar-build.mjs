import {readdir,readFile,writeFile} from 'node:fs/promises';
import {join,relative} from 'node:path';
const root=process.argv[2]||'dist/ar-experiments/mayhem-ar';
const sha=process.env.GITHUB_SHA;
if(!/^[0-9a-f]{40}$/i.test(sha||''))throw Error('GITHUB_SHA must identify the source commit');
let count=0;
async function walk(dir){
 for(const entry of await readdir(dir,{withFileTypes:true})){
  const path=join(dir,entry.name);
  if(entry.isDirectory()){await walk(path);continue}
  if(!entry.isFile()||!entry.name.endsWith('.html')||entry.name.startsWith('baseline-')||path.includes('/stone-room/'))continue;
  let html=await readFile(path,'utf8');
  if(!/<body(?:\s[^>]*)?>/i.test(html))continue;
  const build=sha.slice(0,10);
  const label='<div role="status" aria-label="AR Suite build" style="position:relative;z-index:1;padding:6px 12px;background:#173940;color:#eaf7f1;font:600 14px/1.4 system-ui,sans-serif">AR Suite build: '+build+'</div>';
  html=html.replace(/<body(?:\s[^>]*)?>/i,m=>m+label);
  await writeFile(path,html);count++;
 }
}
await walk(root);if(!count)throw Error('No AR HTML pages found');
console.log('Stamped '+count+' AR pages with suite build '+sha.slice(0,10));
