// 물 주기 맞춤 제안: '아직 젖어 있어요'가 되풀이되면 늘리자고 제안
import { describe, it, expect } from 'vitest';
import { suggestInterval, withSeasonInterval } from '../../src/lib/water.js';

const entry = { water: Object.fromEntries(['spring', 'summer', 'autumn', 'winter'].map((s) => [s, { intervalDays: [7, 10], code: 'surface_dry' }])) };
const plant = { id: 'p1', water: { override: null, snoozeUntil: null } };
const r = (type, date) => ({ id: type + date, plantId: 'p1', type, date });
const W = (d) => r('water', `2026-12-${d}`);
const X = (d) => r('check_wet', `2026-12-${d}`);
const run = (records, over = {}) => suggestInterval({ plant, records, entry, today: '2026-12-25', ...over });

describe('물 주기 맞춤 제안', () => {
  it('최근 두 주기 모두 젖어 있었으면 짧은 쪽 날수로 제안', () => {
    expect(run([W('01'), X('08'), W('10'), X('17'), X('19'), W('21')])).toEqual({ days: 9, now: 7, season: 'winter', basis: 'two_cycles' });
  });
  it('지난 한 주기에 두 날 젖어 있었으면 제안', () => {
    expect(run([W('10'), X('17'), X('19'), W('21')])).toMatchObject({ days: 11, basis: 'one_cycle' });
  });
  it('한 번만 젖어 있었거나, 같은 날 두 번 눌렀으면 제안하지 않음', () => {
    expect(run([W('10'), X('17'), W('19')])).toBeNull();
    expect(run([W('10'), X('17'), { ...X('17'), id: 'dup' }, W('19')])).toBeNull();
  });
  it('가장 최근 주기에 젖어 있지 않았으면 제안하지 않음', () => {
    expect(run([W('01'), X('08'), X('10'), W('12'), W('19')])).toBeNull();
  });
  it('아직 물을 주지 않은 진행 중 주기는 근거로 쓰지 않음', () => {
    expect(run([W('10'), X('17'), X('19'), X('21')])).toBeNull();
  });
  it('늦게 준 날은 주기로 보지 않고 마지막으로 젖어 있던 날 + 2일까지만', () => {
    expect(run([r('water', '2026-12-01'), X('08'), X('10'), W('24')])).toMatchObject({ days: 11 });
  });
  it('지금 주기보다 길지 않으면 제안하지 않음(이미 바꾼 뒤 포함)', () => {
    const p = { ...plant, water: { override: { mode: 'season', winter: 11 }, snoozeUntil: null } };
    expect(run([W('10'), X('17'), X('19'), W('21')], { plant: p })).toBeNull();
  });
  it('지난 계절의 주기는 근거로 쓰지 않음', () => {
    expect(run([r('water', '2026-11-20'), r('check_wet', '2026-11-27'), r('check_wet', '2026-11-29'), W('01')])).toBeNull();
  });
  it('제안을 받아들이면 이번 계절만 바뀜', () => {
    expect(withSeasonInterval(null, 'winter', 11)).toEqual({ mode: 'season', spring: null, summer: null, autumn: null, winter: 11 });
    expect(withSeasonInterval({ mode: 'all', days: 5 }, 'winter', 11)).toEqual({ mode: 'season', spring: 5, summer: 5, autumn: 5, winter: 11 });
  });
});
