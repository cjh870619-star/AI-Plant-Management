// 전반 점검(2027-01-02)에서 찾은 문제가 되풀이되지 않는지
import { test, expect } from '@playwright/test';
import { APP, seed, plant, rec, readStore, kstToday } from './helpers.js';

test('계절이 바뀐 직후에도 화면의 주기와 다음 확인일이 같은 값으로 계산됨', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2027-03-01T03:00:00Z')); // 한국 3월 1일 낮
  const p = plant({ id: 'p0', nickname: '몬디', createdAt: '2027-01-01T00:00:00.000Z' });
  const water = { id: 'r0', plantId: 'p0', type: 'water', date: '2027-02-25', note: '', createdAt: '2027-02-25T00:00:00.000Z' };
  await seed(page, { plants: [p], records: [water] });
  await page.goto(APP + '#/plant/p0');
  await expect(page.locator('#app')).toContainText('7일마다'); // 봄 주기
  await expect(page.locator('#app')).toContainText('3월 4일'); // 2월 25일 + 7일(겨울 10일이면 3월 7일)
});

test('목록을 내려 본 뒤 휴대폰 뒤로 가기로 돌아오면 보던 자리', async ({ page }) => {
  await seed(page);
  await page.goto(APP + '#/catalog');
  await page.waitForSelector('.tabbar');
  await page.evaluate(() => scrollTo(0, 1500));
  const row = page.locator('[data-act=go][data-arg^="#/catalog/"]').nth(12);
  await row.click();
  await expect(page).toHaveURL(/#\/catalog\/.+/);
  expect(await page.evaluate(() => scrollY)).toBe(0);
  await page.goBack();
  await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(1000);
});

test("'모두 물 줬어요'는 오늘 이미 물 준 식물에 또 적지 않음", async ({ page }) => {
  const plants = ['가', '나'].map((n, i) => plant({ id: 'p' + i, nickname: n }));
  await seed(page, { plants, records: [rec('p0', 20), rec('p1', 20)] });
  await page.evaluate(() => { document.querySelector('.tcard.big [data-act=water]').click(); document.querySelector('[data-act=water-all]')?.click(); });
  await page.waitForTimeout(800);
  const today = (await readStore(page, 'records')).filter((r) => r.type === 'water' && r.date === kstToday());
  const perPlant = today.reduce((m, r) => ({ ...m, [r.plantId]: (m[r.plantId] || 0) + 1 }), {});
  expect(Math.max(...Object.values(perPlant))).toBe(1);
});
