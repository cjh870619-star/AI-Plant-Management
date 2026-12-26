// 도감 밖 후보의 한국 이름(유통명 우선) — 2026-12-15 사용자 요청
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { buildKoIndex, lookupKo } from '../../src/lib/konames.js';
import { buildCandidates, norm, speciesKey } from '../../src/lib/match.js';

const read = (p) => JSON.parse(readFileSync(new URL(`../../${p}`, import.meta.url), 'utf8'));
const KO = read('src/data/ko-names.json');
const CAT = read('src/data/plants.json').plants;
const IX = buildKoIndex(KO);

describe('ko-names.json 데이터', () => {
  it('항목마다 학명과 표시 이름(유통명 ?? 국명)이 있고 display 규칙이 맞음', () => {
    expect(KO.entries.length).toBeGreaterThanOrEqual(470);
    for (const e of KO.entries) {
      expect(typeof e.sci).toBe('string');
      expect(e.display).toBe(e.trade ?? e.standard);
      expect(e.src.length).toBeGreaterThan(0);
    }
  });
  it('학명(동의어 포함) 중복 없음, 도감 식물과 겹치지 않음', () => {
    const seen = new Set();
    const cat = new Set(CAT.flatMap((p) => [p.scientificName, ...p.synonyms]).map(norm));
    for (const e of KO.entries) for (const n of [e.sci, ...e.synonyms]) {
      const k = norm(n);
      expect(seen.has(k), n).toBe(false);
      expect(cat.has(k), n).toBe(false);
      seen.add(k);
    }
  });
});

describe('lookupKo', () => {
  const sample = KO.entries.find((e) => e.trade && e.synonyms.length);
  it('정명·동의어·명명자 붙은 이름 모두 같은 한국 이름', () => {
    expect(lookupKo(sample.sci, IX).name).toBe(sample.trade);
    expect(lookupKo(sample.synonyms[0], IX).name).toBe(sample.trade);
    expect(lookupKo(`${sample.sci} L.`, IX)?.name ?? lookupKo(speciesKey(sample.sci), IX).name).toBe(sample.trade);
  });
  it('유통명이 있으면 국명보다 우선', () => {
    const both = KO.entries.find((e) => e.trade && e.standard && e.trade !== e.standard);
    if (both) expect(lookupKo(both.sci, IX).name).toBe(both.trade);
  });
  it('없는 학명·잘못된 입력은 null', () => {
    expect(lookupKo('Nonexistus fakeus', IX)).toBeNull();
    expect(lookupKo(null, IX)).toBeNull();
    expect(lookupKo('__proto__', IX)).toBeNull();
  });
  it('형식이 깨진 항목은 건너뜀', () => {
    const ix = buildKoIndex({ entries: [{ sci: 'A b', trade: null, standard: null }, { sci: 5 }, null, { sci: 'C d', trade: '시험', synonyms: [1, 'E f'] }] });
    expect(lookupKo('A b', ix)).toBeNull();
    expect(lookupKo('E f', ix).name).toBe('시험');
  });
});

describe('후보 카드에 한국 이름', () => {
  const look = (s) => lookupKo(s, IX);
  const r = (sci, score = 0.6) => ({ sci, genus: sci.split(' ')[0], family: '', score, commonNames: ['Some English'] });
  it('도감 밖 종은 ko 이름이 붙고, 도감 종은 도감 이름을 씀(ko 없음)', () => {
    const outside = KO.entries.find((e) => !CAT.some((p) => [p.genus, ...p.genusSynonyms].includes(e.sci.split(' ')[0])));
    const cards = buildCandidates([r('Monstera deliciosa', 0.7), r(outside.sci, 0.3)], CAT, look);
    expect(cards[0].kind).toBe('species');
    expect(cards[0].ko).toBeNull();
    expect(cards[1].kind).toBe('none');
    expect(cards[1].ko.name).toBe(outside.display);
  });
  it('표에 없는 학명은 ko=null(화면에 학명 + 한국 이름 없음)', () => {
    const cards = buildCandidates([r('Nonexistus fakeus')], CAT, look);
    expect(cards[0].ko).toBeNull();
  });
});


describe('한국에서 흔히 부르는 이름이 나오는지(2026-12-26 꽃기린이 "유포르비아 무리"로 나온 신고)', () => {
  const look = (s) => lookupKo(s, IX);
  const r = (sci, score = 0.5) => ({ sci, genus: sci.replace('× ', '').split(' ')[0], family: '', score, commonNames: [] });
  const nameOf = (c) => (c.kind === 'species' ? CAT.find((p) => p.id === c.catalogIds[0]).nameKo : c.ko?.name ?? null);
  it.each([
    ['Euphorbia milii', '꽃기린'], ['Euphorbia milii var. splendens', '꽃기린'], ['Euphorbia × lomi', '꽃기린'], ['Peperomia puteolata', '줄리아페페'],
    ['Peperomia tetragona', '줄리아페페'], ['Pilea peperomioides', '필레아 페페'], ['Heptapleurum arboricola', '홍콩야자'], ['Schefflera arboricola', '홍콩야자'],
    ['Euphorbia trigona', '채운각'], ['Euphorbia tirucalli', '청산호'], ['Ficus binnendijkii', '알리고무나무'], ['Calathea zebrina', '칼라데아 제브리나'], ['Begonia maculata', '마큘라타 베고니아'],
    ['Aglaonema commutatum', '아글라오네마'], ['Ficus benjamina', '벤자민고무나무'],
  ])('%s → %s', (sci, ko) => {
    expect(nameOf(buildCandidates([r(sci)], CAT, look)[0])).toBe(ko);
  });
  it('같은 무리라도 종마다 따로 나오고("고무나무 무리" 신고), 도감 목록은 첫 카드에만', () => {
    const cards = buildCandidates([r('Ficus altissima', 0.4), r('Ficus benghalensis', 0.3), r('Ficus religiosa', 0.2), r('Ficus obliqua', 0.1), r('Ficus rubiginosa', 0.08)], CAT, look);
    expect(cards.map((c) => [nameOf(c), c.mergedCount, c.repeatGenus])).toEqual([['알테시마고무나무', 1, false], ['벵갈고무나무', 1, true], ['인도보리수', 1, true], [null, 1, true], [null, 1, true]]);
  });
  it('같은 종의 두 학명은 이름표 카드 한 장으로 묶음', () => {
    const cards = buildCandidates([r('Goeppertia insignis', 0.4), r('Calathea lancifolia', 0.3)], CAT, look);
    expect(cards.map((c) => [nameOf(c), c.mergedCount])).toEqual([['칼라데아 인시그니스', 2]]);
  });
});
