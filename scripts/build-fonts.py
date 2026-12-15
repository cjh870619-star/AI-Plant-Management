"""글꼴 부분집합 만들기(개발 도구, 한 번만 실행해 결과 woff2를 저장소에 포함).
- Wanted Sans Variable(OFL-1.1, npm wanted-sans@1.0.3 fonts/variable/WantedSansVariable.ttf): 굵기 400~800 범위만. 제목·본문 공통
- 글자: KS X 1001 한글 2,350자 + 영문·숫자·기호 + 앱 소스·도감·이름 자료(src/**/*.js, src/**/*.json)에 실제 쓰인 모든 글자
- 원본 글꼴에 없는 글자(ⓘ ✦ 。 ≤ 등)는 빠지며, 기기 기본 글꼴로 보임
사용: python3 scripts/build-fonts.py <WantedSansVariable.ttf>
필요: pip install fonttools brotli
"""
import sys, pathlib, glob
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer
from fontTools import subset

root = pathlib.Path(__file__).resolve().parent.parent
chars = set()
for b1 in range(0xB0, 0xC9):
    for b2 in range(0xA1, 0xFF):
        try: chars.add(bytes([b1, b2]).decode('euc-kr'))
        except UnicodeDecodeError: pass
hangul = len(chars)
chars |= {chr(c) for c in range(0x20, 0x7F)} | {chr(c) for c in range(0xA0, 0x100)}
chars |= set('‘’“”·—–…‥※℃°×÷±≤≥→←↑↓✓✦ⓘ①②③④⑤•∼～〜「」『』《》〈〉㎡㎝㎜％')
for f in [*glob.glob(str(root / 'src/**/*.js'), recursive=True), *glob.glob(str(root / 'src/**/*.json'), recursive=True), str(root / 'index.html')]:
    if pathlib.Path(f).exists():
        chars |= set(open(f, encoding='utf-8').read())
text = ''.join(sorted(c for c in chars if c >= ' '))
print('한글(KS X 1001):', hangul, '전체 글자 수:', len(text))

def make(src, out, axes):
    f = TTFont(src)
    cmap = f.getBestCmap()
    avail = ''.join(c for c in text if ord(c) in cmap)
    opts = subset.Options()
    opts.layout_features = ['*']
    opts.name_IDs = ['*']
    opts.notdef_outline = True
    sub = subset.Subsetter(opts)
    sub.populate(text=avail)
    sub.subset(f)          # 1) 글자 줄이기(가변 글꼴 그대로)
    if 'fvar' in f:
        f = instancer.instantiateVariableFont(f, axes)  # 2) 굵기 범위 제한/고정
    f.flavor = 'woff2'
    f.save(out)
    print(out, pathlib.Path(out).stat().st_size, 'B', len(avail), '글자', '없는 글자:', ''.join(c for c in text if ord(c) not in cmap and c > '~'))

make(sys.argv[1], str(root / 'src/assets/fonts/WantedSansVariable-subset.woff2'), {'wght': (400, 800)})
