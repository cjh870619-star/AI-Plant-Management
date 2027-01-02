// 증상별 안내: 증상마다 먼저 볼 원인을 차례로 보여 주고, 물·비료·분갈이 기록과 맞는 원인을 위로 올린다.
// 병을 판정하지 않는다. 증상과 원인의 짝은 아래 출처를 따르고, 기록과 견주는 기준 일수는 [가정]이다.
import { addDays, diffDays, seasonOf, computeWater } from './water.js';

export const SYMPTOM_SOURCES = [
  { short: '캘리포니아대', title: '실내식물 문제와 원인', url: 'https://ipm.ucanr.edu/home-and-landscape/houseplant-problems/', checkedAt: '2026-12-25' },
  { short: '알래스카대', title: '실내식물 증상별 원인표', url: 'https://www.uaf.edu/ces/publications/database/insects-pests/files/pdfs/PMC-10073.pdf', checkedAt: '2026-12-25' },
  { short: '미네소타대', title: '실내식물 벌레 다루기', url: 'https://extension.umn.edu/garden-and-home/yard-and-garden/yard-and-garden-insects/insects-on-indoor-plants', checkedAt: '2026-12-25' },
];

const RECENT = 30; // 최근으로 보는 날수 [가정]
const LATE = 3; // 확인할 날이 이만큼 지났으면 '물이 늦었다'고 봄 [가정]

export const CAUSES = {
  overwater: { t: '물이 많았을 때', check: '흙 속까지 손가락을 넣어 보세요. 며칠째 축축하거나 냄새가 나면 과습일 수 있어요.', act: '흙이 마를 때까지 물을 멈추고, 받침에 고인 물은 버려요. 줄기 밑이 무르면 화분에서 꺼내 썩은 뿌리를 잘라 내요.' },
  underwater: { t: '물이 모자랐을 때', check: '화분이 가볍고 흙이 속까지 말라 있는지 보세요.', act: '화분 밑으로 물이 나올 만큼 흠뻑 한 번 줘요. 조금씩 자주 주는 것은 피해요.' },
  lowlight: { t: '빛이 모자랄 때', check: '한낮에 그 자리에서 책을 읽기 어두우면 식물에게도 어두워요.', act: '창가 쪽으로 며칠에 걸쳐 조금씩 옮겨요.' },
  stronglight: { t: '햇빛이 셀 때', check: '창 쪽 잎에만 바랜 자국이나 마른 자국이 있는지 보세요.', act: '얇은 커튼을 치거나 창에서 조금 떼어 놓아요.' },
  cold: { t: '춥거나 찬바람이 닿을 때', check: '밤에 창가가 차가운지, 문이나 에어컨 바람이 바로 닿는지 보세요.', act: '바람이 닿지 않는 따뜻한 자리로 옮겨요.' },
  dryair: { t: '공기가 건조할 때', check: '난방기나 에어컨 가까이에 있는지 보세요.', act: '난방기에서 떼어 놓고, 가습기를 쓰거나 식물끼리 모아 둬요.' },
  salts: { t: '비료가 많았을 때', check: '흙 겉이나 화분 가장자리에 하얀 가루가 끼었는지 보세요.', act: '비료를 쉬고, 물을 넉넉히 흘려보내 흙 속에 쌓인 비료 성분을 씻어 내요.' },
  hungry: { t: '양분이 모자랄 때', check: '아래쪽 오래된 잎부터 고르게 노래지고, 오래 비료를 주지 않았는지 보세요.', act: '자라는 철이면 묽게 탄 비료를 줘요. 흙이 젖어 있거나 뿌리가 상한 듯하면 주지 않아요.' },
  potbound: { t: '화분이 좁을 때', check: '화분 밑으로 뿌리가 나왔거나 물이 잘 스며들지 않는지 보세요.', act: '봄에 한 치수 큰 화분으로 옮겨요.' },
  moved: { t: '자리나 화분이 바뀌었을 때', check: '최근에 들여왔거나, 자리를 옮겼거나, 분갈이를 했는지 떠올려 보세요.', act: '자리를 다시 바꾸지 말고 지켜봐요. 새잎이 괜찮으면 적응하는 중이에요.' },
  bugs: { t: '벌레가 생겼을 때', check: '잎 뒷면과 줄기 사이를 밝은 곳에서 보세요. 작은 점, 솜 같은 덩어리, 거미줄, 끈적임이 단서예요.', act: '다른 식물과 떼어 놓고, 젖은 천으로 잎 앞뒤를 닦거나 물로 씻어 내요. 솜 같은 벌레는 알코올 묻힌 면봉으로 떼어 내요.' },
  gnats: { t: '작은 날파리가 날 때', check: '흙 위를 맴도는 작은 날파리인지 보세요. 축축한 흙을 좋아해요.', act: '겉흙이 충분히 마른 뒤에 물을 줘요. 노란 끈끈이로 어른벌레를 줄일 수 있어요. 식물이 크게 상하는 일은 드물어요.' },
  disease: { t: '병일 수 있을 때', check: '반점이 날마다 커지거나 옆 잎으로 번지는지 보세요. 집 안에서는 드문 편이에요.', act: '번진 잎을 잘라 버리고, 잎에 물이 닿지 않게 흙에만 줘요.' },
};

export const SYMPTOMS = [
  { id: 'yellow', t: '노래지는 잎', causes: ['overwater', 'lowlight', 'hungry', 'underwater', 'bugs', 'potbound'] },
  { id: 'tips', t: '갈색이 된 잎 끝·가장자리', causes: ['underwater', 'overwater', 'dryair', 'salts', 'stronglight'] },
  { id: 'wilt', t: '축 처진 잎', causes: ['underwater', 'overwater', 'stronglight', 'potbound'] },
  { id: 'drop', t: '떨어지는 잎', causes: ['overwater', 'moved', 'cold', 'lowlight', 'underwater', 'bugs'] },
  { id: 'spots', t: '잎에 생긴 반점', causes: ['stronglight', 'cold', 'overwater', 'disease', 'bugs'] },
  { id: 'leggy', t: '길게만 자라는 줄기', causes: ['lowlight'] },
  { id: 'soft', t: '물렁한 줄기 밑', causes: ['overwater'] },
  { id: 'bugs', t: '벌레나 끈적이는 잎', causes: ['bugs', 'gnats'] },
];
export const symptomOf = (id) => SYMPTOMS.find((s) => s.id === id) || null;

/** 기록·도감에서 읽은 단서. {원인: {text, strong}}. strong은 이 식물의 기록에서 나온 것 */
export function cluesFor({ plant, records, entry, today }) {
  const recs = (records || []).filter((r) => r.date <= today);
  const since = addDays(today, -RECENT);
  const recent = (type) => recs.filter((r) => r.type === type && r.date > since).map((r) => r.date).sort();
  const out = {};
  const w = computeWater({ plant, records: recs, entry, today });
  const wets = new Set(recent('check_wet')).size;
  const waters = [...new Set(recent('water'))];
  const gap = waters.length > 2 ? Math.round(diffDays(waters.at(-1), waters[0]) / (waters.length - 1)) : null;
  // 물 기록이 없거나 요즘 흙이 젖어 있었으면 '마름' 단서로 쓰지 않음
  const wetLately = recent('check_wet').some((d) => diffDays(today, d) <= 7);
  const late = w.base && !wetLately ? diffDays(today, w.base) - w.interval : 0;
  if (wets >= 2) out.overwater = { text: `최근 ${RECENT}일 동안 확인할 때 흙이 젖어 있던 날이 ${wets}번이에요.`, strong: true };
  else if (gap !== null && entry && gap < w.interval && w.source === 'catalog') out.overwater = { text: `최근 평균 ${gap}일마다 물을 줬어요. 도감 기준은 ${w.interval}일이에요.`, strong: true };
  if (late >= LATE) out.underwater = { text: `마지막으로 물 준 지 ${diffDays(today, w.base)}일 됐어요.`, strong: true };
  const fed = recent('fertilizer');
  // 한 번 준 것은 보통의 비료 주기라 단서로 보지 않음
  if (fed.length >= 2) out.salts = { text: `최근 ${RECENT}일 동안 비료를 ${fed.length}번 줬어요.`, strong: true };
  const repot = recent('repot').at(-1);
  if (repot) out.moved = { text: `분갈이한 지 ${diffDays(today, repot)}일 됐어요.`, strong: true };
  if (!entry) return out;
  const season = seasonOf(today);
  if (season === 'winter') out.cold = { text: `지금은 겨울이에요. 이 식물은 ${entry.temperature.winterMin}℃ 이상이 좋아요.`, strong: false };
  if (entry.humidity.level === 'high') out.dryair = { text: '습한 공기를 좋아하는 식물이에요.', strong: false };
  if (entry.light.level === 'high') out.lowlight = { text: '밝은 곳을 좋아하는 식물이에요.', strong: false };
  else out.stronglight = { text: '강한 햇빛을 바로 받으면 잎이 상하기 쉬운 식물이에요.', strong: false };
  return out;
}

/** 증상 하나의 원인 차례: 기록과 맞는 것 먼저, 나머지는 원래 차례 */
export function diagnose(symptomId, ctx) {
  const s = symptomOf(symptomId);
  if (!s) return null;
  const clues = cluesFor(ctx);
  const items = s.causes.map((id) => ({ id, ...CAUSES[id], clue: clues[id] || null }));
  return { symptom: s, items: [...items.filter((x) => x.clue?.strong), ...items.filter((x) => !x.clue?.strong)] };
}
