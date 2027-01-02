// 독립 코드 리뷰(2026-12-28)에서 찾은 문제가 되풀이되지 않는지
import { test, expect } from '@playwright/test';
import { APP, DEV, DEMO, FIX, seed, plant, rec, readStore, kstToday } from './helpers.js';

const PHOTO = FIX + 'plant-1600x1200.jpg';
const three = () => ['가', '나', '다'].map((n, i) => plant({ id: 'p' + i, nickname: n }));
const pick = async (page, loc, files) => { const [ch] = await Promise.all([page.waitForEvent('filechooser'), loc.click()]); await ch.setFiles(files); };
const answer = { results: [{ score: 0.9, species: { scientificNameWithoutAuthor: 'Euphorbia milii', genus: { scientificNameWithoutAuthor: 'Euphorbia' }, family: { scientificNameWithoutAuthor: 'X' }, commonNames: [] } }], remainingIdentificationRequests: 400, version: 't' };
const cors = { 'access-control-allow-origin': '*' };

for (const ms of [0, 150, 300]) {
  test(`'물 줬어요'를 ${ms}ms 간격으로 두 번 눌러도 다음 식물에는 적지 않음`, async ({ page }) => {
    await seed(page, { plants: three(), records: [0, 1, 2].map((i) => rec('p' + i, 20 + i)) });
    const b = await page.locator('.tcard.big [data-act=water]').boundingBox();
    const [x, y] = [b.x + b.width / 2, b.y + b.height / 2];
    await page.mouse.click(x, y);
    await page.waitForTimeout(ms);
    await page.mouse.click(x, y);
    await page.waitForTimeout(500);
    const done = async () => (await readStore(page, 'records')).filter((r) => r.date === kstToday()).length;
    expect(await done()).toBe(1);
    await page.waitForTimeout(400); // 잠시 뒤에는 다음 식물을 같은 자리에서 누를 수 있음
    await page.mouse.click(x, y);
    await expect.poll(done).toBe(2);
  });
}

test('등록·기록 저장을 연달아 눌러도 하나만 생김', async ({ page }) => {
  await seed(page);
  await page.goto(APP + '#/catalog/monstera-deliciosa');
  await page.locator('[data-act=reg-catalog]').evaluate((e) => { e.click(); e.click(); });
  await expect(page.locator('.hero')).toBeVisible();
  await page.locator('.row-btns [data-act=sheet-record]').click();
  await page.locator('[data-act=rec-type][data-arg=fertilizer]').click();
  await page.locator('[data-act=save-record]').evaluate((e) => { e.click(); e.click(); });
  await expect(page.locator('#toast')).toContainText('기록했어요');
  expect(await readStore(page, 'plants')).toHaveLength(1);
  expect(await readStore(page, 'records')).toHaveLength(1);
});

test('백업한 적이 없고 식물이 3개 이상이면 오늘 화면에서 알림', async ({ page }) => {
  await seed(page, { plants: three().slice(0, 2) });
  await expect(page.locator('.band')).toHaveCount(0);
  await seed(page, { plants: three() });
  await expect(page.locator('.band')).toContainText('아직 백업한 적이 없어요');
  await seed(page, { plants: three(), settings: { lastBackupAt: new Date().toISOString() } });
  await expect(page.locator('.band')).toHaveCount(0);
});

test('백업 파일을 만들지 못하면 알리고, 백업한 날로 적지 않음. 만들면 적음', async ({ page }) => {
  await seed(page, { plants: three() });
  await page.goto(APP + '#/settings');
  await page.evaluate(() => { const o = JSON.stringify; window.__o = o; JSON.stringify = (v, ...a) => { if (v?.format) throw new RangeError('Invalid string length'); return o(v, ...a); }; });
  await page.locator('[data-act=export]').click();
  await expect(page.locator('#dialog')).toContainText('백업 파일 만들기 실패');
  expect((await readStore(page, 'settings')).some((s) => s.key === 'lastBackupAt')).toBe(false);
  await page.waitForTimeout(500); // 누른 직후 같은 자리에 올라온 단추는 0.4초 동안 받지 않음(두 번 누르기 방지)
  await page.locator('#dialog [data-act=close-overlay]').click();
  await expect(page.getByTestId('last-backup')).toHaveText('아직 없어요');
  await page.evaluate(() => { JSON.stringify = window.__o; });
  const [d] = await Promise.all([page.waitForEvent('download'), page.locator('[data-act=export]').click()]);
  expect(d.suggestedFilename()).toMatch(/^plant-note-backup-/);
  await expect(page.getByTestId('last-backup')).toContainText('0일 전');
});

test('이름을 찾는 동안 다른 화면에서 쓰던 메모를 지키고, 결과는 이름 찾기에서 이어 봄', async ({ page }) => {
  await seed(page, { plants: [plant({ id: 'p0' })], records: [rec('p0', 3)] }, DEV);
  let release;
  const wait = new Promise((r) => { release = r; });
  await page.route('https://my-api.plantnet.org/**', async (r) => { await wait; await r.fulfill({ json: answer, headers: cors }); });
  await pick(page, page.locator('[data-tab=find]'), PHOTO);
  await page.locator('[data-act=identify]').click();
  await page.locator('[data-tab=plants]').click();
  await page.locator('.tile[data-arg=p0]').click();
  await page.locator('.row-btns [data-act=sheet-edit]').click();
  await page.fill('#edMemo', '길게 쓰던 메모');
  release();
  await expect(page.locator('#toast')).toContainText('이름 후보를 찾았어요');
  await expect(page).toHaveURL(/#\/plant\/p0/);
  await page.locator('[data-act=save-edit]').click();
  await expect(page.locator('.memo-box')).toHaveText('길게 쓰던 메모');
  await page.locator('[data-tab=find]').click();
  await expect(page).toHaveURL(/#\/find\/result/);
  await expect(page.locator('.cand .name').first()).toHaveText('꽃기린');
});

test('여러 장 등록이 한도로 멈추면 찾지 않은 사진은 남아, 다음에 이어서 찾음', async ({ page }) => {
  await seed(page, {}, DEV);
  let n = 0;
  let open = false;
  await page.route('https://my-api.plantnet.org/**', (r) => { n += 1; return open || n <= 2 ? r.fulfill({ json: answer, headers: cors }) : r.fulfill({ status: 429, json: {}, headers: cors }); });
  await page.goto(DEV + '#/add');
  await pick(page, page.locator('[data-act=bulk-start]'), Array(8).fill(PHOTO));
  await page.locator('[data-act=bulk-run]').click();
  await page.locator('[data-act=bulk-review]').click();
  await expect(page.locator('.bg[data-group=wait] h2')).toHaveText('아직 찾지 않은 사진 6장');
  await page.getByRole('button', { name: '식물 2개 등록' }).click();
  await expect(page.locator('#toast')).toContainText('아직 찾지 않은 사진 6장');
  await page.locator('[data-tab=find]').click();
  await expect(page.locator('.bulk-grid .bt')).toHaveCount(6);
  await expect(page.getByText('아직 찾지 않은 사진이에요.')).toBeVisible();
  // 다음 날 한도가 풀린 것으로
  open = true;
  await page.clock.setSystemTime(Date.now() + 25 * 3600e3);
  await page.locator('[data-tab=today]').click();
  await page.locator('[data-tab=find]').click();
  await page.getByRole('button', { name: '남은 6장 이어서 찾기' }).click();
  await page.getByRole('button', { name: '식물 6개 등록' }).click();
  await expect(page.locator('#toast')).toContainText('식물 6개를 등록했어요');
  expect(await readStore(page, 'plants')).toHaveLength(8);
});

test('같은 날 물 메모는 이어 적고, 지난 날짜의 물 기록은 미룬 것을 풀지 않음', async ({ page }) => {
  await seed(page, { plants: [plant({ id: 'p0', water: { override: null, snoozeUntil: kstToday(2) } })], records: [rec('p0', 15, 'water', '첫 메모'), rec('p0', 0, 'check_wet')] });
  await page.goto(APP + '#/plant/p0');
  for (const [d, memo] of [[-15, '둘째 메모'], [-25, '']]) {
    await page.locator('.row-btns [data-act=sheet-record]').click();
    await page.fill('#recDate', kstToday(d));
    await page.fill('#recMemo', memo);
    await page.locator('[data-act=save-record]').click();
    await expect(page.locator('#sheet')).not.toHaveClass(/on/);
    await page.waitForTimeout(650);
  }
  const recs = await readStore(page, 'records');
  expect(recs).toHaveLength(3);
  expect(recs.find((r) => r.date === kstToday(-15)).note).toBe('첫 메모\n둘째 메모');
  expect((await readStore(page, 'plants'))[0].water.snoozeUntil).toBe(kstToday(2));
});

test('저장소를 못 열면 앱에 돌아와도 빈 첫 화면이 아니라 복구 화면', async ({ page }) => {
  await page.addInitScript(() => { IDBFactory.prototype.open = () => { const r = {}; setTimeout(() => { r.error = new DOMException('x', 'UnknownError'); r.onerror?.(); }); return r; }; });
  await page.goto(APP);
  await expect(page.getByTestId('recovery')).toBeVisible();
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await page.locator('[data-tab=plants]').click();
  await expect(page.getByTestId('recovery')).toBeVisible();
  await page.getByRole('button', { name: '설정·백업 열기' }).click();
  await expect(page.getByText('마지막 백업')).toBeVisible();
});

test("직접 지은 '몬스테라 무리' 애칭은 그대로", async ({ page }) => {
  await seed(page, { plants: [plant({ id: 'p0' })], records: [rec('p0', 3)] });
  await page.goto(APP + '#/plant/p0');
  await page.locator('.row-btns [data-act=sheet-edit]').click();
  await page.fill('#edNick', '몬스테라 무리');
  await page.locator('[data-act=save-edit]').click();
  await expect(page.locator('h1')).toHaveText('몬스테라 무리');
  await page.reload();
  await expect(page.locator('h1')).toHaveText('몬스테라 무리');
});

test('백업을 불러오면 저장 공간 유지를 요청하고, 옛 백업의 자동 이름은 고침', async ({ page }) => {
  await page.addInitScript(() => { StorageManager.prototype.persist = async () => { window.__persist = true; return true; }; });
  await seed(page);
  const file = { format: 'plant-note-backup', formatVersion: 1, appVersion: '0.4.0', plants: [plant({ id: 'p0', nickname: '몬스테라 무리' })], records: [], photos: [], settings: {} };
  await page.goto(APP + '#/settings');
  await pick(page, page.locator('[data-act=import]'), { name: 'a.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(file)) });
  await page.locator('[data-act=import-merge]').click();
  await expect(page.locator('#toast')).toContainText('불러왔어요');
  expect((await readStore(page, 'plants'))[0].nickname).toBe('몬스테라');
  expect(await page.evaluate(() => window.__persist)).toBe(true);
});

test("사진으로 등록한 뒤 '뒤로'는 빈 사진 화면을 건너뜀. 도감에서 고른 식물에는 앞 사진의 결과를 붙이지 않음", async ({ page }) => {
  await seed(page, { settings: DEMO });
  await pick(page, page.locator('[data-tab=find]'), PHOTO);
  await page.locator('[data-act=identify]').click();
  await expect(page.locator('.cand').first()).toBeVisible();
  await page.locator('[data-tab=catalog]').click();
  await page.locator('.cat', { hasText: '호야' }).click();
  await page.locator('[data-act=reg-catalog]').click();
  await expect(page.locator('.hero')).toBeVisible();
  expect((await readStore(page, 'plants'))[0].idHistory).toEqual([]);
  await page.locator('[data-tab=today]').click();
  await pick(page, page.locator('[data-tab=find]'), PHOTO);
  await page.locator('[data-act=identify]').click();
  await page.locator('[data-act=reg-cand]').first().click();
  await expect(page.locator('.hero')).toBeVisible();
  await page.locator('.nav .back').click();
  await expect(page).toHaveURL(/#\/today/);
  expect((await readStore(page, 'plants')).filter((p) => p.idHistory.length)).toHaveLength(1);
});

test('대표 사진을 바꾸다 저장에 실패하면 옛 사진이 그대로 남음', async ({ page }) => {
  await seed(page, { settings: DEMO });
  await pick(page, page.locator('[data-tab=find]'), PHOTO);
  await page.locator('[data-act=identify]').click();
  await page.locator('[data-act=reg-cand]').first().click();
  await expect(page.locator('.hero')).toBeVisible();
  const old = (await readStore(page, 'plants'))[0].photoId;
  expect(old).toBeTruthy();
  const change = async () => { await page.locator('.row-btns [data-act=sheet-edit]').click(); await pick(page, page.locator('[data-act=change-photo]'), PHOTO); };
  await page.evaluate(() => { const o = IDBObjectStore.prototype.put; window.__put = o; IDBObjectStore.prototype.put = function (v) { if (this.name === 'plants') throw new DOMException('x', 'QuotaExceededError'); return o.call(this, v); }; });
  await change();
  await expect(page.locator('#toast')).toContainText('저장 공간이 부족해요');
  expect((await readStore(page, 'photos')).map((p) => p.id)).toEqual([old]);
  await page.evaluate(() => { IDBObjectStore.prototype.put = window.__put; });
  await page.locator('#sheet [data-act=change-photo]').isVisible();
  await pick(page, page.locator('[data-act=change-photo]'), PHOTO);
  await expect(page.locator('#toast')).toContainText('대표 사진을 바꿨어요');
  const photos = (await readStore(page, 'photos')).map((p) => p.id);
  expect(photos).toEqual([(await readStore(page, 'plants'))[0].photoId]);
  expect(photos).not.toEqual([old]);
});
