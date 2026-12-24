// 비료·분갈이 때 계산(2026-12-24)
import { describe, it, expect } from 'vitest';
import { careOf, careOfPlant, skipCareUntil } from '../../src/lib/care.js';
import data from '../../src/data/plants.json' with { type: 'json' };
import { checkCatalog } from '../../src/lib/catalog-check.js';

const entry = { fertilizer: { months: [4, 5, 6, 7, 8, 9], intervalDays: 30, text: 'x' }, repot: { months: [3, 4, 5], intervalYears: [2, 3], text: 'x' } };
const plant = { id: 'p', acquiredAt: '2026-01-10' };
const r = (type, date) => ({ type, date });
const of = (kind, today, records = [], over = {}) => careOf(kind, { plant, records, entry, today, ...over });

describe('비료 때', () => {
  it('알맞은 달이 아니면 다음 알맞은 달 1일을 알려 줌(해 넘김 포함)', () => {
    expect(of('fertilizer', '2026-12-24')).toMatchObject({ isDue: false, next: '2027-04-01' });
    expect(of('fertilizer', '2026-03-31')).toMatchObject({ isDue: false, next: '2026-04-01' });
    expect(of('fertilizer', '2026-04-01')).toMatchObject({ isDue: true, last: null });
  });
  it('마지막 비료에서 간격이 지나야 때가 됨', () => {
    expect(of('fertilizer', '2026-05-30', [r('fertilizer', '2026-05-01')])).toMatchObject({ isDue: false, next: '2026-05-31' });
    expect(of('fertilizer', '2026-05-31', [r('fertilizer', '2026-05-01'), r('fertilizer', '2026-04-01')]).isDue).toBe(true);
    expect(of('fertilizer', '2026-09-20', [r('fertilizer', '2026-09-10')]).next).toBe('2027-04-01');
  });
  it('들인 지 30일이 안 됐거나 분갈이한 지 42일이 안 됐으면 기다림', () => {
    expect(of('fertilizer', '2026-05-10', [], { plant: { acquiredAt: '2026-05-01' } }).next).toBe('2026-05-31');
    expect(of('fertilizer', '2026-05-10', [r('repot', '2026-05-01')]).next).toBe('2026-06-12');
  });
  it('넘기면 그날까지 나오지 않음', () => {
    const until = skipCareUntil('fertilizer', entry, '2026-05-10');
    expect(until).toBe('2026-06-09');
    expect(of('fertilizer', '2026-06-08', [], { skipUntil: until }).isDue).toBe(false);
    expect(of('fertilizer', '2026-06-09', [], { skipUntil: until }).isDue).toBe(true);
  });
});
describe('분갈이 때', () => {
  it('들인 날이나 마지막 분갈이에서 햇수가 찬 해의 알맞은 달', () => {
    expect(of('repot', '2026-04-10')).toMatchObject({ isDue: false, next: '2028-03-01' });
    expect(of('repot', '2028-03-01').isDue).toBe(true);
    expect(of('repot', '2028-04-10', [r('repot', '2027-04-01')]).next).toBe('2029-03-01');
  });
  it('올해는 괜찮아요 → 철이 언제든 다음 해에 다시', () => {
    for (const d of ['2028-03-01', '2028-05-31']) expect(of('repot', d, [], { skipUntil: skipCareUntil('repot', entry, d) }).next).toMatch(/^2029-0[34]/);
  });
});
describe('비료와 분갈이가 겹칠 때', () => {
  it('분갈이에 답할 때까지 비료는 보류, 올해는 괜찮다고 하면 비료가 나옴', () => {
    const ctx = { plant, records: [], entry, today: '2028-04-10' };
    expect(careOfPlant(ctx)).toMatchObject({ repot: { isDue: true }, fertilizer: { isDue: false, held: true } });
    expect(careOfPlant({ ...ctx, skip: { repot: '2029-02-04' } })).toMatchObject({ repot: { isDue: false }, fertilizer: { isDue: true } });
  });
});
describe('근거가 없으면 알리지 않음', () => {
  it('도감 없음, 달·간격 없음', () => {
    for (const e of [null, { fertilizer: { text: 'x' } }]) for (const k of ['fertilizer', 'repot']) expect(careOf(k, { plant, records: undefined, entry: e, today: '2026-05-01' })).toBeNull();
  });
  it('도감 검사: 달과 간격이 따로 있거나 출처가 없으면 오류', () => {
    const bad = (fn) => { const d = structuredClone(data); fn(d.plants[0]); return checkCatalog(d).ok; };
    expect(bad(() => {})).toBe(true);
    expect(bad((p) => { delete p.fertilizer.intervalDays; })).toBe(false);
    expect(bad((p) => { delete p.repot.months; })).toBe(false);
    expect(bad((p) => { p.repot.intervalYears = [3, 2]; })).toBe(false);
    expect(bad((p) => { for (const s of p.sources) s.fields = s.fields.filter((f) => f !== 'repot'); })).toBe(false);
  });
});
