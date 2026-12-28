// 여러 식물 한꺼번에 등록: 사진마다 이름을 찾고, 같은 종류끼리 묶는다(화면은 app.js의 V.bulk)
import { speciesKey } from './match.js';

export const BULK_MAX = 500; // 사진 1장 = 이름 찾기 1회. Pl@ntNet 무료 한도(하루 500회, 이용자 모두가 나눠 씀)까지 — 2026-12-26 대표 요청
export const BULK_PARALLEL = 3; // Pl@ntNet 동시 요청 한도(20)보다 훨씬 적게
export const BULK_FAILS = 4; // 잇달아 이만큼 실패하면 멈춤
export const CHECK = 'check'; // '확인이 필요한 사진' 묶음
export const WAIT = 'wait'; // 아직 이름을 찾지 않은 사진 묶음(한도·연결 문제로 멈췄을 때)

/** 이 종류의 실패는 다음 사진도 똑같이 실패하므로 바로 멈춤 */
const STOPS = new Set(['limit', 'offline', 'unavailable', 'notConfigured']);

/**
 * 후보 카드 → 묶는 기준과 등록 값
 * names.entry(id): 도감 이름, names.guess(card): 이름표에 없는 종의 한글 이름('네펜데스 알라타') 또는 null
 */
export function targetOf(card, names) {
  if (card.kind === 'species') return entryTarget(card.catalogIds[0], names.entry(card.catalogIds[0]));
  const spec = (koName) => ({ nameStatus: 'not_in_catalog', scientificName: card.sci, koName, commonNameRef: card.commonNames[0] || null });
  if (card.ko) return { key: `n:${speciesKey(card.ko.sci || card.sci)}`, name: card.ko.name, spec: spec(card.ko.name) };
  const g = names.guess(card);
  return { key: `n:${speciesKey(card.sci)}`, name: g || card.sci, spec: spec(g) };
}
export const entryTarget = (id, name) => ({ key: `c:${id}`, name, spec: { catalogId: id, nameStatus: 'confirmed' } });

/** 사진 한 장이 들어갈 묶음. 직접 정한 이름 → 첫 후보. 가능성이 낮거나 찾지 못했으면 null(확인 필요) */
export function itemTarget(it, names) {
  if (it.assign !== undefined) return it.assign;
  const c = it.cards?.[0];
  return c && c.level !== 'low' ? targetOf(c, names) : null;
}

/** 아직 찾지 않았고 이름을 직접 정하지도 않은 사진 */
export const isPending = (it) => !it.assign && ['wait', 'busy', 'fail'].includes(it.state);
const tailRank = (g) => [CHECK, WAIT].indexOf(g.key) + 1;

/** 사진들 → 묶음(많은 순서, 확인 필요·찾지 않은 사진은 마지막). 뺀 사진·읽지 못한 사진은 넣지 않음 */
export function groupItems(items, names) {
  const by = new Map();
  for (const it of items) {
    if (it.off || it.state === 'bad') continue;
    const target = itemTarget(it, names);
    const key = target?.key || (isPending(it) ? WAIT : CHECK);
    if (!by.has(key)) by.set(key, { key, name: target?.name || null, items: [] });
    by.get(key).items.push({ it, target });
  }
  const score = (x) => (x.it.assign ? 1 : x.it.cards?.[0]?.score || 0);
  const out = [...by.values()];
  for (const g of out) g.items.sort((a, b) => score(b) - score(a) || a.it.i - b.it.i);
  return out.sort((a, b) => tailRank(a) - tailRank(b) || b.items.length - a.items.length || a.items[0].it.i - b.items[0].it.i);
}

/** 애칭 n개. 하나뿐이고 겹치지 않으면 이름 그대로, 아니면 있던 번호 다음부터('꽃기린 1', '꽃기린 2'…) */
export function nicknames(base, n, existing, { always = false } = {}) {
  const b = base.slice(0, 26);
  if (n === 1 && !always && !existing.includes(b)) return [b];
  let max = existing.includes(b) ? 1 : 0;
  for (const x of existing) {
    const m = x.startsWith(`${b} `) && /^\d{1,4}$/.test(x.slice(b.length + 1)) ? +x.slice(b.length + 1) : 0;
    max = Math.max(max, m);
  }
  return Array.from({ length: n }, (_, i) => `${b} ${max + 1 + i}`);
}

/**
 * 아직 찾지 않은 사진을 몇 장씩 나란히 찾는다.
 * item.state: wait(기다림) busy done none(식물을 찾지 못함) fail(응답 없음, 다시 시도 가능) bad(읽을 수 없는 사진)
 * @param prepare(item) 사진 읽기(실패하면 throw) / find(item) → identify() 결과
 * @param halted() true면 새로 시작하지 않음
 * @returns 멈춘 까닭(limit·offline·…·server) 또는 null
 */
export async function runBulk(items, { prepare, find, halted = () => false, onItem = () => {}, parallel = BULK_PARALLEL }) {
  const queue = items.filter((it) => !it.off && (it.state === 'wait' || it.state === 'fail'));
  let stop = null;
  let fails = 0;
  const set = (it, state) => { it.state = state; onItem(it); };
  const worker = async () => {
    while (queue.length && !stop && !halted()) {
      const it = queue.shift();
      set(it, 'busy');
      try { await prepare(it); } catch { set(it, 'bad'); continue; }
      if (stop || halted()) { set(it, 'wait'); return; }
      const out = await find(it);
      if (out.ok) { it.out = out; fails = 0; set(it, 'done'); continue; }
      if (out.kind === 'notfound') { fails = 0; set(it, 'none'); continue; }
      if (STOPS.has(out.kind)) { stop = out.kind; set(it, 'wait'); return; }
      fails += 1;
      set(it, 'fail');
      if (fails >= BULK_FAILS) stop = 'server';
    }
  };
  await Promise.all(Array.from({ length: parallel }, worker));
  return stop;
}
