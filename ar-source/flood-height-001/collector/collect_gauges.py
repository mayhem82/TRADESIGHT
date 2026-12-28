"""Fetch only official BOM tables; preserve explicit Sydney timezone and reject future/conflicting observations."""
from datetime import datetime,timezone,timedelta
from zoneinfo import ZoneInfo
from html.parser import HTMLParser
from urllib.request import Request,urlopen
from pathlib import Path
import argparse,json,re,hashlib,sys
SYDNEY=ZoneInfo("Australia/Sydney")
STATIONS={"059122":"Macleay River at Bellbrook","559038":"Macleay River at Toorooka","559067":"Macleay River at Sherwood Bridge"}
URL="https://www.bom.gov.au/fwo/IDN60232/IDN60232.{}.tbl.shtml"
class Table(HTMLParser):
 def __init__(self):super().__init__();self.table=False;self.row=False;self.cell=False;self.rows=[];self.cells=[];self.buf=[]
 def handle_starttag(self,tag,attrs):
  if tag=="table" and dict(attrs).get("id")=="tableStyle1":self.table=True
  if self.table and tag=="tr":self.row=True;self.cells=[]
  if self.row and tag in ("td","th"):self.cell=True;self.buf=[]
 def handle_data(self,data):
  if self.cell:self.buf.append(data)
 def handle_endtag(self,tag):
  if self.cell and tag in ("td","th"):self.cells.append("".join(self.buf).strip());self.cell=False
  if self.row and tag=="tr":self.rows.append(self.cells);self.row=False
  if tag=="table":self.table=False
def parse(data,station,now):
 text=data.decode("latin-1")
 if STATIONS[station] not in text:raise ValueError("Station title not matched")
 issue=re.search(r"Issued at\s+(\d{1,2}:\d{2}\s*[AP]M)\s+(AEST|AEDT)\s+\w+\s+(\d{1,2} \w+ \d{4})",text,re.I)
 if not issue:raise ValueError("No explicit source issue timestamp/timezone")
 issue_time=datetime.strptime(issue.group(3)+" "+issue.group(1).upper(),"%d %B %Y %I:%M %p").replace(tzinfo=SYDNEY)
 if issue_time.tzname()!=issue.group(2).upper() or issue_time>now+timedelta(minutes=2):raise ValueError("Source issue time invalid")
 t=Table();t.feed(text);h={};conflicts=set()
 for row in t.rows:
  if len(row)<2:continue
  try:
   stamp=datetime.strptime(row[0],"%d/%m/%Y %H:%M").replace(tzinfo=SYDNEY);value=float(row[1])
   if not -10<=value<=50 or stamp>now or stamp>issue_time:continue
   # During the duplicated hour at DST fall back, ambiguous local time is unsuitable.
   alt=stamp.replace(fold=1); 
   if alt.utcoffset()!=stamp.utcoffset():continue
   if stamp in h and h[stamp]!=value:conflicts.add(stamp)
   h[stamp]=value
  except ValueError:continue
 if not h:raise ValueError("No valid readings")
 last=max(h)
 if last in conflicts:raise ValueError("Latest timestamp has differing values")
 return {"station_id":station,"height":h[last],"datetime":last.isoformat(),"source":"BOM official table","source_url":URL.format(station),"issued":issue_time.isoformat(),"raw_sha256":hashlib.sha256(data).hexdigest()}
def main():
 a=argparse.ArgumentParser();a.add_argument("--from-dir",type=Path);a.add_argument("--output",type=Path,required=True);v=a.parse_args();now=datetime.now(timezone.utc);rows=[];errors={}
 for s in STATIONS:
  try:
   data=(v.from_dir/f"bom-{s}.html").read_bytes() if v.from_dir else urlopen(Request(URL.format(s),headers={"User-Agent":"MAYHEM Flood Height AR public gauge collector"}),timeout=20).read()
   rows.append(parse(data,s,now))
  except Exception as e:errors[s]=str(e)
 # Empty/missing rows are explicit no-report states, not zeros.
 d={"schema":"mayhem-public-gauge-feed-v1","checked_at":now.isoformat(),"rows":rows,"errors":errors}
 v.output.parent.mkdir(parents=True,exist_ok=True);v.output.write_text(json.dumps(d,indent=2)+"\n")
 print(json.dumps(d,indent=2))
if __name__=="__main__":main()
