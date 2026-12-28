// 사진 여러 장 → 종류별로 나눠 한 번에 등록 — 2026-12-26 대표 요청
import { test, expect } from '@playwright/test';
import { DEV, FIX, seed, plant, readStore, trackErrors } from './helpers.js';

const PHOTO = FIX + 'plant-1600x1200.jpg';
const sp = (sci, score) => ({ score, species: { scientificNameWithoutAuthor: sci, genus: { scientificNameWithoutAuthor: sci.split(' ')[0] }, family: { scientificNameWithoutAuthor: 'X' }, commonNames: [] } });

/** plan: 보내는 차례마다 줄 결과([학명, 점수]) 또는 상태 번호 */
async function start(page, plan, { data = {}, files = plan.length } = {}) {
  await seed(page, data, DEV);
  const sent = { n: 0, plan };
  await page.route('https://my-api.plantnet.org/**', (route) => {
    const r = sent.plan[sent.n++];
    const headers = { 'access-control-allow-origin': '*' };
    if (typeof r === 'number') return route.fulfill({ status: r, headers, contentType: 'application/json', body: '{}' });
    return route.fulfill({ status: 200, headers, contentType: 'application/json', body: JSON.stringify({ results: [sp(...r)], remainingIdentificationRequests: 400, version: 't' }) });
  });
  const [ch] = await Promise.all([page.waitForEvent('filechooser'), page.locator('.finder').click()]);
  await ch.setFiles(Array(files).fill(PHOTO));
  return sent;
}
const group = (page, name) => page.locator('.bg').filter({ has: page.getByRole('heading', { name: new RegExp(`^${name} `) }) });

test('100장: 꽃기린 50장은 화분 50개로, 필레아 30장은 한 식물로, 낮은 20장은 확인 → 한 번에 등록, 되돌리기', async ({ page }) => {
  test.setTimeout(90_000);
  const errs = trackErrors(page);
  const sent = await start(page, [...Array(50).fill(['Euphorbia milii', 0.8]), ...Array(30).fill(['Pilea peperomioides', 0.3]), ...Array(20).fill(['Ficus elastica', 0.1])]);
  expect(sent.n, '누르기 전에는 보내지 않음').toBe(0);
  await page.getByRole('button', { name: '사진 100장 이름 찾기' }).click();
  await expect(page.getByRole('heading', { name: '2종류로 나눴어요' })).toBeVisible({ timeout: 60_000 });
  expect(sent.n).toBe(100);
  await expect(group(page, '꽃기린').locator('h2')).toHaveText('꽃기린 50장');
  await expect(group(page, '꽃기린').locator('.bt')).toHaveCount(10);
  await group(page, '필레아 페페').getByRole('radio', { name: '한 식물로' }).click();
  await expect(group(page, '확인이 필요한 사진').getByRole('radio', { name: '등록 안 함' })).toHaveAttribute('aria-checked', 'true');
  await page.screenshot({ path: 'test-results/bulk-review.png', fullPage: true });
  await page.getByRole('button', { name: '식물 51개 등록' }).click();
  await expect(page.locator('#toast')).toContainText('식물 51개를 등록했어요');
  const plants = await readStore(page, 'plants');
  expect(plants).toHaveLength(51);
  expect(plants.filter((p) => p.catalogId === 'euphorbia-milii').map((p) => p.nickname).sort()).toEqual(Array.from({ length: 50 }, (_, i) => `꽃기린 ${i + 1}`).sort());
  const pilea = plants.find((p) => p.nickname === '필레아 페페');
  const recs = await readStore(page, 'records');
  expect(recs).toHaveLength(29);
  expect(recs.every((r) => r.plantId === pilea.id && r.photoId)).toBe(true);
  expect(await readStore(page, 'photos')).toHaveLength(80);
  await page.locator('#toastBtn').click();
  await expect.poll(async () => (await readStore(page, 'plants')).length).toBe(0);
  expect([(await readStore(page, 'records')).length, (await readStore(page, 'photos')).length]).toEqual([0, 0]);
  expect(errs).toEqual([]);
});

test('사진 이름 바꾸기·빼기·묶음 전체 바꾸기, 이미 있는 애칭 다음 번호', async ({ page }) => {
  await start(page, [...Array(4).fill(['Euphorbia milii', 0.8]), ...Array(2).fill(['Ficus elastica', 0.1])], { data: { plants: [plant({ id: 'e1', nickname: '꽃기린', catalogId: 'euphorbia-milii' })] } });
  await page.locator('[data-act=bulk-run]').click();
  await expect(page.getByRole('heading', { name: '1종류로 나눴어요' })).toBeVisible();
  // 확인할 사진 하나를 꽃기린으로, 하나는 뺌
  await group(page, '확인이 필요한 사진').locator('.bt').first().click();
  await page.locator('.bulk-opts').getByRole('button', { name: '꽃기린' }).click();
  await expect(group(page, '꽃기린').locator('h2')).toHaveText('꽃기린 5장');
  await group(page, '확인이 필요한 사진').locator('.bt').first().click();
  await page.getByRole('button', { name: '이 사진 빼기' }).click();
  await expect(page.getByText('뺀 사진 1장')).toBeVisible();
  await expect(group(page, '확인이 필요한 사진')).toHaveCount(0);
  // 꽃기린 하나를 도감의 포인세티아로
  await group(page, '꽃기린').locator('.bt').first().click();
  await page.locator('#bulkDex').selectOption({ label: '포인세티아' });
  await expect(page.getByRole('heading', { name: '2종류로 나눴어요' })).toBeVisible();
  await page.getByRole('button', { name: '식물 5개 등록' }).click();
  await expect(page.locator('#toast')).toContainText('식물 5개를 등록했어요');
  expect((await readStore(page, 'plants')).map((p) => p.nickname).sort()).toEqual(['꽃기린', '꽃기린 2', '꽃기린 3', '꽃기린 4', '꽃기린 5', '포인세티아'].sort());
});

test('횟수를 다 쓰면 멈추고, 찾은 것은 등록하고 남은 사진은 이름 없이 등록할 수 있음', async ({ page }) => {
  await start(page, [['Euphorbia milii', 0.8], ['Euphorbia milii', 0.8], ...Array(20).fill(429)], { files: 8 });
  await page.locator('[data-act=bulk-run]').click();
  await expect(page.getByText('오늘 이름 찾기 횟수를 다 썼어요. 찾은 것부터 등록할 수 있어요.')).toBeVisible();
  await page.getByRole('button', { name: '찾은 것부터 확인하기' }).click();
  await expect(group(page, '꽃기린').locator('h2')).toHaveText('꽃기린 2장');
  await group(page, '아직 찾지 않은 사진').getByRole('radio', { name: '이름 없이 등록' }).click();
  await page.getByRole('button', { name: '식물 8개 등록' }).click();
  await expect(page.locator('#toast')).toContainText('식물 8개를 등록했어요');
  const plants = await readStore(page, 'plants');
  expect(plants.filter((p) => p.nameStatus === 'unknown').map((p) => p.nickname).sort()).toEqual([1, 2, 3, 4, 5, 6].map((n) => `이름 모를 식물 ${n}`));
  expect(plants.every((p) => p.photoId)).toBe(true);
});

test('2~5장은 지금처럼 한 식물로, 단추를 누르면 사진마다 다른 식물로. 다른 화면에 다녀와도 그대로, 그만두면 사라짐', async ({ page }) => {
  await start(page, [['Euphorbia milii', 0.8], ['Pilea peperomioides', 0.8]]);
  await expect(page.locator('.photo-main img')).toBeVisible();
  await page.getByRole('button', { name: '사진마다 다른 식물이에요' }).click();
  await page.getByRole('button', { name: '사진 2장 이름 찾기' }).click();
  await expect(page.getByRole('heading', { name: '2종류로 나눴어요' })).toBeVisible();
  await page.locator('.tab[data-tab=today]').click();
  await page.locator('.tab[data-tab=find]').click();
  await page.getByRole('button', { name: '종류별로 확인하기' }).click();
  await expect(page.locator('.bg')).toHaveCount(2);
  await page.getByRole('button', { name: '그만두기' }).click();
  await page.locator('#dialog').getByRole('button', { name: '그만두기' }).click();
  await expect(page).toHaveURL(/#\/today/);
  expect(await readStore(page, 'plants')).toHaveLength(0);
});

test('500장: 하루 무료 한도만큼 한 번에 나누고 등록, 다시 열어도 정상', async ({ page }) => {
  test.setTimeout(170_000);
  const errs = trackErrors(page);
  await start(page, Array.from({ length: 500 }, (_, i) => [i % 2 ? 'Euphorbia milii' : 'Pilea peperomioides', 0.8]));
  await page.getByRole('button', { name: '사진 500장 이름 찾기' }).click();
  await expect(page.getByRole('heading', { name: '2종류로 나눴어요' })).toBeVisible({ timeout: 120_000 });
  await page.getByRole('button', { name: '식물 500개 등록' }).click();
  await expect(page.locator('#toast')).toContainText('식물 500개를 등록했어요', { timeout: 30_000 });
  await page.reload();
  await page.waitForSelector('.tabbar');
  expect(await readStore(page, 'plants')).toHaveLength(500);
  await page.goto(DEV + '#/plants');
  await expect(page.getByText('꽃기린 250', { exact: true })).toBeAttached();
  await expect(page.locator('.arch.photo img').first()).toHaveJSProperty('complete', true);
  expect(errs).toEqual([]);
});
