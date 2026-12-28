import { describe, it, expect } from 'vitest';
import { groupItems, targetOf, entryTarget, nicknames, runBulk, CHECK, WAIT, BULK_FAILS } from '../../src/lib/bulk.js';

const names = { entry: (id) => ({ milii: '꽃기린', pilea: '필레아 페페' })[id], guess: (c) => (c.genus === 'Nepenthes' ? `네펜데스 ${c.sci.split(' ')[1]}` : null) };
const sp = (id, score = 0.7) => ({ kind: 'species', catalogIds: [id], sci: id, score, level: score >= 0.5 ? 'high' : score >= 0.2 ? 'mid' : 'low', commonNames: [] });
const none = (sci, score = 0.7, ko = null) => ({ kind: 'none', catalogIds: [], sci, genus: sci.split(' ')[0], score, level: 'high', commonNames: [], ko });
const item = (i, card, over = {}) => ({ i, state: 'done', cards: card ? [card] : undefined, off: false, ...over });

describe('같은 종류끼리 묶기', () => {
  it('많은 순서로 묶고, 가능성이 낮거나 못 찾은 사진은 확인 묶음으로 마지막에', () => {
    const g = groupItems([item(0, sp('pilea')), item(1, sp('milii')), item(2, sp('milii', 0.3)), item(3, sp('milii', 0.1)), item(4, null, { state: 'none' }), item(5, null, { state: 'wait' })], names);
    expect(g.map((x) => [x.key, x.name, x.items.map((y) => y.it.i)])).toEqual([['c:milii', '꽃기린', [1, 2]], ['c:pilea', '필레아 페페', [0]], [CHECK, null, [3, 4]], [WAIT, null, [5]]]);
  });
  it('뺀 사진·읽지 못한 사진은 들어가지 않고, 직접 정한 이름이 먼저', () => {
    const g = groupItems([item(0, sp('milii'), { off: true }), item(1, null, { state: 'bad' }), item(2, sp('milii', 0.1), { assign: entryTarget('pilea', '필레아 페페') }), item(3, sp('milii'), { assign: null })], names);
    expect(g.map((x) => [x.key, x.items.map((y) => y.it.i)])).toEqual([['c:pilea', [2]], [CHECK, [3]]]);
  });
  it('도감 밖: 한국 이름이 같은 종끼리, 이름표에 없으면 학명(종)끼리 — 같은 속이라도 섞지 않음', () => {
    const ko = { sci: 'Cycas revoluta', name: '소철' };
    const g = groupItems([item(0, none('Cycas revoluta', 0.7, ko)), item(1, none('Nepenthes alata')), item(2, none('Nepenthes ventricosa')), item(3, none('Fakeus unus'))], names);
    expect(g.map((x) => [x.name, x.items.length])).toEqual([['소철', 1], ['네펜데스 alata', 1], ['네펜데스 ventricosa', 1], ['Fakeus unus', 1]]);
    expect(targetOf(none('Nepenthes alata'), names).spec).toMatchObject({ nameStatus: 'not_in_catalog', scientificName: 'Nepenthes alata', koName: '네펜데스 alata' });
  });
});

describe('애칭 번호', () => {
  it('하나면 이름 그대로, 여럿이면 번호, 있던 번호 다음부터', () => {
    expect(nicknames('꽃기린', 1, [])).toEqual(['꽃기린']);
    expect(nicknames('꽃기린', 2, [])).toEqual(['꽃기린 1', '꽃기린 2']);
    expect(nicknames('꽃기린', 1, ['꽃기린'])).toEqual(['꽃기린 2']);
    expect(nicknames('꽃기린', 2, ['꽃기린 7', '꽃기린 화분'])).toEqual(['꽃기린 8', '꽃기린 9']);
    expect(nicknames('이름 모를 식물', 1, [], { always: true })).toEqual(['이름 모를 식물 1']);
  });
});

describe('사진마다 이름 찾기', () => {
  const wait = (n) => Array.from({ length: n }, (_, i) => ({ i, state: 'wait', off: false }));
  const prepare = async () => {};
  it('횟수를 다 쓰면 바로 멈추고, 남은 사진은 기다림으로 남아 이어서 찾을 수 있음', async () => {
    const items = wait(10);
    let n = 0;
    const find = async () => (++n > 4 ? { ok: false, kind: 'limit' } : { ok: true });
    expect(await runBulk(items, { prepare, find, parallel: 1 })).toBe('limit');
    expect(items.filter((x) => x.state === 'done')).toHaveLength(4);
    expect(items.filter((x) => x.state === 'wait')).toHaveLength(6);
    expect(n).toBe(5);
    expect(await runBulk(items, { prepare, find: async () => ({ ok: true }) })).toBe(null);
    expect(items.every((x) => x.state === 'done')).toBe(true);
  });
  it('읽지 못한 사진은 보내지 않고, 서버가 잇달아 답하지 않으면 멈춤', async () => {
    const items = wait(10);
    let n = 0;
    const stop = await runBulk(items, { prepare: async (it) => { if (it.i === 0) throw new Error('x'); }, find: async () => { n += 1; return { ok: false, kind: 'server' }; }, parallel: 1 });
    expect([stop, n, items[0].state, items[1].state, items[9].state]).toEqual(['server', BULK_FAILS, 'bad', 'fail', 'wait']);
  });
  it('멈추기를 누르면 새로 보내지 않음', async () => {
    const items = wait(9);
    let n = 0;
    await runBulk(items, { prepare, find: async () => { n += 1; return { ok: true }; }, halted: () => n >= 3, parallel: 1 });
    expect(items.map((x) => x.state).filter((x) => x === 'done')).toHaveLength(3);
    expect(items.some((x) => x.state === 'busy')).toBe(false);
  });
});
