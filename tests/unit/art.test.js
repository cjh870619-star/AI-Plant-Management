// 도감 그림: 종마다 제 그림이 있고 서로 겹치지 않음
import { describe, it, expect } from 'vitest';
import catalog from '../../src/data/plants.json';
import { SPRITE, artKeyFor } from '../../src/ui/sprite.js';

describe('도감 그림', () => {
  it('모든 종에 서로 다른 그림이 있음', () => {
    const keys = catalog.plants.map((p) => artKeyFor(p.id));
    expect(keys).not.toContain('philo');
    expect(new Set(keys).size).toBe(catalog.plants.length);
    for (const k of keys) expect(SPRITE).toContain(`<symbol id="ill-${k}"`);
  });
  it('그림이 없는 항목은 일반 잎 그림', () => {
    for (const id of ['새-식물', '__proto__', 'constructor']) expect(artKeyFor(id)).toBe('philo');
  });
});
