from pathlib import Path
import re,json,hashlib
root=Path(__file__).parent
source=root/'source/story-package-for-chatgpt.md'
raw=source.read_bytes(); s=raw.decode('utf-8')
body=s.split('## Part 1 — The complete story, Pages 1–36\n',1)[1].split('\n---\n\n## Part 2',1)[0]
art=s.split('## Part 2 — Illustration specifications, Pages 1–36',1)[1].split('\n---\n\n## Part 3',1)[0]
mapping=s.split('## Part 3 — Mapping to the 39 operating rules',1)[1]
pages=list(re.finditer(r'^\*\*Page (\d+) — (.+?)\*\*\s*$',body,re.M))
specs={int(n):v for n,v in re.findall(r'^- \*\*Page (\d+):\*\* (.+)$',art,re.M)}
maprows=list(re.finditer(r'^- \*\*Rule (\d+) — (.+?)\*\* — (.+)$',mapping,re.M))
assert [int(m.group(1)) for m in pages]==list(range(1,37))
assert sorted(specs)==list(range(1,37))
assert [int(m.group(1)) for m in maprows]==list(range(1,40))
main={1:[2,32,35],2:[3],3:[4],4:[5],5:[6],6:[1,34],7:[7],8:[8],9:[9],10:[10],11:[11],12:[12],13:[13],14:[14],15:[15],16:[16],17:[17],18:[18],19:[19],20:[3,19],21:[20],22:[21],23:[6,11],24:[22],25:[23],26:[24],27:[25,31],28:[26],29:[27],30:[9],31:[28],32:[29],33:[29],34:[30],35:[30],36:[30],37:[31],38:[31],39:[32]}
book={'title':'The Book of the Architect and Useless','source_sha256':hashlib.sha256(raw).hexdigest(),'story_page_count':36,'rule_mapping':[{'number':int(m.group(1)),'title':m.group(2),'as_supplied':m.group(3),'story_pages':main[int(m.group(1))],'coverage':'partial' if int(m.group(1))==20 else 'mapped'} for m in maprows],'spreads':[]}
for i,m in enumerate(pages):
 n=i+1; original=body[m.end():pages[i+1].start() if i+1<len(pages) else None].strip('\n')
 # The source separates title and body with blank lines; retain exact internal words and line breaks.
 assert original.strip()
 book['spreads'].append({'number':n,'heading':m.group(2),'text':original,'image':f'illustrations/page-{n:02}.webp','alt':specs[n],'illustration_spec':specs[n],'rules':[r for r,ps in main.items() if n in ps]})
(root/'public/book.json').write_text(json.dumps(book,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
for m,b in zip(pages,book['spreads']):assert m.group(2)==b['heading']
print(len(book['spreads']),'complete original text pages;',len(specs),'illustration specifications;',len(maprows),'mapped rules; rule 20 partial')
