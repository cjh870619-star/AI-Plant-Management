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

out=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','src','ui','plant-art.js')
slim=lambda v: re.sub(r'(\d)\.0(?!\d)',r'\1',v)
with open(out,'w',encoding='utf8') as f:
    f.write("// scripts/gen-plant-art.py가 만든 파일. 직접 고치지 말 것. 도감 id → 그림 조각(120x160)\nexport const PLANT_ART = {\n")
    for k,v in A.items(): f.write(f"  '{k}': {json.dumps(slim(v),ensure_ascii=False)},\n")
    f.write('};\n')
print(len(A),'종',os.path.getsize(out)//1024,'KB')
