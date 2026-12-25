// 1차 개선(2026-12-22): 고정 머리말, 휴대폰 뒤로 가기, 오늘 화면 순서, 마지막으로 물 준 날, 기록 접기
import { test, expect } from '@playwright/test';
import { APP, seed, plant, rec, readStore, kstToday, expectInFirstScreen } from './helpers.js';

const three = () => ({ plants: [plant({ id: 'p1' }), plant({ id: 'p2', nickname: '둘' }), plant({ id: 'p3', nickname: '셋' })], records: [rec('p1', 14), rec('p2', 13), rec('p3', 1)] });

for (const [w, h] of [[375, 667], [360, 740]]) {
  test.describe(`${w}×${h}`, () => {
    test.use({ viewport: { width: w, height: h } });
    test('하위 화면은 끝까지 내려도 뒤로 단추와 이름이 보임', async ({ page }) => {
      await seed(page, three());
      for (const [hash, name] of [['#/plant/p1', '몬디'], ['#/catalog/monstera-deliciosa', '몬스테라'], ['#/settings', '설정·백업']]) {
        await page.goto(APP + hash);
        await page.evaluate(() => scrollTo(0, 99999));
        await expect(page.locator('.nav .title')).toHaveText(name);
        await expect(page.locator('.nav .title')).toHaveCSS('opacity', '1');
        const box = await page.locator('.nav .back').boundingBox();
        expect(box.y).toBeGreaterThanOrEqual(0);
        expect(box.y + box.height).toBeLessThan(110);
      }
    });
    test('오늘: 첫 식물 카드 두 장이 스크롤 없이 온전히 보이고, 이름 찾기는 그 아래', async ({ page }) => {
      await seed(page, three());
      await expect(page.locator('.tcard')).toHaveCount(2);
      await expectInFirstScreen(page, page.locator('.tcard').nth(0));
      await expectInFirstScreen(page, page.locator('.tcard').nth(1));
      const [card, finder] = [await page.locator('.tcard').nth(1).boundingBox(), await page.locator('.finder').boundingBox()];
      expect(finder.y).toBeGreaterThan(card.y + card.height);
    });
    test('도감 목록: 꺾쇠가 모두 같은 세로선', async ({ page }) => {
      await seed(page);
      await page.goto(APP + '#/catalog');
      const xs = await page.locator('.cat > .ic').evaluateAll((els) => [...new Set(els.map((e) => Math.round(e.getBoundingClientRect().right)))]);
      expect(xs).toHaveLength(1);
    });
  });
}

test('시트가 열린 채 휴대폰 뒤로 가기 → 시트만 닫히고, 한 번 더 누르면 앞 화면', async ({ page }) => {
  await seed(page, three());
  await page.locator('.tab[data-tab=plants]').click();
  await page.locator('.tile[data-arg=p1]').click();
  await page.locator('.cycle .btn').click();
  await expect(page.locator('#sheet')).toHaveClass(/on/);
  await page.goBack();
  await expect(page.locator('#sheet')).not.toHaveClass(/on/);
  expect(page.url()).toContain('#/plant/p1');
  await page.goBack();
  await expect(page.getByRole('heading', { level: 1, name: '내 식물' })).toBeVisible();
});

test('시트를 저장이나 바깥 누르기로 닫아도 뒤로 가기는 한 번에 앞 화면', async ({ page }) => {
  await seed(page, three());
  await page.locator('.tab[data-tab=plants]').click();
  await page.locator('.tile[data-arg=p1]').click();
  await page.locator('.cycle .btn').click();
  await page.getByRole('button', { name: '저장' }).click();
  await expect(page.locator('#toast')).toContainText('마다 확인하도록');
  await page.locator('.cycle .btn').click();
  await page.locator('#scrim').click({ position: { x: 20, y: 20 } });
  await expect(page.locator('#sheet')).not.toHaveClass(/on/);
  await page.locator('.nav .back').click();
  await expect(page.getByRole('heading', { level: 1, name: '내 식물' })).toBeVisible();
});

test('식물 지우기: 시트 → 확인 창 → 목록으로, 뒤로 가도 지운 식물로 막히지 않음', async ({ page }) => {
  await seed(page, three());
  await page.locator('.tab[data-tab=plants]').click();
  await page.locator('.tile[data-arg=p1]').click();
  await page.locator('.where').click();
  await page.getByRole('button', { name: '이 식물 지우기' }).click();
  await page.getByRole('button', { name: '지우기', exact: true }).click();
  await expect(page.locator('#toast')).toContainText('식물을 지웠어요');
  await expect(page.locator('.tile:not(.add)')).toHaveCount(2);
  expect((await readStore(page, 'plants')).length).toBe(2);
});

test('새로 등록 → 마지막으로 물 준 날 고르기 → 그 날짜로 기록, 되돌리기', async ({ page }) => {
  await seed(page);
  await page.goto(APP + '#/catalog/monstera-deliciosa');
  await page.getByRole('button', { name: '내 식물로 등록' }).click();
  await page.getByTestId('last-water').getByRole('button', { name: '3일 전' }).click();
  await expect(page.locator('#toast')).toContainText('물 준 날을 기록했어요');
  await expect(page.locator('.waterbar')).toBeVisible();
  const recs = await readStore(page, 'records');
  expect(recs).toHaveLength(1);
  expect(recs[0]).toMatchObject({ type: 'water', date: kstToday(-3) });
  await page.getByRole('button', { name: '되돌리기' }).click();
  await expect(page.getByTestId('last-water')).toBeVisible();
  expect(await readStore(page, 'records')).toHaveLength(0);
});

test('기록이 많으면 최근 5개만, 더 보기로 전부', async ({ page }) => {
  await seed(page, { plants: [plant({ id: 'p1' })], records: Array.from({ length: 12 }, (_, i) => rec('p1', i * 5 + 1)) });
  await page.goto(APP + '#/plant/p1');
  await expect(page.locator('.tl')).toHaveCount(5);
  await page.getByRole('button', { name: '이전 기록 7개 더 보기' }).click();
  await expect(page.locator('.tl')).toHaveCount(12);
});

test.describe('안드로이드', () => {
  test.use({ userAgent: 'Mozilla/5.0 (Linux; Android 16; SM-S931N) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36' });
  test('아이폰 전용 안내가 나오지 않음', async ({ page }) => {
    await seed(page);
    for (const h of ['#/add', '#/settings']) {
      await page.goto(APP + h);
      for (const d of await page.locator('details summary').all()) await d.click();
      await expect(page.locator('#view')).not.toContainText('아이폰');
    }
  });
});
