// 물 주기 근거, 증상별 안내, 이름으로 등록, 위치별 보기, 글자 크게, 홈 화면 추가 안내
import { test, expect } from '@playwright/test';
import { APP, seed, plant, rec } from './helpers.js';

const IOS = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';
const AND = 'Mozilla/5.0 (Linux; Android 15; SM-S921N) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36';
const noOverflow = async (page) => expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);

test('물 주기 근거: 식물 화면과 도감에서 기관과 원문을 볼 수 있음', async ({ page }) => {
  await seed(page, { plants: [plant({ id: 'p1' })], records: [rec('p1', 1)] });
  await page.goto(APP + '#/plant/p1');
  await expect(page.getByTestId('basis')).toContainText('근거 농촌진흥청, ');
  await page.getByTestId('basis').click();
  const sheet = page.locator('#sheet');
  await expect(sheet).toContainText('물 주기 근거');
  await expect(sheet.getByRole('link', { name: '미네소타대' })).toHaveAttribute('href', /^https:\/\/extension\.umn\.edu\//);
  await page.goto(APP + '#/catalog/epipremnum-aureum');
  await expect(page.locator('.seasons em')).toHaveCount(4);
  await page.getByTestId('basis').click();
  await expect(sheet).toContainText('추정');
  await page.goto(APP + '#/settings');
  await expect(page.locator('#view')).toContainText('전문가 감수를 받은 정보는 아니에요');
});

test('도감 검색: 쉼표가 끼지 않고, 도감 밖 식물은 이름으로 등록', async ({ page }) => {
  await seed(page, {});
  await page.goto(APP + '#/catalog');
  await page.locator('#catSearch').fill('고무나무');
  await expect(page.locator('#catList > .cat').first()).toBeVisible();
  expect(await page.locator('#catList').evaluate((el) => [...el.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent.trim()).join(''))).toBe('');
  await page.locator('#catSearch').fill('알로카시아');
  await page.getByTestId('byname').getByRole('button', { name: /^알로카시아.* 등록$/ }).first().click();
  await expect(page.getByRole('heading', { level: 1 })).toContainText('알로카시아');
  await expect(page.locator('#view')).toContainText('임시로 7일마다 확인');
  await page.goto(APP + '#/catalog');
  await page.locator('#catSearch').fill('<b>우리 집 풀</b>');
  await page.getByTestId('byname').getByRole('button').click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('<b>우리 집 풀</b>');
});

test('이름 다시 정하기에서도 도감 밖 이름을 고를 수 있고 기록은 그대로', async ({ page }) => {
  await seed(page, { plants: [plant({ id: 'p1', nickname: '초록이', catalogId: null, nameStatus: 'unknown', scientificName: null })], records: [rec('p1', 2)] });
  await page.goto(APP + '#/plant/p1');
  await page.getByRole('button', { name: '정보 바꾸기' }).click();
  await page.getByRole('button', { name: '식물 이름 다시 정하기' }).click();
  await page.locator('#catSearch').fill('백량금');
  await page.getByTestId('byname').getByRole('button', { name: /정하기$/ }).first().click();
  await expect(page.getByRole('heading', { level: 1, name: '초록이' })).toBeVisible();
  await expect(page.locator('.hero .ko')).toContainText('백량금');
  await expect(page.locator('.timeline')).toContainText('물 줬어요');
});

test('증상별 안내: 기록과 맞는 원인이 맨 위, 메모로 남기고 뒤로 돌아오기', async ({ page }) => {
  await seed(page, { plants: [plant({ id: 'p1' })], records: [rec('p1', 20)] });
  await page.goto(APP + '#/plant/p1');
  await page.getByRole('button', { name: /잎이나 줄기가 이상할 때/ }).click();
  await page.getByRole('button', { name: '잎이 노래져요' }).click();
  const first = page.locator('.cause').first();
  await expect(first).toHaveAttribute('data-cause', 'underwater');
  await expect(first).toContainText('마지막으로 물 준 지 20일 됐어요');
  await page.getByRole('button', { name: '이 증상 기록해 두기' }).click();
  await expect(page.locator('#recMemo')).toHaveValue('잎이 노래져요');
  await page.getByRole('button', { name: '저장', exact: true }).click();
  await page.locator('.nav .back').click();
  await expect(page.getByRole('heading', { name: '어떤 모습인가요?' })).toBeVisible();
  await page.locator('.nav .back').click();
  await expect(page.locator('.timeline')).toContainText('잎이 노래져요');
});

test('위치별 보기: 거르고, 한꺼번에 물 주고, 되돌리기', async ({ page }) => {
  await seed(page, { plants: [plant({ id: 'a', nickname: '하나' }), plant({ id: 'b', nickname: '둘' }), plant({ id: 'c', nickname: '셋', location: '베란다' })], records: [rec('a', 0), rec('b', 2), rec('c', 2)] });
  await page.goto(APP + '#/plants');
  await page.getByTestId('places').getByRole('button', { name: '거실 창가 2' }).click();
  await expect(page.locator('.tile')).toHaveCount(2);
  await page.getByRole('button', { name: '여기 1개 모두 물 줬어요' }).click();
  await page.getByRole('button', { name: '모두 줬어요' }).click();
  await expect(page.locator('.place-all')).toHaveCount(0);
  await expect(page.locator('#toastMsg')).toContainText('1개 식물에 물 준 날을 기록했어요');
  await page.locator('#toastBtn').click();
  await expect(page.locator('.place-all')).toBeVisible();
  await page.goto(APP + '#/plant/c');
  await page.getByRole('button', { name: '정보 바꾸기' }).click();
  await page.locator('.places').getByRole('button', { name: '거실 창가' }).click();
  await page.getByRole('button', { name: '저장', exact: true }).click();
  await expect(page.locator('.hero .where')).toHaveText('거실 창가');
});

test('글자 크게: 글자가 커지고 다시 열어도 남으며, 좁은 화면에서 넘치지 않음', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await seed(page, { plants: [plant({ id: 'p1' }), plant({ id: 'p2', nickname: '두번째', location: '베란다' })], records: [rec('p1', 20)] });
  await page.goto(APP + '#/settings');
  const label = page.locator('.set-row .k').first();
  await expect(label).toHaveCSS('font-size', '16px');
  await page.getByRole('button', { name: '크게' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-text', 'large');
  await expect(label).toHaveCSS('font-size', '19.2px');
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-text', 'large');
  for (const h of ['#/today', '#/plants', '#/plant/p1', '#/check/p1', '#/check/p1?yellow', '#/catalog', '#/catalog/monstera-deliciosa', '#/settings', '#/add']) {
    await page.goto(APP + h);
    await page.waitForTimeout(80);
    await noOverflow(page);
  }
});

test.describe('홈 화면 추가 안내', () => {
  test('컴퓨터에는 보이지 않음', async ({ page }) => {
    await seed(page, { plants: [plant()] });
    await expect(page.getByTestId('install')).toHaveCount(0);
  });
  test('아이폰: 기록이 있으면 백업으로 옮기는 순서까지, 나중에를 누르면 쉼', async ({ browser }) => {
    const ctx = await browser.newContext({ userAgent: IOS, viewport: { width: 390, height: 844 }, hasTouch: true });
    const page = await ctx.newPage();
    await seed(page, { plants: [plant()] });
    await page.getByTestId('install').getByRole('button', { name: '방법 보기' }).click();
    await expect(page.locator('.steps li')).toHaveCount(5);
    await expect(page.locator('#sheet').getByRole('button', { name: '백업 파일 만들기' })).toBeVisible();
    await page.locator('#sheet').getByRole('button', { name: '닫기' }).click();
    await page.getByRole('button', { name: '나중에' }).click();
    await expect(page.getByTestId('install')).toHaveCount(0);
    await page.goto(APP + '#/settings');
    await expect(page.locator('.keep')).toContainText('7일 동안');
    await ctx.close();
  });
  test('안드로이드: 크롬의 설치 창을 띄우고, 추가하면 안내를 거둠', async ({ browser }) => {
    const ctx = await browser.newContext({ userAgent: AND, viewport: { width: 390, height: 844 }, hasTouch: true });
    const page = await ctx.newPage();
    await seed(page, { plants: [plant()] });
    await page.evaluate(() => {
      const e = new Event('beforeinstallprompt', { cancelable: true });
      e.prompt = () => { window.__asked = true; };
      e.userChoice = Promise.resolve({ outcome: 'accepted' });
      dispatchEvent(e);
    });
    await page.getByTestId('install').getByRole('button', { name: '추가하기' }).click();
    await expect(page.getByTestId('install')).toHaveCount(0);
    expect(await page.evaluate(() => window.__asked)).toBe(true);
    await ctx.close();
  });
});

test('이름만 등록해 둔 식물이 도감에 들어오면 한 번에 연결, 기록·애칭은 그대로', async ({ page }) => {
  await seed(page, { plants: [plant({ id: 'p1', nickname: '창가 나무', catalogId: null, nameStatus: 'not_in_catalog', scientificName: 'Olea europaea', koName: '올리브나무' })], records: [rec('p1', 2)] });
  await page.goto(APP + '#/plant/p1');
  await page.getByTestId('now-in-catalog').getByRole('button', { name: '도감과 연결하기' }).click();
  await expect(page.getByTestId('care-summary')).toBeVisible();
  await expect(page.getByRole('heading', { level: 1, name: '창가 나무' })).toBeVisible();
  await expect(page.locator('.hero .ko')).toHaveText('올리브나무');
  await expect(page.locator('.timeline')).toContainText('물 줬어요');
  await expect(page.getByTestId('now-in-catalog')).toHaveCount(0);
});
