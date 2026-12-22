// 기능 집중 점검(2026-12-22)에서 찾은 오류의 재현 시험
import { test, expect } from '@playwright/test';
import { APP, DEV, DEMO, FIX, seed, plant, rec, readStore, kstToday } from './helpers.js';
const PHOTO = FIX + 'plant-1600x1200.jpg';
const unknown = (over = {}) => plant({ id: 'u1', nickname: '이름 모를 식물 1', nameStatus: 'unknown', catalogId: null, scientificName: null, ...over });
const registerFromCatalog = async (page) => {
  await page.locator('.tab[data-tab=plants]').click();
  await page.locator('.tile.add').click();
  await page.locator('.opt', { hasText: '도감에서 고르기' }).click();
  await page.locator('.cat').first().click();
};

test('이름 정하기를 그만두고 새 식물을 등록해도 앞 식물을 덮어쓰지 않음(도감에서 찾기)', async ({ page }) => {
  await seed(page, { plants: [unknown()] });
  await page.locator('.tab[data-tab=plants]').click();
  await page.locator('.tile[data-arg=u1]').click();
  await page.getByText('다른 방법으로도 확인해 보기').click();
  await page.getByRole('button', { name: '도감에서 찾기' }).click();
  await page.goBack();
  await expect(page.getByRole('heading', { level: 1, name: '이름 모를 식물 1' })).toBeVisible();
  await page.locator('.nav .back').click();
  await page.locator('.tile.add').click();
  await page.locator('.opt', { hasText: '도감에서 고르기' }).click();
  await page.locator('.cat').first().click();
  await page.getByRole('button', { name: '내 식물로 등록' }).click({ timeout: 4000 });
  await expect.poll(async () => (await readStore(page, 'plants')).length).toBe(2);
  expect((await readStore(page, 'plants')).find((p) => p.id === 'u1').nameStatus).toBe('unknown');
});

test('사진으로 이름 정하기를 그만두고 도감에서 새로 등록해도 앞 식물을 덮어쓰지 않음', async ({ page }) => {
  await seed(page, { plants: [unknown()], settings: DEMO });
  await page.goto(APP + '#/plant/u1');
  const [ch] = await Promise.all([page.waitForEvent('filechooser'), page.locator('#view').getByRole('button', { name: '이름 찾기' }).click()]);
  await ch.setFiles([PHOTO]);
  await expect(page.locator('.photo-main img')).toBeVisible();
  await registerFromCatalog(page);
  await page.getByRole('button', { name: '내 식물로 등록' }).click();
  await expect.poll(async () => (await readStore(page, 'plants')).length, { timeout: 4000 }).toBe(2);
});

test('이름 찾기에서 사진을 고르지 않고 나온 뒤, 다른 식물 사진은 새 식물로 등록', async ({ page }) => {
  await seed(page, { plants: [unknown()], settings: DEMO });
  await page.goto(APP + '#/plant/u1');
  await Promise.all([page.waitForEvent('filechooser'), page.locator('#view').getByRole('button', { name: '이름 찾기' }).click()]); // 고르지 않음
  const [ch] = await Promise.all([page.waitForEvent('filechooser'), page.locator('.tab[data-tab=find]').click()]);
  await ch.setFiles([PHOTO]);
  await page.locator('.id-btn').click();
  await page.locator('.cand').first().getByRole('button', { name: '이걸로 등록' }).click();
  await expect.poll(async () => (await readStore(page, 'plants')).length, { timeout: 4000 }).toBe(2);
});

test('이름이 정해진 식물도 상세에서 이름을 바꿀 수 있음(앱이 안내하는 대로)', async ({ page }) => {
  await seed(page, { plants: [plant({ id: 'p1', nickname: '몬디' })], records: [rec('p1', 1)] });
  await page.goto(APP + '#/plant/p1');
  await page.getByRole('button', { name: '정보 바꾸기' }).click();
  await page.getByRole('button', { name: '식물 이름 다시 정하기' }).click({ timeout: 4000 });
  await page.getByRole('searchbox', { name: '도감 검색' }).fill('수국');
  await page.locator('.cat').first().click();
  await page.getByRole('button', { name: '이 식물로 정하기' }).click();
  await expect(page.locator('.hero .ko')).toHaveText('수국');
  const [p] = await readStore(page, 'plants');
  expect(p).toMatchObject({ id: 'p1', nickname: '몬디', catalogId: 'hydrangea-macrophylla' });
  expect(await readStore(page, 'records')).toHaveLength(1);
});

test('물 줬어요를 같은 날 두 번 눌러도 기록은 하나', async ({ page }) => {
  await seed(page, { plants: [plant({ id: 'p1' })], records: [rec('p1', 10)] });
  await page.goto(APP + '#/plant/p1');
  await page.locator('.waterbar .btn').click();
  await expect(page.locator('.tl')).toHaveCount(2);
  await page.locator('.waterbar .btn').click();
  await page.waitForTimeout(300);
  expect((await readStore(page, 'records')).filter((r) => r.date === kstToday())).toHaveLength(1);
});

test("'아직 젖어 있어요' 기록을 지우면 미룬 날짜도 취소", async ({ page }) => {
  await seed(page, { plants: [plant({ id: 'p1' })], records: [rec('p1', 10)] });
  await page.locator('.tcard').getByRole('button', { name: '아직 젖어 있어요' }).click();
  await expect(page.locator('.tcard')).toHaveCount(0);
  await page.goto(APP + '#/plant/p1');
  await page.locator('.tl', { hasText: '아직 젖어 있어요' }).getByRole('button').click();
  await page.getByRole('button', { name: '지우기', exact: true }).click();
  await expect(page.locator('.waterbar .val')).toContainText('지났어요', { timeout: 4000 });
});

test.describe('아이폰', () => {
  test.use({ userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 26_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.1 Mobile/15E148 Safari/604.1' });
  test('백업 공유 화면을 닫으면 백업했다고 하지 않음', async ({ page }) => {
    await page.addInitScript(() => {
      navigator.canShare = () => true;
      navigator.share = () => Promise.reject(new DOMException('x', 'AbortError'));
    });
    await seed(page, { plants: [plant({ id: 'p1' })] });
    await page.goto(APP + '#/settings');
    await page.getByRole('button', { name: '백업 파일 만들기' }).click();
    await page.waitForTimeout(600);
    await expect(page.getByTestId('last-backup')).toHaveText('아직 없어요');
    await expect(page.locator('#toast')).not.toContainText('백업 파일을 만들었어요');
  });
});

test('이름 찾기 결과에서 도감으로 넘어가 등록하면 찍은 사진이 함께 저장됨', async ({ page }) => {
  await seed(page, {}, DEV + '?mock=low');
  const [ch] = await Promise.all([page.waitForEvent('filechooser'), page.locator('.tab[data-tab=find]').click()]);
  await ch.setFiles([PHOTO]);
  await page.locator('.id-btn').click();
  await page.getByRole('button', { name: '도감에서 찾기' }).click();
  await page.locator('.cat').first().click();
  await page.getByRole('button', { name: '내 식물로 등록' }).click();
  await expect.poll(async () => (await readStore(page, 'photos')).length, { timeout: 4000 }).toBe(1);
  expect((await readStore(page, 'plants'))[0].photoId).toBe((await readStore(page, 'photos'))[0].id);
});

test('사진이 없던 식물의 이름을 사진으로 정하면 그 사진이 대표 사진이 됨', async ({ page }) => {
  await seed(page, { plants: [unknown()], settings: DEMO });
  await page.goto(APP + '#/plant/u1');
  const [ch] = await Promise.all([page.waitForEvent('filechooser'), page.locator('#view').getByRole('button', { name: '이름 찾기' }).click()]);
  await ch.setFiles([PHOTO]);
  await page.locator('.id-btn').click();
  await page.locator('.cand').first().getByRole('button', { name: '이걸로 등록' }).click();
  await expect.poll(async () => (await readStore(page, 'plants'))[0].nameStatus, { timeout: 4000 }).toBe('confirmed');
  expect(await readStore(page, 'plants')).toHaveLength(1);
  expect((await readStore(page, 'plants'))[0].photoId).toBeTruthy();
});

test('기록하기로 같은 날 물을 다시 저장하면 기록은 하나이고 메모만 더해짐', async ({ page }) => {
  await seed(page, { plants: [plant({ id: 'p1' })], records: [rec('p1', 0)] });
  await page.goto(APP + '#/plant/p1');
  await page.getByRole('button', { name: /기록하기|기록 추가/ }).first().click();
  await page.locator('#recMemo').fill('듬뿍 줌');
  await page.getByRole('button', { name: '저장', exact: true }).click();
  await expect(page.locator('.tl')).toContainText('듬뿍 줌');
  expect(await readStore(page, 'records')).toHaveLength(1);
});
