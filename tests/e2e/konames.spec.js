// 도감 밖 후보도 한국 이름(유통명 우선)을 크게, 학명은 작게 — 2026-12-15 사용자 요청
import { test, expect } from '@playwright/test';
import { APP, DEV, FIX, seed, plant, readStore } from './helpers.js';

const PHOTO = FIX + 'plant-1600x1200.jpg';
const sp = (sci, score, genus = sci.split(' ')[0]) => ({ score, species: { scientificNameWithoutAuthor: sci, genus: { scientificNameWithoutAuthor: genus }, family: { scientificNameWithoutAuthor: 'X' }, commonNames: ['English name'] } });

async function findWith(page, results) {
  await seed(page, {}, DEV);
  await page.route('https://my-api.plantnet.org/**', (route) => route.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' },
    body: JSON.stringify({ results, remainingIdentificationRequests: 400, version: 't' }) }));
  const [ch] = await Promise.all([page.waitForEvent('filechooser'), page.locator('.finder').click()]);
  await ch.setFiles([PHOTO]);
  await page.locator('.id-btn').click();
  await expect(page.getByRole('heading', { name: '이름 후보' })).toBeVisible();
}

test('도감 밖 종: 한국 이름이 제목, 학명은 아래 작게 / 표에 없는 종: 소리 나는 대로 적은 이름과 그 안내', async ({ page }) => {
  await findWith(page, [sp('Cycas revoluta', 0.7), sp('Ardisia crenata', 0.3), sp('Nonexistus fakeus', 0.25)]);
  const c0 = page.locator('.cand').nth(0);
  await expect(c0.locator('.name')).toHaveText('소철');
  await expect(c0.locator('.sci')).toHaveText('Cycas revoluta');
  const nameSize = await c0.locator('.name').evaluate((el) => parseFloat(getComputedStyle(el).fontSize));
  const sciSize = await c0.locator('.sci').evaluate((el) => parseFloat(getComputedStyle(el).fontSize));
  expect(nameSize).toBeGreaterThan(sciSize);
  await expect(page.locator('.cand').nth(1).locator('.name')).toHaveText('백량금');
  const c2 = page.locator('.cand').nth(2);
  await expect(c2.locator('.name')).toHaveText('노넥시스투스 파케우스');
  await expect(c2.locator('.sci')).toHaveText('Nonexistus fakeus');
  await expect(c2.getByTestId('sound-name')).toHaveText('학명을 소리 나는 대로 적은 이름이에요.');
  await expect(c0.getByTestId('sound-name')).toHaveCount(0);
  await page.screenshot({ path: 'test-results/konames-candidates.png', fullPage: true });
});

test('도감 종(몬스테라)은 도감 이름, 같은 속이지만 도감 밖 종(벵갈고무나무)은 그 종의 한국 이름', async ({ page }) => {
  await findWith(page, [sp('Monstera deliciosa', 0.6), sp('Ficus benghalensis', 0.3)]);
  await expect(page.locator('.cand').nth(0).locator('.name')).toHaveText('몬스테라');
  await expect(page.locator('.cand').nth(1).locator('.name')).toHaveText('벵갈고무나무');
});

test('한국 이름 있는 도감 밖 후보로 등록 → 애칭·koName이 한국 이름, 상세에 학명', async ({ page }) => {
  await findWith(page, [sp('Cycas revoluta', 0.7)]);
  await page.locator('.cand').nth(0).getByRole('button', { name: '이 이름으로 등록' }).click();
  await expect(page.getByRole('heading', { level: 1, name: '소철' })).toBeVisible();
  await expect(page.locator('.hero .sci')).toHaveText('Cycas revoluta');
  const plants = await readStore(page, 'plants');
  expect(plants[0]).toMatchObject({ nickname: '소철', koName: '소철', scientificName: 'Cycas revoluta', nameStatus: 'not_in_catalog' });
});

test('고무나무 무리·네펜데스 무리로 뭉치지 않고 종마다 이름이 나옴(2026-12-26 대표 요청)', async ({ page }) => {
  await findWith(page, [sp('Ficus altissima', 0.4), sp('Ficus rubiginosa', 0.3), sp('Euphorbia trigona', 0.25), sp('Nepenthes alata', 0.2)]);
  await expect(page.locator('.cand .name')).toHaveText(['알테시마고무나무', '루비기노사 고무나무', '채운각', '네펜데스 알라타']);
  await expect(page.getByText(/무리$/)).toHaveCount(0);
  await expect(page.locator('.cand').nth(0).locator('.members button').first()).toBeVisible();
  await expect(page.locator('.cand').nth(1).locator('.members')).toHaveCount(0); // 같은 무리의 도감 목록은 한 번만
  await expect(page.locator('.cand').nth(2).locator('.top')).toContainText('도감 사진 없음'); // 채운각에 포인세티아 그림을 붙이지 않음
  await page.setViewportSize({ width: 390, height: 1900 });
  await page.screenshot({ path: 'test-results/konames-species.png' });
  await page.locator('.cand').nth(1).getByRole('button', { name: '이 이름으로 등록' }).click();
  await expect(page.getByRole('heading', { level: 1, name: '루비기노사 고무나무' })).toBeVisible();
  expect((await readStore(page, 'plants'))[0]).toMatchObject({ koName: '루비기노사 고무나무', scientificName: 'Ficus rubiginosa' });
});

test('종을 모르는 결과(속만)도 "무리"로 끝나지 않고 이름을 고를 수 있음', async ({ page }) => {
  await findWith(page, [sp('Peperomia', 0.4)]);
  const c = page.locator('.cand').nth(0);
  await expect(c.locator('.name')).toHaveText('페페로미아');
  await expect(page.getByText('무리')).toHaveCount(0);
  await c.getByRole('button', { name: '더 정확한 이름 고르기' }).click();
  await page.locator('.nm button', { hasText: '줄리아페페' }).click();
  await expect(page.getByRole('heading', { level: 1, name: '줄리아페페' })).toBeVisible();
  expect((await readStore(page, 'plants'))[0]).toMatchObject({ nickname: '줄리아페페', catalogId: 'peperomia-tetragona', nameStatus: 'confirmed' });
});

test('벤자민고무나무 후보에서 화이트 벤자민고무나무로 등록 → 애칭·이름에 쓰이고 관리법은 도감 그대로', async ({ page }) => {
  await findWith(page, [sp('Ficus benjamina', 0.6)]);
  await page.locator('.cand').nth(0).getByRole('button', { name: '더 정확한 이름 고르기' }).click();
  await expect(page.locator('.nm').first()).toContainText('흰 무늬');
  await expect(page.locator('.nm a').first()).toHaveAttribute('href', /^https:\/\/search\.naver\.com\//);
  await page.screenshot({ path: 'test-results/names-sheet.png' });
  await page.locator('.nm button', { hasText: '화이트 벤자민고무나무' }).click();
  await expect(page.getByRole('heading', { level: 1, name: '화이트 벤자민고무나무' })).toBeVisible();
  await expect(page.getByTestId('care-summary')).toBeVisible();
  await page.screenshot({ path: 'test-results/names-plant.png' });
  expect((await readStore(page, 'plants'))[0]).toMatchObject({ varietyKo: '화이트 벤자민고무나무', catalogId: 'ficus-benjamina', scientificName: 'Ficus benjamina' });
});

test('예전에 자동으로 붙은 "○○ 무리" 애칭은 앱을 열면 종 이름으로 바뀌고, 직접 지은 애칭은 그대로', async ({ page }) => {
  const old = (id, nickname, koName, scientificName) => plant({ id, catalogId: null, nickname, nameStatus: 'not_in_catalog', koName, scientificName });
  await seed(page, { plants: [old('a', '고무나무 무리 1', '고무나무 무리', 'Ficus altissima'), old('b', '페페로미아 무리', '페페로미아 무리', 'Peperomia puteolata'), old('c', '거실 나무', '고무나무 무리', 'Ficus altissima')] });
  await page.goto(APP + '#/plants');
  await expect(page.getByText('줄리아페페').first()).toBeVisible();
  await expect(page.getByText('무리')).toHaveCount(0);
  await page.goto(APP + '#/plant/c');
  await expect(page.locator('.hero .ko')).toHaveText('알테시마고무나무');
  const by = Object.fromEntries((await readStore(page, 'plants')).map((p) => [p.id, p.nickname]));
  expect(by).toEqual({ a: '알테시마고무나무', b: '줄리아페페', c: '거실 나무' });
});

test('상세에서 더 정확한 이름 고르기: 자동 애칭은 번호를 맞춰 바뀌고 기록은 그대로', async ({ page }) => {
  await seed(page, { plants: [plant({ id: 'a', nickname: '벤자민고무나무 2', catalogId: 'ficus-benjamina', scientificName: 'Ficus benjamina' })] });
  await page.goto(APP + '#/plant/a');
  await page.locator('.linkcard').filter({ hasText: '더 정확한 이름 고르기' }).click();
  await page.locator('.nm button', { hasText: '무늬 바로크 벤자민' }).click();
  await expect(page.getByRole('heading', { level: 1, name: '무늬 바로크 벤자민' })).toBeVisible();
  await expect(page.locator('.linkcard').filter({ hasText: '더 정확한 이름 고르기' })).toHaveCount(0);
  expect((await readStore(page, 'plants'))[0]).toMatchObject({ id: 'a', varietyKo: '무늬 바로크 벤자민', location: '거실 창가' });
});

test('도감에서 "화이트 벤자민"을 검색해 바로 등록', async ({ page }) => {
  await seed(page);
  await page.goto(APP + '#/catalog');
  await page.locator('#catSearch').fill('화이트 벤자민');
  await page.getByRole('button', { name: '화이트 벤자민고무나무 등록' }).click();
  await expect(page.getByRole('heading', { level: 1, name: '화이트 벤자민고무나무' })).toBeVisible();
});
