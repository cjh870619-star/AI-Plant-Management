// 도감 밖 식물의 한국 이름표(학명 → 유통명 우선, 없으면 국명). 데이터: src/data/ko-names.json(출처는 항목 src, 작성 기록 16_ko_names.md)
import { norm, speciesKey } from './match.js';

const str = (v) => (typeof v === 'string' && v.trim() ? v.trim() : null);

/** ko-names.json → 조회용 Map(정규화 학명·종 단위 키 → {name, trade, standard, sci}) */
export function buildKoIndex(data) {
  const exact = new Map();
  const bySpecies = new Map();
  for (const e of Array.isArray(data?.entries) ? data.entries : []) {
    const sci = str(e?.sci);
    const name = str(e?.trade) || str(e?.standard);
    if (!sci || !name) continue;
    const rec = Object.freeze({ name, trade: str(e.trade), standard: str(e.standard), sci });
    const names = [sci, ...(Array.isArray(e.synonyms) ? e.synonyms.filter((s) => typeof s === 'string') : [])];
    for (const n of names) {
      const k = norm(n);
      if (k && !exact.has(k)) exact.set(k, rec);
      const sk = speciesKey(n);
      if (sk && sk.includes(' ') && !bySpecies.has(sk)) bySpecies.set(sk, rec);
    }
  }
  return { exact, bySpecies };
}

/** 학명으로 한국 이름 찾기. 정확 일치 → 종 단위 일치. 없으면 null */
export function lookupKo(sci, ix) {
  if (!ix || typeof sci !== 'string') return null;
  return ix.exact.get(norm(sci)) || ix.bySpecies.get(speciesKey(sci)) || null;
}
