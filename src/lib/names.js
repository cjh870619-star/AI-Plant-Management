// 더 정확한 이름 고르기. 사진 검색은 종까지만 알려 주므로, 가게에서 부르는 품종 이름은 잎을 보고 직접 고른다(2026-12-26 대표 요청)
import { norm, speciesKey, matchName } from './match.js';
import { nicknames } from './bulk.js';

const flat = (s) => s.toLowerCase().replace(/\s+/g, '');
const genusOf = (sci) => norm(sci).split(' ')[0];

/**
 * 고를 수 있는 이름. 같은 종의 품종 → 같은 속의 도감 식물·품종 → 도감 밖 종 순서
 * @returns {{name, hint, sci, catalogId, variety, same}[]} variety: 품종 이름이면 true, same: 판별된 종과 같은 종
 */
export function nameOptions(sci, { catalog, varieties, koNames }, genus = null) {
  if (typeof sci !== 'string' || !sci.trim()) return [];
  const g = new Set([genusOf(sci), genus ? genusOf(genus) : null].filter(Boolean));
  for (const e of catalog) {
    const own = [e.genus, ...e.genusSynonyms].map((x) => x.toLowerCase());
    if (own.some((x) => g.has(x))) own.forEach((x) => g.add(x));
  }
  const catalogIdOf = (name) => { const m = matchName(name, catalog); return ['species', 'synonym', 'speciesKey'].includes(m.kind) ? m.ids[0] : null; };
  const kindOf = (name) => catalogIdOf(name) || speciesKey(name);
  const own = speciesKey(sci).includes(' ') ? kindOf(sci) : null;
  const out = [];
  const add = (o) => { if (!out.some((x) => flat(x.name) === flat(o.name))) out.push({ ...o, same: own !== null && (o.catalogId || speciesKey(o.sci)) === own }); };
  for (const v of varieties) if (g.has(genusOf(v.sci))) add({ name: v.name, hint: v.hint, sci: v.sci, catalogId: catalogIdOf(v.sci), variety: true });
  for (const e of catalog) if ([e.genus, ...e.genusSynonyms].some((x) => g.has(x.toLowerCase()))) add({ name: e.nameKo, hint: e.features?.[0] || '', sci: e.scientificName, catalogId: e.id, variety: false });
  for (const k of koNames) if (g.has(genusOf(k.sci)) && !catalogIdOf(k.sci)) add({ name: k.trade || k.standard, hint: '', sci: k.sci, catalogId: null, variety: false });
  const rank = (o) => (o.same ? 0 : 4) + (o.variety && !o.same ? 1 : 0) + (o.catalogId || o.variety ? 0 : 2);
  return out.map((o, i) => [o, i]).sort(([a, i], [b, j]) => rank(a) - rank(b) || i - j).map(([o]) => o);
}

/** 도감 검색: 품종 이름·다른 이름으로 찾기 */
export function searchVarieties(q, varieties) {
  const k = typeof q === 'string' ? flat(q) : '';
  return k ? varieties.filter((v) => [v.name, ...v.aliases].some((n) => flat(n).includes(k))) : [];
}

/** 애칭이 등록할 때 자동으로 붙은 것인지(식물 이름 그대로이거나 뒤에 번호만 붙음) */
export const isAutoNick = (nickname, names) => names.some((n) => n && (nickname === n || nickname.replace(/ \d{1,4}$/, '') === n.slice(0, 26)));

/**
 * 0.4.1까지 '고무나무 무리 1'처럼 자동으로 붙은 애칭·이름을 종 이름으로 바꾼다. 직접 지은 애칭은 그대로 둔다.
 * @param labels 자동 이름에 쓰이던 앞부분(속 이름) 모음 / kindName(p) 종 이름 또는 null
 * @returns 바뀐 식물만
 */
export function fixGroupNames(plants, labels, kindName) {
  const jobs = [];
  const fixed = new Map();
  for (const p of plants) {
    const m = /^(.+) 무리(?: (\d{1,4}))?$/.exec(p.nickname || '');
    const auto = m && (labels.has(m[1]) || p.koName === `${m[1]} 무리`);
    const oldKo = / 무리$/.test(p.koName || '') && (labels.has(p.koName.slice(0, -3)) || auto);
    if (!auto && !oldKo) continue;
    const name = kindName(p);
    const q = { ...p };
    if (oldKo) q.koName = p.catalogId ? null : name || p.koName.slice(0, -3);
    if (auto) jobs.push({ q, base: name || m[1], n: +(m[2] || 0) });
    fixed.set(p.id, q);
  }
  const byBase = new Map();
  for (const j of jobs.sort((a, b) => a.n - b.n)) byBase.set(j.base, [...(byBase.get(j.base) || []), j.q]);
  const taken = plants.filter((p) => !jobs.some((j) => j.q.id === p.id)).map((p) => p.nickname);
  for (const [base, list] of byBase) nicknames(base, list.length, taken).forEach((n, i) => { list[i].nickname = n; });
  return [...fixed.values()];
}
