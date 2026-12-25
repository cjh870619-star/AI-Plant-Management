// 비료·분갈이 때 알려 주기(2026-12-24)
import { test, expect } from '@playwright/test';
import { APP, seed, plant, readStore } from './helpers.js';
const at = (page, ymd) => page.clock.setFixedTime(new Date(ymd + 'T03:00:00Z'));
const P = (id, over = {}) => plant({ id, nickname: id, acquiredAt: '2026-01-10', createdAt: '2026-01-10T03:00:00Z', ...over });

test('비료 때: 기록하면 사라지고, 되돌리면 다시 나옴', async ({ page }) => {
  await at(page, '2026-05-10');
  await seed(page, { plants: [P('a')] });
  const card = page.getByTestId('care-fertilizer');
  await expect(card).toContainText('한 달에 한 번');
  await expect(page.getByTestId('care-repot')).toHaveCount(0);
  await card.getByRole('button', { name: '비료 줬어요' }).click();
  await expect(card).toHaveCount(0);
  expect(await readStore(page, 'records')).toMatchObject([{ plantId: 'a', type: 'fertilizer', date: '2026-05-10' }]);
  await page.locator('#toastBtn').click();
  await expect(card).toBeVisible();
  expect(await readStore(page, 'records')).toEqual([]);
});
test('넘기면 다시 열어도 나오지 않다가 때가 되면 다시 나옴', async ({ page }) => {
  await at(page, '2026-05-10');
  await seed(page, { plants: [P('a')] });
  await page.getByRole('button', { name: '이번엔 넘기기' }).click();
  await expect(page.getByTestId('care-fertilizer')).toHaveCount(0);
  await page.reload();
  await expect(page.locator('.tcard')).toBeVisible();
  await expect(page.getByTestId('care-fertilizer')).toHaveCount(0);
  await at(page, '2026-06-10');
  await page.reload();
  await expect(page.getByTestId('care-fertilizer')).toBeVisible();
});
test('분갈이 때: 식물 화면에서 기록하면 다음 때가 바뀜', async ({ page }) => {
  await at(page, '2026-04-10');
  await seed(page, { plants: [P('a', { acquiredAt: '2024-01-10' })] });
  await expect(page.getByTestId('care-repot')).toBeVisible();
  await expect(page.getByTestId('care-fertilizer')).toHaveCount(0); // 분갈이에 답하기 전에는 비료를 권하지 않음
  await page.goto(APP + '#/plant/a');
  const plan = page.getByTestId('plan-repot');
  await expect(plan).toContainText('지금이 좋은 때예요');
  await plan.getByRole('button', { name: '분갈이했어요' }).click();
  await expect(plan).toContainText('다음은 2028년 3월쯤');
  await expect(plan).toContainText('마지막 기록 2026년 4월 10일');
  await expect(page.getByTestId('plan-fertilizer')).toContainText('다음은 5월 22일쯤');
});
test('겨울에는 겨울에 자라는 시클라멘만 나오고, 이름 모르는 식물은 빠짐', async ({ page }) => {
  await at(page, '2026-12-24');
  await seed(page, { plants: [P('몬디'), P('시클', { catalogId: 'cyclamen-persicum' }), P('모름', { catalogId: null, nameStatus: 'unknown', scientificName: null })] });
  await expect(page.locator('.cd')).toHaveCount(1);
  await expect(page.locator('.cd')).toContainText('시클');
});
test('여러 개면 3개만 먼저 보이고 펼칠 수 있음', async ({ page }) => {
  await at(page, '2026-05-10');
  await seed(page, { plants: ['a', 'b', 'c', 'd', 'e'].map((x) => P(x)) });
  await expect(page.locator('.cd')).toHaveCount(3);
  await page.getByRole('button', { name: '2개 더 보기' }).click();
  await expect(page.locator('.cd')).toHaveCount(5);
});
