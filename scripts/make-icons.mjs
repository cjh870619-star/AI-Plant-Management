// public/icons/icon.svg(펼친 노트와 잎) → PNG 아이콘·iOS 시작 이미지. 개발 도구라 결과를 저장소에 포함한다.
// 실행: node scripts/make-icons.mjs (저장소의 Playwright 사용. 다른 크롬을 쓰려면 CHROME=경로)
// - maskable 바탕: 아이콘 바탕과 같은 초록 / 시작 화면 바탕: 앱 바탕 = manifest background_color
import { readFileSync } from 'node:fs';
import { chromium } from '@playwright/test';

const GREEN = '#2F6E4A';
const PAPER = '#F7F8F5';
const out = (name) => new URL(`../public/icons/${name}`, import.meta.url).pathname;
const svg = readFileSync(out('icon.svg'), 'utf8');

const browser = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
async function shot(name, { width, height, scale = 1, bg, size, radius = 0 }) {
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: scale });
  await page.setContent(`<style>body{margin:0;height:${height}px;display:grid;place-items:center;background:${bg}}svg{width:${size}px;height:${size}px;border-radius:${radius}px}</style>${svg}`);
  await page.screenshot({ path: out(name) });
  await page.close();
}
for (const size of [180, 192, 512]) await shot(`icon-${size}.png`, { width: size, height: size, bg: GREEN, size });
// maskable: 안전 영역(80%) 안에 그림이 들어오게
await shot('icon-maskable-512.png', { width: 512, height: 512, bg: GREEN, size: 460 });
// iPhone 6.1형 시작 이미지 1170×2532 (390×844 @3x)
await shot('splash-1170x2532.png', { width: 390, height: 844, scale: 3, bg: PAPER, size: 180, radius: 40 });
await browser.close();
