// 홈 화면 추가 안내: 어떤 안내를 보여 줄지만 정한다(화면은 app.js).
// 아이폰 사파리는 7일 동안 열지 않은 사이트의 저장 기록을 지울 수 있고, 홈 화면에 추가한 앱은 예외다(WebKit, https://webkit.org/tracking-prevention/ 2026-12-25 확인).
// 홈 화면 앱은 사파리와 저장 공간이 따로라, 이미 적은 기록은 백업 파일로 옮겨야 한다.
export const INSTALL_SNOOZE_DAYS = 14; // '나중에'를 누르면 쉬는 날수 [가정]

const IN_APP = /KAKAOTALK|NAVER\(inapp|Instagram|FBAN|FBAV|Line\/|DaumApps/i;

/** @returns {'installed'|'inapp'|'ios'|'android'|'other'} */
export function installKind({ ua = '', touchPoints = 0, standalone = false } = {}) {
  if (standalone) return 'installed';
  if (IN_APP.test(ua)) return 'inapp';
  if (/iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && touchPoints > 1)) return 'ios';
  if (/Android/i.test(ua)) return 'android';
  return 'other';
}
export const isStandalone = (win) => win.navigator.standalone === true || !!win.matchMedia?.('(display-mode: standalone)').matches;
