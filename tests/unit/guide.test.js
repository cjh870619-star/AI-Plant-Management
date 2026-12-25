// 물 주기 근거 표시, 증상별 안내, 이름으로 등록, 홈 화면 추가 안내의 규칙
import { describe, it, expect } from 'vitest';
import catalog from '../../src/data/plants.json';
import ko from '../../src/data/ko-names.json';
import { SEASONS } from '../../src/lib/water.js';
import { SYMPTOMS, CAUSES, SYMPTOM_SOURCES, cluesFor, diagnose } from '../../src/lib/symptoms.js';
import { searchKo } from '../../src/lib/konames.js';
import { catalogFor, norm } from '../../src/lib/match.js';
import { installKind } from '../../src/lib/install.js';

const byId = new Map(catalog.plants.map((p) => [p.id, p]));
const entry = byId.get('monstera-deliciosa');
const plant = { id: 'p1', createdAt: '2026-01-01T00:00:00.000Z', water: { override: null, snoozeUntil: null } };
const R = (type, date) => ({ id: type + date, plantId: 'p1', type, date });

describe('물 주기 근거', () => {
  it('모든 식물에 물 주기 출처가 있고, 겉흙·대부분 마른 뒤 주는 식물의 확인 간격은 5일보다 짧지 않음', () => {
    for (const p of catalog.plants) {
      expect(p.sources.some((s) => s.fields.includes('water')), p.id).toBe(true);
      for (const s of SEASONS) if (/dry/.test(p.water[s].code)) expect(p.water[s].intervalDays[0], `${p.id} ${s}`).toBeGreaterThanOrEqual(5);
    }
  });
  it('겨울에는 다른 계절보다 자주 주지 않음', () => {
    for (const p of catalog.plants) if (p.id !== 'cyclamen-persicum') expect(p.water.winter.intervalDays[0], p.id).toBeGreaterThanOrEqual(p.water.spring.intervalDays[0]);
  });
});

describe('증상별 안내', () => {
  it('증상마다 원인이 있고 원인 설명이 모두 채워져 있음', () => {
    for (const s of SYMPTOMS) { expect(s.causes.length).toBeGreaterThan(0); for (const c of s.causes) expect(CAUSES[c], c).toMatchObject({ t: expect.any(String), check: expect.any(String), act: expect.any(String) }); }
    for (const s of SYMPTOM_SOURCES) expect(s.url).toMatch(/^https:\/\//);
  });
  it('물이 늦었으면 마른 쪽을, 젖어 있던 기록이 많으면 과습을 먼저', () => {
    const late = diagnose('yellow', { plant, records: [R('water', '2026-12-01')], entry, today: '2026-12-25' });
    expect(late.items[0]).toMatchObject({ id: 'underwater', clue: { strong: true, text: '마지막으로 물 준 지 24일 됐어요.' } });
    const wet = diagnose('wilt', { plant, records: [R('water', '2026-12-10'), R('check_wet', '2026-12-20'), R('check_wet', '2026-12-22')], entry, today: '2026-12-23' });
    expect(wet.items[0]).toMatchObject({ id: 'overwater', clue: { text: '최근 30일 동안 확인할 때 흙이 젖어 있던 날이 2번이에요.' } });
  });
  it('도감 간격보다 자주 준 기록은 과습 단서. 직접 정한 주기나 도감 밖 식물이면 견주지 않음', () => {
    const records = ['2026-12-10', '2026-12-13', '2026-12-16', '2026-12-19'].map((d) => R('water', d));
    expect(cluesFor({ plant, records, entry, today: '2026-12-20' }).overwater.text).toBe('최근 평균 3일마다 물을 줬어요. 도감 기준은 10일이에요.');
    expect(cluesFor({ plant: { ...plant, water: { override: { mode: 'all', days: 5 } } }, records, entry, today: '2026-12-20' }).overwater).toBeUndefined();
    expect(cluesFor({ plant, records, entry: null, today: '2026-12-20' }).overwater).toBeUndefined();
  });
  it('기록이 없으면 원래 차례, 오래된 기록과 미래 기록은 쓰지 않음, 없는 증상은 null', () => {
    const d = diagnose('yellow', { plant, records: [], entry: null, today: '2026-12-25' });
    expect(d.items.map((x) => x.id)).toEqual(SYMPTOMS[0].causes);
    const c = cluesFor({ plant, records: [R('fertilizer', '2026-10-01'), R('repot', '2026-12-30')], entry, today: '2026-12-25' });
    expect(c.salts).toBeUndefined();
    expect(c.moved).toBeUndefined();
    for (const id of ['', undefined, '__proto__', 'x']) expect(diagnose(id, { plant, records: [], entry, today: '2026-12-25' })).toBe(null);
  });
});

describe('이름으로 등록', () => {
  const skip = new Set(catalog.plants.flatMap((p) => [p.scientificName, ...p.synonyms]).map(norm));
  it('도감 밖 식물을 띄어쓰기 상관없이 찾고, 도감에 있는 식물은 뺌', () => {
    expect(searchKo('알로카시아', ko, skip).length).toBeGreaterThan(0);
    expect(searchKo('백 량금', ko, skip)[0].name).toBe('백량금');
    expect(searchKo('몬스테라 델리시오사', ko, skip)).toEqual([]);
    expect(searchKo('올리브', ko, skip)).toEqual([]);
    for (const o of searchKo('a', ko, skip)) expect(skip.has(norm(o.sci))).toBe(false);
  });
  it('빈 검색어나 없는 이름은 빈 목록', () => {
    for (const q of ['', '  ', null, '없는식물이름']) expect(searchKo(q, ko, skip)).toEqual([]);
  });
});

describe('홈 화면 추가 안내', () => {
  const IOS = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1';
  const AND = 'Mozilla/5.0 (Linux; Android 15; SM-S921N) AppleWebKit/537.36 Chrome/140.0 Mobile Safari/537.36';
  it.each([
    [{ ua: IOS }, 'ios'], [{ ua: IOS, standalone: true }, 'installed'], [{ ua: `${IOS} KAKAOTALK 25.1.0` }, 'inapp'],
    [{ ua: `${AND} NAVER(inapp; search; 1200)` }, 'inapp'], [{ ua: AND }, 'android'],
    [{ ua: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Safari/605', touchPoints: 5 }, 'ios'],
    [{ ua: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Safari/605', touchPoints: 0 }, 'other'], [{}, 'other'],
  ])('%o → %s', (env, kind) => expect(installKind(env)).toBe(kind));
});

describe('이름만 등록한 식물이 도감에 들어왔을 때', () => {
  const named = (o) => ({ nameStatus: 'not_in_catalog', catalogId: null, scientificName: null, koName: null, ...o });
  it('학명·옛 학명·변종은 종이 같을 때만, 직접 적은 이름은 도감 이름·별칭과 똑같을 때만', () => {
    const id = (o) => catalogFor(named(o), catalog.plants)?.id ?? null;
    expect(id({ scientificName: 'Olea europaea' })).toBe('olea-europaea');
    expect(id({ scientificName: 'Schefflera arboricola' })).toBe('heptapleurum-arboricola');
    expect(id({ koName: '알로에베라' })).toBe('aloe-vera');
    expect(id({ koName: '우리 집 올리브' })).toBe(null);
    expect(id({ scientificName: 'Alocasia cucullata', koName: '알로카시아' })).toBe(null);
    expect(id({})).toBe(null);
  });
  it('이미 도감과 이어졌거나 이름을 모르는 식물은 제외', () => {
    expect(catalogFor({ nameStatus: 'confirmed', catalogId: 'aloe-vera', scientificName: 'Aloe vera' }, catalog.plants)).toBe(null);
    expect(catalogFor({ nameStatus: 'unknown', catalogId: null, scientificName: null }, catalog.plants)).toBe(null);
    expect(catalogFor(undefined, catalog.plants)).toBe(null);
  });
});
