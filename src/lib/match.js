// E3 학명 정규화·도감 매칭·후보 카드 (11_plan 2-3·2-4·2-5, PM 결정: 속 일치는 해당 도감 항목 모두)
export function norm(name) {
  if (typeof name !== 'string') return '';
  let n = name.trim().toLowerCase();
  n = n.replace(/'[^']*'/g, ''); // 재배품종 '...'
  n = n.replace(/\bcv\..*$/, ''); // cv. 이하
  n = n.replace(/ x /g, ' × ');
  n = n.replace(/×\s*/g, '× ');
  n = n.replace(/\s+/g, ' ').trim();
  return n;
}

export function speciesKey(name) {
  const t = norm(name).split(' ').filter(Boolean);
  const out = [];
  for (const tok of t) {
    if (tok === 'subsp.' || tok === 'var.' || tok === 'f.') break;
    out.push(tok);
  }
  return (out.length > 1 && out[1] === '×' ? out.slice(0, 3) : out.slice(0, 2)).join(' ');
}

const cache = new WeakMap();
function indexOf(catalog) {
  let ix = cache.get(catalog);
  if (ix) return ix;
  ix = catalog.map((p) => ({
    id: p.id,
    sci: norm(p.scientificName),
    syn: new Set(p.synonyms.map(norm)),
    keys: new Set([speciesKey(p.scientificName), ...p.synonyms.map(speciesKey)]),
    genera: new Set([p.genus, ...p.genusSynonyms].map((g) => g.toLowerCase())),
  }));
  cache.set(catalog, ix);
  return ix;
}

/** @returns {{kind:'species'|'synonym'|'speciesKey'|'genus'|'none', ids:string[]}} */
export function matchName(apiName, catalog, { genus } = {}) {
  const n = norm(apiName);
  if (!n || !/^[\p{L}×.\- ]+$/u.test(n)) return { kind: 'none', ids: [] };
  const ix = indexOf(catalog);
  let hit = ix.find((p) => p.sci === n);
  if (hit) return { kind: 'species', ids: [hit.id] };
  hit = ix.find((p) => p.syn.has(n));
  if (hit) return { kind: 'synonym', ids: [hit.id] };
  const sk = speciesKey(n);
  let ids = ix.filter((p) => p.keys.has(sk)).map((p) => p.id);
  if (ids.length) return { kind: 'speciesKey', ids };
  const genera = new Set([n.split(' ')[0]]);
  if (typeof genus === 'string' && genus.trim()) genera.add(genus.trim().toLowerCase());
  ids = ix.filter((p) => [...genera].some((g) => p.genera.has(g))).map((p) => p.id);
  if (ids.length) return { kind: 'genus', ids };
  return { kind: 'none', ids: [] };
}

/** 이름만 등록해 둔 식물(도감 밖)이 그 뒤 도감에 들어왔는지. 학명이 같은 종이거나, 학명 없이 적은 이름이 도감 이름·별칭과 같을 때만 */
export function catalogFor(plant, catalog) {
  if (plant?.nameStatus !== 'not_in_catalog' || plant.catalogId) return null;
  if (plant.scientificName) {
    const m = matchName(plant.scientificName, catalog);
    return m.kind !== 'genus' && m.ids.length === 1 ? catalog.find((e) => e.id === m.ids[0]) : null;
  }
  const flat = (s) => s.toLowerCase().replace(/\s+/g, '');
  const k = typeof plant.koName === 'string' ? flat(plant.koName) : '';
  return (k && catalog.find((e) => [e.nameKo, ...(e.aliasesKo || [])].some((n) => flat(n) === k))) || null;
}

export const LEVEL = { high: 0.5, mid: 0.2, hide: 0.05, max: 5, fallback: 3 };
export const levelOf = (score) => (score >= LEVEL.high ? 'high' : score >= LEVEL.mid ? 'mid' : 'low');

/**
 * 정리된 API 결과([{sci, genus, family, score, commonNames}]) → 후보 카드
 * kind: species(종·동의어·speciesKey) | genus(같은 무리) | none(도감에 없음)
 */
export function buildCandidates(results, catalog, koLookup = () => null) {
  const sorted = [...results].sort((a, b) => b.score - a.score);
  let shown = sorted.filter((r) => r.score >= LEVEL.hide);
  if (!shown.length) shown = sorted.slice(0, LEVEL.fallback);
  const cards = [];
  const byKey = new Map();
  for (const r of shown) {
    const m = matchName(r.sci, catalog, { genus: r.genus });
    const kind = m.kind === 'genus' ? 'genus' : m.kind === 'none' ? 'none' : 'species';
    const genusName = kind === 'genus' ? (r.genus || r.sci.split(' ')[0]) : r.genus;
    const ko = kind === 'species' ? null : koLookup(r.sci);
    // 같은 무리라도 종마다 따로 보여 줌. 묶으면 '○○ 무리'만 남고 어느 종인지 사라짐(2026-12-26 꽃기린·고무나무 무리 신고)
    const key = kind === 'species' ? `s:${m.ids.join(',')}` : `n:${speciesKey(ko?.sci || r.sci)}`;
    const prev = byKey.get(key);
    if (prev) { prev.mergedCount += 1; continue; }
    if (cards.length >= LEVEL.max) continue;
    const card = {
      kind, matchKind: m.kind, catalogIds: m.ids, sci: r.sci, genus: genusName, family: r.family,
      score: r.score, level: levelOf(r.score), commonNames: r.commonNames || [], mergedCount: 1,
      ko, repeatGenus: kind === 'genus' && cards.some((c) => c.kind === 'genus' && c.catalogIds.join() === m.ids.join()), // 같은 무리의 도감 목록은 첫 카드에만
    };
    byKey.set(key, card);
    cards.push(card);
  }
  return cards;
}
