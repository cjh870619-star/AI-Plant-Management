// 더 정확한 이름(품종·유통명) 고르기, 예전 '○○ 무리' 이름 바꾸기 — 2026-12-26 대표 요청
import { describe, it, expect } from 'vitest';
import catalogData from '../../src/data/plants.json';
import koNames from '../../src/data/ko-names.json';
import varieties from '../../src/data/varieties.json';
import { matchName } from '../../src/lib/match.js';
import { nameOptions, searchVarieties, isAutoNick, fixGroupNames } from '../../src/lib/names.js';

const SRC = { catalog: catalogData.plants, varieties: varieties.entries, koNames: koNames.entries };
const names = (sci, genus) => nameOptions(sci, SRC, genus).map((o) => o.name);

describe('varieties.json', () => {
  it('이름이 겹치지 않고, 잎 설명·출처가 있고, 종이 도감이나 이름표에 있음', () => {
    const seen = new Set();
    const known = new Set(koNames.entries.map((e) => e.sci));
    for (const v of varieties.entries) {
      expect(seen.has(v.name), v.name).toBe(false);
      seen.add(v.name);
      expect(v.name.length).toBeLessThanOrEqual(26);
      expect(v.hint).toBeTruthy();
      expect(v.src.length).toBeGreaterThan(0);
      for (const u of v.src) expect(u).toMatch(/^https?:\/\//);
      const kind = matchName(v.sci, catalogData.plants).kind;
      expect(kind === 'species' || known.has(v.sci) || v.sci === 'Peperomia polybotrya', v.sci).toBe(true);
    }
  });
});

describe('nameOptions', () => {
  it('벤자민고무나무: 같은 종의 이름이 먼저(화이트 벤자민고무나무, 무늬 바로크 벤자민)', () => {
    const all = nameOptions('Ficus benjamina', SRC);
    const same = all.filter((o) => o.same).map((o) => o.name);
    expect(same).toEqual(['화이트 벤자민고무나무', '무늬 바로크 벤자민', '바로크 벤자민', '킹벤자민', '벤자민고무나무']);
    expect(all.slice(0, same.length).every((o) => o.same)).toBe(true);
    expect(all.find((o) => o.name === '화이트 벤자민고무나무')).toMatchObject({ catalogId: 'ficus-benjamina', variety: true });
    expect(all.map((o) => o.name)).toEqual(expect.arrayContaining(['멜라니 고무나무', '떡갈잎고무나무', '벵갈고무나무']));
  });
  it('종이 다르게 나왔거나 속만 나와도 줄리아페페를 고를 수 있음', () => {
    for (const sci of ['Peperomia puteolata', 'Peperomia rotundifolia', 'Peperomia']) expect(names(sci)).toContain('줄리아페페');
    expect(nameOptions('Peperomia', SRC).some((o) => o.same)).toBe(false);
    expect(names('Sansevieria trifasciata')[0]).toMatch(/산세베리아/);
  });
  it('이름이 겹치지 않고, 모르는 속·빈 값이면 빈 목록', () => {
    const n = names('Ficus elastica');
    expect(new Set(n).size).toBe(n.length);
    expect(names('Nonexistus fakeus')).toEqual([]);
    expect(nameOptions(null, SRC)).toEqual([]);
  });
  it('검색: 다른 이름으로도 찾음', () => {
    expect(searchVarieties('화이트 벤자민', varieties.entries).map((v) => v.name)).toEqual(['화이트 벤자민고무나무']);
    expect(searchVarieties('멜라니', varieties.entries)).toHaveLength(1);
    expect(searchVarieties(' ', varieties.entries)).toEqual([]);
  });
});

describe('fixGroupNames', () => {
  const labels = new Set(['고무나무', '페페로미아']);
  const ko = { 'Ficus altissima': '알테시마고무나무', 'Peperomia puteolata': '줄리아페페' };
  const kind = (p) => ko[p.scientificName] || null;
  const p = (id, nickname, koName, scientificName, over = {}) => ({ id, nickname, koName, scientificName, catalogId: null, ...over });
  it('자동으로 붙은 애칭만 종 이름으로 바꾸고 번호는 다시 매김, 직접 지은 애칭은 그대로', () => {
    const out = fixGroupNames([
      p('a', '고무나무 무리 2', '고무나무 무리', 'Ficus altissima'),
      p('b', '고무나무 무리 1', '고무나무 무리', 'Ficus altissima'),
      p('c', '페페로미아 무리', '페페로미아 무리', 'Peperomia puteolata'),
      p('d', '거실 나무', '고무나무 무리', 'Ficus altissima'),
      p('e', '우리 무리', '소철', 'Cycas revoluta'),
      p('f', '고무나무 무리 3', '고무나무 무리', 'Ficus'),
      p('g', '줄리아페페', null, 'Peperomia tetragona', { catalogId: 'peperomia-tetragona' }),
    ], labels, kind);
    const by = Object.fromEntries(out.map((x) => [x.id, [x.nickname, x.koName]]));
    expect(by).toEqual({ a: ['알테시마고무나무 2', '알테시마고무나무'], b: ['알테시마고무나무 1', '알테시마고무나무'], c: ['줄리아페페 2', '줄리아페페'], d: ['거실 나무', '알테시마고무나무'], f: ['고무나무', '고무나무'] });
  });
  it('한 번 바꾸면 다시 바꿀 것이 없음', () => {
    const once = fixGroupNames([p('a', '고무나무 무리', '고무나무 무리', 'Ficus altissima')], labels, kind);
    expect(fixGroupNames(once, labels, kind)).toEqual([]);
  });
  it('isAutoNick: 이름 그대로이거나 번호만 붙은 것', () => {
    expect(isAutoNick('꽃기린 2', [null, '꽃기린'])).toBe(true);
    expect(isAutoNick('꽃기린', ['꽃기린'])).toBe(true);
    expect(isAutoNick('꽃기린 아기', ['꽃기린'])).toBe(false);
  });
});
