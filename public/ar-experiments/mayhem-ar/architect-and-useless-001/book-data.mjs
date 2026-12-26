export const TITLE='The Book of the Architect and Useless';
export const SPREAD_COUNT=36, PAGE_COUNT=36, RULE_COUNT=39;
export function validateBook(book){
 if(!book||book.title!==TITLE)throw Error('The exact book title is required.');
 if(book.story_page_count!==PAGE_COUNT||!Array.isArray(book.spreads)||book.spreads.length!==PAGE_COUNT)throw Error('Exactly 36 original story pages and corresponding illustrations are required.');
 if(!Array.isArray(book.rule_mapping)||book.rule_mapping.length!==RULE_COUNT)throw Error('The original 39-entry rule mapping is required.');
 for(let i=0;i<RULE_COUNT;i++){
  const r=book.rule_mapping[i];if(r.number!==i+1||!r.title||!r.as_supplied||!Array.isArray(r.story_pages)||!r.story_pages.length||r.story_pages.some(n=>!Number.isInteger(n)||n<1||n>PAGE_COUNT))throw Error('Invalid rule mapping '+(i+1));
  if(r.coverage!==(i===19?'partial':'mapped'))throw Error('Preserve the disclosed partial coverage of rule 20.');
 }
 for(let i=0;i<PAGE_COUNT;i++){
   const p=book.spreads[i];if(p.number!==i+1||typeof p.heading!=='string'||!p.heading.trim()||typeof p.text!=='string'||!p.text.trim())throw Error('Original page '+(i+1)+' is missing or out of order.');
   if(typeof p.image!=='string'||!p.image.trim()||!p.illustration_spec)throw Error('Illustration '+(i+1)+' is missing.');
   const expected=book.rule_mapping.filter(r=>r.story_pages.includes(i+1)).map(r=>r.number);
   if(!Array.isArray(p.rules)||p.rules.join(',')!==expected.join(','))throw Error('Rule mapping does not match page '+(i+1));
 }
 return book;
}
export function spreadPages(book,index){if(!book||!Number.isInteger(index)||index<1||index>SPREAD_COUNT)return [];const p=book.spreads[index-1];return [{kind:'text',number:p.number,heading:p.heading,text:p.text,rules:p.rules},{kind:'image',number:p.number,image:p.image,alt:p.alt}];}
export function boundedSpread(n){return Math.max(0,Math.min(SPREAD_COUNT+1,Math.trunc(n)||0));}
export function spreadLabel(n){return n===0?'Front cover':n===SPREAD_COUNT+1?'Back cover':'Story page '+n+' / '+PAGE_COUNT;}
