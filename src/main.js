import './fonts.css';
import './styles.css';
import './app.css';
import { start, canReload } from './app.js';

const preview = !!window.__PN_PREVIEW__;
start({ preview }).catch((e) => {
  console.error(e);
  document.getElementById('app').textContent = '앱을 여는 중 문제가 생겼어요. 새로 고침해 주세요.';
});

// 서비스워커(오프라인). 단일 미리보기 파일에서는 등록하지 않음.
if (!preview && import.meta.env.PROD && 'serviceWorker' in navigator) {
  const sw = navigator.serviceWorker;
  let hadOld = !!sw.controller; // 처음 설치할 때는 다시 열지 않음
  let fresh = false;
  const reload = () => { if (fresh && canReload()) location.reload(); };
  sw.addEventListener('controllerchange', () => { fresh = hadOld; hadOld = true; reload(); });
  addEventListener('hashchange', () => setTimeout(reload, 300));
  addEventListener('load', () => sw.register('./sw.js', { scope: './', updateViaCache: 'none' }).then((reg) => {
    // 앱을 켜 둔 채 며칠 쓰는 경우가 많아, 돌아올 때마다 새 버전을 확인함
    document.addEventListener('visibilitychange', () => { if (!document.hidden) { reload(); if (navigator.onLine) reg.update().catch(() => {}); } });
  }).catch((e) => console.warn('sw', e)));
}
