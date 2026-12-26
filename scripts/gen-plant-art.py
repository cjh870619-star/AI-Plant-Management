# 도감 그림 생성기: 종별 SVG(120x160)를 만들어 src/ui/plant-art.js로 저장
# 실행: python3 scripts/gen-plant-art.py  (그림을 고치려면 이 파일을 고치고 다시 실행)
import json, math, os, random, re
def leaf(L,W,fill,vein='',tip=.55):
    """밑동 (0,0)에서 위로 자라는 잎"""
    p=f'<path d="M0 0C{-W} {-L*.25:.1f} {-W*.9:.1f} {-L*tip-L*.2:.1f} 0 {-L}C{W*.9:.1f} {-L*tip-L*.2:.1f} {W} {-L*.25:.1f} 0 0z" fill="{fill}"/>'
    if vein: p+=f'<path d="M0 -2V{-L+4}" stroke="{vein}" stroke-width="1.1" fill="none" stroke-linecap="round"/>'
    return p
def at(x,y,r,s,sc=1): return f'<g transform="translate({x:.1f} {y:.1f}) rotate({r:.1f}){f" scale({sc})" if sc!=1 else ""}">{s}</g>'
G1,G2,G3='var(--g1)','var(--g2)','var(--g3)'
A={}
# 고무나무: 곧은 줄기에 두껍고 넓은 광택 잎이 어긋나게, 꼭대기에 붉은 새순
s=f'<path d="M60 122C61 95 59 70 60 34" stroke="#7A5A3C" stroke-width="3.4" fill="none" stroke-linecap="round"/>'
def rub(L,c): return leaf(L,L*.34,c,G3)+f'<path d="M{-L*.13:.1f} {-L*.35:.1f}Q{-L*.17:.1f} {-L*.6:.1f} {-L*.05:.1f} {-L*.8:.1f}" stroke="#fff" stroke-opacity=".28" stroke-width="2" fill="none" stroke-linecap="round"/>'
for x,y,r,L,c in [(60,108,-68,42,G1),(60,100,66,43,G1),(60,84,-58,44,G2),(60,74,56,43,G2),(60,58,-42,40,G1),(60,50,40,38,G2)]: s+=at(x,y,r,rub(L,c))
s+=at(60,38,4,leaf(27,4.2,'#B4533F'))
A['ficus-elastica']=s+'<use href="#pot-tall"/>'
# 스파티필름: 아래에 길쭉한 잎 무더기, 위로 흰 불염포와 노란 꽃차례
s=''
for x,r,L,c in [(52,-62,46,G1),(68,62,46,G1),(54,-38,56,G2),(66,38,56,G2),(58,-14,58,G1),(63,15,60,G2)]: s+=at(x,122,r,leaf(L,L*.2,c,G3))
for x0,x,y,r in [(57,38,58,-16),(61,61,41,2),(65,87,62,18)]:
    s+=f'<path d="M{x0} 118Q{(x0+x)/2+(-3 if x<60 else 3)} 86 {x} {y}" stroke="{G2}" stroke-width="2" fill="none" stroke-linecap="round"/>'
    s+=at(x,y,r,'<path d="M0 3C-14 -4 -11 -22 1 -33C11 -22 13 -5 0 3z" fill="#FBFAF4" stroke="#C9CDB8" stroke-width="1"/><path d="M0 -3V-17" stroke="#E3C766" stroke-width="4.6" stroke-linecap="round"/>')
A['spathiphyllum-wallisii']=s+'<use href="#pot-tall"/>'
# 로즈마리: 곧게 선 가지마다 바늘잎이 촘촘, 끝에 보라 꽃
s=''
for x,r,L in [(48,-33,60),(72,33,58),(54,-15,80),(66,17,76),(60,1,94)]:
    b=f'<path d="M0 0V{-L}" stroke="#7C6A4A" stroke-width="1.8" stroke-linecap="round"/>'; dl=dr=''
    y=10
    while y<L:
        k=8.5 if y<L-14 else 6.5
        dl+=f'M0 {-y}l{-k} {-k*.75:.1f}'; dr+=f'M0 {-y-2}l{k} {-k*.75:.1f}'; y+=5.2
    b+=f'<path d="{dl}" stroke="#4F7F6A" stroke-width="2.3" stroke-linecap="round" fill="none"/><path d="{dr}" stroke="#7FA68C" stroke-width="2.3" stroke-linecap="round" fill="none"/>'
    if L>70:
        for dy,dx in [(L-6,-4),(L-13,4),(L+1,1)]: b+=f'<circle cx="{dx}" cy="{-dy}" r="2.9" fill="#8E86C9"/>'
    s+=at(x,122,r,b)
A['salvia-rosmarinus']=s+'<use href="#pot-tall"/>'
# 에케베리아: 위에서 비스듬히 본 로제트
s='';
for n,R,L,W,c,off in [(11,30,24,9.5,'#7FA695',0),(10,20,22,9,'#94B8A6',18),(8,11,19,8,'#A9C9B8',8),(6,4,14,6.5,'#C0D9CB',30)]:
    for i in range(n):
        a=360/n*i+off
        s+=at(math.sin(math.radians(a))*R*.75,-math.cos(math.radians(a))*R*.75,a,f'<path d="M0 6C{-W} 2 {-W} {-L*.62:.1f} {-W*.35:.1f} {-L*.86:.1f}L0 {-L}L{W*.35:.1f} {-L*.86:.1f}C{W} {-L*.62:.1f} {W} 2 0 6z" fill="{c}" stroke="#5F8775" stroke-width=".7"/><path d="M{-W*.33:.1f} {-L*.86:.1f}L0 {-L}L{W*.33:.1f} {-L*.86:.1f}z" fill="#D98A86"/>')
A['echeveria-elegans']='<use href="#pot-wide"/>'+f'<g transform="translate(60 100) scale(1.02 .8)">{s}</g>'
# 금호선인장: 세로 골이 있는 공 모양, 황금색 가시
s='<ellipse cx="60" cy="92" rx="41" ry="37" fill="var(--g1)"/>'
xs=[-41,-33,-22,-8,8,22,33,41]
for i in range(len(xs)-1):
    a,b=xs[i],xs[i+1]; 
    if i%2==0: s+=f'<path d="M60 55C{60+a*1.32:.1f} 58 {60+a*1.32:.1f} 126 60 129C{60+b*1.32:.1f} 126 {60+b*1.32:.1f} 58 60 55z" fill="var(--g2)"/>'
sp=''
for a in [-36,-27,-14,0,14,27,36]:
    for t in [-.72,-.46,-.18,.1,.38,.64]:
        x=60+a*math.sqrt(1-t*t)*1.06; y=92+t*37
        for dx,dy in [(-5,-2.5),(5,-2.5),(-3.2,4),(3.2,4),(0,-5.4)]: sp+=f'M{x:.1f} {y:.1f}l{dx} {dy}'
s+=f'<path d="{sp}" stroke="#E2B93F" stroke-width="1.25" stroke-linecap="round" fill="none"/><ellipse cx="60" cy="57" rx="13" ry="4.2" fill="#EBD58C"/>'
A['kroenleinia-grusonii']=s+'<use href="#pot-wide"/>'
# 수국: 큰 톱니잎 위로 공 모양 꽃송이
random.seed(4); s=''
def hl(L): 
    return leaf(L,L*.4,G2,G3)+f'<path d="M0 {-L*.3:.1f}l{-L*.17:.1f} {-L*.12:.1f}M0 {-L*.3:.1f}l{L*.17:.1f} {-L*.12:.1f}M0 {-L*.52:.1f}l{-L*.15:.1f} {-L*.12:.1f}M0 {-L*.52:.1f}l{L*.15:.1f} {-L*.12:.1f}" stroke="{G3}" stroke-width="1" fill="none"/>'
s+='<path d="M58 122Q48 96 38 74M62 122Q74 98 84 80M60 122V62" stroke="var(--g1)" stroke-width="2.4" fill="none" stroke-linecap="round"/>'
for x,y,r,L in [(54,116,-78,40),(66,116,78,40),(56,108,-48,40),(64,108,50,40)]: s+=at(x,y,r,hl(L))
def ball(cx,cy,R):
    o=f'<circle cx="{cx}" cy="{cy}" r="{R}" fill="#7F8FCB"/>'; pts=[(0,0)]+[(R*.45*math.cos(k*math.pi/3),R*.45*math.sin(k*math.pi/3)) for k in range(6)]+[(R*.84*math.cos(k*math.pi/6+.2),R*.84*math.sin(k*math.pi/6+.2)) for k in range(12)]
    for i,(x,y) in enumerate(reversed(pts)):
        c=['#A9B6E6','#BFC8EE','#9DA9DF','#C9BCE6'][i%4]; q=R*.17; rot=random.randint(0,80)
        o+=at(cx+x,cy+y,rot,f'<path d="M0 0C{-q*2:.1f} {-q*.3:.1f} {-q:.1f} {-q*2.2:.1f} 0 {-q*1.7:.1f}C{q:.1f} {-q*2.2:.1f} {q*2:.1f} {-q*.3:.1f} 0 0C{q*2:.1f} {q*.3:.1f} {q:.1f} {q*2.2:.1f} 0 {q*1.7:.1f}C{-q:.1f} {q*2.2:.1f} {-q*2:.1f} {q*.3:.1f} 0 0z" fill="{c}"/><circle r="{q*.36:.1f}" fill="#F4F1DA"/>')
    return o
s+=ball(36,70,20)+ball(86,74,19)+ball(61,46,23)
A['hydrangea-macrophylla']=s+'<use href="#pot-tall"/>'

TALL,WIDE='<use href="#pot-tall"/>','<use href="#pot-wide"/>'
def line(d,c,w,extra=''): return f'<path d="{d}" stroke="{c}" stroke-width="{w}" fill="none" stroke-linecap="round"{extra}/>'
def rad(a): return math.radians(a)
def petals(n,R,W,c,mid='#F2C84B',m=2):
    return ''.join(at(0,0,360/n*i,f'<path d="M0 0C{-W} {-R*.4:.1f} {-W} {-R} 0 {-R}C{W} {-R} {W} {-R*.4:.1f} 0 0z" fill="{c}"/>') for i in range(n))+f'<circle r="{m}" fill="{mid}"/>'

def fit(s,k): return f'<g transform="translate(60 122) scale({k}) translate(-60 -122)">{s}</g>' # 화분 입구를 기준으로 줄여 그림틀 안에 들어오게

# 산세베리아: 칼 모양의 넓적한 잎, 노란 테와 가로 얼룩
s=''
for x,r,L,W in [(44,-13,70,8),(76,12,74,8),(52,-5,96,9),(69,5,88,9),(60,0,108,10)]:
    f=lambda w,l:f'M{-w*.6:.1f} 6C{-w:.1f} {-l*.4:.1f} {-w:.1f} {-l*.75:.1f} 0 {-l}C{w:.1f} {-l*.75:.1f} {w:.1f} {-l*.4:.1f} {w*.6:.1f} 6z'
    b=f'<path d="{f(W,L)}" fill="#D9CF7A"/><path d="{f(W*.68,L*.95)}" fill="{G1}"/>'
    b+=line(''.join(f'M{-W*.38:.1f} {-y}q{W*.38:.1f} {-3 if i%2 else 3} {W*.76:.1f} 0' for i,y in enumerate(range(12,int(L*.8),9))),G3,1.5,' opacity=".75"')
    s+=at(x,126,r,b)
A['dracaena-trifasciata']=s+WIDE

# 금전수: 휘어진 줄기에 작고 윤기 나는 잎이 마주남
s=''
for x,r,L in [(50,-40,72),(70,40,72),(55,-17,92),(65,18,90),(60,1,100)]:
    b=line(f'M0 0V{-L}',G2,3.2); n=7
    for i in range(n):
        y=L*(.24+.72*i/(n-1)); q=17-i*1.1
        for sg in (-1,1): b+=at(0,-y,sg*(58-i*3),leaf(q,q*.33,G1 if sg<0 else G2))
    b+=at(0,-L,0,leaf(13,4.4,G2)); s+=at(x,122,r,b)
A['zamioculcas-zamiifolia']=fit(s,.84)+TALL

# 떡갈잎고무나무: 바이올린 모양의 큰 잎
def fid(L,c):
    w=L*.36
    return f'<path d="M0 0C{-w*.9:.1f} {-L*.02:.1f} {-w*.95:.1f} {-L*.3:.1f} {-w*.55:.1f} {-L*.42:.1f}C{-w*1.35:.1f} {-L*.55:.1f} {-w*1.3:.1f} {-L*.98:.1f} 0 {-L}C{w*1.3:.1f} {-L*.98:.1f} {w*1.35:.1f} {-L*.55:.1f} {w*.55:.1f} {-L*.42:.1f}C{w*.95:.1f} {-L*.3:.1f} {w*.9:.1f} {-L*.02:.1f} 0 0z" fill="{c}"/>'+line(f'M0 -2V{-L*.92:.1f}M0 {-L*.24:.1f}l{-w*.5:.1f} {-L*.1:.1f}M0 {-L*.24:.1f}l{w*.5:.1f} {-L*.1:.1f}M0 {-L*.5:.1f}l{-w*.75:.1f} {-L*.14:.1f}M0 {-L*.5:.1f}l{w*.75:.1f} {-L*.14:.1f}M0 {-L*.7:.1f}l{-w*.55:.1f} {-L*.12:.1f}M0 {-L*.7:.1f}l{w*.55:.1f} {-L*.12:.1f}',G3,1.1)
s=line('M60 122C59 100 61 80 60 52','#7A5A3C',3.6)
for x,y,r,L,c in [(60,104,-80,38,G1),(60,100,80,38,G1),(60,82,-62,42,G2),(60,76,62,42,G2),(60,60,-40,42,G1),(60,56,44,42,G1),(60,54,2,42,G2)]: s+=at(x,y,r,fid(L,c))
A['ficus-lyrata']=s+TALL

# 파키라: 땋은 줄기, 손바닥처럼 펼쳐진 잎
s=line('M53 124C53 112 67 108 67 97S53 86 53 76S60 66 60 60','#8A6A45',5)+line('M67 124C67 112 53 108 53 97S67 86 67 76S60 66 60 60','#A5825A',5)
def palm(L,c): return ''.join(at(0,0,a,leaf(L*k,L*k*.21,c,G3,.5)) for a,k in [(-96,.68),(96,.68),(-50,.9),(50,.9),(0,1)])
for x,y,r,L,c in [(28,58,-38,27,G1),(92,58,38,27,G1),(42,38,-14,29,G2),(80,38,16,29,G2),(60,32,0,28,G1)]:
    s+=line(f'M60 62Q{(60+x)/2:.0f} {y+8} {x} {y}',G2,1.8)+at(x,y,r,palm(L,c))
A['pachira-aquatica']=s+TALL

# 행운목: 굵은 토막 줄기 꼭대기에서 노란 줄무늬 잎이 휘어져 남
def strap(sg,dx,dy,c):
    return f'<path d="M0 0Q{sg*dx*.45:.1f} {-dy*1.25:.1f} {sg*dx} {-dy*.25:.1f}Q{sg*dx*.4:.1f} {-dy*.72:.1f} {sg*7} 3z" fill="{c}"/>'+line(f'M{sg*3} 0Q{sg*dx*.44:.1f} {-dy*.95:.1f} {sg*dx*.86:.1f} {-dy*.4:.1f}','#DDD583',1.8)
s='<rect x="52" y="62" width="16" height="62" rx="3" fill="#A98A63"/>'+line('M53 74h14M53 87h14M53 100h14M53 113h14','#8A6D4A',1.4)
for dx,dy,c in [(44,14,G1),(46,36,G1),(36,54,G2)]:
    for sg in (-1,1): s+=at(60,62,0,strap(sg,dx,dy,c))
for r,L in [(-14,48),(14,48),(0,54)]: s+=at(60,64,r,leaf(L,6,G2,'#DDD583'))
A['dracaena-fragrans']=s+TALL

# 야자: 휘어진 잎줄기 양쪽으로 깃털 잎
def frond(x0,y0,x1,y1,x2,y2,stem,cs,q,n,w):
    o=line(f'M{x0} {y0}Q{x1} {y1} {x2} {y2}',stem,1.9); d=['','']
    for i in range(n):
        t=.34+.66*i/(n-1); X=(1-t)**2*x0+2*t*(1-t)*x1+t*t*x2; Y=(1-t)**2*y0+2*t*(1-t)*y1+t*t*y2
        a=math.atan2(2*(1-t)*(y1-y0)+2*t*(y2-y1),2*(1-t)*(x1-x0)+2*t*(x2-x1)); l=q*(.55+.45*math.sin(math.pi*min(1,t*.95)))
        for k,sg in enumerate((-1,1)): d[k]+=f'M{X:.1f} {Y:.1f}l{l*math.cos(a+sg*.85):.1f} {l*math.sin(a+sg*.85):.1f}'
    return o+line(d[0],cs[0],w)+line(d[1],cs[1],w)
s=''
for x1,y1,x2,y2 in [(40,84,16,92),(80,84,104,92),(44,58,24,58),(76,58,96,58),(58,54,46,34),(64,54,78,36)]: s+=frond(60,122,x1,y1,x2,y2,G2,(G1,G2),15,9,3)
A['chamaedorea-elegans']=s+TALL
s=''
for x0,x1,y1,x2,y2 in [(56,30,70,10,82),(64,90,70,110,82),(57,36,40,16,42),(63,84,40,104,42),(58,50,30,38,12),(62,72,30,84,14)]: s+=frond(x0,122,x1,y1,x2,y2,'#D2B045',('#6FA04C','#8DB95F'),20,13,2)
A['chrysalidocarpus-lutescens']=fit(s,.86)+TALL

# 안스리움: 하트 모양의 광택 불염포와 진한 하트 잎
def heart(q,c): return f'<path d="M0 0C{-q*.25:.1f} {q*.45:.1f} {-q} {q*.35:.1f} {-q*.95:.1f} {-q*.35:.1f}C{-q*.85:.1f} {-q*1.05:.1f} {-q*.2:.1f} {-q*1.25:.1f} 0 {-q*1.8:.1f}C{q*.2:.1f} {-q*1.25:.1f} {q*.85:.1f} {-q*1.05:.1f} {q*.95:.1f} {-q*.35:.1f}C{q} {q*.35:.1f} {q*.25:.1f} {q*.45:.1f} 0 0z" fill="{c}"/>'
s=''
for x,y,r,q,c in [(28,96,-58,16,G1),(92,96,58,16,G1),(40,80,-26,17,G2),(82,80,28,17,G2)]: s+=line(f'M60 122Q{(60+x)/2:.0f} {y+6} {x} {y}',G1,2)+at(x,y,r,heart(q,c)+line(f'M0 -2V{-q*1.5:.1f}',G3,1.2))
for x,y,r,q in [(36,50,-22,13),(86,46,20,13),(61,34,0,15)]:
    s+=line(f'M60 120Q{(60+x)/2:.0f} 84 {x} {y}',G2,2)+at(x,y,r,heart(q,'#C93B3F')+line(f'M{-q*.5:.1f} {-q*.35:.1f}Q{-q*.5:.1f} {-q*.8:.1f} {-q*.2:.1f} {-q*1.05:.1f}','#fff',1.8,' opacity=".4"')+line(f'M0 -1L{q*.2:.1f} {-q*.95:.1f}','#F0CE6A',3.8))
A['anthurium-andraeanum']=s+TALL

# 호야: 늘어지는 덩굴의 두꺼운 잎, 별꽃이 모인 공
HANG='<path d="M38 56L60 4L82 56" fill="none" stroke="var(--ink-3)" stroke-width="1.2" opacity=".7"/><circle cx="60" cy="4" r="2.5" fill="none" stroke="var(--ink-3)" stroke-width="1.2"/>'
HPOT='<path d="M40 58h40l-4 34H44z" fill="var(--pot)"/><rect x="36" y="53" width="48" height="8" rx="2.5" fill="var(--pot-rim)"/>'
def vine(pts,lf,step,c=G1):
    (x0,y0),(x1,y1),(x2,y2)=pts; o=line(f'M{x0} {y0}Q{x1} {y1} {x2} {y2}',c,1.8)
    for i,t in enumerate(step):
        X=(1-t)**2*x0+2*t*(1-t)*x1+t*t*x2; Y=(1-t)**2*y0+2*t*(1-t)*y1+t*t*y2; o+=at(X,Y,(118 if i%2 else -118),lf)
    return o
def hoyaball(R):
    o=''
    for x,y in [(R*.8*math.cos(rad(a)),R*.8*math.sin(rad(a))) for a in range(0,360,45)]+[(R*.38*math.cos(rad(a)),R*.38*math.sin(rad(a))) for a in (30,150,270)]:
        o+=at(x,y,x*7,''.join(at(0,0,72*i,'<path d="M0 0L-2.6 -2.6L0 -5.6L2.6 -2.6z" fill="#F3D5DC"/>') for i in range(5))+'<circle r="1.5" fill="#B5455F"/>')
    return f'<circle r="{R}" fill="#DDA9B6"/>'+o
hl2=leaf(21,7.4,G2,G3)
s=HANG+HPOT
for r,L in [(-62,22),(62,22),(-24,24),(26,24)]: s+=at(60,55,r,leaf(L,8,G1,G3))
s+=vine([(44,56),(20,66),(24,136)],hl2,[.35,.5,.65,.8,.95])+vine([(76,56),(100,66),(94,142)],hl2,[.35,.5,.65,.8,.95])+at(60,108,0,line('M0 -52V-10',G1,1.6)+hoyaball(12))
A['hoya-carnosa']=s

# 필레아: 긴 잎자루 끝에 동전 같은 둥근 잎
s=''
for x,y,q in [(22,92,12),(98,92,12),(30,66,13),(90,64,13),(46,44,13),(76,42,13),(60,68,14),(43,92,12),(78,90,12)]:
    s+=line(f'M60 122Q{60+(x-60)*.35:.1f} {y+14} {x} {y}','#8FA85A',1.8)
for i,(x,y,q) in enumerate([(22,92,12),(98,92,12),(30,66,13),(90,64,13),(46,44,13),(76,42,13),(43,92,12),(78,90,12),(60,68,14)]):
    s+=f'<ellipse cx="{x}" cy="{y}" rx="{q}" ry="{q*.94:.1f}" fill="{G2 if i%2 else G1}"/><circle cx="{x}" cy="{y+1}" r="1.8" fill="#DCE5B4"/>'+line(f'M{x} {y+1}l{-q*.6:.1f} {-q*.4:.1f}M{x} {y+1}l{q*.6:.1f} {-q*.4:.1f}M{x} {y+1}v{-q*.65:.1f}',G3,.9)
A['pilea-peperomioides']=s+TALL

# 칼라테아 마코야나: 연한 바탕에 짙은 타원 무늬가 깃털처럼, 뒷면은 자주색
def cal(L):
    w=L*.36; o=at(1.6,1,3,leaf(L,w,'#8C4A63'))+leaf(L,w,G1)+at(0,-L*.05,0,leaf(L*.88,w*.82,'#C6D79C'))+line(f'M0 -2V{-L*.92:.1f}',G1,1.3)
    for i,t in enumerate([.2,.36,.52,.68]):
        for sg in (-1,1):
            k=(1 if i%2==0 else .66)*math.sin(math.pi*(t*.8+.12)); o+=at(0,-L*t,sg*52,f'<ellipse cy="{-w*.33*k:.1f}" rx="{L*.045:.1f}" ry="{w*.36*k:.1f}" fill="{G1}"/>')
    return o
s=''
for x,y,r,L in [(40,108,-62,46),(80,108,62,46),(46,92,-32,52),(75,92,32,52),(60,84,0,56)]: s+=line(f'M60 122L{x} {y}','#8C4A63',2.2)+at(x,y,r,cal(L))
A['goeppertia-makoyana']=fit(s,.87)+TALL

# 아이비: 늘어지는 덩굴, 끝이 갈라진 잎에 흰 테
def ivy(q): 
    p=lambda k:f'M0 0L{-.55*k:.1f} {.12*k:.1f}L{-.95*k:.1f} {-.3*k:.1f}L{-.5*k:.1f} {-.55*k:.1f}L{-.55*k:.1f} {-.95*k:.1f}L{-.2*k:.1f} {-.9*k:.1f}L0 {-1.5*k:.1f}L{.2*k:.1f} {-.9*k:.1f}L{.55*k:.1f} {-.95*k:.1f}L{.5*k:.1f} {-.55*k:.1f}L{.95*k:.1f} {-.3*k:.1f}L{.55*k:.1f} {.12*k:.1f}z'
    return f'<path d="{p(q)}" fill="#E6E8C8" stroke="#E6E8C8" stroke-width="1.6" stroke-linejoin="round"/><path d="{p(q*.78)}" transform="translate(0 {-q*.1:.1f})" fill="{G1}"/>'+line(f'M0 0V{-q*1.1:.1f}M0 {-q*.1:.1f}l{-q*.5:.1f} {-q*.2:.1f}M0 {-q*.1:.1f}l{q*.5:.1f} {-q*.2:.1f}',G3,.8)
s=HANG+HPOT
for x,y,r in [(42,52,-50),(78,52,50),(52,46,-20),(69,46,20),(60,54,0)]: s+=at(x,y,r,ivy(11))
for pts in [[(42,58),(22,74),(28,140)],[(78,58),(98,74),(90,148)],[(54,58),(48,96),(54,124)],[(68,58),(74,90),(68,112)]]: s+=vine(pts,ivy(9),[.3,.48,.66,.84,1])
A['hedera-helix']=s

# 디펜바키아: 굵은 줄기, 넓은 잎 가운데의 크림색 얼룩
def dif(L):
    w=L*.4; o=leaf(L,w,G1)+at(0,-L*.08,0,leaf(L*.76,w*.62,'#E9EBC4'))+line(f'M0 -2V{-L*.9:.1f}',G2,1.3)
    for t,sx,k in [(.22,-1,1),(.3,1,1.2),(.42,-1,1.3),(.5,1,1),(.62,-1,.8),(.68,1,.7)]: o+=f'<ellipse cx="{sx*w*.3:.1f}" cy="{-L*t:.1f}" rx="{1.7*k:.1f}" ry="{2.6*k:.1f}" transform="rotate({sx*40} {sx*w*.3:.1f} {-L*t:.1f})" fill="{G2}"/>'
    return o
s=line('M60 124V70','#7E9A56',8)+line('M56.5 112h7M56.5 101h7M56.5 90h7','#5E7A3E',1.2)
for x,y,r,L in [(60,102,-74,46),(60,98,74,46),(60,84,-46,52),(60,82,46,52),(60,72,-14,54),(61,72,20,52)]: s+=at(x,y,r,dif(L))
A['dieffenbachia-seguine']=s+TALL

# 율마: 연두색 원뿔
random.seed(7); s=line('M60 124V104','#7A5A3C',4.5)
s+='<path d="M60 8C70 34 88 78 88 98C88 114 74 116 60 116S32 114 32 98C32 78 50 34 60 8z" fill="#7E9F38"/>'
d=['','','']
for y in range(16,114,6):
    h=(y-8)/98; hw=27*min(1,h**.72*1.02) if y<100 else 27-(y-100)*.8
    n=max(1,int(hw/3.4))
    for i in range(-n,n+1):
        x=60+hw*i/n*.97+random.uniform(-1,1); d[random.randrange(3)]+=f'M{x:.1f} {y+random.uniform(-1.5,1.5):.1f}l{(x-60)*.12:.1f} -7'
for c,q in zip(['#A9C653','#C3D96E','#94B445'],d): s+=line(q,c,2.6)
A['hesperocyparis-macrocarpa']=s+TALL

# 제라늄: 고리 무늬가 있는 둥근 잎, 긴 꽃대 끝의 붉은 꽃 뭉치
def zon(q): 
    e=''.join(f'<circle cx="{q*.62*math.sin(rad(a)):.1f}" cy="{-q*.62*math.cos(rad(a)):.1f}" r="{q*.42:.1f}"/>' for a in (-125,-78,-26,26,78,125))
    return f'<g fill="{G2}">{e}<circle r="{q*.7:.1f}"/></g><circle r="{q*.56:.1f}" fill="none" stroke="#6B4A2E" stroke-opacity=".6" stroke-width="{q*.17:.1f}"/>'
s=''
for x,y,q in [(26,106,14),(94,106,14),(38,88,14),(84,87,14),(60,98,16)]: s+=line(f'M60 122L{x} {y}',G1,2)
for x,y in [(38,46),(84,42),(60,28)]: s+=line(f'M60 118Q{(60+x)/2:.0f} 80 {x} {y}',G2,2.2)
for x,y,q in [(26,106,14),(94,106,14),(38,88,14),(84,87,14),(60,98,16)]: s+=at(x,y,(x-60)*.6,zon(q))
for x,y in [(38,46),(84,42),(60,28)]:
    for dx,dy,c in [(-8,3,'#C8364B'),(8,3,'#C8364B'),(0,8,'#B92D42'),(-5,-6,'#D9485B'),(5,-6,'#D9485B'),(0,0,'#E15D6C')]: s+=at(x+dx,y+dy,dx*9,petals(5,7,3.4,c,'#F7E3C4',1.2))
A['pelargonium-x-hybridum']=s+TALL

# 칼랑코에: 두툼한 물결 잎, 작은 네 잎 꽃 다발
def kal(L,c): 
    w=L*.42
    return f'<path d="M0 0C{-w*.8:.1f} {-L*.1:.1f} {-w*1.05:.1f} {-L*.3:.1f} {-w*.92:.1f} {-L*.42:.1f}Q{-w*1.12:.1f} {-L*.56:.1f} {-w*.84:.1f} {-L*.68:.1f}Q{-w*.84:.1f} {-L*.86:.1f} {-w*.45:.1f} {-L*.88:.1f}Q0 {-L*1.08:.1f} {w*.45:.1f} {-L*.88:.1f}Q{w*.84:.1f} {-L*.86:.1f} {w*.84:.1f} {-L*.68:.1f}Q{w*1.12:.1f} {-L*.56:.1f} {w*.92:.1f} {-L*.42:.1f}C{w*1.05:.1f} {-L*.3:.1f} {w*.8:.1f} {-L*.1:.1f} 0 0z" fill="{c}"/>'+line(f'M0 -3V{-L*.75:.1f}',G3,1.2)
s=''
for x,y in [(36,62),(84,62),(60,48)]: s+=line(f'M60 118Q{(60+x)/2:.0f} 88 {x} {y}',G2,2.4)
for x,y,r,L,c in [(54,120,-74,40,G1),(66,120,74,40,G1),(56,116,-42,38,G2),(64,116,42,38,G2),(60,114,0,32,G1)]: s+=at(x,y,r,kal(L,c))
for x,y in [(36,62),(84,62),(60,48)]:
    for dx,dy in [(-12,3),(12,3),(-7,-6),(7,-6),(0,-10),(-4,5),(5,5),(0,-1)]: s+=at(x+dx,y+dy,dx*8,petals(4,5.8,3,'#E8743B' if (dx+dy)%2 else '#F08E4E','#F9D877',1.3))
A['kalanchoe-blossfeldiana']=s+TALL

# 시클라멘: 은빛 무늬 하트 잎 위로 꽃잎이 뒤로 젖혀진 꽃
def cyl(q): return heart(q,G1)+at(0,-q*.12,0,f'<g fill="none" stroke="#B9CDB4" stroke-width="{q*.16:.1f}" stroke-linejoin="round"><path d="M0 {q*.0:.1f}C{-q*.62:.1f} {q*.15:.1f} {-q*.7:.1f} {-q*.5:.1f} 0 {-q*1.22:.1f}C{q*.7:.1f} {-q*.5:.1f} {q*.62:.1f} {q*.15:.1f} 0 0z"/></g>')
def cyf(c1,c2): return at(-1,0,-38,leaf(20,5.6,c2))+at(1,0,38,leaf(20,5.6,c2))+at(0,0,-14,leaf(24,6,c1))+at(0,0,15,leaf(24,6,c1))+'<ellipse cy="1" rx="5" ry="3.4" fill="#A02C5E"/>'
s=''
F_=[(34,62),(86,60),(49,42),(73,38)]
for x,y in F_: s+=line(f'M60 118Q{60+(x-60)*.5:.0f} 84 {x} {y-4}Q{x} {y-9} {x+1} {y}','#9A5B5E',2)
for x,y,r,q in [(30,110,-74,14),(90,110,74,14),(42,98,-38,15),(78,98,38,15),(60,102,0,16)]: s+=at(x,y,r,cyl(q))
for x,y in F_: s+=at(x,y,(x-60)*.3,cyf('#E77FA8','#D4628F'))
A['cyclamen-persicum']=s+TALL

# 꽃베고니아: 윤기 나는 둥근 잎(초록·자주)과 작은 분홍 꽃
s=line('M60 122Q44 104 34 84M60 122Q76 104 86 84M60 122V70M60 122Q52 96 48 72M60 122Q68 96 74 72','#A3584F',2.2)
for i,(x,y,q) in enumerate([(24,106,12),(96,106,12),(34,88,13),(86,88,13),(46,104,13),(75,105,13),(48,76,13),(74,76,13),(60,90,14)]):
    s+=f'<ellipse cx="{x}" cy="{y}" rx="{q}" ry="{q*.85:.1f}" transform="rotate({(x-60)*.7:.0f} {x} {y})" fill="{["#7C4038",G2,G1][i%3]}"/>'+line(f'M{x-q*.5:.1f} {y-q*.25:.1f}q{q*.35:.1f} {-q*.38:.1f} {q*.8:.1f} {-q*.22:.1f}','#fff',1.5,' opacity=".32"')
def beg(): return ''.join(at(0,0,a,f'<path d="M0 0C{-w} {-l*.4:.1f} {-w} {-l} 0 {-l}C{w} {-l} {w} {-l*.4:.1f} 0 0z" fill="{c}"/>') for a,l,w,c in [(0,8.5,6,'#F2A7BC'),(180,8.5,6,'#F2A7BC'),(90,7,3.6,'#F7C3D1'),(270,7,3.6,'#F7C3D1')])+'<circle r="2.4" fill="#F0C64A"/>'
for x,y,r in [(30,72,20),(90,72,-20),(45,64,-15),(76,62,12),(60,62,0),(62,80,30),(36,97,10),(86,98,-12)]: s+=at(x,y,r,beg())
A['begonia-cucullata']=s+TALL

# 아프리칸바이올렛: 낮게 둘러난 보송한 잎, 가운데 보라 꽃
s=''
for x,y,r,L in [(50,122,-80,38),(70,122,80,38),(52,118,-56,42),(68,118,56,42),(56,116,-28,42),(64,116,28,42),(60,116,0,40)]: s+=at(x,y,r,leaf(L,L*.42,G1 if r%56 else G2,G3)+line(f'M0 {-L*.35:.1f}l{-L*.17:.1f} {-L*.1:.1f}M0 {-L*.35:.1f}l{L*.17:.1f} {-L*.1:.1f}M0 {-L*.55:.1f}l{-L*.14:.1f} {-L*.1:.1f}M0 {-L*.55:.1f}l{L*.14:.1f} {-L*.1:.1f}',G3,.9))
for x,y,r in [(42,86,0),(78,86,20),(50,70,35),(71,69,10),(60,82,50),(60,98,15)]: s+=at(x,y,r,petals(5,10.5,5.6,'#7A5CB8' if r%20 else '#8E70CB','#F4CE4E',2.6))
A['streptocarpus-ionanthus']=s+TALL

# 포인세티아: 초록 잎 위로 별처럼 펼쳐진 빨간 포엽
def bract(R,c1,c2): 
    f=lambda L,c:f'<path d="M0 0C{-L*.12:.1f} {-L*.2:.1f} {-L*.36:.1f} {-L*.4:.1f} {-L*.25:.1f} {-L*.62:.1f}L0 {-L}L{L*.25:.1f} {-L*.62:.1f}C{L*.36:.1f} {-L*.4:.1f} {L*.12:.1f} {-L*.2:.1f} 0 0z" fill="{c}"/>'+line(f'M0 -2V{-L*.82:.1f}','#8E1F26',.9,' opacity=".6"')
    return ''.join(at(0,0,60*i+30,f(R,c1)) for i in range(6))+''.join(at(0,0,72*i,f(R*.66,c2)) for i in range(5))+''.join(f'<circle cx="{2.6*math.cos(rad(a)):.1f}" cy="{2.6*math.sin(rad(a)):.1f}" r="1.7" fill="#EBC648"/>' for a in (0,120,240))
s=line('M60 122V60M60 122Q46 100 34 82M60 122Q74 100 87 82',G1,2.4)
for x,y,r,L in [(54,116,-76,40),(66,116,76,40),(50,106,-50,34),(70,106,50,34),(56,112,-22,34),(64,112,22,34)]: s+=at(x,y,r,leaf(L,L*.34,G1 if abs(r)>60 else G2,G3))
s+=at(34,80,-10,bract(23,'#C22F36','#DB4A4A'))+at(87,80,12,bract(23,'#C22F36','#DB4A4A'))+at(60,50,0,bract(29,'#C22F36','#DB4A4A'))
A['euphorbia-pulcherrima']=s+TALL

# ---- 2026-12 확대분 20종 ----
def quad(p0,p1,p2,t):
    X=(1-t)**2*p0[0]+2*t*(1-t)*p1[0]+t*t*p2[0]; Y=(1-t)**2*p0[1]+2*t*(1-t)*p1[1]+t*t*p2[1]
    a=math.degrees(math.atan2(2*(1-t)*(p1[1]-p0[1])+2*t*(p2[1]-p1[1]),2*(1-t)*(p1[0]-p0[0])+2*t*(p2[0]-p1[0])))
    return X,Y,a+90 # 줄기가 뻗는 쪽을 위로 보는 각도

# 벤자민고무나무: 꼬인 줄기, 늘어진 가지에 작고 뾰족한 잎이 빽빽
s=line('M56 124C54 104 66 98 63 82S56 66 60 54',"#9A8468",4)+line('M65 124C67 106 54 98 57 82S64 66 60 54',"#B49C7C",4)
for i,(p1,p2) in enumerate([((34,40),(16,88)),((86,40),(104,88)),((36,24),(22,56)),((84,24),(98,56)),((48,14),(38,36)),((72,14),(82,36)),((46,50),(36,94)),((74,50),(84,94)),((60,30),(60,14))]):
    s+=line(f'M60 58Q{p1[0]} {p1[1]} {p2[0]} {p2[1]}','#8C7A58',1.5)
    for j in range(9):
        X,Y,a=quad((60,58),p1,p2,.2+.8*j/8); s+=at(X,Y,a+(42 if j%2 else -42),leaf(14,4.4,[G1,G2,'#6E9A5E'][(i+j)%3]))
A['ficus-benjamina']=s+TALL

# 홍콩야자: 우산살처럼 둥글게 펼쳐진 작은 잎
def umb(L,c): return ''.join(at(0,0,a,at(0,-L*.16,0,leaf(L*.84*k,L*.17,c,'#C8D59A'))+line(f'M0 0V{-L*.2:.1f}',G2,1.2)) for a,k in [(-128,.72),(128,.72),(-86,.86),(86,.86),(-44,.95),(44,.95),(0,1)])
s=line('M57 124C57 100 55 84 52 66M63 124C64 104 68 90 74 78','#8A7A55',3)
for x,y,r,L,c in [(26,86,-24,25,G1),(96,92,26,25,G1),(34,56,-20,27,G2),(90,60,20,27,G2),(60,82,0,24,G1),(62,38,4,28,G2)]:
    s+=line(f'M58 104Q{(60+x)/2:.0f} {y+14} {x} {y}',G2,2)+at(x,y,r,umb(L,c))
A['heptapleurum-arboricola']=s+TALL

# 여인초: 긴 잎자루 끝의 바나나 같은 큰 잎, 옆으로 갈라진 자국
def ban(L,c):
    w=L*.36; o=leaf(L,w,c,'#D9E2AE',.5)
    for t,sg in [(.3,-1),(.46,1),(.6,-1),(.72,1)]: o+=line(f'M{sg*w*.12:.1f} {-L*t:.1f}L{sg*w*.46:.1f} {-L*(t+.08):.1f}',G3,1)
    o+=line(''.join(f'M0 {-L*t:.1f}l{sg*w*.5:.1f} {-L*.1:.1f}' for t in (.2,.36,.52,.66) for sg in (-1,1)),G3,.7,' opacity=".6"')
    return o
s=''
for x,y,r,L,c in [(34,82,-44,52,G1),(86,82,44,52,G1),(46,66,-18,56,G2),(77,64,20,56,G2),(61,62,1,56,G1)]: s+=line(f'M60 124Q{60+(x-60)*.35:.0f} 100 {x} {y}','#86A35A',3)+at(x,y,r,ban(L,c))
A['strelitzia-nicolai']=fit(s,.95)+TALL

# 올리브나무: 가는 줄기 위 둥근 나무 모양, 은빛 좁은 잎과 열매
s=line('M60 124C58 104 62 90 60 70M60 78Q48 66 38 58M60 78Q74 66 84 56M60 70V36','#8A7762',3)
random.seed(12); L1=['#7F9478','#A3B49A','#C3CFBB']
pts=[(60+34*math.sqrt(k/26)*math.cos(k*2.4),50+31*math.sqrt(k/26)*math.sin(k*2.4)) for k in range(27)]
for i,(x,y) in enumerate(sorted(pts,key=lambda p:-math.hypot(p[0]-60,p[1]-50))):
    d=math.degrees(math.atan2(x-60,-(y-56)))
    for q,o in enumerate((-48,-12,30)): s+=at(x,y,d+o+random.uniform(-8,8),leaf(15,2.9,L1[(i+q)%3]))
for x,y in [(38,60),(80,40),(66,66),(48,34),(88,62)]: s+=f'<ellipse cx="{x}" cy="{y}" rx="3" ry="4" fill="#4E4A5A"/><circle cx="{x-1}" cy="{y-1.4}" r=".9" fill="#fff" opacity=".5"/>'
A['olea-europaea']=s+TALL

# 알로에 베라: 두툼하고 끝이 뾰족한 잎, 가장자리 작은 가시
def alo(L,W,c,b=0):
    o=f'<path d="M{-W} 4C{-W*1.05:.1f} {-L*.4:.1f} {b-W*.4:.1f} {-L*.72:.1f} {b} {-L}C{b+W*.5:.1f} {-L*.7:.1f} {W*1.05:.1f} {-L*.4:.1f} {W} 4z" fill="{c}"/>'
    for t in (.16,.3,.44,.58,.72):
        k=1-t**2.2*.95; X=b*t*t
        for sg in (-1,1): o+=f'<path d="M{X+sg*W*k*.95:.1f} {-L*t-1.6:.1f}l{sg*2.6} {-1.4}l{-sg*2.2} 3.6z" fill="#E4E8C6"/>'
    return o+''.join(f'<ellipse cx="{x*W+b*t*t:.1f}" cy="{-L*t:.1f}" rx="1" ry="2" fill="#DDE8CF" opacity=".8"/>' for x,t in [(-.3,.2),(.25,.32),(-.15,.45),(.3,.14),(.05,.58)])
s=''
for x,r,L,W,c,b in [(42,-50,50,8,'#6F9A78',-5),(78,50,50,8,'#6F9A78',5),(46,-36,70,9,'#7FA985',-4),(75,36,70,9,'#7FA985',4),(53,-14,84,9.5,'#6F9A78',-2),(68,15,82,9.5,'#6F9A78',2),(60,0,74,10,'#8DB693',0)]: s+=at(x,124,r,alo(L,W,c,b))
A['aloe-vera']=s+WIDE

# 청페페: 숟가락처럼 둥글고 두툼한 광택 잎, 가는 꽃대
def spoon(L,c): 
    w=L*.42
    return f'<path d="M0 0C{-w*.5:.1f} {-L*.12:.1f} {-w*1.15:.1f} {-L*.4:.1f} {-w} {-L*.7:.1f}C{-w*.8:.1f} {-L*1.02:.1f} {w*.8:.1f} {-L*1.02:.1f} {w} {-L*.7:.1f}C{w*1.15:.1f} {-L*.4:.1f} {w*.5:.1f} {-L*.12:.1f} 0 0z" fill="{c}"/>'+line(f'M0 -3V{-L*.72:.1f}',G3,1.1)+line(f'M{-w*.62:.1f} {-L*.5:.1f}Q{-w*.62:.1f} {-L*.76:.1f} {-w*.2:.1f} {-L*.82:.1f}','#fff',2,' opacity=".35"')
s=line('M60 124Q50 100 46 74M60 124Q72 102 76 76M60 124V60','#A97F6A',2.6)
s+=line('M52 74Q48 50 44 30','#C6CF9A',2.4)+line('M72 74Q78 52 80 36','#C6CF9A',2.4)
for x,y,r,L,c in [(56,118,-80,32,G1),(64,118,80,32,G1),(50,104,-56,32,G2),(70,104,56,32,G2),(48,88,-62,30,G1),(74,90,60,30,G1),(46,78,-24,32,G2),(76,80,26,32,G2),(60,92,-6,32,G1),(60,68,4,31,G2)]: s+=at(x,y,r,spoon(L,c))
A['peperomia-obtusifolia']=s+TALL

# 수박페페로미아: 둥근 방패 잎에 은빛 수박 줄무늬, 붉은 잎자루
def wm(q):
    o=f'<path id="" d="M0 {q}C{-q*1.25:.1f} {q*.55:.1f} {-q*1.05:.1f} {-q*1.05:.1f} 0 {-q}C{q*1.05:.1f} {-q*1.05:.1f} {q*1.25:.1f} {q*.55:.1f} 0 {q}z" fill="#4F7F57"/>'.replace(' id=""','')
    for k,w in [(0,.15),(.36,.17),(.72,.13)]:
        for sg in ((-1,1) if k else (1,)): o+=line(f'M0 {-q*.62:.1f}C{sg*q*k*1.25:.1f} {-q*.6:.1f} {sg*q*k*1.35:.1f} {q*.3:.1f} {sg*q*k*.35:.1f} {q*.72:.1f}','#C5D8BE',round(q*w,1))
    return o
s=''; Z=[(26,100,13,-50),(94,100,13,50),(32,72,14,-32),(88,72,14,32),(48,50,14,-14),(76,48,14,16),(46,94,14,-18),(76,95,14,20),(61,74,16,2)]
for x,y,q,r in Z: s+=line(f'M60 124Q{60+(x-60)*.4:.0f} {y+14} {x} {y-4}','#B0554F',2)
for x,y,q,r in Z: s+=at(x,y,r,wm(q))
A['peperomia-argyraea']=s+TALL

# 싱고니움: 화살촉 모양 잎, 가운데가 연한 색
def arrow(L,c):
    p=lambda k:f'M0 0C{-.1*L*k:.1f} {.02*L:.1f} {-.2*L*k:.1f} {.3*L*k:.1f} {-.4*L*k:.1f} {.3*L*k:.1f}C{-.5*L*k:.1f} {.1*L*k:.1f} {-.46*L*k:.1f} {-.3*L*k:.1f} 0 {-L*k:.1f}C{.46*L*k:.1f} {-.3*L*k:.1f} {.5*L*k:.1f} {.1*L*k:.1f} {.4*L*k:.1f} {.3*L*k:.1f}C{.2*L*k:.1f} {.3*L*k:.1f} {.1*L*k:.1f} {.02*L:.1f} 0 0z'
    return f'<path d="{p(1)}" fill="{c}"/><path d="{p(.72)}" fill="#CFDDB0"/>'+line(f'M0 0V{-L*.84:.1f}M0 -1L{-L*.3:.1f} {L*.2:.1f}M0 -1L{L*.3:.1f} {L*.2:.1f}M0 {-L*.28:.1f}l{-L*.22:.1f} {-L*.06:.1f}M0 {-L*.28:.1f}l{L*.22:.1f} {-L*.06:.1f}',c,1.2)
s=''; Z=[(26,96,-62,26),(94,96,62,26),(32,66,-34,28),(88,66,34,28),(48,92,-20,27),(74,93,22,27),(60,52,2,31)]
for x,y,r,L in Z: s+=line(f'M60 124Q{60+(x-60)*.4:.0f} {y+12} {x} {y}','#8FA85A',2)
for i,(x,y,r,L) in enumerate(Z): s+=at(x,y,r,arrow(L,G2 if i%2 else G1))
A['syngonium-podophyllum']=s+TALL

# 알로카시아 아마조니카: 짙은 방패 잎에 굵고 흰 잎맥, 물결 가장자리
def alc(L):
    f=lambda k:f'M0 {.34*L*k:.1f}L{-.13*L*k:.1f} {.12*L*k:.1f}Q{-.3*L*k:.1f} {.36*L*k:.1f} {-.36*L*k:.1f} {.12*L*k:.1f}Q{-.5*L*k:.1f} {.02*L*k:.1f} {-.38*L*k:.1f} {-.12*L*k:.1f}Q{-.42*L*k:.1f} {-.28*L*k:.1f} {-.26*L*k:.1f} {-.38*L*k:.1f}Q{-.24*L*k:.1f} {-.56*L*k:.1f} {-.12*L*k:.1f} {-.62*L*k:.1f}L0 {-L*k:.1f}L{.12*L*k:.1f} {-.62*L*k:.1f}Q{.24*L*k:.1f} {-.56*L*k:.1f} {.26*L*k:.1f} {-.38*L*k:.1f}Q{.42*L*k:.1f} {-.28*L*k:.1f} {.38*L*k:.1f} {-.12*L*k:.1f}Q{.5*L*k:.1f} {.02*L*k:.1f} {.36*L*k:.1f} {.12*L*k:.1f}Q{.3*L*k:.1f} {.36*L*k:.1f} {.13*L*k:.1f} {.12*L*k:.1f}z'
    v=f'M0 0V{-L*.86:.1f}'+''.join(f'M0 {-L*t:.1f}l{sg*L*a:.1f} {-L*b:.1f}' for t,a,b in [(.04,.36,.04),(.22,.3,.1),(.42,.18,.1)] for sg in (-1,1))+f'M0 0L{-L*.24:.1f} {L*.2:.1f}M0 0L{L*.24:.1f} {L*.2:.1f}'
    return f'<path d="{f(1)}" fill="#2F5243" stroke="#D5DECF" stroke-width="1.3" stroke-linejoin="round"/>'+line(v,'#E3EADD',1.9)
s=''; Z=[(28,88,-58,38),(92,88,58,38),(38,58,-26,42),(84,56,28,42),(60,78,2,42)]
for x,y,r,L in Z: s+=line(f'M60 124Q{60+(x-60)*.3:.0f} {y+16} {x} {y}','#7D8A5C',2.4)
for x,y,r,L in Z: s+=at(x,y,r,alc(L))
A['alocasia-x-mortfontanensis']=fit(s,.88)+TALL

# 하트필로덴드론: 걸이 화분에서 늘어지는 하트 잎 덩굴
def hrt(q,c): return heart(q,c)+line(f'M0 -1V{-q*1.45:.1f}',G3,1)
s=HANG+HPOT
for x,y,r,q in [(44,52,-52,9),(76,52,52,9),(52,47,-18,9.5),(68,47,20,9.5),(60,54,0,9)]: s+=at(x,y,r,hrt(q,G2))
for k,(p0,p1,p2) in enumerate([((42,58),(20,72),(22,144)),((78,58),(100,72),(98,150)),((52,58),(42,92),(46,128)),((70,58),(80,92),(74,136))]):
    s+=line(f'M{p0[0]} {p0[1]}Q{p1[0]} {p1[1]} {p2[0]} {p2[1]}',G2,1.7)
    for j,t in enumerate([.3,.46,.62,.78,.94]):
        X,Y,a=quad(p0,p1,p2,t); s+=at(X,Y,180+(34 if j%2 else -34),hrt(8.2-j*.5,[G1,G2][(j+k)%2]))
A['philodendron-hederaceum']=s

# 피토니아: 낮게 퍼진 둥근 잎에 그물 같은 분홍 잎맥
def fit_(L):
    w=L*.44; v=f'M0 -1V{-L*.9:.1f}'+''.join(f'M0 {-L*t:.1f}q{sg*w*.45:.1f} {-L*.03:.1f} {sg*w*k:.1f} {-L*.17:.1f}' for t,k in [(.14,.68),(.32,.74),(.5,.62),(.66,.4)] for sg in (-1,1))
    v+=''.join(f'M{sg*w*.42:.1f} {-L*a:.1f}l{sg*w*.06:.1f} {-L*.14:.1f}' for a in (.24,.42,.58) for sg in (-1,1))
    return leaf(L,w*1.25,'#3F6B4C')+line(v,'#EBA9B4',1.35)
s=''
for x,y,r,L in [(38,122,-84,32),(82,122,84,32),(42,118,-60,34),(78,118,60,34),(50,116,-36,35),(70,116,36,35),(36,106,-30,28),(84,106,30,28),(56,112,-12,36),(66,112,14,36),(60,122,-4,30),(48,126,-24,27),(73,126,24,27)]: s+=at(x,y,r,fit_(L))
A['fittonia-albivenis']=s+WIDE

# 접란: 흰 줄무늬의 가는 잎이 활처럼 휘고, 줄기 끝에 새끼 포기
def blade(sg,dx,dy,c):
    return f'<path d="M{-sg*3.4} 0Q{sg*dx*.36:.1f} {-dy*1.62:.1f} {sg*dx} {-dy*.2:.1f}Q{sg*dx*.46:.1f} {-dy*1.0:.1f} {sg*3.4} 0z" fill="{c}"/>'+line(f'M0 -1Q{sg*dx*.42:.1f} {-dy*1.25:.1f} {sg*dx*.93:.1f} {-dy*.32:.1f}','#F0F1D8',1.5)
def tuft(k): return ''.join(at(0,0,0,f'<g transform="scale({k})">'+blade(sg,dx,dy,c)+'</g>') for dx,dy,c in [(48,26,G1),(45,50,G2),(33,72,G1),(17,84,G2)] for sg in (-1,1))
s=line('M58 122Q26 40 16 82M62 122Q96 36 105 92','#C9CF92',1.7)+at(60,122,0,tuft(1))+at(60,122,0,leaf(74,4.2,G2,'#F0F1D8'))
for x,y in [(18,84),(104,92)]: s+=''.join(at(x,y,r,leaf(L,2.6,G2 if r%60 else G1,'#F0F1D8')) for r,L in [(-100,13),(100,13),(-62,15),(62,15),(-28,15),(28,15),(0,14),(150,11),(-150,11)])
A['chlorophytum-comosum']=s+TALL

# 보스톤고사리: 걸이 화분에서 사방으로 늘어지는 깃털 잎
def fern(p0,p1,p2,q,n,cs):
    o=line(f'M{p0[0]} {p0[1]}Q{p1[0]} {p1[1]} {p2[0]} {p2[1]}','#7C8E45',1.5); d=['','']
    for i in range(n):
        t=.1+.9*i/(n-1); X,Y,a=quad(p0,p1,p2,t); l=q*math.sin(math.pi*min(.97,.16+.82*t))
        for k,sg in enumerate((-1,1)): b=rad(a-90+sg*78); d[k]+=f'M{X:.1f} {Y:.1f}l{l*math.cos(b):.1f} {l*math.sin(b):.1f}'
    return o+line(d[0],cs[0],2.7)+line(d[1],cs[1],2.7)
s=HANG+HPOT; F1,F2='#6C9A4B','#8CB565'
for p1,p2 in [((30,14),(8,70)),((90,14),(112,70)),((22,44),(12,112)),((98,44),(108,112)),((44,10),(28,44)),((76,10),(92,44)),((40,66),(34,134)),((80,66),(86,134)),((58,76),(60,142))]: s+=fern((60,54),p1,p2,9,17,(F1,F2))
A['nephrolepis-exaltata']=s

# 박쥐란: 나무판에 붙은 둥근 갈색 잎과 사슴뿔처럼 갈라진 잎
s=line('M48 18L60 4L72 18','var(--ink-3)',1.2)+'<rect x="32" y="16" width="56" height="88" rx="9" fill="#A9825A"/>'+line('M42 24V96M54 20V40M68 20V34M78 24V96','#8E6A45',1.3,' opacity=".6"')
def horn(sg,c,k=1):
    d=f'M0 0C{sg*6} 14 {sg*10} 26 {sg*14} 40M{sg*11} 30C{sg*18} 42 {sg*28} 48 {sg*31} 64M{sg*14} 40C{sg*13} 54 {sg*18} 62 {sg*17} 78M{sg*26} 50C{sg*34} 54 {sg*39} 60 {sg*42} 68M{sg*15} 56C{sg*8} 64 {sg*7} 70 {sg*5} 80'
    return f'<g transform="scale({k})">'+line(d,c,7.5)+'</g>'
s+='<g transform="translate(60 62) scale(.9) translate(-60 -62)">'+at(56,62,4,horn(-1,'#6F9470'))+at(64,62,-4,horn(1,'#6F9470'))+at(52,58,30,horn(-1,'#8FB08B',.76))+at(68,58,-30,horn(1,'#8FB08B',.76))+at(60,64,0,horn(1,'#8FB08B',.86))+'</g>'
s+='<path d="M60 34C78 32 86 46 82 60C80 74 70 82 60 82S40 74 38 60C34 46 42 32 60 34z" fill="#B98F5C"/><path d="M60 42C72 42 77 52 74 61C72 70 66 74 60 74S48 70 46 61C43 52 48 42 60 42z" fill="#8FAE74"/>'+line('M60 70V50M60 66L50 54M60 66L70 54','#6E8D58',1.2)
A['platycerium-bifurcatum']=s

# 염자: 굵은 갈색 줄기, 붉은 테를 두른 통통한 잎
def jade(L,c): 
    w=L*.4; e=f'M0 0C{-w*.7:.1f} {-L*.1:.1f} {-w*1.2:.1f} {-L*.5:.1f} {-w*.85:.1f} {-L*.8:.1f}C{-w*.5:.1f} {-L*1.05:.1f} {w*.5:.1f} {-L*1.05:.1f} {w*.85:.1f} {-L*.8:.1f}C{w*1.2:.1f} {-L*.5:.1f} {w*.7:.1f} {-L*.1:.1f} 0 0z'
    return f'<path d="{e}" fill="{c}" stroke="#C0665A" stroke-width="1.1"/>'+line(f'M{-w*.4:.1f} {-L*.45:.1f}Q{-w*.45:.1f} {-L*.7:.1f} {-w*.1:.1f} {-L*.8:.1f}','#fff',1.6,' opacity=".35"')
s=line('M60 126V92','#8B6B4E',9)+line('M60 98Q44 88 36 70M60 98Q76 88 86 68M60 94Q58 74 60 52M44 84Q34 84 26 88M77 84Q88 84 95 88','#8B6B4E',5)
for x,y,k in [(26,88,.86),(95,88,.86),(36,70,1),(86,68,1),(60,52,1.08),(48,78,.8),(73,78,.8)]:
    for r,c in [(-92,'#6E9A73'),(92,'#6E9A73'),(-50,'#86AF88'),(50,'#86AF88'),(0,'#79A47D')]: s+=at(x,y+2,r+(x-60)*.35,jade(18*k,c))
A['crassula-ovata']=s+WIDE

# 녹영: 걸이 화분에서 구슬 목걸이처럼 늘어지는 둥근 잎
s=HANG+HPOT; random.seed(3); bs=''
for i,(x0,x2,y2) in enumerate([(41,28,118),(46,37,146),(51,47,108),(56,54,136),(61,62,152),(66,70,116),(71,78,142),(76,87,124),(80,95,100)]):
    s+=line(f'M{x0} 55Q{x2} 62 {x2} {y2}','#8FA85A',1); n=int((y2-56)/6.4)
    for j in range(n+1):
        X,Y,_=quad((x0,55),(x2,62),(x2,y2),j/n); X+=1.7 if j%2 else -1.7
        c=['#7FA05A','#98B86C','#6C8E4C'][(i+j)%3]; bs+=f'<circle cx="{X:.1f}" cy="{Y:.1f}" r="3.3" fill="{c}"/><circle cx="{X-1:.1f}" cy="{Y-1.1:.1f}" r=".9" fill="#fff" opacity=".45"/>'
for x in range(39,83,5): bs+=f'<circle cx="{x}" cy="{52-3*math.sin((x-39)/44*math.pi):.1f}" r="3.5" fill="{["#7FA05A","#98B86C"][(x//5)%2]}"/>'
A['curio-rowleyanus']=s+bs

# 라벤더: 은빛 좁은 잎 덤불 위로 보라 꽃이삭
s=''
for i,(r,L) in enumerate([(-34,82),(34,82),(-23,94),(23,94),(-12,102),(12,102),(0,106),(-42,66),(42,66)]):
    b=line(f'M0 0V{-L}','#8FA287',1.6)
    for y in range(12,44,7): b+=at(0,-y,-26,leaf(17,1.8,'#93A78C'))+at(0,-y-3,26,leaf(17,1.8,'#AFBFA6'))
    for j in range(6):
        w=4.6-j*.45; y=L-26+j*5
        b+=f'<ellipse cx="{-w*.7:.1f}" cy="{-y}" rx="{w*.75:.1f}" ry="3" fill="{["#7E6BB5","#9583C8"][j%2]}"/><ellipse cx="{w*.7:.1f}" cy="{-y}" rx="{w*.75:.1f}" ry="3" fill="{["#9583C8","#7E6BB5"][j%2]}"/>'
    s+=at(60+r*.18,124,r,b+at(0,-L+1,0,leaf(7,2.4,'#A896D8')))
A['lavandula-angustifolia']=s+TALL

# 바질: 볼록하고 윤기 나는 잎이 마주나는 풍성한 포기, 끝에 흰 꽃
def bas(L,c): 
    w=L*.43
    return leaf(L,w*1.2,c,'#CFE0A4',.45)+line(f'M0 {-L*.22:.1f}q{-w*.4:.1f} {-L*.02:.1f} {-w*.6:.1f} {-L*.18:.1f}M0 {-L*.22:.1f}q{w*.4:.1f} {-L*.02:.1f} {w*.6:.1f} {-L*.18:.1f}M0 {-L*.44:.1f}q{-w*.3:.1f} {-L*.02:.1f} {-w*.5:.1f} {-L*.16:.1f}M0 {-L*.44:.1f}q{w*.3:.1f} {-L*.02:.1f} {w*.5:.1f} {-L*.16:.1f}','#CFE0A4',.9)
B1,B2='#5F9A45','#7DB55A'
s=line('M60 124V44M60 116Q42 100 36 74M60 116Q78 100 84 74','#8DAE5E',2.6)
for x,y,k in [(36,88,.8),(84,88,.8),(60,104,1),(36,72,.9),(84,72,.9),(60,78,1),(60,54,.92)]:
    for r,L,c in [(-78,30,B1),(78,30,B1),(-34,24,B2),(34,24,B2)]: s+=at(x,y,r,bas(L*k,c))
    s+=at(x,y-2,0,bas(17*k,'#94C66E'))
s+=line('M60 42V22','#8DAE5E',1.8)+''.join(f'<circle cx="{60+sg*3.4}" cy="{y}" r="2.3" fill="#F6F3E6" stroke="#C9CDB8" stroke-width=".6"/>' for y in (25,31,37) for sg in (-1,1))+'<circle cx="60" cy="20" r="2.2" fill="#F6F3E6" stroke="#C9CDB8" stroke-width=".6"/>'
A['ocimum-basilicum']=s+TALL

# 치자나무: 윤기 나는 짙은 잎 사이의 겹겹 흰 꽃
def gar(R):
    e=' stroke="#D3D0BC" stroke-width=".9"'
    f=lambda n,r,w,c,o:''.join(at(0,0,360/n*i+o,f'<path d="M0 0C{-w} {-r*.35:.1f} {-w} {-r*.95:.1f} 0 {-r}C{w} {-r*.95:.1f} {w} {-r*.35:.1f} 0 0z" fill="{c}"{e}/>') for i in range(n))
    return f(7,R,R*.44,'#FBFAF3',0)+f(6,R*.72,R*.36,'#FFFEF9',24)+f(5,R*.45,R*.27,'#F8F3DD',8)+f'<circle r="{R*.13:.1f}" fill="#E9D98F"/>'
s=line('M60 124V50M60 112Q42 98 34 76M60 112Q78 98 88 74','#7A6245',3)
D1,D2='#3F6E47','#578A58'
for x,y in [(34,82),(88,80),(60,96),(60,62),(46,104),(75,104)]:
    for r,L,c in [(-104,26,D1),(104,26,D1),(-62,28,D2),(62,28,D2),(-22,28,D1),(22,28,D1)]: s+=at(x,y,r,leaf(L,8.6,c,'#A9C49A'))
for x,y,R,r in [(36,68,15,10),(85,64,15,-12),(60,42,17,0),(64,88,13,30)]: s+=at(x,y,r,gar(R))
A['gardenia-jasminoides']=s+TALL

# 아글라오네마: 포기 밑동에서 겹쳐 나는 긴 잎, 은빛 얼룩무늬
def agl(L):
    w=L*.27; o=leaf(L,w*1.2,'#4C7A55')
    for sg in (-1,1):
        for t in (.14,.27,.4,.53,.66): k=math.sin(math.pi*(t*.75+.2)); o+=at(0,-L*t,sg*38,f'<ellipse cy="{-w*.52*k:.1f}" rx="{L*.032:.1f}" ry="{w*.5*k:.1f}" fill="#C9D8C3"/>')
    return o+line(f'M0 -2V{-L*.9:.1f}','#DCE6D3',1.5)
s=''
for x,y,r,L in [(50,116,-78,50),(70,116,78,50),(50,108,-54,56),(70,108,54,56),(54,100,-32,60),(67,100,32,60),(57,96,-11,64),(64,96,13,62)]: s+=line(f'M60 124L{x} {y}','#CBD5A8',3.4)+at(x,y,r,agl(L))
A['aglaonema-commutatum']=fit(s,.93)+TALL

# 꽃기린: 가시 돋친 갈색 줄기, 끝에 모여 난 주걱 잎, 포엽 두 장짜리 분홍 꽃
def spat(L,c): return f'<path d="M0 0C{-L*.06:.1f} {-L*.3:.1f} {-L*.24:.1f} {-L*.55:.1f} {-L*.18:.1f} {-L*.84:.1f}Q0 {-L*1.14:.1f} {L*.18:.1f} {-L*.84:.1f}C{L*.24:.1f} {-L*.55:.1f} {L*.06:.1f} {-L*.3:.1f} 0 0z" fill="{c}"/>'+line(f'M0 -3V{-L*.82:.1f}',G3,1)
def cot(k=1): return ''.join(at(0,0,a,f'<path d="M0 1C{-9*k:.1f} {-1*k:.1f} {-8.5*k:.1f} {-10.5*k:.1f} 0 {-9.5*k:.1f}C{8.5*k:.1f} {-10.5*k:.1f} {9*k:.1f} {-1*k:.1f} 0 1z" fill="{c}"/>') for a,c in [(90,'#E8697B'),(270,'#F0808C')])+f'<circle r="{2.5*k:.1f}" fill="#F0C64A"/><circle r="{1.1*k:.1f}" fill="#B9502F"/>'
s=''
for d,sp in [('M58 124Q50 104 36 88',[(54,114),(48,103),(41,94)]),('M62 124Q72 106 86 92',[(67,114),(73,105),(80,98)]),('M60 124Q61 96 60 62',[(60,112),(61,100),(61,88),(60,76)])]:
    s+=line(d,'#7E6650',5.2)+''.join(line(f'M{x-1.5} {y}l-5.5 -2.5M{x+1.5} {y-3}l5.5 -2.5','#5E4A39',1.1) for x,y in sp)
for x,y,k in [(36,88,.82),(86,92,.82),(60,64,1)]:
    for a,b in [(-10,-24)]*(x<80)+[(12,-22)]*(x>40): s+=line(f'M{x} {y}Q{x+a*k*.4:.0f} {y+b*k*.7:.0f} {x+a*k:.0f} {y+b*k-8:.0f}','#8FAE62',1.7)
    for r,L,c in [(-104,28,G1),(104,28,G1),(-66,31,G2),(66,31,G2),(-30,27,G1),(32,27,G1)]: s+=at(x,y,r,spat(L*k,c))
    if x<80: s+=at(x-10*k,y-24*k-9,-12,cot(k))
    if x>40: s+=at(x+12*k,y-22*k-9,14,cot(k))
s+=line('M60 62V20','#8FAE62',1.5)+at(60,20,0,cot(.85))
A['euphorbia-milii']=s+TALL

# 줄리아페페: 붉은 줄기 마디마다 돌려난 잎, 잎에 나란한 연한 줄무늬
def jul(L,c):
    w=L*.34
    return leaf(L,w*1.15,c,'#CFE0A4',.5)+line(''.join(f'M0 -2C{sg*w*k:.1f} {-L*.28:.1f} {sg*w*k:.1f} {-L*.62:.1f} 0 {-L*.93:.1f}' for sg in (-1,1) for k in (.55,)),'#CFE0A4',1)
s=''
for d in ('M60 124Q56 84 62 40','M56 124Q46 100 32 72','M64 124Q76 102 90 78','M54 124Q36 116 24 104','M66 124Q86 118 97 108'): s+=line(d,'#B5563F',2.6)
for x,y,k in [(24,104,.68),(97,108,.68),(59,102,.95),(40,88,.8),(80,92,.8),(59,74,.92),(32,72,.7),(90,78,.7),(62,42,.78)]:
    for r,L,c in [(-98,27,G1),(98,27,G1),(-48,27,G2),(48,27,G2),(0,24,G1)]: s+=at(x,y,r,jul(L*k,c))
A['peperomia-tetragona']=s+TALL

out=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','src','ui','plant-art.js')
slim=lambda v: re.sub(r'(\d)\.0(?!\d)',r'\1',v)
with open(out,'w',encoding='utf8') as f:
    f.write("// scripts/gen-plant-art.py가 만든 파일. 직접 고치지 말 것. 도감 id → 그림 조각(120x160)\nexport const PLANT_ART = {\n")
    for k,v in A.items(): f.write(f"  '{k}': {json.dumps(slim(v),ensure_ascii=False)},\n")
    f.write('};\n')
print(len(A),'종',os.path.getsize(out)//1024,'KB')
