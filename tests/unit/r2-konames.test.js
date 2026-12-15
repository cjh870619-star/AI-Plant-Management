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
    expect(KO.entries.length).toBeGreaterThanOrEqual(200);
    for (const e of KO.entries) {
      expect(typeof e.sci).toBe('string');
      expect(e.display).toBe(e.trade ?? e.standard);
      expect(e.src.length).toBeGreaterThan(0);
    }
  });
  it('학명(동의어 포함) 중복 없음, 도감 30종과 겹치지 않음', () => {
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

