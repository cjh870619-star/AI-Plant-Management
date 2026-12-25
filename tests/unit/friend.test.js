import { describe, it, expect } from 'vitest';
import { MOODS, friend } from '../../src/ui/friend.js';

describe('응원 그림', () => {
  it('여섯 가지가 서로 다르고 화면 낭독에서는 숨김', () => {
    expect(MOODS).toEqual(['water', 'wait', 'done', 'photo', 'find', 'rest']);
    const all = MOODS.map((m) => String(friend(m)));
    expect(new Set(all).size).toBe(6);
    for (const s of all) { expect(s).toContain('aria-hidden="true"'); expect(s).not.toMatch(/undefined|NaN/); }
  });
  it('한 화면에 여러 개여도 id가 겹치지 않음', () => {
    const ids = [friend('done'), friend('done')].flatMap((x) => [...String(x).matchAll(/ id="([^"]+)"/g)].map((m) => m[1]));
    expect(ids.length).toBeGreaterThan(2);
    expect(new Set(ids).size).toBe(ids.length);
  });
});
