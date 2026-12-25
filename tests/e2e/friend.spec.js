// 응원 그림: 행동 뒤와 빈 화면에만 나오고, 증상·독성 화면에는 나오지 않음
import { test, expect } from '@playwright/test';
import { APP, seed, plant, rec } from './helpers.js';

const toast = (page) => page.locator('#toast');

test('물 준 뒤·젖어 있을 때 알맞은 그림, 일반 알림에는 그림 없음', async ({ page }) => {
  await seed(page, { plants: [plant({ id: 'a', nickname: '<b>산</b>' }), plant({ id: 'b', nickname: '둘째' })], records: [rec('a', 20), rec('b', 20)] });
  await page.locator('[data-plant="b"]').getByRole('button', { name: '아직 젖어 있어요' }).click();
  await expect(toast(page).locator('.friend')).toHaveAttribute('data-mood', 'wait');
  await page.locator('[data-plant="a"]').getByRole('button', { name: '물 줬어요' }).click();
  await expect(toast(page).locator('.friend')).toHaveAttribute('data-mood', 'water');
  await expect(page.locator('#toastMsg b')).toHaveText('<b>산</b>, 시원한 한 잔'); // 애칭은 글자 그대로
  await expect(page.getByTestId('all-done').locator('.friend')).toHaveAttribute('data-mood', 'done');
  await expect(page.getByTestId('all-done')).toContainText('오늘 돌봄 끝');
  await page.goto(APP + '#/plant/a');
  await page.getByRole('button', { name: '물 줬어요', exact: true }).click();
  await expect(toast(page)).toContainText('이미 있어요');
  await expect(toast(page).locator('.friend')).toHaveCount(0);
  await expect(toast(page)).not.toHaveClass(/cheer/);
});

test('할 일이 없던 날은 쉬는 날, 증상·독성 화면에는 그림 없음', async ({ page }) => {
  await seed(page, { plants: [plant({ id: 'a' })], records: [rec('a', 1)] });
  await expect(page.getByTestId('all-done')).toContainText('오늘은 쉬는 날');
  await expect(page.getByTestId('all-done').locator('.friend')).toHaveAttribute('data-mood', 'rest');
  for (const h of ['#/plant/a', '#/check/a', '#/check/a?yellow', '#/catalog/monstera-deliciosa']) {
    await page.goto(APP + h);
    await expect(page.locator('main, .view').first()).toBeVisible();
    await expect(page.locator('.view .friend')).toHaveCount(0);
  }
});

test('320px·글자 크게에서도 응원 알림이 넘치지 않음', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await seed(page, { plants: [plant({ id: 'a', nickname: '거실 창가 큰 몬스테라' })], records: [rec('a', 20)], settings: { textSize: 'large' } });
  await page.getByRole('button', { name: '물 줬어요', exact: true }).click();
  await expect(toast(page)).toHaveClass(/on/);
  expect(await page.evaluate(() => { const t = document.querySelector('#toast'); const d = document.documentElement; return [t.scrollWidth - t.clientWidth, d.scrollWidth - d.clientWidth]; })).toEqual([0, 0]);
});
