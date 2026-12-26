// 이름표에 없는 종도 '○○ 무리' 대신 종까지 보이도록, 학명을 한글로 소리 나는 대로 옮긴다('마크로카르파 고무나무', '네펜데스 알라타').
// 2026-12-26 대표 요청. 널리 쓰는 이름이 따로 있으면 src/data/ko-names.json에 넣을 것(그쪽이 먼저)
const LEAD = 'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ';
const VOWEL = 'ㅏㅐㅑㅒㅓㅔㅕㅖㅗㅘㅙㅚㅛㅜㅝㅞㅟㅠㅡㅢㅣ';
const TAIL = ' ㄱㄲㄳㄴㄵㄶㄷㄹㄺㄻㄼㄽㄾㄿㅀㅁㅂㅄㅅㅆㅇㅈㅊㅋㅌㅍㅎ';
const V = { a: 'ㅏ', e: 'ㅔ', i: 'ㅣ', o: 'ㅗ', u: 'ㅜ', y: 'ㅣ' };
const Y_GLIDE = { a: 'ㅑ', e: 'ㅖ', i: 'ㅣ', o: 'ㅛ', u: 'ㅠ' };
const W_GLIDE = { a: 'ㅘ', e: 'ㅞ', i: 'ㅟ', o: 'ㅝ', u: 'ㅜ' };
const C = { b: 'ㅂ', c: 'ㅋ', d: 'ㄷ', f: 'ㅍ', g: 'ㄱ', h: 'ㅎ', j: 'ㅈ', k: 'ㅋ', l: 'ㄹ', m: 'ㅁ', n: 'ㄴ', p: 'ㅍ', q: 'ㅋ', r: 'ㄹ', s: 'ㅅ', t: 'ㅌ', v: 'ㅂ', z: 'ㅈ' };
const syl = (l, v, t = ' ') => String.fromCharCode(0xac00 + (LEAD.indexOf(l) * 21 + VOWEL.indexOf(v)) * 28 + TAIL.indexOf(t));

/** 라틴어 낱말 하나 → 한글. 원예에서 흔히 적는 방식(c는 e·i 앞에서 ㅅ, j는 ㅈ, 모음 사이 l은 ㄹㄹ) */
export function latinToKo(word) {
  let w = word.toLowerCase().normalize('NFD').replace(/[^a-z]/g, '');
  w = w.replace(/sch(?=[aeiou])/g, 'S').replace(/sch/g, 'S').replace(/ii$/, 'i').replace(/ae|oe/g, 'e')
    .replace(/ph/g, 'f').replace(/th/g, 't').replace(/rh/g, 'r').replace(/ch/g, 'k').replace(/gh/g, 'g').replace(/ck/g, 'k')
    .replace(/cc(?=[eiy])/g, 'ks').replace(/sc(?=[eiy])/g, 's').replace(/c(?=[eiy])/g, 's').replace(/x/g, 'ks')
    .replace(/qu(?=[aeiou])/g, 'ku').replace(/([bcdfgkprstvz])\1/g, '$1');
  const out = []; // [첫소리, 가운뎃소리, 끝소리]
  const tail = (t) => { const last = out.at(-1); if (last && last[2] === ' ') { last[2] = t; return true; } return false; };
  const isV = (ch) => ch !== undefined && ch in V;
  for (let i = 0; i < w.length; i += 1) {
    const ch = w[i];
    const next = w[i + 1];
    if (ch === 'S') {
      if (next in Y_GLIDE) { out.push(['ㅅ', Y_GLIDE[next], ' ']); i += 1; } else out.push(['ㅅ', 'ㅠ', ' ']);
    } else if ((ch === 'y' && next in Y_GLIDE && !isV(w[i - 1])) || (ch === 'w' && next in W_GLIDE)) {
      out.push(['ㅇ', (ch === 'y' ? Y_GLIDE : W_GLIDE)[next], ' ']); i += 1;
    } else if (isV(ch)) {
      out.push(['ㅇ', V[ch], ' ']);
    } else if (ch === 'w') {
      out.push(['ㅇ', 'ㅜ', ' ']);
    } else if (isV(next)) {
      if (ch === 'l' && i > 0) { if (w[i - 1] !== 'l') { const p = out.at(-1); if (p[2] === ' ') p[2] = 'ㄹ'; } }
      out.push([C[ch], V[next], ' ']); i += 1;
    } else if (ch === 'l') {
      if (!tail('ㄹ') && next !== 'l') out.push(['ㄹ', 'ㅡ', ' ']);
    } else if (ch === 'm' || ch === 'n') {
      if (!tail(ch === 'm' ? 'ㅁ' : 'ㄴㅇ'[+(ch === 'n' && /[gk]|c/.test(next || ''))]) && next !== ch) out.push([C[ch], 'ㅡ', ' ']);
    } else if (/[pkc]/.test(ch) && /[tkcs]/.test(next || '') && tail(ch === 'p' ? 'ㅂ' : 'ㄱ')) {
      // 받침으로 적음: 옥토, 셉템, 렉스
    } else out.push([C[ch], 'ㅡ', ' ']);
  }
  return out.map((s) => syl(...s)).join('');
}

// 속 이름이 실제로는 한 종(또는 일부)의 이름이라 다른 종에 붙이면 틀리는 것 → 속 이름도 소리 나는 대로
const ONE_SPECIES = new Set(['Epipremnum', 'Scindapsus', 'Zamioculcas', 'Chamaedorea', 'Chrysalidocarpus', 'Dypsis', 'Hesperocyparis', 'Cupressus', 'Rosmarinus', 'Kroenleinia', 'Echinocactus',
  'Streptocarpus', 'Saintpaulia', 'Heptapleurum', 'Curio', 'Ocimum', 'Gardenia', 'Dionaea', 'Mimosa', 'Punica', 'Persea', 'Mangifera', 'Carica', 'Ananas', 'Citrus', 'Musa', 'Chamaecyparis', 'Juniperus',
  'Lagerstroemia', 'Daphne', 'Zelkova', 'Ligustrum', 'Phoenix', 'Livistona', 'Portulacaria', 'Portulaca', 'Lampranthus', 'Schlumbergera', 'Hatiora', 'Epiphyllum', 'Gymnocalycium',
  'Cereus', 'Colocasia', 'Davallia', 'Phlebodium', 'Blechnum', 'Dicksonia', 'Nephrolepis', 'Vandachostylis', 'Impatiens', 'Plectranthus', 'Justicia', 'Parthenocissus', 'Hydrocotyle', 'Pistia', 'Jacobaea', 'Pericallis',
  'Calendula', 'Zinnia', 'Antirrhinum', 'Catharanthus', 'Gypsophila', 'Eustoma', 'Stevia', 'Capsicum', 'Lactuca', 'Zingiber', 'Equisetum', 'Liriope']);
// 소리 나는 대로 옮긴 것과 다르게 굳은 속 이름
const GENUS_SOUND = { Euphorbia: '유포르비아', Epipremnum: '에피프렘넘', Hibiscus: '히비스커스', Citrus: '시트러스', Phoenix: '피닉스', Chamaedorea: '카마에도레아' };
const BEFORE = /(나무|야자|고사리|선인장|장미)$/; // '리라타 고무나무'처럼 종 이름을 앞에
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

/** 학명 → '종 이름까지 든 한글 이름'. 종 이름이 없는 학명(속만, sp.)이면 null. genusKo: 속 → 한국 이름 표 */
export function soundKo(sci, genusKo = {}) {
  if (typeof sci !== 'string') return null;
  const [g, e] = sci.replace(/×/g, ' ').trim().split(/\s+/).filter((t) => t.toLowerCase() !== 'x');
  if (!g || !e || !/^[\p{Script=Latin}-]{3,}$/u.test(e) || !/^[\p{Script=Latin}]{2,}$/u.test(g) || /^(spp?|cv|aff|cf|var)$/i.test(e)) return null;
  const genus = cap(g.toLowerCase());
  const known = Object.hasOwn(genusKo, genus) && !ONE_SPECIES.has(genus) && !genusKo[genus].includes('·') ? genusKo[genus] : null;
  const species = latinToKo(e);
  return known && BEFORE.test(known) ? `${species} ${known}` : `${known || GENUS_SOUND[genus] || latinToKo(genus)} ${species}`;
}
