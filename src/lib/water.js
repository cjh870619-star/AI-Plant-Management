// E4 물 주기 계산 (11_plan 4-1~4-3)
import { todayKst, kstDateOf, addDays, diffDays } from './dates.js';
export { todayKst, kstDateOf, addDays, diffDays };

export const SEASONS = ['spring', 'summer', 'autumn', 'winter'];
export const SEASON_KO = { spring: '봄', summer: '여름', autumn: '가을', winter: '겨울' };
export const TEMP_INTERVAL = 7; // 도감 없음 임시 주기 [가정]
export const SNOOZE_DAYS = 2; // 아직 젖어 있어요 [가정]

export function seasonOf(ymd) {
  const m = +ymd.slice(5, 7);
  if (m >= 3 && m <= 5) return 'spring';
  if (m >= 6 && m <= 8) return 'summer';
  if (m >= 9 && m <= 11) return 'autumn';
  return 'winter';
}

/** 계절 s의 주기와 출처. */
export function intervalFor(plant, entry, season) {
  const o = plant?.water?.override;
  if (o?.mode === 'all' && Number.isInteger(o.days)) return { days: o.days, source: 'user' };
  if (o?.mode === 'season' && Number.isInteger(o[season])) return { days: o[season], source: 'user' };
  if (entry) return { days: entry.water[season].intervalDays[0], source: 'catalog' };
  return { days: TEMP_INTERVAL, source: 'temp' };
}

export function lastWaterDate(records) {
  let best = null;
  for (const r of records || []) if (r.type === 'water' && (!best || r.date > best)) best = r.date;
  return best;
}

export function computeWater({ plant, records, entry, today }) {
  const L = lastWaterDate(records);
  const registered = plant.createdAt ? kstDateOf(plant.createdAt) : today;
  const season = seasonOf(today); // 화면에 보이는 주기(오늘의 계절)와 같은 값으로 계산
  const { days, source } = intervalFor(plant, entry, season);
  let due = L ? addDays(L, days) : registered;
  const snooze = plant.water?.snoozeUntil;
  if (snooze && snooze > due) due = snooze;
  const d = diffDays(today, due);
  return {
    base: L, interval: days, source, season, due,
    isDue: d >= 0, overdueDays: Math.max(0, d), daysLeft: Math.max(0, -d),
    code: entry ? entry.water[season].code : null,
  };
}

const DRY_CHECK_DAYS = 120; // 이보다 오래된 주기는 근거로 쓰지 않음 [가정]
/**
 * '아직 젖어 있어요'가 되풀이되면 확인 주기를 늘리자고 제안할 날수. 제안이 없으면 null.
 * - 근거: 이번 계절에 물을 준 뒤 다시 줄 때까지(한 번의 주기) 젖어 있다고 누른 기록.
 *   지난 주기에 두 날 이상, 또는 최근 두 주기에 모두 한 번 이상이면 제안.
 * - 마른 날은 실제로 물 준 날과 '마지막으로 젖어 있던 날 + 2일' 가운데 이른 쪽(여행 등으로 늦게 준 날을 주기로 잘못 보지 않게).
 *   두 주기면 짧은 쪽을 씀. 줄이자는 제안은 하지 않음(과습 예방).
 */
export function suggestInterval({ plant, records, entry, today }) {
  const season = seasonOf(today);
  const waters = [...new Set((records || []).filter((r) => r.type === 'water' && r.date <= today).map((r) => r.date))].sort();
  const wets = [...new Set((records || []).filter((r) => r.type === 'check_wet').map((r) => r.date))].sort();
  const cycles = [];
  for (let i = waters.length - 1; i > 0 && cycles.length < 2; i -= 1) {
    const [from, to] = [waters[i - 1], waters[i]];
    if (seasonOf(from) !== season || diffDays(today, from) > DRY_CHECK_DAYS) break;
    const wet = wets.filter((d) => d > from && d <= to);
    cycles.push({ wet: wet.length, days: wet.length ? Math.min(diffDays(to, from), diffDays(wet.at(-1), from) + SNOOZE_DAYS) : 0 });
  }
  const [last, prev] = cycles;
  if (!last?.wet) return null;
  const both = !!prev?.wet;
  if (!both && last.wet < 2) return null;
  const days = Math.min(60, both ? Math.min(last.days, prev.days) : last.days);
  const now = intervalFor(plant, entry, season).days;
  return days > now ? { days, now, season, basis: both ? 'two_cycles' : 'one_cycle' } : null;
}
/** 이번 계절 주기만 바꾼 override. '모든 계절 같은 주기'였다면 다른 계절은 그 값을 그대로 둠 */
export function withSeasonInterval(override, season, days) {
  const base = override?.mode === 'all' ? Object.fromEntries(SEASONS.map((s) => [s, override.days])) : Object.fromEntries(SEASONS.map((s) => [s, override?.[s] ?? null]));
  return { mode: 'season', ...base, [season]: days };
}

const collator = new Intl.Collator('ko');
/** 도감 조회(Map 또는 일반 객체). 자기 속성만 봄 → __proto__·constructor 같은 id는 null(보안 S2) */
export function lookupEntry(catalogById, id) {
  if (id === null || id === undefined) return null;
  if (catalogById instanceof Map) return catalogById.get(id) || null;
  return Object.hasOwn(catalogById, id) ? catalogById[id] : null;
}
export function todayList({ plants, recordsByPlant, catalogById, today }) {
  return plants
    .filter((p) => !p.archived)
    .map((p) => ({ plant: p, water: computeWater({ plant: p, records: (Object.hasOwn(recordsByPlant, p.id) && recordsByPlant[p.id]) || [], entry: lookupEntry(catalogById, p.catalogId), today }) }))
    .filter((x) => x.water.isDue)
    .sort((a, b) => b.water.overdueDays - a.water.overdueDays || collator.compare(a.plant.nickname, b.plant.nickname));
}

const withWater = (plant, patch) => ({ ...plant, water: { override: null, snoozeUntil: null, ...plant.water, ...patch } });

/** 물 준 기록을 더한 뒤의 미룬 날. 젖어 있다고 한 날보다 앞선 날짜의 물 기록이면 미룬 것을 그대로 둠 */
export function snoozeAfterWater(plant, date) {
  const until = plant.water?.snoozeUntil;
  return until && date < addDays(until, -SNOOZE_DAYS) ? until : null;
}
export function applyWatered(plant, today, newId) {
  return { record: { id: newId(), plantId: plant.id, type: 'water', date: today, note: '' }, plant: withWater(plant, { snoozeUntil: snoozeAfterWater(plant, today) }) };
}
export function applyStillWet(plant, today, newId) {
  return { record: { id: newId(), plantId: plant.id, type: 'check_wet', date: today, note: '' }, plant: withWater(plant, { snoozeUntil: addDays(today, SNOOZE_DAYS) }) };
}
/** 되돌리기: 추가했던 기록 id와 이전 식물 상태 */
export function undoAction(action, before) {
  return { deleteRecordId: action.record.id, plant: before };
}
