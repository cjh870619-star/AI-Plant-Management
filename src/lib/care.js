// 비료·분갈이 때 계산. 도감에 달과 간격이 있는 식물만 대상(근거가 없으면 알리지 않음)
import { addDays } from './dates.js';

export const CARE_KINDS = ['fertilizer', 'repot'];
const FIRST_WAIT_DAYS = 30; // 들인 뒤 첫 비료까지 기다리는 날(새 흙에는 양분이 남아 있음) [가정]
const AFTER_REPOT_DAYS = 42; // 분갈이한 뒤 비료를 쉬는 날(RHS 호야 안내 5~6주를 모든 식물에 적용) [가정]
const REPOT_EARLY_DAYS = 90; // 분갈이는 철을 놓치면 한 해가 밀리므로 햇수를 석 달까지 앞당겨 봄 [가정]
const SKIP_REPOT_DAYS = 300; // '올해는 괜찮아요' → 다음 해 분갈이 철에 다시 [가정]

const lastOf = (records, type) => (records || []).reduce((best, r) => (r.type === type && (!best || r.date > best) ? r.date : best), null);
const later = (a, b) => (b && b > a ? b : a);
/** ymd부터 처음으로 알맞은 달에 드는 날 */
function intoMonths(ymd, months) {
  let [y, m] = [+ymd.slice(0, 4), +ymd.slice(5, 7)];
  if (months.includes(m)) return ymd;
  do { m += 1; if (m > 12) { m = 1; y += 1; } } while (!months.includes(m));
  return `${y}-${String(m).padStart(2, '0')}-01`;
}

/** 종류별 다음 때. { kind, last, next, isDue } 또는 알릴 근거가 없으면 null. skipUntil은 '넘기기'로 미룬 날 */
export function careOf(kind, { plant, records, entry, today, skipUntil = null }) {
  const c = entry?.[kind];
  const last = lastOf(records, kind);
  let due;
  if (kind === 'fertilizer') {
    if (!c?.months || !c.intervalDays) return null;
    due = last ? addDays(last, c.intervalDays) : addDays(plant.acquiredAt, Math.min(c.intervalDays, FIRST_WAIT_DAYS));
    const repotted = lastOf(records, 'repot');
    if (repotted) due = later(due, addDays(repotted, AFTER_REPOT_DAYS));
  } else {
    if (!c?.months || !c.intervalYears) return null;
    due = addDays(last || plant.acquiredAt, c.intervalYears[0] * 365 - REPOT_EARLY_DAYS);
  }
  const next = intoMonths(later(later(due, skipUntil), today), c.months);
  return { kind, last, next, isDue: next === today };
}
/** 한 식물의 비료·분갈이. 분갈이 때면 비료는 답할 때까지 보류(분갈이 직후에는 비료를 쉬어야 하므로 순서를 정해 줌) */
export function careOfPlant({ skip, ...ctx }) {
  const repot = careOf('repot', { ...ctx, skipUntil: skip?.repot });
  const f = careOf('fertilizer', { ...ctx, skipUntil: skip?.fertilizer });
  return { repot, fertilizer: f?.isDue && repot?.isDue ? { ...f, isDue: false, held: true } : f };
}
/** '넘기기'를 눌렀을 때 다시 알릴 날 */
export const skipCareUntil = (kind, entry, today) => addDays(today, kind === 'repot' ? SKIP_REPOT_DAYS : Math.min(entry.fertilizer.intervalDays, FIRST_WAIT_DAYS));
