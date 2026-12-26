import {readFile,cp,mkdir,writeFile,access} from 'node:fs/promises';
import {resolve,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {validateBook,TITLE} from './public/book-data.mjs';
const here=dirname(fileURLToPath(import.meta.url)),source=resolve(here,'public');
const book=validateBook(JSON.parse(await readFile(resolve(source,'book.json'),'utf8')));
for(const p of book.spreads){
 if(p.image.startsWith('data:image/')) continue;
 if(p.image.includes(':')||p.image.startsWith('/')||p.image.split('/').includes('..')) throw Error('Illustration must be a preserved local asset: '+p.number);
 await access(resolve(source,p.image));
}
const root=resolve(here,'../..'),out=resolve(root,'public/ar-experiments/mayhem-ar/architect-and-useless-001');
const hub=resolve(root,'public/ar-experiments/mayhem-ar/projects/index.html');
const original=await readFile(hub,'utf8'),marker='id="architect-and-useless-001"';
const card='<article class="card" id="architect-and-useless-001"><h2>'+TITLE+'</h2><p>Ancient illustrated book with 36 original story pages and their illustrations. Place it flat on a detected ground surface, then swipe the pages. Adjustable size and ground alignment.</p><p><small>World-tracked ground placement with native anchors where supported; camera-free preview. Physical phone tracking awaits verification.</small></p><a href="../architect-and-useless-001/">Open '+TITLE+'</a></article>';
const existing=original.match(/<article[^>]*id="architect-and-useless-001"[\s\S]*?<\/article>/g);
if(existing&&existing.length!==1)throw Error('Duplicate project cards; preserve the existing suite.');
let revised;
if(existing){revised=original.replace(existing[0],card);}
else{const insertion=original.indexOf('<div class="grid">');if(insertion<0)throw Error('Suite grid not found.');revised=original.slice(0,insertion+18)+card+original.slice(insertion+18);}
await mkdir(out,{recursive:true});await cp(source,out,{recursive:true});
await writeFile(hub,revised);
console.log('Prepared local distribution and Suite card. No git push, no deployment.');
