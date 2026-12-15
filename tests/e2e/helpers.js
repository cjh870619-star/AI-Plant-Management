// 종단 테스트 공용 도우미
import { expect } from '@playwright/test';

export const APP = 'http://127.0.0.1:4173/plant-note/'; // 운영 빌드(dist)
// 개발 서버: ?mock=<종류>(오류 화면 시연)는 개발 서버에서만 켜짐(보안 S7). 가짜 키 E2E-FAKE-KEY가 들어 있음(playwright.config.js)
export const DEV = 'http://127.0.0.1:5173/';
export const DEMO = { demoMode: true }; // 운영 빌드에서 시연 모드: 설정 스위치와 같은 저장값
export const FIX = new URL('../fixtures/', import.meta.url).pathname;

export const kstToday = (offsetDays = 0) => new Date(Date.now() + 9 * 3600e3 + offsetDays * 86400e3).toISOString().slice(0, 10);

export function plant(over = {}) {
  const now = new Date().toISOString();
  return {
    id: 'p-' + Math.random().toString(36).slice(2, 8), nickname: '몬디', nameStatus: 'confirmed', catalogId: 'monstera-deliciosa',
    scientificName: 'Monstera deliciosa', commonNameRef: null, photoId: null, location: '거실 창가', acquiredAt: kstToday(-30),
    water: { override: null, snoozeUntil: null }, memo: '', idHistory: [], createdAt: now, updatedAt: now, archived: false, ...over,
  };
}
export const rec = (plantId, daysAgo, type = 'water', note = '') => ({ id: 'r-' + Math.random().toString(36).slice(2, 10), plantId, type, date: kstToday(-daysAgo), note, createdAt: new Date().toISOString() });

/** 앱을 한 번 연 뒤 IndexedDB에 직접 넣고 다시 연다(앱 코드에 테스트용 구멍을 만들지 않기 위함) */
export async function seed(page, { plants = [], records = [], settings = {} } = {}, url = APP) {
  // 안전장치: 테스트 중 실제 Pl@ntNet으로 나가는 요청은 모두 끊음(필요한 테스트는 자체 route로 가로챔)
  await page.route('https://my-api.plantnet.org/**', (r) => r.abort());
  await page.goto(url);
  await page.waitForSelector('.tabbar');
  await page.evaluate(async ({ plants, records, settings }) => {
    const db = await new Promise((res, rej) => { const r = indexedDB.open('plant-note'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
    await new Promise((res, rej) => {
      const t = db.transaction(['plants', 'records', 'settings', 'photos'], 'readwrite');
      for (const s of ['plants', 'records', 'photos', 'settings']) t.objectStore(s).clear();
      for (const p of plants) t.objectStore('plants').put(p);
      for (const r of records) t.objectStore('records').put(r);
      for (const [key, value] of Object.entries(settings)) t.objectStore('settings').put({ key, value });
      t.oncomplete = res; t.onerror = () => rej(t.error);
    });
    db.close();
  }, { plants, records, settings });
  await page.goto(url);
  await page.waitForSelector('.tabbar');
}

export async function readStore(page, store) {
  return page.evaluate(async (store) => {
    const db = await new Promise((res) => { const r = indexedDB.open('plant-note'); r.onsuccess = () => res(r.result); });
    const all = await new Promise((res) => { const q = db.transaction([store]).objectStore(store).getAll(); q.onsuccess = () => res(q.result); });
    db.close();
    return all.map((x) => (x.main ? { ...x, main: [...new Uint8Array(x.main)].slice(0, 64), mainLen: x.main.byteLength, thumb: undefined } : x));
  }, store);
}

/** 사용자 조작(탭) 수를 세는 도우미 */
export function tapCounter(page) {
  const c = { n: 0, log: [] };
  c.tap = async (locator, label) => { await locator.click(); c.n += 1; c.log.push(label); };
  c.pick = async (locator, files, label) => {
    const [chooser] = await Promise.all([page.waitForEvent('filechooser'), locator.click()]);
    await chooser.setFiles(files);
    c.n += 1; // 1-2 규칙: 버튼 탭 + 사진 고르기 = 1단계
    c.log.push(label);
  };
  return c;
}

/** 요소 전체가 스크롤 없이 첫 화면(하단 탭 위)에 들어와 있는지 — 위쪽 끝과 아래쪽 끝 모두(QA 중1) */
export async function expectInFirstScreen(page, locator) {
  expect(await page.evaluate(() => scrollY), '스크롤하지 않은 첫 화면').toBe(0);
  const box = await locator.boundingBox();
  const tab = await page.locator('.tabbar').boundingBox();
  expect(box, '요소가 보여야 함').not.toBeNull();
  expect(box.y).toBeGreaterThanOrEqual(0);
  expect(box.y + box.height, '아래 끝이 하단 탭 위').toBeLessThanOrEqual(tab.y);
}

export function trackExternal(page, allowedPrefixes = ['http://127.0.0.1:4173/', 'http://127.0.0.1:5173/', 'data:', 'blob:']) {
  const ext = [];
  page.on('request', (r) => { if (!allowedPrefixes.some((p) => r.url().startsWith(p))) ext.push(r.url()); });
  return ext;
}

export function trackErrors(page) {
  const errs = [];
  page.on('pageerror', (e) => errs.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
  return errs;
}

/** 화면의 글자 요소 대비(WCAG) 측정: 글자를 직접 가진 보이는 요소마다 글자색과 실제 바탕(조상 바탕색을 겹쳐 계산)의 대비.
 *  - 기준은 글자 크기와 상관없이 4.5:1(AA 본문 기준, 큰 글자 완화 없이 엄격히)
 *  - 바탕이 사진·그림(img/svg/그라데이션) 위인 글자는 계산할 수 없어 따로 셈(unknown) */
export async function measureContrast(page, min = 4.5) {
  return page.evaluate((min) => {
    const parse = (s) => {
      let m = /^rgba?\(([^)]+)\)/.exec(s);
      if (m) { const p = m[1].split(/[\s,\/]+/).filter(Boolean).map(Number); return [p[0], p[1], p[2], p.length > 3 ? p[3] : 1]; }
      m = /^color\(srgb ([^)]+)\)/.exec(s);
      if (m) { const p = m[1].split(/[\s\/]+/).filter(Boolean).map(Number); return [p[0] * 255, p[1] * 255, p[2] * 255, p.length > 3 ? p[3] : 1]; }
      return null;
    };
    const over = (top, bot) => { const a = top[3]; return [top[0] * a + bot[0] * (1 - a), top[1] * a + bot[1] * (1 - a), top[2] * a + bot[2] * (1 - a), 1]; };
    const lum = ([r, g, b]) => { const f = (c) => { c /= 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
    const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
    const hex = (c) => '#' + c.slice(0, 3).map((v) => Math.round(v).toString(16).padStart(2, '0')).join('');
    const rootBg = parse(getComputedStyle(document.documentElement).backgroundColor) || [255, 255, 255, 1];
    const bgOf = (el) => {
      const layers = [];
      for (let e = el; e && e.nodeType === 1; e = e.parentElement) {
        const cs = getComputedStyle(e);
        if (cs.backgroundImage !== 'none' && !/^(html|body)$/i.test(e.tagName)) return null; // 그라데이션·그림 바탕
        const c = parse(cs.backgroundColor);
        if (c && c[3] > 0) { layers.push(c); if (c[3] >= 1) break; }
      }
      let bg = rootBg[3] >= 1 ? rootBg : [255, 255, 255, 1];
      for (let i = layers.length - 1; i >= 0; i--) bg = over(layers[i], bg);
      return bg;
    };
    const res = { checked: 0, unknown: 0, unknownAt: [], fails: [], min: Infinity, minAt: '' };
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    const seen = new Set();
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      if (!n.textContent.trim()) continue;
      const el = n.parentElement;
      if (!el || seen.has(el) || el.closest('svg,script,style,noscript,option')) continue;
      seen.add(el);
      const r = el.getBoundingClientRect();
      if (!r.width || !r.height) continue;
      let op = 1, hidden = false;
      for (let e = el; e && e.nodeType === 1; e = e.parentElement) {
        const cs = getComputedStyle(e);
        if (cs.display === 'none' || cs.visibility === 'hidden') { hidden = true; break; }
        op *= parseFloat(cs.opacity);
      }
      if (hidden || op < 0.05) continue;
      // 화면 밖으로 밀려 숨은 시트·토스트(닫힌 상태)는 제외
      if (el.closest('.sheet:not(.on),.toast:not(.on),.dialog:not(.on)')) continue;
      const bg = bgOf(el);
      if (!bg) { res.unknown++; res.unknownAt.push(`${el.tagName.toLowerCase()}.${[...el.classList].join('.')} "${n.textContent.trim().slice(0, 18)}"`); continue; }
      const cs = getComputedStyle(el);
      const fg0 = parse(cs.color); if (!fg0) { res.unknown++; continue; }
      const fg = over([fg0[0], fg0[1], fg0[2], fg0[3] * op], bg);
      const cr = ratio(fg, bg);
      res.checked++;
      const label = `${el.tagName.toLowerCase()}.${[...el.classList].join('.')} "${n.textContent.trim().slice(0, 18)}"`;
      if (cr < res.min) { res.min = cr; res.minAt = `${label} ${hex(fg)}/${hex(bg)}`; }
      if (cr < min) res.fails.push(`${label} ${cr.toFixed(2)} ${hex(fg)}/${hex(bg)}`);
    }
    res.min = Math.round(res.min * 100) / 100;
    return res;
  }, min);
}
