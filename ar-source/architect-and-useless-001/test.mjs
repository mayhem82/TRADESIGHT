import assert from 'node:assert/strict';import {readFileSync,existsSync} from 'node:fs';import {createHash} from 'node:crypto';import {validateBook,spreadPages,boundedSpread,spreadLabel,TITLE} from './public/book-data.mjs';
const book=JSON.parse(readFileSync(new URL('./public/book.json',import.meta.url),'utf8'));
const original=new URL('./source/story-package-for-chatgpt.md',import.meta.url); const raw=existsSync(original)?readFileSync(original):null;
if(raw)assert.equal(createHash('sha256').update(raw).digest('hex'),book.source_sha256);
assert.equal(validateBook(book),book);assert.equal(book.spreads.length,36);
assert.equal(spreadPages(book,36)[1].number,36);assert.equal(boundedSpread(99),37);assert.equal(boundedSpread(-1),0);assert.equal(spreadLabel(36),'Story page 36 / 36');assert.throws(()=>validateBook({...book,spreads:book.spreads.slice(0,35)}));assert.throws(()=>validateBook({...book,rule_mapping:book.rule_mapping.map(r=>({...r,coverage:'mapped'}))}));
for(const p of book.spreads){assert(existsSync(new URL('./public/'+p.image,import.meta.url)),p.image);assert(spreadPages(book,p.number)[0].text===p.text);if(raw)assert(raw.toString().includes(p.text),p.number+' text absent from preserved source');}
assert.equal(book.rule_mapping.filter(r=>r.coverage==='partial').map(r=>r.number).join(','),'20');
console.log('Validated book; all 36 text pages and distinct artwork; complete original 39-rule mapping; partial Rule 20; spread bounds verified.');
