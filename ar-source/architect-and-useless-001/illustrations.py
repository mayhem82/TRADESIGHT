"""Original, deterministic illustrations. One scene per supplied story page."""
from pathlib import Path
import json,html,math
D=Path(__file__).parent
OUT=D/'public/illustrations';OUT.mkdir(exist_ok=True)
book=json.loads((D/'public/book.json').read_text())
INK='#3b2b23';BROWN='#785034';GOLD='#c69a59';PAPER='#e5cc99';WASH='#c2a47c';RED='#9b4b37';TEAL='#567675';BLUE='#7b9fa4'
def esc(s):return html.escape(str(s),quote=True)
def path(d,fill='none',stroke=INK,sw=3,extra=''):return f'<path d="{d}" fill="{fill}" stroke="{stroke}" stroke-width="{sw}" stroke-linecap="round" stroke-linejoin="round" {extra}/>'
def rect(x,y,w,h,fill=PAPER,stroke=INK,sw=3,rx=2):return f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="{rx}" fill="{fill}" stroke="{stroke}" stroke-width="{sw}"/>'
def ellipse(x,y,rx,ry,fill=PAPER,stroke=INK,sw=3):return f'<ellipse cx="{x}" cy="{y}" rx="{rx}" ry="{ry}" fill="{fill}" stroke="{stroke}" stroke-width="{sw}"/>'
def line(x,y,X,Y,color=INK,sw=3):return path(f'M{x} {y}L{X} {Y}',stroke=color,sw=sw)
def txt(x,y,s,size=24,anchor='middle',fill=INK):return f'<text x="{x}" y="{y}" text-anchor="{anchor}" font-size="{size}" fill="{fill}" font-family="Georgia, serif" font-weight="bold">{esc(s)}</text>'
def group(s,x=0,y=0,k=1,flip=1):return f'<g transform="translate({x} {y}) scale({k*flip} {k})">{s}</g>'
def shadow(x,y,w):return ellipse(x,y,w,9,'#b49570','none',0)
def paper(x,y,w=100,h=130,label='',rot=0,blank=False):
 s=rect(0,0,w,h,'#f1ddb0')+path(f'M{w-24} 0L{w} 24L{w-24} 24z','#cfb487')
 if label:s+=txt(w/2,h*.47,label,max(10,min(21,w/(max(1,len(label))*.56))))
 elif not blank:
  for i in range(4):s+=line(w*.16,h*(.26+i*.14),w*(.82 if i!=3 else .64),h*(.26+i*.14),'#92744e',1.7)
 return f'<g transform="translate({x} {y}) rotate({rot} {w/2} {h/2})">{s}</g>'
def bookprop(x,y,w=112,h=145,label='',color=BROWN):
 return rect(x,y,w,h,color)+rect(x+9,y+4,w-13,h-8,PAPER,INK,2)+rect(x+2,y+2,12,h-4,color,INK,1)+rect(x+18,y+20,w-29,h-38,'#d4b77e',color,1)+ (txt(x+w/2+5,y+h*.50,label,max(9,min(18,w/(max(1,len(label))*.55)))) if label else '')
def stack(x,y,n=6,w=130):
 return ''.join(rect(x+(i%3-1)*5,y-i*12,w,10,PAPER,INK,1.6) for i in range(n))
def door(x,y,w=100,h=175,label='',opened=False): 
 r=rect(x-10,y-10,w+20,h+10,'#b6956d')
 r+=rect(x,y,w,h,'#3d302a' if opened else '#936b45')
 if not opened:r+=rect(x+10,y+14,w-20,h*.39,'#b68e5b',INK,1.5)+rect(x+10,y+h*.54,w-20,h*.35,'#b68e5b',INK,1.5)+ellipse(x+w*.79,y+h*.53,5,5,GOLD)
 return r+(txt(x+w/2,y+30,label,max(12,min(20,w/(max(1,len(label))*.5))),fill=PAPER if opened else INK) if label else '')
def house(x,y,w=360,h=250,rooms=3,unfinished=False):
 s=rect(x,y+h*.26,w,h*.74,'#d1b58a')+path(f'M{x-15} {y+h*.28}L{x+w*.5} {y}L{x+w+15} {y+h*.28}Z','#80543b')
 rw=w/rooms
 for i in range(rooms):
  a=x+i*rw
  if i:s+=line(a,y+h*.28,a,y+h,INK,3)
  s+=door(a+rw*.34,y+h*.59,rw*.35,h*.41,'',False)
  s+=rect(a+rw*.17,y+h*.36,rw*.25,h*.16,'#a3b7b5',INK,2)+line(a+rw*.295,y+h*.36,a+rw*.295,y+h*.52,INK,1)
 if unfinished:
  s+=line(x-18,y+10,x-18,y+h+15,INK,5)+line(x+w+18,y+10,x+w+18,y+h+15,INK,5)
  for i in [0.35,.68,1.0]:s+=line(x-22,y+h*i,x+w+22,y+h*i,'#926b44',4)
 return s
def table(x,y,w=300,h=100):return rect(x,y,w,24,BROWN)+path(f'M{x+28} {y+24}V{y+h}M{x+w-28} {y+24}V{y+h}',stroke=BROWN,sw=10)
def shelf(x,y,w=300,h=250,rows=2):
 s=rect(x,y,w,h,'#a37c4f')+rect(x+12,y+12,w-24,h-24,'#e2c393')
 for i in range(1,rows):s+=rect(x+12,y+i*h/rows,w-24,11,BROWN)
 return s
def frame(x,y,w=130,h=100):return rect(x-7,y-7,w+14,h+14,BROWN)+house(x+13,y+10,w-26,h-21,2)
def box(x,y,w=140,h=90,label=''):return rect(x,y,w,h,BROWN)+rect(x+5,y+5,w-10,h-14,'#c69c64')+(txt(x+w/2,y+h*.61,label,18) if label else '')
def bubble(x,y,w,h,label=''):
 return rect(x,y,w,h,'#f0ddb5',INK,2,14)+path(f'M{x+w*.3} {y+h-1}l-12 26 48 -26','#f0ddb5',INK,2) +(txt(x+w/2,y+h*.55,label,max(10,min(19,w/(max(1,len(label))*.52)))) if label else '')
def actor(x,y,role='A',face=1,pose='point',k=1):
 # Same silhouette and costume throughout. Local right = direction faced. Two legs, two arms, one profile head.
 arch=role=='A';coat=BROWN if arch else TEAL; hair='#69584a' if arch else '#3f302b'
 skin='#c99b79';hairfill=hair;boots='#3b302b'
 # torso and two trouser legs, one far arm and one near arm
 s=shadow(0,2,57)
 s+=path('M-20 -132 L-29 -58 L-36 -12 L-7 -9 L6 -80 L10 -128Z','#5a4a3e')
 s+=path('M6 -133 L13 -73 L24 -9 L51 -9 L39 -77 L38 -134Z','#665244')
 s+=path('M-39 -13 Q-42 -1 -21 1 L-3 1 L-3 -11Z',boots)+path('M22 -13 Q17 1 40 1 L57 1 L57 -11Z',boots)
 # positions for one far and one near arm. Hand is single mitten-like shape with thumb, no finger exaggeration.
 arms={'point':((40,-178,87,-185,118,-193),(-21,-177,-34,-135,-4,-128)),
       'hold':((37,-175,69,-151,103,-146),(-22,-174,8,-151,72,-148)),
       'stop':((36,-177,67,-180,79,-218),(-23,-177,-34,-138,-8,-134)),
       'shrug':((39,-176,65,-147,95,-171),(-24,-176,-50,-148,-77,-173)),
       'down':((38,-176,49,-130,42,-97),(-23,-176,-36,-131,-28,-104)),
       'pocket':((39,-176,49,-136,22,-122),(-22,-176,-35,-140,-14,-121)),
       'write':((37,-174,77,-151,96,-130),(-24,-176,13,-142,67,-132)),
       'push':((38,-177,84,-158,116,-157),(-22,-176,37,-167,96,-153))}
 a,b=arms.get(pose,arms['point'])
 def limb(v):
  x1,y1,x2,y2,x3,y3=v
  return path(f'M{x1} {y1}L{x2} {y2}L{x3} {y3}',stroke=INK,sw=25)+path(f'M{x1} {y1}L{x2} {y2}L{x3} {y3}',stroke=coat,sw=19)+ellipse(x3,y3,10,10,skin,INK,2)+path(f'M{x3-4} {y3+5}q8 -4 6 -9',stroke='#805737',sw=1.2)
 s+=limb(b)
 s+=path('M-26 -197 Q5 -209 29 -196 Q43 -162 42 -124 L-28 -124 Q-42 -164 -26 -197Z',coat)
 s+=path('M-4 -198L16 -148L34 -194',fill='#e2c69a',stroke=INK,sw=2)+line(5,-150,3,-129,INK,2)
 s+=limb(a)
 # side-profile head; direction mirror guarantees face aims toward action.
 s+=rect(-7,-239,21,42,skin,INK,2)
 s+=path('M-33 -257 Q-35 -288 -8 -298 Q28 -308 35 -278 L45 -258 L34 -253 Q36 -239 25 -232 Q2 -220 -19 -238 Q-33 -241 -33 -257Z',skin)
 s+=path('M-34 -258 Q-45 -282 -20 -301 Q8 -314 32 -296 L41 -283 Q11 -290 -3 -278 Q-19 -280 -19 -257Z',hairfill)
 s+=ellipse(24,-266,3.8,3.5,INK,INK,1)
 s+=path('M15 -276L30 -280' if arch else 'M15 -277Q23 -284 31 -276',stroke=INK,sw=3)
 s+=path('M22 -245Q28 -250 34 -245' if arch else 'M22 -245L33 -246',stroke=INK,sw=2)
 # architect has consistent small spectacles; assistant has blue neckband and shorter proportions
 if arch:s+=path('M15 -270L36 -270L35 -261L15 -261Z',stroke=INK,sw=2)
 else:s+=path('M-10 -211L15 -211L20 -198L-7 -199Z','#d1b16e',stroke=INK,sw=2)
 return group(s,x,y,k*(1 if arch else .86),face)
def rug(x,y,w=260,h=74,raised=False):return path(f'M{x} {y}L{x+w} {y-(45 if raised else 0)}L{x+w-15} {y+h}L{x+13} {y+h}Z','#b88b5a')+path(f'M{x+18} {y+12}L{x+w-24} {y+8-(45 if raised else 0)}',stroke='#5e3b28',sw=6)
def gate(x,y,w=230,h=170,label=''):return rect(x,y,w,h,'#d1b68a')+''.join(line(x+15+i*(w-30)/6,y,x+15+i*(w-30)/6,y+h,INK,5) for i in range(7))+ (txt(x+w/2,y+34,label,18) if label else '')
def monitor(x,y,w=280,h=185):
 return rect(x,y,w,h,'#5f706c')+rect(x+12,y+12,w-24,h-24,'#d9e3d9')+rect(x+w*.43,y+h,w*.14,38,'#695447')+rect(x+w*.29,y+h+38,w*.42,13,BROWN)
def binprop(x,y):return path(f'M{x} {y}l18 100h86l18 -100Z','#a78560')+rect(x-6,y-7,134,10,BROWN)
def photo(x,y,w=160,h=100):return frame(x,y,w,h)
def floor(y=930):return path(f'M30 {y} Q450 {y+8} 870 {y}',stroke='#967044',sw=2)
def sc(n):
 s=[]
 add=s.append
 # All page compositions have hand-specified props, consistent characters, and no ornamental clutter.
 if n==1:
  add(house(250,100,570,415,4,True));add(rect(175,473,282,48,'#a57c4d'));add(txt(316,504,'Architect of MAYHEM',21))
  add(actor(170,925,'A',1,'hold',1.1));add(paper(247,725,140,155,rot=-12));add(actor(635,925,'U',-1,'hold',1.02));add(box(378,715,230,175))
 elif n==2:
  add(table(200,650,450,235));add(paper(291,450,275,206,blank=True));add(door(325,477,53,82));add(door(400,473,57,86));add(path('M476 489h62v80h-62Z',stroke=RED,sw=4));add(line(472,486,534,570,RED,4))
  add(actor(197,907,'U',1,'write',1));add(actor(715,913,'A',-1,'point',1.1));add(line(263,750,327,602,INK,5))
 elif n==3:
  add(house(260,91,550,320,4));add(house(58,470,170,139,1));add(house(255,475,170,139,1));add(house(452,466,170,139,1));add(house(645,473,170,139,1))
  add(actor(200,925,'A',1,'shrug',1.05));add(actor(640,925,'U',-1,'hold',1))
 elif n==4:
  add(house(48,330,390,310,2,True));add(rect(36,649,416,32,BROWN));add(ellipse(94,715,33,33,'#73583f'));add(ellipse(392,715,33,33,'#73583f'))
  add(actor(150,925,'U',1,'push',.98));add(gate(600,360,225,310));add(rect(582,299,260,58,PAPER));add(txt(712,337,'Council',25));add(actor(652,925,'A',-1,'stop',1.12))
 elif n==5:
  add(stack(459,690,14,185));add(paper(183,778,130,100,rot=-15));add(paper(255,790,92,110,rot=18));add(rug(125,680,350,138,True));add(actor(175,925,'A',1,'hold',1.07));add(actor(715,925,'U',-1,'push',1.1))
 elif n==6:
  add(door(510,153,190,380,'',True))
  for i in range(9):add(paper(530+i*11,230+i*41,105+i*3,74,blank=True,rot=(i%3-1)*10))
  add(actor(210,925,'A',1,'stop',1.1));add(actor(675,925,'U',-1,'hold',1.05));add(paper(390,702,105,120,blank=True,rot=5))
 elif n==7:
  for i in range(7):add(door(35+i*119,130,100,280,str(i+1)))
  add(door(260,478,126,220,'Preflight'));add(door(432,478,126,220,'Yield'))
  add(actor(180,925,'U',1,'hold',.94));add(actor(721,925,'A',-1,'hold',1.08))
 elif n==8:
  add(door(68,105,140,302,'1',True));add(table(244,646,438,250));add(paper(310,520,125,125));add(paper(449,541,115,105,rot=7))
  add(actor(247,925,'U',1,'write',1));add(actor(739,925,'A',-1,'hold',1.1))
  add(group(rect(0,0,105,27,BROWN)+rect(45,27,16,93,BROWN),505,698,.7))
 elif n==9:
  add(door(40,360,150,274,'1'));add(door(361,569,140,275,'2'));add(door(650,60,155,300,'3'))
  add(line(280,910,659,359,BROWN,13));add(line(345,935,722,383,BROWN,13))
  for i in range(7):add(line(298+i*48,884-i*70,362+i*48,909-i*70,BROWN,8))
  add(actor(544,621,'U',1,'hold',.92));add(stack(594,420,6,95));add(bookprop(475,707,83,111));add(path('M525 706Q544 670 560 630',stroke=INK,sw=3))
  add(actor(177,925,'A',1,'point',1.08))
 elif n==10:
  add(door(48,120,150,300,'1',True));add(door(599,210,195,480,'2',True))
  for i in range(10):add(paper(420+(i%3)*42,445+(i//3)*43,116,100,rot=(i%4-2)*12))
  for i in range(6):add(bookprop(67+i*52,510+i*22,50,74))
  add(actor(345,925,'U',1,'push',1.16))
 elif n==11:
  add(gate(54,200,234,270,'PASS'));add(gate(612,200,234,270,'NOT YET PROVED'));add(gate(354,260,188,230,'a little bit passed'))
  add(rect(350,589,130,140,'#b08b5f'));add(ellipse(416,600,44,44,'#986e4b'));add(line(389,578,441,628,INK,7));add(line(389,628,441,578,INK,7));add(paper(485,581,75,90));add(paper(505,628,75,90))
  add(actor(205,925,'A',1,'point',1.03));add(actor(680,925,'U',-1,'hold',1))
 elif n==12:
  for i in range(7):add(door(35+i*119,150,102,300,str(i+1),True));add(ellipse(86+i*119,320,27,27,GOLD));add(ellipse(86+i*119,320,10,10,BROWN));add(line(58+i*119,320,114+i*119,320,INK,3))
  add(door(635,480,110,205,'',False));add(paper(382,542,158,94,'Factualism',12));add(actor(175,925,'A',1,'hold',1.1));add(actor(670,925,'U',-1,'point',1))
 elif n==13:
  add(rect(80,130,740,510,'#d3b98d'));add(txt(450,252,'Kempsey Accountability',39));add(txt(450,301,'Investigation',42));add(txt(450,350,'Deep Forensic All Paths Taken Investigation',20))
  add(bubble(124,390,204,100));add(bubble(356,410,204,100));add(bubble(589,386,175,92));add(actor(192,925,'A',1,'write',1.05));add(actor(693,925,'U',-1,'point',1.02))
 elif n==14:
  add(house(83,100,600,382,3));add(rect(468,227,215,250,'#a9c8ce',BLUE,4));add(path('M480 260l41 61l33 -53l50 112l63 -120',stroke='#eef5ed',sw=8));add(box(580,550,180,178,'FROZEN'));add(rect(650,602,45,43,GOLD));add(path('M659 601v-19q15 -25 29 0v19',stroke=INK,sw=6));add(paper(750,709,87,93))
  add(actor(218,925,'A',1,'point',1.07));add(actor(531,925,'U',1,'hold',1.03))
 elif n==15:
  add(door(540,125,232,410,'1',True));add(rect(45,380,403,360,BROWN));add(rect(75,422,343,132,'#af8555'));add(rect(38,531,418,156,'#93673d'));add(stack(85,535,17,170));add(stack(260,559,12,142));add(actor(652,925,'U',-1,'pocket',1.14))
 elif n==16:
  add(path('M45 900Q180 640 450 560T820 210',stroke='#a5835a',sw=70));add(rect(362,431,215,98,BROWN));add(txt(470,489,'DEAD END',28));add(line(466,530,466,725,BROWN,13));add(paper(615,300,128,150))
  add(actor(180,925,'A',1,'hold',1.1));add(paper(270,728,96,120,'Open question'));add(actor(671,925,'U',-1,'write',1.03))
 elif n==17:
  add(frame(92,193,238,170));add(frame(363,193,238,170));add(frame(620,193,195,170));add(paper(375,200,222,160,rot=-5));add(line(499,529,557,358,BROWN,7));add(ellipse(560,353,12,24,RED))
  add(actor(615,925,'U',-1,'write',1.05));add(actor(185,925,'A',1,'hold',1.1));add(photo(275,704,142,104));add(photo(300,738,142,104))
 elif n==18:
  add(shelf(50,126,400,400,2));add(paper(154,181,137,170));add(paper(302,348,97,117))
  add(actor(335,925,'A',-1,'point',1.06));add(actor(653,925,'U',1,'hold',1.01));add(paper(748,694,97,160));add(path('M704 763q70 -20 95 71q-5 54 -78 48q-74 -12 -17 -119Z','#af865b'))
 elif n==19:
  add(stack(527,700,49,168));add(rect(524,224,174,50,PAPER));add(txt(610,254,'49 cases',24));add(actor(661,925,'U',-1,'hold',1.03));add(paper(440,724,115,115));add(actor(184,925,'A',1,'hold',1.07));add(bookprop(258,665,160,188))
 elif n==20:
  add(shelf(95,180,710,442,1))
  for i,l in enumerate(['Evidence Register','Contradictions Register','Open Questions Register','Search Log']):
   x=130+i*132; add(bookprop(x,286,115,302,'', [BROWN,TEAL,RED,'#916c46'][i]));
   for j,w in enumerate(l.split()):add(txt(x+62,410+j*22,w,15 if len(w)<=12 else 12))
  add(rect(664,286,112,302,'#b99773',INK,1));add(actor(230,925,'U',1,'shrug',1));add(actor(680,925,'A',-1,'point',1.05))
 elif n==21:
  add(shelf(70,150,332,410,2));add(bookprop(109,202,118,130));add(bookprop(235,202,96,130));add(rect(70,150,332,410,'#a3c3c333',INK,3));add(table(410,638,380,255));add(paper(439,529,123,110));add(paper(565,526,120,114));add(box(586,490,60,52));add(actor(580,925,'U',1,'write',.95));add(actor(188,925,'A',1,'hold',1.05));add(bookprop(277,695,128,159,'Case 1'))
 elif n==22:
  add(table(82,597,734,291));add(paper(171,427,160,168,rot=-3));add(paper(573,427,160,168,rot=3));add(binprop(660,738));add(actor(498,925,'U',1,'hold',1.03));add(actor(143,925,'A',1,'hold',1.06));add(paper(337,664,146,120,rot=-9))
 elif n==23:
  add(table(135,645,630,230));add(paper(234,361,457,279,blank=True));add(txt(462,402,'Search Log',28));add(rect(312,478,240,20,'#fbefcf','none'));add(rect(323,525,157,16,'#fbefcf','none'));add(box(550,570,35,60));add(actor(620,925,'U',-1,'write',1.06));add(actor(180,925,'A',1,'point',1.1))
 elif n==24:
  add(bookprop(314,116,300,348));add(rect(355,162,220,245,'#d4b77e',BROWN));add(table(90,690,700,230))
  for i in range(5):add(bookprop(155+i*118,520,105,157,color=[TEAL,BROWN,GOLD,RED,BROWN][i]))
  add(actor(385,925,'A',1,'hold',1.1))
 elif n==25:
  add(table(120,650,660,240));add(paper(378,440,270,225,'Decisions Register',blank=True));add(bubble(554,241,226,120));add(actor(673,925,'U',-1,'point',1));add(actor(182,925,'A',1,'point',1.12))
 elif n==26:
  add(monitor(278,96,350,241));add(table(46,542,350,260));add(table(506,542,350,260));add(bookprop(122,331,187,215));add(bookprop(590,331,187,215,color=TEAL));add(actor(450,925,'A',1,'point',1.14))
 elif n==27:
  add(house(498,146,320,260,2));add(stack(425,730,25,165));add(paper(483,300,120,95));add(actor(155,925,'A',1,'point',1.15));add(actor(715,925,'U',-1,'hold',1.02))
 elif n==28:
  add(rect(88,105,724,520,'#dbbf90'));add(path('M110 135L373 130L420 327L344 425L114 420Z',TEAL));add(path('M373 130L783 155L790 360L420 327Z','#b29661'));add(path('M114 420L344 425L490 596L110 598Z','#9c8565'));add(path('M420 327L790 360L789 599L490 596L344 425Z','#f0deb0'));add(txt(639,477,'missing',24));add(actor(246,925,'A',1,'point',1.1));add(actor(682,925,'U',1,'shrug',1.02))
 elif n==29:
  add(door(520,88,258,432,'',True));add(paper(260,213,197,235));add(bubble(51,433,286,92,'What shall I do next?'));add(paper(583,592,151,275));add(actor(347,925,'U',-1,'pocket',1.2))
 elif n==30:
  add(rect(79,132,742,584,'#d3b58b'));add(rect(104,168,692,100,RED));add(txt(450,224,'BIGGEST',32,fill=PAPER));add(rect(104,283,338,100,RED));add(txt(273,342,'BEST',32,fill=PAPER));add(rect(458,283,338,100,RED));add(txt(625,342,'WORST',32,fill=PAPER));add(rect(128,401,231,213,PAPER));add(line(143,456,341,456));add(line(143,503,341,503));add(line(143,550,341,550));add(paper(428,425,154,186,blank=True));add(actor(694,925,'A',-1,'hold',1.1))
 elif n==31:
  add(paper(97,135,239,380));add(paper(363,135,239,380));add(paper(628,135,182,380,'Corrections'));add(paper(302,498,74,81,rot=22));add(paper(435,528,78,89,rot=-19));add(paper(552,577,66,84,rot=35));add(paper(660,620,65,82,rot=16));add(bubble(76,456,310,92,'Where is that file?'));add(actor(244,925,'A',1,'shrug',1.13))
 elif n==32:
  add(path('M120 930Q210 620 345 450T550 104',stroke='#a38158',sw=72));add(path('M345 450Q590 550 815 390',stroke='#ac8b66',sw=46));add(paper(95,276,195,235));add(paper(611,313,182,110));add(paper(660,516,95,70));add(actor(205,925,'A',1,'hold',1.1));add(actor(652,846,'U',-1,'write',1.06))
 elif n==33:
  add(table(380,619,410,256));add(paper(508,474,172,135));add(paper(220,250,132,390));add(ellipse(220,250,19,19,PAPER));add(ellipse(352,250,19,19,PAPER))
  add(actor(410,925,'U',-1,'hold',1.06));add(actor(141,925,'A',1,'stop',1.08))
 elif n==34:
  add(house(462,120,357,303,2));add(shelf(54,125,350,355,1));add(bookprop(120,207,203,238,'Correspondence Record'));add(paper(481,456,128,176));add(paper(619,455,128,176,rot=8));add(actor(197,925,'A',1,'point',1.12));add(actor(697,925,'U',-1,'hold',1.07))
 elif n==35:
  add(ellipse(448,189,91,91,'#e9b95e','none'));add(house(236,233,590,394,4,True));add(photo(58,250,123,91));add(photo(67,380,123,91));add(paper(667,506,90,105));add(paper(749,506,67,93));add(actor(196,925,'A',1,'down',1.1));add(actor(601,925,'U',-1,'hold',1.06));add(paper(428,705,97,128))
 elif n==36:
  for i in range(42):
   x=(i*193)%835+30;y=(i*239)%630+75;add(line(x,y,x-17,y+34,BLUE,2))
  add(path('M102 435Q248 190 412 435Q365 410 323 435Q279 414 244 435Q205 410 165 435Q131 415 102 435Z',TEAL));add(path('M244 434V751Q243 788 213 770',stroke=INK,sw=7));add(actor(207,925,'A',1,'hold',1.1));add(actor(701,925,'U',-1,'hold',1.05));add(paper(448,674,135,166,rot=10))
  for x,y in [(665,655),(713,713),(676,814),(724,849)]:add(path(f'M{x} {y}l-8 18',stroke=BLUE,sw=3))
 return ''.join(s)
for p in book['spreads']:
 n=p['number'];content=sc(n)
 svg=f'<svg xmlns="http://www.w3.org/2000/svg" width="900" height="1000" viewBox="0 0 900 1000" role="img"><title>{esc(p["heading"])}</title><desc>{esc(p["illustration_spec"])}</desc><defs><radialGradient id="wash"><stop stop-color="#ead3a5" stop-opacity=".14"/><stop offset="1" stop-color="#c89965" stop-opacity=".22"/></radialGradient></defs><rect width="900" height="1000" fill="url(#wash)"/>{floor()}{content}</svg>'
 (OUT/f'page-{n:02}.svg').write_text(svg,encoding='utf-8')
print('36 individually authored SVG illustration assets')
