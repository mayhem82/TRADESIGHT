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
if(original.includes(marker))throw Error('Existing project card: inspect it before replacing anything.');
const card='<article class="card" id="architect-and-useless-001"><h2>'+TITLE+'</h2><p>Ancient illustrated book with 36 original pages with their own illustrations and 39-rule mapping. 36 paired spreads, adjustable height, size, and placement; open from the AR Suite.</p><p><small>World-tracked AR when supported. Separate screen-relative camera overlay; physical phone verification required.</small></p><a href="../architect-and-useless-001/">Open '+TITLE+'</a></article>';
const insertion=original.indexOf('<div class="grid">');if(insertion<0)throw Error('Suite grid not found.');
// Refuse accidental publication: script only prepares a local checkout, never pushes.
await mkdir(out,{recursive:true});await cp(source,out,{recursive:true});
await writeFile(hub,original.slice(0,insertion+18)+card+original.slice(insertion+18));
console.log('Prepared local distribution and Suite card. No git push, no deployment.');
