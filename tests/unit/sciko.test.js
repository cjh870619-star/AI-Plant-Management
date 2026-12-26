// 이름표에 없는 종의 이름을 학명 소리로 — 2026-12-26 대표 요청("고무나무 무리"가 아니라 더 자세히)
import { describe, it, expect } from 'vitest';
import { soundKo } from '../../src/lib/sciko.js';
import { GENUS_KO } from '../../src/ui/copy.js';

describe('학명 → 소리 나는 대로 적은 이름', () => {
  it.each([
    ['Ficus macrocarpa', '마크로카르파 고무나무'], ['Ficus × obliqua', '오블리쿠아 고무나무'], ['Nepenthes ventricosa', '네펜데스 벤트리코사'], ['Euphorbia obesa', '유포르비아 오베사'],
    ['Epipremnum giganteum', '에피프렘넘 기간테움'], ['Philodendron squamiferum', '필로덴드론 스쿠아미페룸'], ['Adiantum capillus-veneris', '아디안텀 카필루스베네리스'], ['Hoya thomsonii', '호야 톰소니'],
    ['Salvia officinalis var. alba', '살비아 오피시날리스'], ['Alnus incana', '알누스 잉카나'],
  ])('%s → %s', (sci, ko) => expect(soundKo(sci, GENUS_KO)).toBe(ko));
  it.each(['Nepenthes', 'Sansevieria sp.', 'Sansevieria spp.', '', null, '__proto__ constructor', 'Ficus 12'])('종 이름이 없거나 학명이 아니면 null: %s', (s) => expect(soundKo(s, GENUS_KO)).toBeNull());
  it('어떤 글자가 와도 완성된 한글만 나옴', () => {
    for (const s of ['Xyz wrightii', 'Schlumbergera schottii', 'Llll mmnnll', 'Ptychosperma chrysophyllum', 'Quercus sclerophylla', 'Zzz wwyyw', 'Aechmea lueddemanniana']) expect(soundKo(s)).toMatch(/^[가-힣]+ [가-힣]+$/);
  });
});
