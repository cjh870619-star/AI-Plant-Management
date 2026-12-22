// 물 주기 맞춤 제안과 성장 사진(2026-12-22)
import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { APP, FIX, seed, plant, rec, readStore } from './helpers.js';
const PHOTO = FIX + 'plant-1600x1200.jpg';
const wetPlant = (over = {}) => plant({ id: 'p1', water: { override: { mode: 'all', days: 3 }, snoozeUntil: null }, ...over });
const NOW = '2026-01-20'; // 계절이 바뀌는 때에 돌려도 결과가 같게 날짜를 고정
const wetRecs = [rec('p1', 0), rec('p1', 0, 'check_wet'), rec('p1', 0, 'check_wet'), rec('p1', 0)].map((r, i) => ({ ...r, date: `2026-01-${[11, 14, 16, 18][i]}` }));
const addPhoto = async (page, file = PHOTO) => {
  const [ch] = await Promise.all([page.waitForEvent('filechooser'), page.getByRole('button', { name: '사진 남기기' }).click()]);
  expect(ch.isMultiple()).toBe(false);
  await ch.setFiles([file]);
  await expect(page.locator('.recpic img')).toBeVisible();
};
const pickDate = (page, daysAgo) => page.locator('#recDate').fill(rec('x', daysAgo).date);
const save = (page) => page.getByRole('button', { name: '저장', exact: true }).click();

test.describe('물 주기 제안', () => {
  test.beforeEach(({ page }) => page.clock.setFixedTime(new Date(NOW + 'T03:00:00Z')));
  test('오늘 화면에서 받아들이면 주기가 바뀌고, 되돌릴 수 있음', async ({ page }) => {
    await seed(page, { plants: [wetPlant()], records: wetRecs });
    const card = page.getByTestId('suggest');
    await expect(card).toContainText('물 확인을 7일마다로 늘릴까요?');
    await card.getByRole('button', { name: '7일로 바꾸기' }).click();
    await expect(card).toHaveCount(0);
    expect(Object.values((await readStore(page, 'plants'))[0].water.override)).toContain(7);
    await page.locator('#toastBtn').click();
    await expect(card).toBeVisible();
    expect((await readStore(page, 'plants'))[0].water.override).toEqual({ mode: 'all', days: 3 });
  });
  test('그대로 두기를 고르면 다시 열어도 같은 제안은 나오지 않음', async ({ page }) => {
    await seed(page, { plants: [wetPlant()], records: wetRecs });
    await page.goto(APP + '#/plant/p1');
    await page.getByTestId('suggest').getByRole('button', { name: '그대로 두기' }).click();
    await expect(page.getByTestId('suggest')).toHaveCount(0);
    await page.reload();
    await expect(page.locator('.hero')).toBeVisible();
    await expect(page.getByTestId('suggest')).toHaveCount(0);
  });
});

test('성장 사진 두 장을 남기면 처음과 지금이 나란히 보이고 크게 넘겨 볼 수 있음', async ({ page }) => {
  await seed(page, { plants: [plant({ id: 'p1' })] });
  await page.goto(APP + '#/plant/p1');
  await addPhoto(page);
  await pickDate(page, 30);
  await page.locator('#recMemo').fill('새잎이 났음');
  await save(page);
  await expect(page.locator('.growth .shot')).toHaveCount(1);
  await addPhoto(page);
  await save(page);
  await expect(page.locator('.growth .shot img')).toHaveCount(2);
  await expect(page.getByTestId('growth')).toContainText('30일 동안의 변화');
  await page.locator('.growth .shot').first().click();
  await expect(page.locator('#sheet')).toContainText('새잎이 났음');
  await page.getByRole('button', { name: '다음 사진' }).click();
  await expect(page.locator('#sheet')).toContainText('2장 가운데 2번째');
  await page.goBack();
  await expect(page.locator('#sheet')).not.toHaveClass(/on/);
  await page.reload();
  await expect(page.locator('.growth .shot img')).toHaveCount(2);
  const photos = await page.evaluate(async () => {
    const db = await new Promise((res) => { const r = indexedDB.open('plant-note'); r.onsuccess = () => res(r.result); });
    const all = await new Promise((res) => { const q = db.transaction('photos').objectStore('photos').getAll(); q.onsuccess = () => res(q.result); });
    return Promise.all(all.map(async (p) => { const b = await createImageBitmap(new Blob([p.main])); return Math.max(b.width, b.height); }));
  });
  expect(photos).toEqual([1280, 1280]);
});

test('사진을 붙여도 적던 메모와 날짜가 남고, 사진 고르기를 그만둬도 기록할 수 있음', async ({ page }) => {
  await seed(page, { plants: [plant({ id: 'p1' })] });
  await page.goto(APP + '#/plant/p1');
  await page.locator('.row-btns').getByRole('button', { name: '기록 추가' }).click();
  await page.locator('#recMemo').fill('분갈이함');
  await pickDate(page, 3);
  const [ch] = await Promise.all([page.waitForEvent('filechooser'), page.getByRole('button', { name: '사진 붙이기' }).click()]);
  await ch.setFiles([PHOTO]);
  await expect(page.locator('.recpic img')).toBeVisible();
  await expect(page.locator('#recMemo')).toHaveValue('분갈이함');
  await page.getByRole('button', { name: '빼기' }).click();
  await expect(page.locator('#recMemo')).toHaveValue('분갈이함');
  await save(page);
  await expect(page.locator('.tl')).toContainText('분갈이함');
  const [r] = await readStore(page, 'records');
  expect(r.date).toBe(rec('x', 3).date);
  expect(r.photoId).toBeUndefined();
  expect(await readStore(page, 'photos')).toHaveLength(0);
});

test('기록이나 식물을 지우면 붙인 사진도 지워짐', async ({ page }) => {
  await seed(page, { plants: [plant({ id: 'p1' })] });
  await page.goto(APP + '#/plant/p1');
  for (let i = 0; i < 2; i += 1) { await addPhoto(page); await save(page); await expect(page.locator('.tl .dot.pic')).toHaveCount(i + 1); }
  await page.locator('.rec-del').first().click();
  await expect(page.locator('#dialog')).toContainText('붙인 사진도 함께 지워져요');
  await page.getByRole('button', { name: '지우기', exact: true }).click();
  await expect.poll(async () => (await readStore(page, 'photos')).length).toBe(1);
  await page.getByRole('button', { name: '정보 바꾸기' }).click();
  await page.getByRole('button', { name: '이 식물 지우기' }).click();
  await page.getByRole('button', { name: '지우기', exact: true }).click();
  await expect.poll(async () => (await readStore(page, 'photos')).length).toBe(0);
});

for (const mode of ['지금 기록과 합치기', '지금 기록을 지우고 바꾸기']) {
  test(`백업했다가 불러와도 성장 사진이 남음(${mode})`, async ({ page }) => {
    await seed(page, { plants: [plant({ id: 'p1' })] });
    await page.goto(APP + '#/plant/p1');
    await addPhoto(page);
    await save(page);
    await expect(page.locator('.growth .shot img')).toHaveCount(1);
    await page.goto(APP + '#/settings');
    const [dl] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: '백업 파일 만들기' }).click()]);
    const path = await dl.path();
    expect(JSON.parse(readFileSync(path, 'utf8')).records[0].photoId).toBeTruthy();
    await page.locator('#importInput').setInputFiles({ name: 'b.json', mimeType: 'application/json', buffer: readFileSync(path) });
    await page.getByRole('button', { name: mode }).click();
    const yes = page.locator('#dialog').getByRole('button', { name: '바꾸기', exact: true });
    if (mode.includes('지우고')) await yes.click();
    await expect(page.locator('#toast')).toContainText('불러왔어요');
    await page.goto(APP + '#/plant/p1');
    await expect(page.locator('.growth .shot img')).toHaveCount(1);
    expect(await readStore(page, 'photos')).toHaveLength(1);
  });
}
