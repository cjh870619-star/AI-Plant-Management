// 식물 노트 화면(E7): S1~S10. 화면 문구는 ui/copy.js(13_copy.md), 외형은 13_mockup.html 기준.
import catalogData from './data/plants.json';
import { PLANTNET_API_KEY, PLANTNET_LANG, APP_VERSION } from './config.js';
import { openDb, requestPersist, storageEstimate } from './lib/db.js';
import { todayKst, kstDateOf, addDays, diffDays, fmtMonthDay, fmtMonthDayDow, fmtFull, fmtTime, isYmd } from './lib/dates.js';
import { computeWater, todayList, applyWatered, applyStillWet, snoozeAfterWater, seasonOf, SEASON_KO, intervalFor, TEMP_INTERVAL, SNOOZE_DAYS, suggestInterval, withSeasonInterval } from './lib/water.js';
import { CARE_KINDS, careOfPlant, skipCareUntil } from './lib/care.js';
import { buildCandidates, catalogFor, matchName, norm, speciesKey } from './lib/match.js';
import { identify, MAX_PHOTOS, ORGANS } from './lib/plantnet.js';
import { processPhoto, PhotoError } from './lib/photo.js';
import { BULK_MAX, CHECK, WAIT, isPending, runBulk, groupItems, targetOf, entryTarget, nicknames } from './lib/bulk.js';
import { exportBackupFiles, parseBackup, combineParsed, importBackup, backupFileName, reencodeBackupPhotos, MAX_FILE_CHARS } from './lib/backup.js';
import { buildIcs } from './lib/ics.js';
import { html, raw, icon } from './ui/html.js';
import { buildKoIndex, lookupKo, searchKo } from './lib/konames.js';
import { SYMPTOMS, SYMPTOM_SOURCES, diagnose } from './lib/symptoms.js';
import { installKind, isStandalone, INSTALL_SNOOZE_DAYS } from './lib/install.js';
import KO_NAMES from './data/ko-names.json';
import VARIETIES from './data/varieties.json';
import { nameOptions, searchVarieties, isAutoNick, fixGroupNames } from './lib/names.js';
import { soundKo } from './lib/sciko.js';
import { T, eul, CATEGORY_KO, DIFF_KO, FILTERS, GENUS_KO } from './ui/copy.js';
import { friend } from './ui/friend.js';
import { SPRITE, artKeyFor } from './ui/sprite.js';

const CAT = catalogData.plants;
// 조회는 Map으로(보안 S2: __proto__·constructor 같은 id가 Object.prototype을 돌려주지 않게)
const CAT_BY_ID = new Map(CAT.map((p) => [p.id, p]));
const KO_IX = buildKoIndex(KO_NAMES);
const NAME_SRC = { catalog: CAT, varieties: VARIETIES.entries, koNames: KO_NAMES.entries };
const CAT_IDS = new Set(CAT_BY_ID.keys());
const SOURCES = new Map(catalogData.sourcesIndex.map((s) => [s.id, s]));
const ROUTE_ID = /^[A-Za-z0-9_-]{1,64}$/;
const ORGAN_KO = { auto: '자동', flower: '꽃', leaf: '잎', fruit: '열매' };
const uid = () => (crypto.randomUUID ? crypto.randomUUID() : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`);
const $ = (sel) => document.querySelector(sel);
const IS_ANDROID = /Android/i.test(navigator.userAgent);
const INSTALL = installKind({ ua: navigator.userAgent, touchPoints: navigator.maxTouchPoints, standalone: isStandalone(window) });
// 이름으로 등록할 때 도감에 이미 있는 식물은 뺌(도감으로 등록해야 관리법이 붙음)
const CAT_SCI = new Set(CAT.flatMap((p) => [p.scientificName, ...p.synonyms]).map(norm));
const KO_SHOWN = 8; // 도감 검색에서 보이는 '이름으로 등록' 수
const CARE_SHOWN = 3; // 오늘 화면 비료·분갈이 묶음에서 처음 보이는 식물 수
const BACKUP_FROM = 3; // 식물이 이만큼 되면 백업을 권함
const RECENT_RECORDS = 5; // 상세에서 처음 보이는 기록 수

const st = {
  db: null, preview: false,
  plants: [], records: {}, photoUrls: new Map(), photoIds: new Set(), settings: {},
  find: { items: [], organs: [], sel: 0, loading: false, outcome: null, forPlantId: null },
  bulk: null, // 여러 식물 한꺼번에 등록하는 중(등록하거나 그만두면 비움)
  catQ: '', catF: 'all',
  renameTarget: null, // 도감에서 이름을 정하는 중인 식물. 도감을 벗어나면 비움(onHashChange)
  carryPhoto: false, // 이름 찾기 결과에서 도감으로 넘어온 경우, 찍은 사진을 새 식물에 붙임
  toastTimer: null, undo: null, sheet: null, dialog: null, cycle: null, rec: null,
  navDepth: 0, allRecs: null,
  loc: null, // '내 식물'에서 고른 위치
  installPrompt: null, // 안드로이드 크롬이 주는 설치 창
  failed: false, // 저장소를 읽지 못함: 기록이 없는 것처럼 보이지 않게 복구 화면을 지킴
  photoBytes: new Map(), // 사진 id → 크기(설정 화면에서 사진을 매번 다시 읽지 않게)
  leftFlow: null, // 등록을 마친 화면('find'·'bulk'). 뒤로 가다 이 화면이 비어 있으면 한 번 더 뒤로
};

// ---------------------------------------------------------------- 데이터
async function loadAll() {
  const [plants, records, photoIds, settings] = await Promise.all([st.db.getAll('plants'), st.db.getAll('records'), st.db.keys('photos'), st.db.getAll('settings')]);
  // 옛 자동 이름 고치기는 한 번만(직접 지은 'OO 무리' 애칭을 바꾸지 않게). 옛 백업을 불러오면 다시 한 번
  if (!settings.some((s) => s.key === 'groupNamesFixed' && s.value)) {
    const fixed = fixGroupNames(plants, GROUP_LABELS, kindName);
    await st.db.tx(['plants', 'settings'], (s) => { for (const p of fixed) s.plants.put(p); s.settings.put({ key: 'groupNamesFixed', value: true }); });
    for (const p of fixed) plants[plants.findIndex((x) => x.id === p.id)] = p;
  }
  st.plants = plants;
  st.records = Object.create(null); // 식물 id가 '__proto__'여도 안전하게
  for (const r of records) (st.records[r.plantId] ||= []).push(r);
  for (const list of Object.values(st.records)) list.sort((a, b) => (b.date + b.createdAt).localeCompare(a.date + a.createdAt));
  await syncPhotos(photoIds);
  await loadPhotos(plants.map((p) => p.photoId));
  st.settings = Object.fromEntries(settings.map((s) => [s.key, s.value]));
  st.failed = false;
}
/** '내 식물'에서 화면에 들어온 사진만 큰 사진으로 바꿔 또렷하게(수백 장을 한꺼번에 올리지 않게) */
let sharpen = null;
function watchTiles() {
  sharpen?.disconnect();
  if (route().name !== 'plants' || !('IntersectionObserver' in window)) return;
  sharpen = new IntersectionObserver((list, ob) => {
    for (const x of list) {
      if (!x.isIntersecting) continue;
      ob.unobserve(x.target);
      const id = st.plants.find((p) => p.id === x.target.dataset.arg)?.photoId;
      const img = x.target.querySelector('.photo img');
      if (id && img) loadPhotos([id], { main: true }).then(() => { const u = st.photoUrls.get(id)?.main; if (u && img.src !== u) img.src = u; });
    }
  }, { rootMargin: '200px' });
  for (const t of document.querySelectorAll('.tile[data-arg]')) sharpen.observe(t);
}
/** 지워진 사진의 주소를 치운다 */
async function syncPhotos(ids) {
  st.photoIds = new Set(ids);
  for (const id of st.photoBytes.keys()) if (!st.photoIds.has(id)) st.photoBytes.delete(id);
  for (const [id, u] of st.photoUrls) if (!st.photoIds.has(id)) { URL.revokeObjectURL(u.thumb); if (u.main) URL.revokeObjectURL(u.main); st.photoUrls.delete(id); }
}
/** 사진은 아직 읽지 않은 것만 읽는다(id가 같으면 내용도 같음). 대표 사진은 처음에, 성장 사진은 그 식물을 열 때 */
async function loadPhotos(ids, { main = false } = {}) {
  const need = [...new Set(ids)].filter((id) => st.photoIds.has(id) && (!st.photoUrls.has(id) || (main && !st.photoUrls.get(id).main)));
  // 식물이 수백 개일 수 있어 몇 장씩 읽고, 큰 사진은 볼 때만 메모리에 올림
  for (let i = 0; i < need.length; i += 12) {
    await Promise.all(need.slice(i, i + 12).map(async (id) => {
      const p = await st.db.get('photos', id);
      if (!p) return;
      const u = st.photoUrls.get(id) || {};
      u.thumb ||= URL.createObjectURL(new Blob([p.thumb], { type: 'image/jpeg' }));
      if (main) u.main ||= URL.createObjectURL(new Blob([p.main], { type: p.mime }));
      st.photoUrls.set(id, u);
    }));
  }
}
const today = () => todayKst();
const entryOf = (p) => (p?.catalogId ? CAT_BY_ID.get(p.catalogId) || null : null);
const waterOf = (p) => computeWater({ plant: p, records: st.records[p.id] || [], entry: entryOf(p), today: today() });
const dueList = () => todayList({ plants: st.plants, recordsByPlant: st.records, catalogById: CAT_BY_ID, today: today() });
const activePlants = () => st.plants.filter((p) => !p.archived).sort((a, b) => a.createdAt.localeCompare(b.createdAt));

function mockMode() {
  // 주소의 ?mock= 는 개발 서버에서만(보안 S7). 운영 빌드에서는 설정의 시연 모드 스위치만 씀.
  const q = import.meta.env.DEV ? new URLSearchParams(location.search).get('mock') : null;
  if (q) return q === '1' ? 'demo' : q;
  if (st.settings.demoMode === true) return 'demo';
  if (st.settings.demoMode === undefined && st.preview) return 'demo';
  return null;
}

// ---------------------------------------------------------------- 공통 조각
const toneFor = (e) => (['succulent', 'cactus'].includes(e.category) ? '--a-stucky' : ['flowering', 'orchid'].includes(e.category) ? '--a-orchid' : '--a-philo');
const illFor = (entry) => (entry ? [artKeyFor(entry.id), toneFor(entry)] : ['unknown', '--a-unknown']);
const ill = (key, bg, cls = '') => html`<div class="arch ${cls}" style="--bg:var(${bg})"><svg viewBox="0 0 120 160" preserveAspectRatio="xMidYMax meet" aria-hidden="true"><use href="#ill-${key}"/></svg></div>`;
const entryIll = (entry, cls = '') => { const [k, bg] = illFor(entry); return ill(k, bg, cls); };
const noPhoto = (cls = '') => html`<div class="arch none ${cls}"><span>${T.K03none}</span></div>`;
function plantPic(p, cls = '', big = false) {
  const u = p.photoId && st.photoUrls.get(p.photoId);
  if (u) return html`<div class="arch photo ${cls}"><img src="${(big && u.main) || u.thumb}" alt="${p.nickname} 사진"></div>`;
  if (p.nameStatus === 'not_in_catalog') return noPhoto(cls);
  return entryIll(entryOf(p), cls);
}
const chipLevel = (l) => html`<span class="chip c-${l}">${l === 'high' ? icon('i-check') : ''}${T.P[l]}</span>`;
const firstSentence = (s) => { const m = /^(.+?[.!?。])(\s|$)/.exec(s); return m ? m[1] : s; };
const kindLine = (p) => {
  const e = entryOf(p);
  const name = p.varietyKo || (e ? e.nameKo : p.nameStatus === 'not_in_catalog' ? (p.koName || p.scientificName) : T.U03t);
  if (name === p.nickname) return p.location || ''; // 애칭이 국명과 같으면 겹쳐 쓰지 않음
  return p.location ? `${name} · ${p.location}` : name;
};
function lensBody() {
  return html`<div class="body">
    <h3>${IS_ANDROID ? T.L03a.h : T.L03h}</h3><ol>${(IS_ANDROID ? T.L03a.steps : T.L03).map((s) => html`<li>${s}</li>`)}</ol>
    <h3>${T.L04h}</h3><ol>${T.L04.map((s) => html`<li>${s}</li>`)}</ol>
    <p class="warn">${T.L05}</p>
    <p>${T.L06} ${T.L07}</p>
    <button class="btn btn-soft btn-block" data-act="lens-catalog">${icon('i-search')}${T.L06btn}</button></div>`;
}
const lensOpen = () => html`<div class="lens"><div class="lh">${icon('i-phone')}${T.L01}</div>${lensBody()}</div>`;
const lensClosed = (style = '') => html`<details class="lens" style="${style}"><summary>${icon('i-phone')}${T.L02}</summary>${lensBody()}</details>`;
// 머리말은 화면 위에 고정. onScroll: 큰 제목이 지나간 뒤에만 가운데에 보이는 이름
const nav = (backLabel, title = '', right = '', onScroll = '', cls = '') => html`<div class="nav ${cls}"><button class="back" data-act="back">${icon('i-back')}${backLabel}</button>${title ? html`<span class="title">${title}</span>` : html`<span class="title late" aria-hidden="true">${onScroll}</span>`}<span class="right">${right}</span></div>`;

/** 되풀이해서 젖어 있던 식물의 주기 제안. '그대로 두기'를 고른 제안보다 길어질 때만 다시 보임 */
function suggestionOf(p) {
  const s = suggestInterval({ plant: p, records: st.records[p.id] || [], entry: entryOf(p), today: today() });
  const kept = st.settings.cycleKept?.[p.id];
  return s && !(kept?.season === s.season && s.days <= kept.days) ? s : null;
}
const suggestCard = (p, s, withName = false) => html`<div class="card suggest" data-testid="suggest">
    ${withName ? html`<button class="nm" data-act="open-plant" data-arg="${p.id}">${p.nickname}${icon('i-next')}</button>` : ''}
    <div class="t">${T.C09t(s.days)}</div><p>${T.C09[s.basis](s.now)}</p>
    <div class="acts"><button class="btn btn-primary" data-act="take-suggest" data-arg="${p.id}">${T.C09yes(s.days)}</button><button class="btn btn-line" data-act="keep-cycle" data-arg="${p.id}">${T.C09no}</button></div></div>`;

const careFor = (p, kind) => careOfPlant({ plant: p, records: st.records[p.id], entry: entryOf(p), today: today(), skip: st.settings.careSkip?.[p.id] })[kind];
const CARE_ICON = { fertilizer: 'i-fert', repot: 'i-pot' };
const careBtns = (p, kind) => html`<div class="acts"><button class="btn btn-soft" data-act="care-done" data-arg="${kind}:${p.id}">${T.CR[kind].yes}</button><button class="btn btn-line" data-act="care-skip" data-arg="${kind}:${p.id}">${T.CR[kind].no}</button></div>`;
/** 오늘 화면: 비료·분갈이 때가 된 식물. 많으면 종류마다 몇 개만 먼저 */
function careToday(plants) {
  return CARE_KINDS.map((kind) => {
    const due = plants.filter((p) => careFor(p, kind)?.isDue);
    if (!due.length) return '';
    const all = st.allCare === kind;
    const c = T.CR[kind];
    return html`<div class="list-h"><h2>${c.h}</h2></div><div class="card caredue" data-testid="care-${kind}"><p class="tipline">${c.tip}</p>
      ${(all ? due : due.slice(0, CARE_SHOWN)).map((p) => html`<div class="cd" data-plant="${p.id}"><button class="who" data-act="open-plant" data-arg="${p.id}">${plantPic(p)}<span><span class="n">${p.nickname}</span><span class="s">${entryOf(p)[kind].text}</span></span></button>${careBtns(p, kind)}</div>`)}
      ${due.length > CARE_SHOWN ? html`<button class="more" data-act="more-care" data-arg="${kind}" aria-expanded="${all}">${all ? T.CRless : T.CRmore(due.length - CARE_SHOWN)}</button>` : ''}</div>`;
  });
}
/** 식물 화면: 비료·분갈이 안내와 다음 때 */
function careSection(p, e) {
  const rows = CARE_KINDS.filter((kind) => e[kind]).map((kind) => {
    const c = careFor(p, kind);
    const when = !c ? '' : c.held ? T.CRheld : c.isDue ? T.CRnow : diffDays(c.next, today()) <= 60 ? T.CRnext(fmtMonthDay(c.next)) : T.CRnext(`${c.next.slice(0, 4) === today().slice(0, 4) ? '' : `${c.next.slice(0, 4)}년 `}${+c.next.slice(5, 7)}월`);
    return html`<div class="cp ${c?.isDue ? 'due' : ''}" data-testid="plan-${kind}">${icon(CARE_ICON[kind])}<div><div class="t">${T.REC[kind]}${when ? html`<span>${when}</span>` : ''}</div><p>${e[kind].text}</p>${c?.last ? html`<p class="l">${T.CRlast(fmtFull(c.last))}</p>` : ''}${c?.isDue ? careBtns(p, kind) : ''}</div></div>`;
  });
  return html`<div class="card careplan">${rows}</div>`;
}

const recPhoto = (r) => (r.photoId && st.photoIds.has(r.photoId) ? r.photoId : null);
/** 사진이 있는 기록, 오래된 것부터 */
const growthOf = (plantId) => (st.records[plantId] || []).filter(recPhoto).reverse();
const recName = (r) => (r.type === 'note' && recPhoto(r) && !r.note ? T.GR06 : T.REC[r.type]);
const recImg = (r, size = 'thumb') => { const u = st.photoUrls.get(r.photoId); return u ? html`<img src="${u[size] || u.thumb}" alt="${fmtMonthDay(r.date)} ${T.GR06}">` : ''; };
/** 연도가 섞이면 연도까지 */
const growthDate = (r) => (r.date.slice(0, 4) === today().slice(0, 4) ? fmtMonthDay(r.date) : fmtFull(r.date));
function growthSection(p) {
  const g = growthOf(p.id);
  const first = g[0];
  const last = g.at(-1);
  const shot = (r, label) => html`<button class="shot" data-act="view-photo" data-arg="${r.id}" aria-label="${label} ${growthDate(r)} 사진 크게 보기"><span class="pic">${recImg(r, 'main')}</span><span class="cap"><b>${label}</b> ${growthDate(r)}</span></button>`;
  const days = g.length > 1 ? diffDays(last.date, first.date) : 0;
  return html`<h2 class="section-h">${T.GR01}</h2>
  <div class="card growth" data-testid="growth">
    ${g.length > 1 ? html`<div class="pair">${shot(first, '처음')}${shot(last, '최근')}</div>${days > 0 ? html`<p class="days">${T.GR04(days)}</p>` : ''}`
      : g.length ? html`<div class="pair one">${shot(first, '처음')}<p>${T.GR03}</p></div>` : html`<p>${T.GR02}</p>`}
    ${g.length > 2 ? html`<div class="strip" aria-label="성장 사진 ${g.length}장">${g.map((r) => html`<button data-act="view-photo" data-arg="${r.id}" aria-label="${growthDate(r)} 사진 크게 보기">${recImg(r)}<span>${fmtMonthDay(r.date)}</span></button>`)}</div>` : ''}
    <button class="btn btn-soft btn-block" data-act="add-growth" data-arg="${p.id}">${icon('i-camera')}${T.GR05}</button>
  </div>`;
}

// ---------------------------------------------------------------- 화면
const V = {};

/** 홈 화면 추가 안내. 이미 추가했거나 컴퓨터면 보이지 않음 */
const canInstall = () => !st.preview && ['ios', 'android', 'inapp'].includes(INSTALL);
function installCard() {
  if (!canInstall() || (st.settings.installHideUntil || '') > today()) return '';
  return html`<div class="card install" data-testid="install"><div class="t">${T.IN01[INSTALL]}</div><p>${T.IN02[INSTALL]}</p>
    <div class="acts"><button class="btn btn-primary" data-act="install">${st.installPrompt ? T.IN10 : T.IN03}</button><button class="btn btn-line" data-act="install-later">나중에</button></div></div>`;
}
function sheetInstall() {
  const move = INSTALL === 'ios' && st.plants.length > 0;
  const steps = [...(move ? T.IN04.move : []), ...T.IN04[INSTALL], ...(move ? T.IN04.after : [])];
  openSheet(html`<div class="grab"></div><h2>${T.IN05[INSTALL]}</h2>${move ? html`<p class="sub">${T.IN06}</p>` : ''}
    <ol class="steps">${steps.map((x) => html`<li>${x}</li>`)}</ol>
    <div class="acts">${move ? html`<button class="btn btn-primary btn-block" data-act="export">${icon('i-down')}백업 파일 만들기</button>` : ''}<button class="btn btn-soft btn-block" data-act="close-overlay">닫기</button></div>`);
}

V.today = () => {
  const list = dueList();
  const plants = activePlants();
  const sug = plants.map((p) => ({ p, s: suggestionOf(p) })).find((x) => x.s); // 한 번에 하나만
  // 맨 앞 식물은 사진을 크게, 나머지는 한 줄씩. 물을 주면 다음 식물이 앞으로 옴
  const lead = list[0]?.plant;
  if (lead?.photoId && st.photoIds.has(lead.photoId) && !st.photoUrls.get(lead.photoId)?.main) loadPhotos([lead.photoId], { main: true }).then(() => { if (route().name === 'today') renderKeep(); });
  const dueText = (w) => (w.overdueDays > 0 ? T.W03due(w.overdueDays) : T.W03today);
  const card = ({ plant: p, water: w }, i) => {
    const e = entryOf(p);
    const hint = e && w.code ? T.W04[w.code] : T.W04temp;
    if (i) {
      return html`<article class="tcard line" data-plant="${p.id}">
        <button class="who" data-act="open-plant" data-arg="${p.id}">${plantPic(p)}<span><span class="nick">${p.nickname}</span>${kindLine(p) ? html`<span class="s kind">${kindLine(p)}</span>` : ''}<span class="s due">${dueText(w)}</span></span></button>
        <button class="round txt" data-act="wet" data-arg="${p.id}" aria-label="${p.nickname} 아직 젖어 있어요">젖음</button><button class="round" data-act="water" data-arg="${p.id}" aria-label="${p.nickname} 물 줬어요">${icon('i-drop')}</button></article>`;
    }
    return html`<article class="tcard big ${st.photoUrls.has(p.photoId) ? '' : 'art'}" data-plant="${p.id}">
      <button class="who" data-act="open-plant" data-arg="${p.id}">${plantPic(p, '', true)}
        <div class="cap"><span class="chip c-due">${dueText(w)}</span>${w.source === 'user' ? html` <span class="chip c-info">${T.C02s}</span>` : ''}${w.source === 'temp' ? html` <span class="chip c-low">임시 주기</span>` : ''}
          <div class="nick">${p.nickname}</div>${kindLine(p) ? html`<p class="kind">${kindLine(p)}</p>` : ''}<p>${hint}</p></div></button>
      <div class="acts"><button class="btn btn-primary" data-act="water" data-arg="${p.id}">${icon('i-check')}물 줬어요</button><button class="btn btn-soft" data-act="wet" data-arg="${p.id}">아직 젖어 있어요</button></div>
    </article>`;
  };
  const cards = html`${list.length ? card(list[0], 0) : ''}${list.length > 1 ? html`<div class="today-list">${list.slice(1).map((x) => card(x, 1))}</div><button class="btn btn-soft place-all" data-act="water-all">${icon('i-check')}${T.W02all}</button>` : ''}`;
  let empty = '';
  let upcoming = '';
  if (plants.length) {
    const next = plants.map((p) => ({ p, w: waterOf(p) })).filter((x) => !x.w.isDue).sort((a, b) => a.w.due.localeCompare(b.w.due)).slice(0, 3);
    if (next.length) upcoming = html`<div class="list-h"><h2>${T.W08h}</h2></div><div class="card nexts" data-testid="upcoming">${next.map(({ p, w }) => html`<button class="nx" data-act="open-plant" data-arg="${p.id}">${plantPic(p)}<span class="n">${p.nickname}</span><span class="d">${fmtMonthDay(w.due)}</span>${icon('i-next')}</button>`)}</div>`;
  }
  if (!list.length) {
    if (!plants.length) empty = html`<div class="empty">${friend('done', 92)}<div class="h-display">${T.N02t}</div><p>${T.N02}</p><button class="btn btn-soft" data-act="go" data-arg="#/catalog">${icon('i-book')}${T.N02btn}</button>${INSTALL === 'installed' ? html`<p>${T.IN07}</p><button class="btn btn-line" data-act="import">${icon('i-up')}백업 파일 불러오기</button>` : ''}</div>`;
    else {
      // 오늘 물을 주거나 흙을 확인했으면 '끝', 아무 일도 없던 날이면 '쉬는 날'
      const checks = plants.flatMap((p) => st.records[p.id] || []).filter((r) => r.type === 'water' || r.type === 'check_wet');
      const did = checks.some((r) => r.date === today());
      const month = checks.filter((r) => r.date.slice(0, 7) === today().slice(0, 7)).length;
      const due = plants.map((p) => waterOf(p).due).sort()[0];
      empty = html`<div class="all-done" data-testid="all-done">${friend(did ? 'done' : 'rest', 112)}<div><b>${did ? T.CH.done : T.CH.rest}</b>${did && month > 1 ? html`<p>${T.CH.month(month)}</p>` : ''}<p>${T.CH.next(fmtMonthDay(due))}</p></div></div>`;
    }
  }
  const s = st.settings;
  const never = !s.lastBackupAt && plants.length >= BACKUP_FROM;
  const band = never || (s.lastBackupAt && Date.now() - Date.parse(s.lastBackupAt) > 30 * 86400000 && (s.lastChangeAt || '') > s.lastBackupAt)
    ? html`<div class="band" role="note">${icon('i-info')}<div><p><b>${never ? T.B01newB : T.B01b}</b> ${never ? T.B01new : T.B01}</p><button class="btn btn-line" data-act="go" data-arg="#/settings">${T.B01btn}</button></div></div>` : '';
  // 식물이 있으면 돌볼 식물이 먼저, 이름 찾기는 그 아래 한 줄로(하단 탭에도 있음). 처음 쓰는 사람에게는 맨 위에 크게
  const finder = html`<button class="finder ${plants.length ? 'slim' : ''}" data-act="find-start">
    <span><span class="t">${T.F01t}</span><span class="s" style="display:block">${T.F01s}</span></span>
    <span class="cam">${icon('i-camera')}</span>
  </button>`;
  return html`
  <header class="today-head">
    <div><div class="date">${fmtMonthDayDow(today())}</div><h1 class="h-display">${T.W01}${list.length ? html` <span>${list.length}</span>` : ''}</h1></div>
  </header>
  ${plants.length ? '' : finder}
  ${cards}${empty}${careToday(plants)}${sug ? suggestCard(sug.p, sug.s, true) : ''}${upcoming}${plants.length ? finder : ''}${band}${installCard()}`;
};

/** 적어 둔 위치와 그곳의 식물 수. 많은 곳부터 */
function placesOf(plants) {
  const n = new Map();
  for (const p of plants) if (p.location) n.set(p.location, (n.get(p.location) || 0) + 1);
  return [...n].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'ko'));
}
V.plants = () => {
  const all = activePlants();
  const places = placesOf(all);
  if (!places.some(([l]) => l === st.loc)) st.loc = null;
  const plants = st.loc ? all.filter((p) => p.location === st.loc) : all;
  const dry = plants.filter((p) => !wateredOn(p.id, today()));
  return html`
  <header class="page-h"><h1 class="h-display">내 식물${all.length ? html` <span>${all.length}</span>` : ''}</h1>
    <div class="tools"><button class="icon-btn" data-act="go" data-arg="#/settings" aria-label="설정·백업">${icon('i-gear')}</button><button class="icon-btn add" data-act="go" data-arg="#/add" aria-label="식물 추가">${icon('i-plus')}</button></div></header>
  ${all.length ? '' : html`<p class="page-sub">${T.N02sub}</p>`}
  ${places.length && all.length > 1 ? html`<div class="filters" role="group" aria-label="위치로 보기" data-testid="places">${[[null, all.length], ...places].map(([l, n]) => html`<button class="${st.loc === l ? 'on' : ''}" aria-pressed="${st.loc === l}" data-act="place" data-arg="${l || ''}">${l || '전체'} ${n}</button>`)}</div>` : ''}
  ${st.loc && dry.length ? html`<button class="btn btn-soft place-all" data-act="water-place">${icon('i-drop')}${T.PL01(dry.length)}</button>` : ''}
  <div class="grid">
    ${plants.map((p) => {
      const w = waterOf(p);
      return html`<button class="tile" data-act="open-plant" data-arg="${p.id}">
        <div style="position:relative">${plantPic(p, '', true)}${p.nameStatus === 'unknown' ? html`<span class="tag"><span class="chip c-mid">이름 모름</span></span>` : ''}</div>
        <div class="nick">${p.nickname}</div>
        <div class="next ${w.isDue ? 'due' : ''}">${icon('i-drop')}${w.isDue ? (w.overdueDays ? T.W03due(w.overdueDays) : T.W03today) : `${fmtMonthDay(w.due)} 확인`}</div>
      </button>`;
    })}
    ${st.loc ? '' : html`<button class="tile add" data-act="go" data-arg="#/add"><span class="in">${icon('i-plus')}식물 추가</span></button>`}
  </div>`;
};

function careRows(e, season, full = false) {
  const t = e.temperature;
  const petTox = e.toxicity.pets === 'toxic' ? '반려동물에게 독성이 있어요.' : e.toxicity.pets === 'non_toxic' ? '반려동물에게 독성이 없다고 알려져 있어요.' : T.G04;
  // 사람 독성(QA 중2): toxic·caution이면 한 줄 더함. unknown·non_toxic은 덧붙이지 않음(도감 상세에 원문 있음)
  const humanTox = e.toxicity.humans === 'toxic' || e.toxicity.humans === 'caution' ? T.TOXh[e.toxicity.humans] : '';
  const toxWarn = e.toxicity.pets === 'toxic' || !!humanTox;
  const rows = [
    ['i-sun', '빛', full ? e.light.text : firstSentence(e.light.text)],
    ['i-drop', '물', full ? e.water[season].text : T.W04[e.water[season].code]],
    ['i-thermo', '온도', `${t.optimalMin}~${t.optimalMax}℃, 겨울에도 ${t.winterMin}℃ 이상`],
    ['i-humid', '습도', e.humidity.text ? (full ? e.humidity.text : firstSentence(e.humidity.text)) : { low: '건조해도 잘 견뎌요', medium: '보통 습도', high: '습한 공기를 좋아해요' }[e.humidity.level]],
  ];
  return html`${rows.map(([ic, k, v]) => html`<div class="care-row">${icon(ic)}<span class="k">${k}</span><span class="v">${v}</span></div>`)}
    ${full ? '' : html`<div class="care-row ${toxWarn ? 'warn' : ''}" data-testid="care-tox">${icon('i-alert')}<span class="k">주의</span><span class="v">${petTox}${humanTox ? html`<span class="tox-h"> ${humanTox}</span>` : ''}</span></div>`}`;
}
/** 물 주기의 근거 기관 이름(짧게, 겹치지 않게) */
const waterSources = (e) => e.sources.filter((s) => s.fields.includes('water'));
const waterOrgs = (e) => [...new Set(waterSources(e).map((s) => SOURCES.get(s.sourceId).short))];
const isStated = (e, season) => e.water.statedSeasons.includes(season);
const basisBtn = (e) => html`<button class="basis" data-act="sheet-basis" data-arg="${e.id}" data-testid="basis"><span><b>${T.BS01}</b> ${T.BS02(waterOrgs(e))}</span>${icon('i-next')}</button>`;
function sheetBasis(id) {
  const e = CAT_BY_ID.get(id);
  if (!e) return;
  const season = seasonOf(today());
  const [a, b] = e.water[season].intervalDays;
  openSheet(html`<div class="grab"></div><h2>${T.BS03}</h2><p class="sub">${e.nameKo}, ${SEASON_KO[season]} 기준</p>
    <dl class="basis-dl">
      <dt>물 줄 때</dt><dd>${e.water[season].text}</dd>
      <dt>확인 간격 ${a === b ? `${a}일` : `${a}~${b}일`} <span class="chip ${isStated(e, season) ? 'c-high' : 'c-mid'}">${isStated(e, season) ? T.BS04 : T.BS05}</span></dt><dd>${isStated(e, season) ? T.BS04s : T.BS05s}</dd>
    </dl>
    <h3 class="basis-h">참고한 자료</h3>
    <ul class="basis-src">${waterSources(e).map((s) => html`<li><a href="${s.url}" target="_blank" rel="noopener noreferrer">${SOURCES.get(s.sourceId).short}</a><span>${fmtFull(s.checkedAt)} 확인</span></li>`)}</ul>
    <p class="sub">${T.BS06}</p>
    <div class="acts"><button class="btn btn-soft btn-block" data-act="close-overlay">닫기</button></div>`);
}
const sourceLine = (e) => {
  const names = [...new Set(e.sources.map((s) => { const src = SOURCES.get(s.sourceId); return src?.publisher === '농촌진흥청' ? `농촌진흥청 ${src.title}` : src?.title.split(' (')[0].split(' / ')[0]; }))].filter(Boolean);
  const checked = e.sources.map((s) => s.checkedAt).sort().at(-1);
  return `출처: ${names.join('·')}, 확인일 ${fmtFull(checked)}`;
};

V.plant = (id) => {
  const p = id ? st.plants.find((x) => x.id === id) : null;
  if (!p) return html`${nav('뒤로')}<div class="empty"><div class="h-display">찾을 수 없는 식물</div><p>지웠거나 다른 기기에서 등록한 식물일 수 있어요.</p><button class="btn btn-soft" data-act="go" data-arg="#/plants">내 식물 보기</button></div>`;
  const e = entryOf(p);
  const now = e ? null : catalogFor(p, CAT);
  const w = waterOf(p);
  const season = seasonOf(today());
  const cyc = intervalFor(p, e, season);
  const recs = st.records[p.id] || [];
  const sug = suggestionOf(p);
  // 크게 보이는 것(대표 사진, 처음·최근 성장 사진)만 큰 사진으로, 나머지는 작은 사진으로
  const grown = growthOf(p.id).map(recPhoto);
  const large = [p.photoId, grown[0], grown.at(-1)].filter((x) => x && st.photoIds.has(x) && !st.photoUrls.get(x)?.main);
  const small = grown.filter((x) => !st.photoUrls.has(x));
  if (large.length || small.length) loadPhotos(large, { main: true }).then(() => loadPhotos(small)).then(() => { if (route().name === 'plant' && route().arg === p.id) renderKeep(); });
  const shown = st.allRecs === p.id ? recs : recs.slice(0, RECENT_RECORDS);
  const recIcon = { water: 'i-drop', check_wet: 'i-wet', fertilizer: 'i-fert', repot: 'i-pot', note: 'i-note' };
  return html`
  ${nav('뒤로', '', html`<button class="icon-btn" aria-label="기록 추가" data-act="sheet-record" data-arg="${p.id}">${icon('i-plus')}</button>`, p.nickname, 'over')}
  <section class="hero ${w.base ? '' : 'tight'}">
    ${plantPic(p, '', true)}
    <div class="pane"><div>
      <h1 class="h-display${[...p.nickname].length > 7 ? ' long' : ''}">${p.nickname}</h1>
      ${e ? html`${(p.varietyKo || e.nameKo) !== p.nickname ? html`<div class="ko">${p.varietyKo || e.nameKo}</div>` : ''}<div class="sci">${e.scientificName}</div>`
        : p.nameStatus === 'not_in_catalog' ? html`${p.koName && (p.varietyKo || p.koName) !== p.nickname ? html`<div class="ko">${p.varietyKo || p.koName}</div>` : ''}<div class="sci">${p.scientificName}</div>${!p.koName && p.commonNameRef ? html`<div class="small muted">${T.K03ref}: ${p.commonNameRef}</div>` : ''}`
          : html`<div class="ko muted">${T.U03t}</div>`}
      </div><button class="where" data-act="sheet-edit" data-arg="${p.id}">${icon('i-pin')}${p.location || '위치 추가'}</button>
    </div>
  </section>
  ${!w.base ? html`<div class="card lastwater" data-testid="last-water"><div class="lbl" id="lwLabel">${T.W12t}</div>
    <div class="seg" role="group" aria-labelledby="lwLabel">${T.W12opts.map(([n, label]) => html`<button data-act="last-water" data-arg="${p.id}:${n}" aria-label="${label} 물 줬어요">${label}</button>`)}<button data-act="sheet-record" data-arg="${p.id}">${T.W12pick}</button></div></div>`
    : html`<div class="card waterbar">
    <div><div class="lbl">${T.W09l}</div><div class="val">${w.overdueDays > 0 ? T.W09due(w.overdueDays) : w.isDue ? T.W09today : fmtMonthDay(w.due)}</div></div>
    <button class="btn btn-primary" data-act="water" data-arg="${p.id}">${icon('i-check')}물 줬어요</button>
  </div>`}
  ${e ? html`<div class="card care" aria-label="관리법 요약" data-testid="care-summary">${careRows(e, season)}</div>${w.base && w.isDue ? html`<button class="btn btn-soft wet-row" data-act="wet" data-arg="${p.id}">아직 젖어 있어요</button>` : ''}`
    : p.nameStatus === 'unknown' ? html`<div class="unknown-banner"><div class="t">${T.U03t}</div><p>${T.U03}</p>
      <div class="acts"><button class="btn btn-soft" data-act="find-for" data-arg="${p.id}">${icon('i-camera')}${T.U03btn}</button></div>
      ${lensClosed('margin:12px 0 0')}</div>`
      : now ? html`<div class="unknown-banner" data-testid="now-in-catalog"><div class="t">${T.K08}</div><p>${T.K08s(now.nameKo)}</p>
      <div class="acts"><button class="btn btn-primary" data-act="link-catalog" data-arg="${p.id}">${T.K08btn}</button></div></div>`
        : html`<div class="unknown-banner"><p>${T.K03}</p></div>`}
  ${!p.varietyKo && namesFor(p).some((o) => o.variety) ? html`<button class="card linkcard" data-act="names-plant" data-arg="${p.id}">${icon('i-leaf')}<span><span class="t">${T.NM.btn}</span><span class="s">${T.NM.btnS}</span></span>${icon('i-next')}</button>` : ''}
  <div class="card cycle">
    <div><div class="t">${cyc.source === 'temp' ? T.U04t(cyc.days) : T.C01(cyc.days)}</div><div class="s">${cyc.source === 'user' ? T.C02s : cyc.source === 'temp' ? T.U04 : T.C01s(SEASON_KO[season])}</div></div>
    <button class="btn btn-soft" data-act="sheet-cycle" data-arg="${p.id}">바꾸기</button>
    ${e ? basisBtn(e) : ''}
  </div>
  ${sug ? suggestCard(p, sug) : ''}
  ${e ? careSection(p, e) : ''}
  <button class="card linkcard" data-act="go" data-arg="#/check/${p.id}">${icon('i-search')}<span><span class="t">${T.SY01}</span><span class="s">${T.SY01s}</span></span>${icon('i-next')}</button>
  ${p.memo ? html`<p class="memo-box">${p.memo}</p>` : ''}
  ${growthSection(p)}
  <h2 class="section-h">기록</h2>
  <div class="card timeline">
    ${recs.length ? shown.map((r) => html`<div class="tl">${recPhoto(r) ? html`<button class="dot pic" data-act="view-photo" data-arg="${r.id}" aria-label="${fmtMonthDay(r.date)} 사진 크게 보기">${recImg(r)}</button>` : html`<span class="dot">${icon(recIcon[r.type])}</span>`}<div><div class="what">${recName(r)}</div>${r.note ? html`<div class="memo">${r.note}</div>` : ''}</div><span class="d">${fmtMonthDay(r.date)}<button class="rec-del" data-act="del-record" data-arg="${r.id}" aria-label="${fmtMonthDay(r.date)} ${T.REC[r.type]} 기록 지우기">${icon('i-close')}</button></span></div>`)
      : html`<div class="tl"><span class="dot">${icon('i-note')}</span><div><div class="what">아직 기록이 없어요</div><div class="memo">물을 주면 여기에 쌓여요</div></div><span></span></div>`}
    ${recs.length > RECENT_RECORDS ? html`<button class="more" data-act="more-records" data-arg="${p.id}" aria-expanded="${st.allRecs === p.id}">${st.allRecs === p.id ? T.H02 : T.H01(recs.length - RECENT_RECORDS)}</button>` : ''}
  </div>
  <div class="row-btns"><button class="btn btn-line" data-act="sheet-record" data-arg="${p.id}">${icon('i-plus')}기록 추가</button>${e ? html`<button class="btn btn-soft" data-act="go" data-arg="#/catalog/${e.id}">관리법 전체 보기</button>` : ''}</div>
  <div class="row-btns"><button class="btn btn-line" data-act="sheet-edit" data-arg="${p.id}">${icon('i-note')}정보 바꾸기</button></div>
  ${e ? html`<p class="src">${sourceLine(e)}</p>` : ''}`;
};

/** 증상별 안내: 증상을 고르면 물·비료 기록과 견줘 먼저 볼 것부터 */
V.check = (id, query) => {
  const p = id ? st.plants.find((x) => x.id === id) : null;
  if (!p) return html`${nav('뒤로')}<div class="empty"><div class="h-display">찾을 수 없는 식물</div><p>지웠거나 다른 기기에서 등록한 식물일 수 있어요.</p><button class="btn btn-soft" data-act="go" data-arg="#/plants">내 식물 보기</button></div>`;
  const d = diagnose(query, { plant: p, records: st.records[p.id], entry: entryOf(p), today: today() });
  const src = html`<div class="src"><p>${T.SY06}</p><ul class="src-list">${SYMPTOM_SOURCES.map((s) => html`<li><a href="${s.url}" target="_blank" rel="noopener noreferrer">${s.short}, ${s.title}</a> (${s.checkedAt})</li>`)}</ul></div>`;
  if (!d) {
    return html`${nav('뒤로', '', '', T.SY01)}
    <div class="pad"><h1 class="h-display check-h">${T.SY02}</h1><p class="muted check-p">${T.SY02s(p.nickname)}</p></div>
    <div class="card symptoms">${SYMPTOMS.map((s) => html`<button data-act="go" data-arg="#/check/${p.id}?${s.id}">${s.t}${icon('i-next')}</button>`)}</div>${src}`;
  }
  return html`${nav('뒤로', '', '', d.symptom.t)}
  <div class="pad"><h1 class="h-display check-h">${d.symptom.t}</h1><p class="muted check-p">${T.SY03(p.nickname)}</p></div>
  ${d.items.map((c) => html`<section class="card cause" data-cause="${c.id}">
    <h2>${c.t}${c.clue?.strong ? html`<span class="chip c-due">${T.SY04}</span>` : ''}</h2>
    ${c.clue ? html`<p class="clue">${c.clue.text}</p>` : ''}
    <dl><dt>확인</dt><dd>${c.check}</dd><dt>할 일</dt><dd>${c.act}</dd></dl></section>`)}
  <div class="row-btns"><button class="btn btn-primary" data-act="note-symptom" data-arg="${p.id}:${d.symptom.id}">${icon('i-note')}${T.SY05}</button></div>${src}`;
};

V.find = () => {
  const f = st.find;
  if (!f.items.length) {
    return html`${nav('뒤로', '사진 확인')}
      <div class="empty" style="margin-top:20px">${friend('find', 104)}<div class="h-display">${T.F01t}</div><p>${T.F01s}</p>
      <button class="btn btn-primary" style="margin-top:14px" data-act="find-start">${icon('i-camera')}사진 고르기</button></div>`;
  }
  const sel = Math.min(f.sel, f.items.length - 1);
  const organ = f.organs[sel] || 'auto';
  return html`
  ${nav('취소', '사진 확인')}
  ${f.warn ? html`<p class="warnline on" style="margin:0 16px 10px">${f.warn}</p>` : ''}
  <div class="photo-main ${f.loading ? 'loading' : ''}" id="photoMain"><img src="${f.items[sel].url}" alt="고른 사진 ${sel + 1}"><span class="num">${sel + 1} / ${f.items.length}</span><div class="scan"></div></div>
  <div class="thumbs">
    ${f.items.map((x, i) => html`<button class="${i === sel ? 'on' : ''}" data-act="sel-photo" data-arg="${i}" aria-label="사진 ${i + 1}"><img src="${x.url}" alt=""></button>`)}
    ${f.items.length < MAX_PHOTOS ? html`<button class="add-ph" data-act="add-photo" aria-label="사진 더하기">${icon('i-plus')}</button>` : ''}
  </div>
  ${f.items.length > 1 && !f.forPlantId && !f.loading ? html`<button class="btn btn-line split" data-act="bulk-split">${T.BK.split}</button>` : ''}
  <div class="organ"><div class="q">${T.F04(sel + 1)} <span>${T.F04s}</span></div>
    <div class="seg" role="radiogroup">${ORGANS.map((o) => html`<button role="radio" aria-checked="${organ === o}" class="${organ === o ? 'on' : ''}" data-act="organ" data-arg="${o}">${ORGAN_KO[o]}</button>`)}</div></div>
  <p class="tip">${icon('i-leaf')}<span>${T.F03}</span></p>
  ${!PLANTNET_API_KEY && !mockMode() ? html`<div style="margin-top:14px">${lensOpen()}</div>` : ''}`;
};

function dockFind() {
  const f = st.find;
  if (!f.items.length) return '';
  const mock = mockMode();
  const blocked = st.settings.idBlockedUntil && new Date(st.settings.idBlockedUntil) > new Date();
  if (!PLANTNET_API_KEY && !mock) {
    const e = T.E.notConfigured;
    return html`<div class="notice" data-testid="not-configured"><b>${e.t}</b> ${e.p}</div>
      <button class="btn btn-primary btn-block" data-act="register-unknown-photo">${T.regUnknown}</button>`;
  }
  if (blocked && !mock) {
    return html`<div class="notice">${T.E.limit.t}. ${T.E.limit.p}</div><button class="btn btn-block" disabled>${T.E04btn}</button>`;
  }
  const rem = st.settings.lastRemaining;
  return html`<div class="${f.loading ? 'loading' : ''}">
    <div class="notice"><b>${T.F05b}</b> ${T.F05s} <button class="link" data-act="go" data-arg="#/settings?about">자세히</button></div>
    <button class="btn btn-primary btn-block id-btn" data-act="identify">${icon('i-search')}${T.F06}</button>
    <div class="loading-msg" role="status">${friend('find', 46)}${T.F07}</div>
    ${Number.isInteger(rem) && rem < 50 && !mock ? html`<p class="remain">${T.E05(rem)}</p>` : ''}</div>`;
}

/** 도감 밖 후보에 보여 줄 한국 이름: 종 이름표 → 학명을 소리 나는 대로('네펜데스 알라타') → 종을 모르는 결과는 속 이름('네펜데스') → 없으면 null */
function candKo(c) {
  if (c.ko) return c.ko.name;
  const sound = soundKo(c.sci, GENUS_KO);
  if (sound) return sound;
  const g = GENUS_KO[c.genus] || GENUS_KO[c.sci.split(' ')[0]] || (c.kind === 'genus' ? CAT_BY_ID.get(c.catalogIds[0]).nameKo : null);
  return g || null;
}

/** 식물의 종 이름(품종 이름 → 도감 → 이름표 → 학명 소리). 종을 모르면 null */
function kindName(p) {
  if (p.varietyKo) return p.varietyKo;
  const e = entryOf(p);
  if (e) return e.nameKo;
  if (!p.scientificName) return null;
  const m = matchName(p.scientificName, CAT);
  return (m.kind !== 'genus' && m.ids.length ? CAT_BY_ID.get(m.ids[0]).nameKo : null) || lookupKo(p.scientificName, KO_IX)?.name || soundKo(p.scientificName, GENUS_KO);
}
// 0.4.1까지 '○○ 무리' 자동 이름의 ○○에 쓰이던 말
const GROUP_LABELS = new Set([...Object.values(GENUS_KO), ...CAT.map((e) => e.nameKo)]);

const namesFor = (x) => nameOptions(x.sci || x.scientificName, NAME_SRC, x.genus);
const optionSpec = (o) => (o.catalogId ? { catalogId: o.catalogId, nameStatus: 'confirmed', varietyKo: o.variety ? o.name : null }
  : { nameStatus: 'not_in_catalog', scientificName: o.sci, koName: o.variety ? lookupKo(o.sci, KO_IX)?.name || soundKo(o.sci, GENUS_KO) : o.name, varietyKo: o.variety ? o.name : null });
const optionTarget = (o) => (o.variety ? { key: `v:${o.name}`, name: o.name, spec: optionSpec(o) } : o.catalogId ? entryTarget(o.catalogId, o.name) : { key: `n:${speciesKey(o.sci)}`, name: o.name, spec: optionSpec(o) });
const varietyOption = (v) => namesFor(v).find((o) => o.name === v.name);
/** 잎을 보고 정확한 이름 고르기. where: 이름 후보 번호 또는 식물 id */
function sheetNames(opts, pic, pick) {
  st.nameOpts = opts;
  st.namePick = pick;
  const row = (o) => html`<div class="nm"><button data-act="pick-name" data-arg="${opts.indexOf(o)}"><span class="n">${o.name}</span>${o.hint ? html`<span class="s">${o.hint}</span>` : ''}</button><a href="https://search.naver.com/search.naver?where=image&query=${encodeURIComponent(o.name)}" target="_blank" rel="noopener noreferrer" aria-label="${o.name} ${T.NM.see}">${T.NM.see}</a></div>`;
  const same = opts.filter((o) => o.same);
  const rest = opts.filter((o) => !o.same);
  openSheet(html`<div class="grab"></div><h2>${T.NM.t}</h2><p class="sub">${T.NM.s}</p>
    ${pic ? html`<div class="bigpic small"><img src="${pic}" alt="내 식물 사진"></div>` : ''}
    ${same.length ? html`<h3 class="nm-h">${T.NM.same}</h3>${same.map(row)}` : ''}
    ${rest.length ? html`<h3 class="nm-h">${same.length ? T.NM.rest : T.NM.all}</h3>${rest.map(row)}` : ''}
    <div class="acts"><button class="btn btn-soft btn-block" data-act="close-overlay">닫기</button></div>`);
}

function candCard(c, i) {
  const pct = Math.round(c.score * 100);
  const pctEl = html`<span class="pct">${T.P05(pct)}</span>`;
  const merged = c.mergedCount > 1 ? html`<p class="small muted" style="margin-top:6px">${T.K04(c.mergedCount)}</p>` : '';
  const names = c.repeatGenus ? [] : namesFor(c);
  const pick = names.length > 1 && (c.kind !== 'species' || names.some((o) => o.same && o.variety)) ? html`<button class="btn btn-soft btn-block nm-btn" data-act="names-cand" data-arg="${i}">${icon('i-search')}${T.NM.btn}</button>` : '';
  const sound = !c.ko && c.kind !== 'species' && soundKo(c.sci, GENUS_KO) ? html`<div class="small muted" data-testid="sound-name">${T.K02sound}</div>` : '';
  if (c.kind === 'species') {
    const e = CAT_BY_ID.get(c.catalogIds[0]);
    return html`<article class="card cand" data-cand="${i}" data-pct="${pct}">
      <div class="top">${entryIll(e)}<div>${chipLevel(c.level)}${pctEl}<div class="name">${e.nameKo}</div><div class="sci">${e.scientificName}</div></div></div>
      <p class="feat"><b>${T.Pline[c.level]}</b> ${e.summary}</p>
      ${c.matchKind === 'synonym' ? html`<p class="small muted" style="margin-top:6px">${T.K05(c.sci, e.scientificName)}</p>` : ''}${merged}
      <div class="acts"><button class="btn btn-primary" data-act="reg-cand" data-arg="${i}">${T.K01reg}</button><button class="btn btn-line" data-act="go" data-arg="#/catalog/${e.id}">${T.K01dex}</button></div>${pick}</article>`;
  }
  if (c.kind === 'genus') {
    const members = c.catalogIds.map((id) => CAT_BY_ID.get(id));
    return html`<article class="card cand" data-cand="${i}" data-pct="${pct}">
      <div class="top">${noPhoto()}<div>${chipLevel(c.level)}${pctEl}<div class="name">${candKo(c)}</div><div class="sci">${c.sci}</div>${sound}</div></div>
      <div class="note c-info">${T.Pline[c.level]} ${T.K02}</div>${merged}
      ${c.repeatGenus ? '' : html`<p class="genus-warn" data-testid="genus-warn">${icon('i-alert')}<span>${T.K02warn}</span></p>
      <div class="members">${members.map((m) => html`<button data-act="reg-member" data-arg="${i}:${m.id}">${entryIll(m)}<span class="m">${m.nameKo}</span>${icon('i-next')}</button>`)}</div>`}
      <div class="acts" style="grid-template-columns:1fr"><button class="btn btn-line" data-act="reg-sci" data-arg="${i}">${T.K03reg}</button></div>${pick}</article>`;
  }
  return html`<article class="card cand" data-cand="${i}" data-pct="${pct}">
    <div class="top">${noPhoto()}<div>${chipLevel(c.level)}${pctEl}${candKo(c) ? html`<div class="name">${candKo(c)}</div><div class="sci">${c.sci}</div>${sound}`
      : html`<div class="name sci" style="font-size:calc(20px*var(--fs));color:var(--ink)">${c.sci}</div><div class="small muted" data-testid="no-ko">${T.K03noKo}</div>${c.commonNames.length ? html`<div class="sci" style="font-style:normal;font-family:var(--sans)">${T.K03ref}: ${c.commonNames[0]}</div>` : ''}`}</div></div>
    <div class="note c-low">${T.Pline[c.level]} ${T.K03}</div>${merged}
    <div class="acts" style="grid-template-columns:1fr"><button class="btn btn-line" data-act="reg-sci" data-arg="${i}">${T.K03reg}</button></div>${pick}</article>`;
}

V.result = () => {
  const f = st.find;
  f.unseen = false;
  const head = nav('사진 확인');
  const out = f.outcome;
  if (!out) return html`${head}<div class="empty">${friend('find', 104)}<div class="h-display">${T.F01t}</div><button class="btn btn-primary" style="margin-top:12px" data-act="find-start">${icon('i-camera')}사진 고르기</button></div>`;
  if (!out.ok) {
    const e = T.E[out.kind] || T.E.server;
    return html`${head}<section class="card err" data-testid="error-${out.kind}"><div class="em">${icon(e.ic)}</div><h1 class="h-display">${e.h}</h1><p>${e.t}. ${e.p}</p>
      ${e.tips ? html`<ul>${e.tips.map((t) => html`<li>${icon('i-check')}${t}</li>`)}</ul>` : ''}
      <div class="acts">${e.retry ? html`<button class="btn btn-primary" data-act="identify">${T.retry}</button>` : ''}${e.repick ? html`<button class="btn btn-primary" data-act="find-start">${icon('i-camera')}${T.repick}</button>` : ''}
      ${e.noUnknown ? '' : html`<button class="btn ${e.retry || e.repick ? 'btn-line' : 'btn-primary'}" data-act="register-unknown-photo">${T.regUnknown}</button>`}</div>
      ${out.status ? html`<p class="muted diag" data-testid="diag">확인 정보: ${String(out.status)}${out.detail ? ` · ${out.detail}` : ''}</p>` : ''}</section>
      ${e.lens ? lensOpen() : ''}`;
  }
  const cs = out.cards;
  const first = cs[0]?.level;
  return html`${head}
  <header class="res-head">${f.items[0] ? html`<div class="ph"><img src="${f.items[0].url}" alt=""></div>` : ''}
    <div><h1 class="h-display">${T.F08t}</h1><p>${T.F08s}</p></div></header>
  ${first === 'low' ? lensOpen() : ''}
  ${cs.map(candCard)}
  ${first === 'mid' ? lensClosed() : ''}
  <p class="src">${T.F11}</p>`;
};

V.add = () => html`
  ${nav('내 식물', '', '', T.G02t)}
  <div class="pad" style="padding-top:8px"><h1 class="h-display" style="font-size:calc(28px*var(--fs))">${T.G02t}</h1><p class="muted" style="margin-top:6px;font-size:calc(16px*var(--fs));line-height:1.5">${T.G02}</p></div>
  <button class="card opt main" data-act="find-start"><span class="oi">${icon('i-camera')}</span><span><span class="t" style="display:block">${T.F01t}</span><span class="s" style="display:block">${T.F01s}</span></span>${icon('i-next')}</button>
  <button class="card opt" data-act="bulk-start"><span class="oi">${icon('i-plants')}</span><span><span class="t" style="display:block">${T.BK.opt}</span><span class="s" style="display:block">${T.BK.optS}</span></span>${icon('i-next')}</button>
  <button class="card opt" data-act="go" data-arg="#/catalog"><span class="oi">${icon('i-book')}</span><span><span class="t" style="display:block">도감에서 고르기</span><span class="s" style="display:block">이름을 알면 검색해서 바로 등록해요</span></span>${icon('i-next')}</button>
  <button class="card opt" data-act="register-unknown"><span class="oi">${icon('i-leaf')}</span><span><span class="t" style="display:block">${T.U01t}</span><span class="s" style="display:block">${T.U01s}</span></span>${icon('i-next')}</button>
  ${lensClosed()}`;

function catalogMatches() {
  const q = st.catQ.trim().toLowerCase().replace(/\s+/g, '');
  const filter = FILTERS.find((f) => f[0] === st.catF)?.[2];
  return CAT.filter((e) => {
    if (filter && !filter.includes(e.category)) return false;
    if (!q) return true;
    const hay = [e.nameKo, ...(e.aliasesKo || []), ...(e.nameEn || [])].map((s) => s.toLowerCase().replace(/\s+/g, ''));
    const sci = [e.scientificName, ...e.synonyms].map((s) => norm(s).replace(/\s+/g, ''));
    return hay.some((h) => h.includes(q)) || sci.some((s) => s.includes(norm(q).replace(/\s+/g, '')));
  });
}
const catalogItems = () => {
  const items = catalogMatches();
  const q = st.catQ.trim();
  const kinds = q ? searchVarieties(q, VARIETIES.entries) : [];
  const others = q ? searchKo(q, KO_NAMES, CAT_SCI) : [];
  const flat = (x) => x.toLowerCase().replace(/\s+/g, '');
  const exact = items.some((e) => [e.nameKo, ...(e.aliasesKo || [])].some((n) => flat(n) === flat(q))) || others.some((o) => flat(o.name) === flat(q)) || kinds.some((v) => [v.name, ...v.aliases].some((n) => flat(n) === flat(q)));
  const label = st.renameTarget ? T.K05set : T.K05reg;
  return html`${items.map((e) => html`<button class="cat" data-act="go" data-arg="#/catalog/${e.id}">${entryIll(e)}<div><div class="n">${e.nameKo}</div>${e.aliasesKo?.length ? html`<div class="al">${e.aliasesKo.slice(0, 2).join(', ')}</div>` : ''}<div class="sci">${e.scientificName}</div><div class="chips"><span class="chip c-info">${CATEGORY_KO[e.category].replace(/ ?식물$/, '')}</span><span class="chip c-low">키우기 ${DIFF_KO[e.difficulty]}</span>${e.toxicity.pets === 'toxic' ? html`<span class="chip c-danger">반려동물 주의</span>` : ''}</div></div>${icon('i-next')}</button>`)}
    ${kinds.length ? html`<div class="byname" data-testid="kinds"><h2>${T.NM.kinds}</h2>
      ${kinds.slice(0, KO_SHOWN).map((v) => html`<div class="bn"><span><span class="n">${v.name}</span><span class="s">${v.hint}</span></span><button class="btn btn-soft" data-act="reg-variety" data-arg="${v.name}" aria-label="${v.name} ${label}">${label}</button></div>`)}</div>` : ''}
    ${!items.length && !q ? html`<p class="page-sub" style="padding:20px 4px">이 분류의 식물이 없어요.</p>` : ''}
    ${q && !((items.length || kinds.length) && exact && !others.length) ? html`<div class="byname" data-testid="byname"><h2>${items.length ? T.K06more : T.K06}</h2><p>${T.K06s}</p>
      ${others.slice(0, KO_SHOWN).map((o) => html`<div class="bn"><span><span class="n">${o.name}</span><span class="sci">${o.sci}</span></span><button class="btn btn-soft" data-act="reg-name" data-arg="${o.sci}" aria-label="${o.name} ${label}">${label}</button></div>`)}
      ${exact ? '' : html`<div class="bn"><span><span class="n">‘${q}’</span><span class="s">${T.K07s}</span></span><button class="btn btn-line" data-act="reg-free" aria-label="‘${q}’ ${label}">${label}</button></div>`}</div>` : ''}`;
};
V.catalog = () => html`
  <header class="page-h"><h1 class="h-display">도감</h1></header>
  <p class="page-sub">${st.renameTarget ? '이름을 정할 식물을 골라 주세요' : `흔한 실내식물·꽃 ${CAT.length}종`}</p>
  ${st.renameTarget ? html`<button class="btn btn-line btn-block" style="margin-bottom:12px" data-act="find-for" data-arg="${st.renameTarget}">${icon('i-camera')}도감에 없으면 사진으로 찾기</button>` : ''}
  <label class="search">${icon('i-search')}<input type="search" id="catSearch" value="${st.catQ}" placeholder="${T.G03}" aria-label="도감 검색" autocomplete="off"></label>
  <div class="filters" role="tablist">${FILTERS.map(([k, label]) => html`<button role="tab" aria-selected="${st.catF === k}" class="${st.catF === k ? 'on' : ''}" data-act="filter" data-arg="${k}">${label}</button>`)}</div>
  <div class="cat-list" id="catList">${catalogItems()}</div>
  <p class="src">관리 정보 출처: 농촌진흥청 농사로, 영국 왕립원예협회(RHS) 등. 항목마다 출처·확인일을 적었어요.</p>`;

V.dex = (id) => {
  const e = id ? CAT_BY_ID.get(id) : null;
  if (!e) return html`${nav('뒤로')}<div class="empty"><div class="h-display">도감에 없는 항목이에요</div></div>`;
  const season = seasonOf(today());
  const owned = activePlants().find((p) => p.catalogId === e.id);
  const [k, bg] = illFor(e);
  const SEAS = ['spring', 'summer', 'autumn', 'winter'];
  const tox = e.toxicity;
  const toxTitle = tox.pets === 'toxic' ? '반려동물에게 독성이 있어요' : tox.pets === 'non_toxic' ? '반려동물에게 독성이 없다고 알려져 있어요' : '독성 정보 확인 안 됨';
  // 독성 없음은 중립색·정보 아이콘, 있음·모름은 주의색(QA 하)
  const toxSafe = tox.pets === 'non_toxic';
  return html`
  ${nav('뒤로', '', '', e.nameKo)}
  <div class="dex-hero" style="background:var(${bg})"><svg viewBox="0 0 120 160" style="--bg:var(${bg})" aria-hidden="true"><use href="#ill-${k}"/></svg></div>
  <div class="dex-title"><h1 class="h-display">${e.nameKo}</h1><div class="sci">${e.scientificName}</div><div class="small muted">${T.G05}${e.familyKo ? ` · ${e.familyKo}` : ''}</div><p>${e.summary}</p>
    <div class="chip-row"><span class="chip c-info">${CATEGORY_KO[e.category]}</span><span class="chip c-low">키우기 ${DIFF_KO[e.difficulty]}</span>${owned ? html`<span class="chip c-high">${icon('i-check')}${T.G07own(owned.nickname)}</span>` : ''}</div>
    ${e.features?.length ? html`<ul class="feat-list">${e.features.map((f) => html`<li>${f}</li>`)}</ul>` : ''}</div>
  <div class="card facts">
    <div class="care-row">${icon('i-sun')}<span class="k">빛</span><span class="v">${e.light.text}</span></div>
    <div class="care-row">${icon('i-drop')}<span class="k">물</span><span class="v">${e.water[season].text}</span>
      <div style="grid-column:2/-1"><div class="seasons">${SEAS.map((s) => html`<div class="${s === season ? 'now' : ''}"><b>${SEASON_KO[s]}</b><span>${e.water[s].intervalDays[0] === e.water[s].intervalDays[1] ? '' : `${e.water[s].intervalDays[0]}~`}${e.water[s].intervalDays[1]}일</span>${isStated(e, s) ? '' : html`<em>${T.BS05}</em>`}</div>`)}</div>
      <p class="small muted" style="margin-top:8px">${T.C10}</p>${basisBtn(e)}</div></div>
    <div class="care-row">${icon('i-thermo')}<span class="k">온도</span><span class="v">${e.temperature.optimalMin}~${e.temperature.optimalMax}℃, 겨울에도 ${e.temperature.winterMin}℃ 이상${e.temperature.text ? `. ${e.temperature.text}` : ''}</span></div>
    <div class="care-row">${icon('i-humid')}<span class="k">습도</span><span class="v">${e.humidity.text || ''}</span></div>
    <div class="care-row">${icon('i-pot')}<span class="k">흙</span><span class="v">${e.soil.text}</span></div>
    ${e.repot ? html`<div class="care-row">${icon('i-pot')}<span class="k">분갈이</span><span class="v">${e.repot.text}</span></div>` : ''}
    <div class="care-row">${icon('i-fert')}<span class="k">비료</span><span class="v">${e.fertilizer.text}</span></div>
  </div>
  <div class="tox ${toxSafe ? 'safe' : ''}" data-testid="dex-tox"><div class="t">${icon(toxSafe ? 'i-info' : 'i-alert')}${toxTitle}</div><p>${tox.pets === 'unknown' ? T.G04 : tox.text}</p></div>
  ${e.cautions?.length ? html`<div class="card facts" style="padding:12px 16px">${e.cautions.map((c) => html`<p class="small" style="margin:4px 0">${c}</p>`)}</div>` : ''}
  <div class="src"><p>${sourceLine(e)}</p><ul class="src-list">${e.sources.map((s) => html`<li><a href="${s.url}" target="_blank" rel="noopener noreferrer">${SOURCES.get(s.sourceId)?.title || s.sourceId}</a> (${s.checkedAt})</li>`)}</ul></div>`;
};
function dockDex(id) {
  const e = id ? CAT_BY_ID.get(id) : null;
  if (!e) return '';
  if (st.renameTarget) return html`<button class="btn btn-primary btn-block" data-act="choose-catalog" data-arg="${e.id}">${icon('i-check')}${T.L06choose}</button>`;
  return html`<button class="btn btn-primary btn-block" data-act="reg-catalog" data-arg="${e.id}">${icon('i-plus')}${T.G07reg}</button>`;
}

V.settings = () => {
  const s = st.settings;
  const nPhotos = st.photoIds.size;
  const recCount = Object.values(st.records).reduce((a, b) => a + b.length, 0);
  const last = s.lastBackupAt ? `${fmtMonthDay(kstDateOf(s.lastBackupAt))} (${diffDays(today(), kstDateOf(s.lastBackupAt))}일 전)` : '아직 없어요';
  const withPhotos = s.backupPhotos !== false;
  const time = s.calendarTime || '08:00';
  const rep = s.calendarRepeat || 'daily';
  const demo = mockMode() === 'demo';
  return html`
  ${nav('내 식물', '설정·백업')}
  <div class="keep">${icon('i-alert')}<span>${INSTALL === 'ios' ? T.IN09 : T.B03}${canInstall() ? html` <button class="link" data-act="install">${T.IN03}</button>` : ''}</span></div>
  <p class="set-label">글자 크기</p>
  <div class="card set-group"><div class="set-row"><div class="seg wide" role="group" aria-label="글자 크기">${Object.entries(T.TS).map(([k, v]) => html`<button class="${textSize() === k ? 'on' : ''}" aria-pressed="${textSize() === k}" data-act="text-size" data-arg="${k}">${v}</button>`)}</div></div></div>
  <p class="set-label">백업</p>
  <div class="card set-group">
    <div class="set-row"><div><div class="k">마지막 백업</div><div class="s" data-testid="last-backup">${last}</div></div></div>
    <button class="set-row" data-act="toggle-photos" role="switch" aria-checked="${withPhotos}"><div><div class="k">${T.B04t}</div><div class="s">${T.B04(nPhotos, st.photoMb ?? '…')}</div></div><span class="switch ${withPhotos ? '' : 'off'}"></span></button>
    <button class="set-row" data-act="export"><span style="color:var(--indigo-text)">${icon('i-down')}</span><div><div class="k" style="color:var(--indigo-text)">백업 파일 만들기</div></div></button>
    <button class="set-row" data-act="import"><span style="color:var(--indigo-text)">${icon('i-up')}</span><div><div class="k" style="color:var(--indigo-text)">백업 파일 불러오기</div><div class="s">지금 기록과 합치거나 바꿀 수 있어요</div></div></button>
  </div>
  <p class="set-label">캘린더 알림</p>
  <div class="card set-group">
    <label class="set-row"><div><div class="k">${T.A02t}</div><div class="s">${fmtTime(time)}</div></div><input class="time-in" type="time" id="calTime" value="${time}" aria-label="${T.A02t}"></label>
    <div class="set-row" style="display:block"><div class="k">${T.A02r}</div>
      <div class="seg" style="margin-top:8px">${Object.entries(T.A02opts).map(([k, v]) => html`<button class="${rep === k ? 'on' : ''}" data-act="cal-repeat" data-arg="${k}" aria-pressed="${rep === k}">${v}</button>`)}</div></div>
    <button class="set-row" data-act="ics"><span style="color:var(--indigo-text)">${icon('i-cal')}</span><div><div class="k" style="color:var(--indigo-text)">${T.A01t}</div><div class="s">${T.A01}</div></div></button>
    ${s.calendarExportedAt ? html`<div class="set-row"><div class="s">${T.A04} ${T.A05}</div></div>` : ''}
  </div>
  <p class="set-label">이름 찾기</p>
  <div class="card set-group">
    <button class="set-row" data-act="toggle-demo" role="switch" aria-checked="${demo}"><div><div class="k">${T.N03t}</div><div class="s">${T.N03}</div></div><span class="switch ${demo ? '' : 'off'}"></span></button>
    <div class="set-row" id="about"><div><div class="k">이름 판별: Pl@ntNet</div><div class="s">${T.F10} 이름 판별은 Pl@ntNet 제공(Powered by Pl@ntNet).</div></div></div>
  </div>
  <p class="set-label">저장 공간</p>
  <div class="card set-group"><div class="set-row" style="display:block"><div style="display:flex;justify-content:space-between"><span class="k">사용 중</span><span class="muted" id="usage">${st.usageText || '확인 중'}</span></div><div class="meter"><i style="width:${st.usagePct ?? 2}%"></i></div><div class="s" style="margin-top:6px">식물 ${st.plants.filter((p) => !p.archived).length}개, 기록 ${recCount}개, 사진 ${nPhotos}장</div></div></div>
  <p class="set-label">출처·정보</p>
  <div class="card set-group">
    <div class="set-row"><div><div class="k">${T.BS07}</div><div class="s">${T.BS07s}</div></div></div>
    <div class="set-row"><div><div class="k">도감 출처 (${catalogData.catalogVersion} 판)</div>${catalogData.sourcesIndex.map((src) => html`<div class="s">${src.title} · ${src.publisher}</div>`)}<div class="s" style="margin-top:6px">반려동물 독성 ‘없음’은 미국 동물학대방지협회(ASPCA) 자료로 확인한 종에만 적고, ‘있음’은 대학·기관 자료만 있어도 적어요.</div></div></div>
    <div class="set-row"><div><div class="k">글꼴</div><div class="s">원티드 산스(Wanted Sans) — SIL 오픈 폰트 라이선스 1.1${st.preview ? '' : html` (<a href="./fonts/LICENSE-WantedSans-OFL.txt">라이선스 원문</a>)`}</div></div></div>
    <div class="set-row"><div><div class="k">이 앱이 밖으로 보내는 것</div><div class="s">[이름 찾기]를 누를 때 고른 사진만 Pl@ntNet으로 보내요. 그 밖의 기록·사진은 이 기기 밖으로 나가지 않아요. 품종 [사진 보기]와 출처 링크는 누를 때만 바깥 사이트(네이버 검색, 자료 원문)를 열어요. 광고·분석 도구는 쓰지 않아요.</div></div></div>
    <div class="set-row"><div><div class="k">앱 버전</div><div class="s">${APP_VERSION}</div></div></div>
  </div>`;
};

// ---------------------------------------------------------------- 라우터·렌더
const safeDecode = (s) => { try { return decodeURIComponent(s); } catch { return s; } };
function route() {
  const h = location.hash.replace(/^#/, '') || '/today';
  const [path] = h.split('?');
  const parts = path.split('/').filter(Boolean);
  return { name: parts[0] || 'today', arg: parts.slice(1).join('/') ? safeDecode(parts.slice(1).join('/')) : null, query: h.split('?')[1] || '' };
}
const TAB_OF = { today: 'today', plants: 'plants', plant: 'plants', add: 'plants', check: 'plants', settings: 'plants', find: 'find', bulk: 'find', catalog: 'catalog' };

// 복구 화면(보안 S2): 화면을 그리다 예외가 나도 백업·설정으로 갈 수 있게
const recoveryView = () => html`<section class="card err" data-testid="recovery"><div class="em">${icon('i-info')}</div><h1 class="h-display">${T.R01.t}</h1><p>${T.R01.p}</p>
  <div class="acts col"><button class="btn btn-primary" data-act="rescue-export">${icon('i-down')}${T.R01.export}</button><button class="btn btn-line" data-act="go" data-arg="#/settings">${T.R01.settings}</button><button class="btn btn-line" data-act="rescue-reload">${T.R01.reload}</button></div></section>`;
function showRecovery(err) {
  if (err) console.error(err);
  if (!$('#view')) return;
  $('#view').innerHTML = String(recoveryView());
  for (const id of ['#dock', '#ctaDock']) { $(id).innerHTML = ''; $(id).classList.remove('on'); }
  document.documentElement.style.setProperty('--dockh', '0px');
}

function render() {
  if (st.failed && route().name !== 'settings') { showRecovery(); return; }
  try {
    renderRoute();
  } catch (e) {
    showRecovery(e);
  }
}
/** 보던 자리를 지키며 다시 그리기 */
function renderKeep() { const y = scrollY; render(); scrollTo(0, y); }
function renderRoute() {
  const r = route();
  // 해시의 id 검사(보안 S2): 허용 문자가 아니면 '찾을 수 없어요'로
  const id = r.arg !== null && ROUTE_ID.test(r.arg) ? r.arg : null;
  let body;
  let dock = '';
  let cta = '';
  if (r.name === 'plants') body = V.plants();
  else if (r.name === 'plant') body = V.plant(id);
  else if (r.name === 'check') body = V.check(id, r.query);
  else if (r.name === 'find' && r.arg === 'result') body = V.result();
  else if (r.name === 'find') { body = V.find(); dock = dockFind(); }
  else if (r.name === 'bulk') { body = r.arg === 'review' ? V.bulkReview() : V.bulk(); dock = r.arg === 'review' ? dockBulkReview() : dockBulk(); }
  else if (r.name === 'add') body = V.add();
  else if (r.name === 'catalog' && r.arg) { body = V.dex(id); cta = dockDex(id); }
  else if (r.name === 'catalog') body = V.catalog();
  else if (r.name === 'settings') body = V.settings();
  else body = V.today();
  $('#view').innerHTML = String(body);
  watchTiles();
  $('#dock').innerHTML = String(dock);
  $('#dock').classList.toggle('on', !!String(dock));
  $('#ctaDock').innerHTML = String(cta);
  $('#ctaDock').classList.toggle('on', !!String(cta));
  const tab = TAB_OF[r.name] || 'today';
  for (const b of document.querySelectorAll('.tab')) {
    const on = b.dataset.tab === tab;
    b.classList.toggle('on', on);
    if (on) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
  }
  const n = dueList().length;
  const badge = $('#badge');
  badge.textContent = n;
  badge.hidden = n === 0;
  try { if (navigator.setAppBadge) (n ? navigator.setAppBadge(n) : navigator.clearAppBadge()).catch(() => {}); } catch { /* 보조 기능 */ }
  $('#demoFlag').hidden = !mockMode();
  document.documentElement.classList.toggle('demo', !!mockMode());
  requestAnimationFrame(syncDockPadding);
  if (r.name === 'settings') refreshUsage();
}
const textSize = () => (st.settings.textSize === 'large' ? 'large' : 'normal');
const applyTextSize = () => { document.documentElement.dataset.text = textSize(); };
const markScrolled = () => document.documentElement.classList.toggle('scrolled', scrollY > 90);
function syncDockPadding() {
  const d = $('#dock').classList.contains('on') ? $('#dock') : $('#ctaDock').classList.contains('on') ? $('#ctaDock') : null;
  document.documentElement.style.setProperty('--dockh', `${d ? d.offsetHeight : 0}px`);
}
async function refreshUsage() {
  const est = await storageEstimate();
  let mb = 0;
  for (const id of st.photoIds) {
    if (!st.photoBytes.has(id)) {
      const p = await st.db.get('photos', id);
      if (p) st.photoBytes.set(id, p.main.byteLength + p.thumb.byteLength);
    }
    mb += (st.photoBytes.get(id) || 0) * 1.37;
  }
  const photoMb = Math.max(0.1, Math.round((mb / 1048576) * 10) / 10);
  const text = est?.usage !== undefined ? `약 ${Math.max(0.1, Math.round((est.usage / 1048576) * 10) / 10)}MB` : '확인할 수 없어요';
  const pct = est?.quota ? Math.min(100, Math.max(2, (est.usage / est.quota) * 100)) : 2;
  if (text !== st.usageText || photoMb !== st.photoMb || pct !== st.usagePct) {
    st.usageText = text; st.photoMb = photoMb; st.usagePct = pct;
    if (route().name === 'settings') renderKeep();
  }
}

/** 화면 이동. 열려 있던 시트의 뒤로 가기 자리를 치운 뒤 옮기고, 새 화면이 그려지면 끝난다 */
const scrollMem = new Map();
let movingForward = false;
async function go(hash, { replace = false } = {}) {
  await popping;
  if (location.hash === hash) { render(); return; }
  st.navDepth += 1;
  scrollMem.set(location.hash || '#/today', scrollY); // 뒤로 돌아오면 보던 자리로
  movingForward = true;
  const drawn = new Promise((res) => { addEventListener('hashchange', () => res(), { once: true }); setTimeout(res, 1000); });
  if (replace) location.replace(hash); else location.hash = hash;
  await drawn;
}

// 시트·대화상자가 열리면 방문 기록에 한 칸을 더해, 휴대폰 뒤로 가기가 화면을 떠나지 않고 시트만 닫게 한다
let ovPushed = false;
let popping = null;
let popped = null;
async function holdBack() {
  await popping;
  if (ovPushed || !$('#scrim').classList.contains('on')) return;
  ovPushed = true;
  history.pushState({ overlay: true }, '');
}
function releaseBack() {
  if (!ovPushed) return;
  ovPushed = false;
  popping = new Promise((res) => {
    popped = () => { popping = null; popped = null; res(); };
    setTimeout(() => popped?.(), 1000); // popstate가 오지 않는 브라우저 대비
  });
  history.back();
}
function onPopState() {
  if (popped) { popped(); return; }
  if (!ovPushed) return;
  ovPushed = false;
  hideOverlays();
}

// ---------------------------------------------------------------- 알림·시트·대화상자
/** cheer를 주면 응원 그림과 제목이 있는 밝은 알림으로 보여 준다: { mood, title } */
function toast(msg, undoFn = null, cheer = null, btn = '되돌리기') {
  clearTimeout(st.toastTimer);
  st.undo = undoFn;
  $('#toast').classList.toggle('cheer', !!cheer);
  $('#toastArt').innerHTML = cheer ? String(friend(cheer.mood, 76)) : '';
  $('#toastMsg').innerHTML = String(cheer ? html`<b>${cheer.title}</b> <span>${msg}</span>` : html`${msg}`);
  $('#toastBtn').hidden = !undoFn;
  $('#toastBtn').textContent = btn;
  $('#toast').classList.add('on');
  st.toastTimer = setTimeout(() => { $('#toast').classList.remove('on'); st.undo = null; }, 5000);
}
function openSheet(content) {
  $('#sheet').innerHTML = String(content);
  $('#sheet').classList.add('on');
  $('#scrim').classList.add('on');
  holdBack();
}
function openDialog(content) {
  $('#dialog').innerHTML = String(content);
  $('#dialog').classList.add('on');
  $('#scrim').classList.add('on');
  holdBack();
  $('#dialog').querySelector('button')?.focus();
}
function closeOverlays() {
  hideOverlays();
  releaseBack();
}
function hideOverlays() {
  for (const id of ['#sheet', '#dialog', '#scrim']) $(id).classList.remove('on');
  st.sheet = null;
  st.dialog = null;
}
function confirmDialog(title, body, yes, no, onYes, { danger = false } = {}) {
  st.dialog = { onYes };
  openDialog(html`<h2>${title}</h2>${body ? html`<p>${body}</p>` : ''}<div class="acts"><button class="btn btn-line" data-act="close-overlay">${no}</button><button class="btn ${danger ? 'btn-danger' : 'btn-primary'}" data-act="dialog-yes">${yes}</button></div>`);
}

function sheetRecord(plantId) {
  const p = st.plants.find((x) => x.id === plantId);
  st.rec ||= { plantId, type: 'water', date: today(), note: '' };
  const r = st.rec;
  const TYPES = [['water', 'i-drop', '물'], ['fertilizer', 'i-fert', '비료'], ['repot', 'i-pot', '분갈이'], ['note', 'i-note', '메모']];
  openSheet(html`<div class="grab"></div><h2>${T.W10t}</h2><p class="sub">${p.nickname}</p>
    <div class="field"><span class="lb">${T.W10q}</span><div class="types">${TYPES.map(([k, ic, label]) => html`<button class="${r.type === k ? 'on' : ''}" aria-pressed="${r.type === k}" data-act="rec-type" data-arg="${k}">${icon(ic)}${label}</button>`)}</div></div>
    <div class="field"><label class="lb" for="recDate">날짜</label><input class="box" type="date" id="recDate" value="${r.date}" max="${today()}"></div>
    <p class="warnline" id="recWarn">${T.W11}</p>
    <div class="field"><label for="recMemo">${T.W10memo} <span class="muted" style="font-weight:500">(선택)</span></label><textarea id="recMemo" maxlength="300" placeholder="${T.W10ph}">${r.note}</textarea></div>
    <div class="field"><span class="lb">사진 <span class="muted" style="font-weight:500">(선택)</span></span>
      ${r.photo ? html`<div class="recpic"><img src="${r.photo.url}" alt="붙인 사진"><button class="btn btn-line" data-act="rec-photo">바꾸기</button><button class="btn btn-line" data-act="rec-photo-off">빼기</button></div>`
        : html`<button class="btn btn-line btn-block" data-act="rec-photo">${icon('i-camera')}사진 붙이기</button>`}</div>
    <div class="acts"><button class="btn btn-primary btn-block" data-act="save-record">저장</button></div>`);
}
/** 사진 크게 보기. 앞뒤 사진으로 넘길 수 있음 */
async function viewPhoto(recId) {
  const r = Object.values(st.records).flat().find((x) => x.id === recId);
  if (!r || !recPhoto(r)) return;
  await loadPhotos([r.photoId], { main: true });
  const g = growthOf(r.plantId);
  const i = g.findIndex((x) => x.id === recId);
  const step = (d, label) => html`<button class="btn btn-line" data-act="view-photo" data-arg="${g[i + d]?.id || ''}" ${g[i + d] ? '' : 'disabled'}>${label}</button>`;
  openSheet(html`<div class="grab"></div><h2>${growthDate(r)}</h2><p class="sub">${st.plants.find((p) => p.id === r.plantId)?.nickname}${g.length > 1 ? `, ${g.length}장 가운데 ${i + 1}번째` : ''}</p>
    <div class="bigpic">${recImg(r, 'main')}</div>${r.note ? html`<p class="bignote">${r.note}</p>` : ''}
    ${g.length > 1 ? html`<div class="step2">${step(-1, '이전 사진')}${step(1, '다음 사진')}</div>` : ''}
    <div class="acts"><button class="btn btn-soft btn-block" data-act="close-overlay">닫기</button></div>`);
}
function sheetCycle(plantId) {
  const p = st.plants.find((x) => x.id === plantId);
  const e = entryOf(p);
  const season = seasonOf(today());
  const base = e ? e.water[season].intervalDays[0] : TEMP_INTERVAL;
  st.cycle ||= { plantId, val: intervalFor(p, e, season).days, all: p.water?.override?.mode === 'all' };
  const c = st.cycle;
  openSheet(html`<div class="grab"></div><h2>${T.C03t}</h2><p class="sub">${e ? T.C03(p.nickname, SEASON_KO[season], base) : `${p.nickname} — ${T.U04}`}</p>
    <div class="stepper"><button data-act="cyc" data-arg="-1" aria-label="하루 줄이기">${icon('i-minus')}</button><div class="val" id="cycVal" aria-live="polite">${c.val}일<small>마다 확인</small></div><button data-act="cyc" data-arg="1" aria-label="하루 늘리기">${icon('i-plus')}</button></div>
    <div class="warnline ${c.val < base * 0.5 ? 'on' : ''}">${T.C07}</div>
    <button class="check ${c.all ? 'on' : ''}" data-act="cyc-all" aria-pressed="${c.all}"><span class="bx">${c.all ? icon('i-check') : ''}</span><span><span class="t" style="display:block">${T.C05t}</span><span class="s" style="display:block">${c.all ? T.C06 : T.C05(SEASON_KO[season])}</span></span></button>
    <div class="acts"><button class="btn btn-primary btn-block" data-act="save-cycle">저장</button><button class="btn btn-line btn-block" data-act="reset-cycle">${T.C08reset}</button></div>`);
}
function sheetEdit(plantId) {
  const p = st.plants.find((x) => x.id === plantId);
  st.sheet = { kind: 'edit', plantId };
  openSheet(html`<div class="grab"></div><h2>정보 바꾸기</h2><p class="sub">${p.nickname}</p>
    <div class="field"><label class="lb" for="edNick">애칭</label><input class="box" id="edNick" maxlength="30" value="${p.nickname}"></div>
    <div class="field"><label class="lb" for="edLoc">위치</label><input class="box" id="edLoc" maxlength="30" value="${p.location || ''}" placeholder="예: 거실 창가">
      ${placesOf(activePlants()).some(([l]) => l !== p.location) ? html`<div class="places" aria-label="쓰던 위치">${placesOf(activePlants()).slice(0, 6).map(([l]) => html`<button data-act="fill-place" data-arg="${l}">${l}</button>`)}</div>` : ''}</div>
    <div class="field"><label class="lb" for="edAcq">들인 날</label><input class="box" type="date" id="edAcq" value="${p.acquiredAt}" max="${today()}"></div>
    <div class="field"><label class="lb" for="edMemo">메모</label><textarea id="edMemo" maxlength="500">${p.memo || ''}</textarea></div>
    <p class="warnline" id="edWarn"></p>
    <div class="acts"><button class="btn btn-primary btn-block" data-act="save-edit">저장</button>
      <button class="btn btn-line btn-block" data-act="rename-plant" data-arg="${p.id}">${icon('i-search')}식물 이름 다시 정하기</button>
      ${namesFor(p).length > 1 ? html`<button class="btn btn-line btn-block" data-act="names-plant" data-arg="${p.id}">${icon('i-leaf')}${T.NM.btn}</button>` : ''}
      <button class="btn btn-line btn-block" data-act="change-photo">${icon('i-camera')}대표 사진 바꾸기</button>
      <button class="btn btn-line btn-block danger-text" data-act="delete-plant">이 식물 지우기</button></div>`);
}

// ---------------------------------------------------------------- 사진 고르기·이름 찾기
const picker = () => $('#picker');
function openPicker(mode, forPlantId = null) {
  st.pickMode = mode;
  st.pendingFor = forPlantId; // 사진을 고르지 않고 나갔던 앞 식물이 남지 않게 매번 새로 정함
  const inp = picker();
  inp.value = '';
  inp.multiple = mode !== 'replace-photo' && mode !== 'record';
  inp.click();
}
async function onPicked(files) {
  const mode = st.pickMode;
  if (!files.length) return;
  if (mode === 'replace-photo') return replacePhoto(files[0]);
  if (mode !== 'record') st.leftFlow = null;
  if (mode === 'record') return attachRecPhoto(files[0]);
  if (mode === 'bulk' || (mode === 'new' && files.length > MAX_PHOTOS && !st.pendingFor)) return startBulk(files);
  const f = st.find;
  if (mode === 'new') {
    for (const it of f.items) URL.revokeObjectURL(it.url);
    st.find = { items: [], organs: [], sel: 0, loading: false, outcome: null, forPlantId: st.pendingFor || null };
    st.pendingFor = null;
  }
  const room = MAX_PHOTOS - st.find.items.length;
  const take = [...files].slice(0, room);
  st.find.warn = files.length > room ? T.F02 : null;
  let bad = 0;
  for (const file of take) {
    try {
      const out = await processPhoto(file);
      st.find.items.push({ ...out, url: URL.createObjectURL(out.main) });
      st.find.organs.push('auto');
    } catch (e) {
      if (!(e instanceof PhotoError)) console.warn(e);
      bad += 1;
    }
  }
  if (!st.find.items.length) {
    st.find.outcome = { ok: false, kind: 'unreadable' };
    go('#/find/result');
    return;
  }
  if (bad) toast(`${T.E.unreadable.t}. ${T.E.unreadable.p}`);
  st.find.sel = mode === 'new' ? 0 : st.find.items.length - 1;
  if (route().name === 'find' && !route().arg) render(); else go('#/find');
}

function setRecPhoto(photo) {
  if (st.rec?.photo) URL.revokeObjectURL(st.rec.photo.url);
  if (st.rec) st.rec.photo = photo;
}
/** 적던 값을 잃지 않게 시트의 입력을 st.rec로 옮김 */
function keepRecInputs() {
  if (!$('#recMemo') || !st.rec) return;
  st.rec.note = $('#recMemo').value;
  st.rec.date = $('#recDate').value;
}
async function attachRecPhoto(file) {
  const rec = st.rec;
  if (!rec) return;
  try {
    const out = await processPhoto(file, { growth: true });
    if (st.rec !== rec) return; // 그사이 시트를 새로 열었음
    keepRecInputs();
    setRecPhoto({ ...out, url: URL.createObjectURL(out.main) });
    sheetRecord(rec.plantId);
  } catch {
    toast(`${T.E.unreadable.t}. ${T.E.unreadable.p}`);
  }
}

async function runIdentify() {
  const f = st.find;
  if (f.loading || !f.items.length) return;
  f.loading = true;
  render();
  const out = await identify({ images: f.items.map((x) => x.identify), organs: f.organs }, {
    apiKey: PLANTNET_API_KEY, lang: PLANTNET_LANG, online: navigator.onLine, mock: mockMode(),
    blockedUntil: mockMode() ? null : st.settings.idBlockedUntil,
  });
  f.loading = false;
  if (out.ok) {
    out.cards = buildCandidates(out.results, CAT, (sci) => lookupKo(sci, KO_IX));
    if (out.remaining !== null && !mockMode()) await setSetting('lastRemaining', out.remaining);
  } else if (out.kind === 'limit' && out.blockedUntil && !mockMode()) {
    await setSetting('idBlockedUntil', out.blockedUntil);
  }
  f.outcome = out;
  if (st.find !== f) return; // 그사이 다른 사진으로 새로 시작했음
  if (route().name === 'find') { go('#/find/result'); return; }
  // 다른 화면에서 하던 일을 끊지 않고 알리기만 함. 놓쳐도 '이름 찾기'를 누르면 결과가 나옴
  f.unseen = true;
  toast(out.ok ? T.F12 : T.F12no, () => { if (st.find === f) go('#/find/result'); }, null, T.F12btn);
}
/** 찾는 중이거나 아직 보지 않은 결과가 있으면 그 화면으로. 없으면 false */
function resumeFind() {
  const f = st.find;
  if (route().name === 'find' || !(f.loading || f.unseen)) return false;
  go(f.loading ? '#/find' : '#/find/result');
  return true;
}
async function setSetting(k, v) {
  await st.db.setSetting(k, v);
  st.settings[k] = v;
}

// ---------------------------------------------------------------- 여러 식물 한꺼번에 등록
const BULK_NAMES = { entry: (id) => CAT_BY_ID.get(id).nameKo, guess: candKo };
const bulkGroups = () => groupItems(st.bulk.items, BULK_NAMES);
const isNamed = (g) => g.key !== CHECK && g.key !== WAIT;
const bulkMode = (g) => st.bulk.modes[g.key] || (isNamed(g) ? 'each' : 'off');
const bulkLeft = () => st.bulk.items.filter((it) => !it.off && ['wait', 'busy', 'fail'].includes(it.state)).length;
/** 이 묶음에서 새로 생길 식물 수 */
const bulkPlants = (g) => ({ off: 0, one: 1, each: g.items.length })[g.items.length > 1 || bulkMode(g) !== 'one' ? bulkMode(g) : 'each'];
const bulkQuit = () => html`<button class="link" data-act="bulk-quit">${T.BK.quit}</button>`;
const bulkEmpty = () => html`${nav('뒤로', T.BK.nav)}<div class="empty" style="margin-top:20px">${friend('find', 104)}<div class="h-display">${T.BK.opt}</div><p>${T.BK.optS}</p><button class="btn btn-primary" data-act="bulk-start">${icon('i-camera')}사진 고르기</button></div>`;
const bulkTile = (it) => html`<span class="bt ${it.state}" id="bt-${it.i}" role="img" aria-label="사진 ${it.i + 1} ${T.BK.st[it.state]}">${it.url ? html`<img src="${it.url}" alt="">` : ''}${it.state === 'done' ? icon('i-check') : ['none', 'fail', 'bad'].includes(it.state) ? html`<b>?</b>` : ''}</span>`;

V.bulk = () => {
  const b = st.bulk;
  if (!b) return bulkEmpty();
  const total = b.items.length;
  if (b.phase === 'ready') {
    return html`${nav('뒤로', T.BK.nav, bulkQuit())}
    ${b.over ? html`<p class="warnline on" style="margin:0 16px 10px">${T.BK.over(BULK_MAX)}</p>` : ''}
    <div class="empty" style="margin-top:20px">${friend('find', 104)}<h1 class="h-display">${T.BK.t(total)}</h1><p>${T.BK.s}</p></div>
    <p class="tip">${icon('i-info')}<span>${T.BK.cost(total)}</span></p>`;
  }
  const found = total - bulkLeft();
  const failed = b.items.filter((it) => it.state === 'fail').length;
  const head = b.phase === 'run' ? T.BK.run : b.stop ? '' : bulkLeft() ? T.BK.paused : T.BK.rt(bulkGroups().filter(isNamed).length);
  return html`${nav('뒤로', T.BK.nav, bulkQuit())}
  <div class="pad bulk-h"><h1 class="h-display">${head || T.BK.paused}</h1><p class="muted" id="bulkN" role="status">${T.BK.prog(found, total)}</p>
    <div class="bulk-bar"><i id="bulkBar" style="width:${(found / total) * 100}%"></i></div>
    ${b.phase === 'run' ? html`<p class="small muted">${T.BK.keep}</p>` : ''}</div>
  ${b.phase !== 'run' && b.stop ? html`<p class="tip">${icon('i-info')}<span>${T.BK.stop[b.stop] || T.BK.stop.server}</span></p>` : b.phase !== 'run' && failed ? html`<p class="tip">${icon('i-info')}<span>${T.BK.failed(failed)}</span></p>` : ''}
  <div class="bulk-grid">${b.items.map(bulkTile)}</div>`;
};
function dockBulk() {
  const b = st.bulk;
  if (!b) return '';
  if (b.phase === 'run') return html`<button class="btn btn-line btn-block" data-act="bulk-pause" ${b.pausing ? raw('disabled') : ''}>${T.BK.pause}</button>`;
  const blocked = !mockMode() && st.settings.idBlockedUntil && new Date(st.settings.idBlockedUntil) > new Date();
  const none = !PLANTNET_API_KEY && !mockMode();
  const left = bulkLeft();
  const any = b.items.some((it) => !['wait', 'busy'].includes(it.state));
  const see = (cls, label) => html`<button class="btn ${cls} btn-block" data-act="bulk-review">${label}</button>`;
  if (b.phase === 'ready' && !blocked && !none) {
    return html`<div class="notice"><b>${T.F05b}</b> ${T.F05}</div><button class="btn btn-primary btn-block" data-act="bulk-run">${icon('i-search')}${T.BK.start(left)}</button>`;
  }
  if (!left) return see('btn-primary', T.BK.done);
  if (blocked || none) {
    const e = blocked ? T.E.limit : T.E.notConfigured;
    return html`${b.stop ? '' : html`<div class="notice">${e.t}</div>`}${any ? see('btn-primary', T.BK.review) : html`<button class="btn btn-block" disabled>${blocked ? T.E04btn : e.t}</button>`}`;
  }
  return html`<button class="btn btn-primary btn-block" data-act="bulk-run">${icon('i-search')}${T.BK.resume(left)}</button>${any ? html`<div style="margin-top:8px">${see('btn-line', T.BK.review)}</div>` : ''}`;
}

const BULK_SHOWN = 10; // 묶음에서 처음 보이는 사진 수
function bulkGroupCard(g) {
  const n = g.items.length;
  const check = !isNamed(g);
  const wait = g.key === WAIT;
  const title = wait ? T.BK.waitT : check ? T.BK.check : g.name;
  const open = st.bulk.open.has(g.key);
  const mode = bulkMode(g);
  const sci = check ? null : g.items[0].target.spec.catalogId ? CAT_BY_ID.get(g.items[0].target.spec.catalogId).scientificName : new Set(g.items.map((x) => x.target.spec.scientificName)).size === 1 ? g.items[0].target.spec.scientificName : null;
  const modes = check ? [['off', wait ? T.BK.waitOff : T.BK.none], ['each', T.BK.unknown]] : [['each', T.BK.each(n)], ...(n > 1 ? [['one', T.BK.one]] : []), ['off', T.BK.none]];
  return html`<section class="card bg" data-group="${g.key}">
    <div class="bg-h"><div><h2>${title} <span>${T.BK.n(n)}</span></h2>${sci && sci !== g.name ? html`<div class="sci">${sci}</div>` : ''}</div>${check ? '' : html`<button class="btn btn-soft" data-act="bulk-group" data-arg="${g.key}">${T.BK.rename}</button>`}</div>
    ${check ? html`<p class="s">${wait ? T.BK.waitS : T.BK.checkS}</p>` : ''}
    <div class="bulk-grid in">${(open ? g.items : g.items.slice(0, BULK_SHOWN)).map(({ it }) => {
      const unsure = !check && !it.assign && it.cards[0].level === 'mid';
      return html`<button class="bt" data-act="bulk-photo" data-arg="${it.i}" aria-label="${title} 사진 ${it.i + 1}${unsure ? ', 한 번 더 확인' : ''}">${it.url ? html`<img src="${it.url}" alt="">` : ''}${unsure ? html`<b>?</b>` : ''}</button>`;
    })}</div>
    ${n > BULK_SHOWN ? html`<button class="more" data-act="bulk-more" data-arg="${g.key}" aria-expanded="${open}">${open ? T.BK.less : T.BK.more(n - BULK_SHOWN)}</button>` : ''}
    <div class="seg" role="radiogroup" aria-label="등록 방법">${modes.map(([k, label]) => html`<button role="radio" aria-checked="${mode === k}" class="${mode === k ? 'on' : ''}" data-act="bulk-mode" data-arg="${k}|${g.key}">${label}</button>`)}</div>
    ${mode === 'one' && n > 1 ? html`<p class="s">${T.BK.oneS(n - 1)}</p>` : ''}</section>`;
}
V.bulkReview = () => {
  const b = st.bulk;
  if (!b) return bulkEmpty();
  const groups = bulkGroups();
  const bad = b.items.filter((it) => it.state === 'bad').length;
  const off = b.items.filter((it) => it.off).length;
  const unsure = groups.some((g) => isNamed(g) && g.items.some(({ it }) => !it.assign && it.cards[0].level === 'mid'));
  return html`${nav('사진', T.BK.nav, bulkQuit())}
  <div class="pad bulk-h"><h1 class="h-display">${T.BK.rt(groups.filter(isNamed).length)}</h1><p class="muted">${T.BK.rs}${unsure ? ` ${T.BK.rq}` : ''}</p>
    ${bad ? html`<p class="small muted">${T.BK.bad(bad)}</p>` : ''}</div>
  ${groups.map(bulkGroupCard)}
  ${off ? html`<p class="bulk-off">${T.BK.off(off)} <button class="link" data-act="bulk-undrop">${T.BK.offBack}</button></p>` : ''}
  <p class="src">이름 판별: Pl@ntNet 제공. 사진만으로 찾은 이름이라 틀릴 수 있어요.</p>`;
};
function dockBulkReview() {
  if (!st.bulk) return '';
  const n = bulkGroups().reduce((a, g) => a + bulkPlants(g), 0);
  const busy = st.bulk.saving;
  return html`<button class="btn btn-primary btn-block" data-act="bulk-register" ${!n || busy ? raw('disabled') : ''}>${busy ? T.BK.saving : T.BK.reg(n)}</button>`;
}
/** 사진(들)의 이름 고르기: 그 사진의 후보 → 이미 나온 다른 묶음 → 도감 전체 */
function sheetBulk(items) {
  const b = st.bulk;
  b.chosen = items;
  const now = new Set(items.map((it) => bulkGroups().find((g) => g.items.some((x) => x.it === it))?.key));
  const byKey = new Map();
  const add = (t, score) => { const o = byKey.get(t.key) || { t, score: 0 }; o.score += score; byKey.set(t.key, o); };
  for (const it of items) for (const c of it.cards || []) add(targetOf(c, BULK_NAMES), c.score);
  const cands = [...byKey.values()].sort((x, y) => y.score - x.score).slice(0, 5).map((o) => o.t);
  const others = bulkGroups().filter((g) => isNamed(g) && !cands.some((t) => t.key === g.key)).map((g) => g.items[0].target);
  const shown = new Set([...cands, ...others].map((t) => t.key));
  const exactNames = [...new Map(items.flatMap((it) => (it.cards || []).slice(0, 2)).map((c) => [c.sci, c])).values()].slice(0, 4).flatMap(namesFor)
    .map(optionTarget).filter((t) => !shown.has(t.key) && shown.add(t.key)).slice(0, 24);
  b.options = [...cands, ...others, ...exactNames];
  const opt = (t) => { const on = now.size === 1 && now.has(t.key); return html`<button class="${on ? 'on' : ''}" aria-pressed="${on}" data-act="bulk-assign" data-arg="${b.options.indexOf(t)}"><span>${t.name}</span>${on ? icon('i-check') : ''}</button>`; };
  const one = items.length === 1 ? items[0] : null;
  openSheet(html`<div class="grab"></div><h2>${T.BK.pick}</h2>${one ? '' : html`<p class="sub">${T.BK.pickN(items.length)}</p>`}
    ${one?.mainUrl ? html`<div class="bigpic small"><img src="${one.mainUrl}" alt="고른 사진"></div>` : ''}
    <div class="bulk-opts">${[...cands, ...others].map(opt)}</div>
    ${exactNames.length ? html`<h3 class="nm-h">${T.NM.btn}</h3><div class="bulk-opts">${exactNames.map(opt)}</div>` : ''}
    <div class="field"><label for="bulkDex">${T.BK.dex}</label><select id="bulkDex" class="box"><option value="">고르세요</option>${[...CAT].sort((x, y) => x.nameKo.localeCompare(y.nameKo, 'ko')).map((e) => html`<option value="${e.id}">${e.nameKo}</option>`)}</select></div>
    <div class="step2">${now.has(CHECK) || now.has(WAIT) ? '' : html`<button class="btn btn-line" data-act="bulk-later">${T.BK.later}</button>`}<button class="btn btn-line" data-act="bulk-drop">${T.BK.drop(items.length)}</button></div>`);
}
function assignBulk(target) {
  for (const it of st.bulk.chosen) it.assign = target;
  closeOverlays();
  renderKeep();
}

function clearBulk() {
  for (const it of st.bulk?.items || []) dropBulkUrls(it);
  st.bulk = null;
}
function dropBulkUrls(it) {
  if (it.url) URL.revokeObjectURL(it.url);
  if (it.mainUrl) URL.revokeObjectURL(it.mainUrl);
}
async function startBulk(files, { replace = false } = {}) {
  clearBulk();
  st.bulk = { phase: 'ready', over: files.length > BULK_MAX, stop: null, pausing: false, saving: false, modes: {}, open: new Set(), chosen: [], options: [],
    items: files.slice(0, BULK_MAX).map((file, i) => ({ i, file, state: 'wait', off: false })) };
  await go('#/bulk', { replace });
}
async function findBulk() {
  const b = st.bulk;
  if (!b || b.phase === 'run') return;
  Object.assign(b, { phase: 'run', stop: null, pausing: false });
  render();
  let lock = null; // 찾는 동안 화면이 꺼지지 않게(되는 기기만)
  try { lock = await navigator.wakeLock?.request('screen'); } catch { /* 보조 기능 */ }
  const gone = () => st.bulk !== b;
  const stop = await runBulk(b.items, {
    halted: () => gone() || b.pausing,
    prepare: async (it) => {
      if (it.main) return;
      const out = await processPhoto(it.file, { small: true });
      Object.assign(it, { file: null, identify: out.identify, main: out.main, thumb: out.thumb });
      if (!gone()) Object.assign(it, { url: URL.createObjectURL(out.thumb), mainUrl: URL.createObjectURL(out.main) });
    },
    find: async (it) => {
      const out = await identify({ images: [it.identify] }, {
        apiKey: PLANTNET_API_KEY, lang: PLANTNET_LANG, online: navigator.onLine, mock: mockMode(),
        blockedUntil: mockMode() ? null : st.settings.idBlockedUntil,
      });
      if (out.ok) {
        it.cards = buildCandidates(out.results, CAT, (sci) => lookupKo(sci, KO_IX));
        if (out.remaining !== null) b.remaining = Math.min(b.remaining ?? Infinity, out.remaining);
      } else if (out.kind === 'limit' && out.blockedUntil && !mockMode()) await setSetting('idBlockedUntil', out.blockedUntil);
      if (out.ok || out.kind === 'notfound') it.identify = null; // 판별용 큰 사진은 다 쓰면 놓아줌
      return out;
    },
    onItem: (it) => { if (!gone()) tickBulk(it); },
  });
  lock?.release?.().catch(() => {});
  if (gone()) return;
  Object.assign(b, { phase: 'rest', stop, pausing: false });
  if (Number.isFinite(b.remaining) && !mockMode()) await setSetting('lastRemaining', b.remaining);
  if (route().name !== 'bulk') return;
  if (!stop && !bulkLeft() && !route().arg) await go('#/bulk/review'); else renderKeep();
}
/** 수백 장을 찾는 동안 화면 전체를 다시 그리지 않고 바뀐 사진만 */
function tickBulk(it) {
  const el = $(`#bt-${it.i}`);
  if (!el) return;
  el.outerHTML = String(bulkTile(it));
  const total = st.bulk.items.length;
  const found = total - bulkLeft();
  $('#bulkN').textContent = T.BK.prog(found, total);
  $('#bulkBar').style.width = `${(found / total) * 100}%`;
}

async function registerBulk() {
  const b = st.bulk;
  if (!b || b.saving) return;
  b.saving = true;
  renderKeep();
  const first = !st.plants.length;
  const names = st.plants.map((p) => p.nickname);
  const made = { plants: [], records: [], photos: [] };
  const t0 = Date.now();
  const bytes = async (it, id) => ({ id, mime: 'image/jpeg', main: await it.main.arrayBuffer(), thumb: await it.thumb.arrayBuffer() });
  let failed = null;
  try {
    for (const g of bulkGroups()) {
      const n = bulkPlants(g);
      if (!n) continue;
      const unknown = !isNamed(g);
      const nick = nicknames(unknown ? T.U02('').trim() : g.name, n, names, { always: unknown });
      names.push(...nick);
      for (let k = 0; k < n; k++) {
        const mine = n === 1 ? g.items : [g.items[k]]; // '한 식물로'면 묶음 전체
        const { it, target } = mine[0];
        const spec = target?.spec || { nameStatus: 'unknown' };
        const e = spec.catalogId ? CAT_BY_ID.get(spec.catalogId) : null;
        const top = it.out?.results?.[0];
        const at = new Date(t0 + made.plants.length).toISOString(); // 화면 순서가 묶음 순서와 같게 1ms씩
        const photos = [];
        // 아직 읽지 않은 사진(횟수를 다 써서 남은 것)은 여기서 읽음. 읽을 수 없으면 사진 없이 등록
        for (const { it: x } of mine) {
          if (!x.main) try { Object.assign(x, await processPhoto(x.file, { growth: true }), { file: null }); } catch { continue; }
          photos.push(await bytes(x, uid()));
        }
        const plant = {
          id: uid(), nickname: nick[k], nameStatus: spec.nameStatus, catalogId: e?.id || null,
          scientificName: e ? e.scientificName : spec.scientificName || null, koName: e ? null : spec.koName || null, varietyKo: spec.varietyKo || null, commonNameRef: spec.commonNameRef || null,
          photoId: photos[0]?.id || null, location: '', acquiredAt: today(), water: { override: null, snoozeUntil: null }, memo: '',
          idHistory: top ? [{ at, topScientificName: top.sci, score: top.score, engineVersion: it.out.version || '' }] : [], archived: false, createdAt: at, updatedAt: at,
        };
        const records = photos.slice(1).map((ph) => ({ id: uid(), plantId: plant.id, type: 'note', date: today(), note: '', photoId: ph.id, createdAt: at }));
        await st.db.tx(['plants', 'photos', 'records', 'settings'], (s) => {
          for (const ph of photos) s.photos.put(ph);
          for (const r of records) s.records.put(r);
          s.plants.put(plant);
          s.settings.put({ key: 'lastChangeAt', value: at });
        });
        for (const x of mine) x.it.saved = true;
        made.plants.push(plant.id);
        made.records.push(...records.map((r) => r.id));
        made.photos.push(...photos.map((ph) => ph.id));
      }
    }
  } catch (e) {
    console.error(e);
    failed = e;
  }
  if (first && made.plants.length) requestPersist();
  if (failed) { // 등록한 것은 빼고 나머지는 그대로 남겨 다시 시도할 수 있게
    for (const it of b.items) if (it.saved) dropBulkUrls(it);
    b.items = b.items.filter((it) => !it.saved).map((it, i) => Object.assign(it, { i }));
    b.saving = false;
    await loadAll();
    renderKeep();
    toast((failed.name === 'QuotaExceededError' ? T.BK.part : T.BK.partErr)(made.plants.length));
    return;
  }
  // 아직 찾지 않은 사진은 버리지 않고 남겨 이어서 찾을 수 있게
  const left = b.items.filter((it) => !it.saved && !it.off && isPending(it));
  if (left.length) {
    for (const it of b.items) if (!left.includes(it)) dropBulkUrls(it);
    Object.assign(b, { items: left.map((it, i) => Object.assign(it, { i })), stop: 'later', saving: false, modes: {}, open: new Set(), chosen: [], options: [] });
  } else clearBulk();
  st.leftFlow = 'bulk';
  await loadAll();
  await go('#/plants', { replace: true });
  toast(left.length ? T.BK.okLeft(left.length) : T.BK.okS, async () => {
    await st.db.tx(['plants', 'photos', 'records'], (s) => { for (const k of ['plants', 'photos', 'records']) for (const id of made[k]) s[k].delete(id); });
    await loadAll();
    render();
  }, { mood: 'photo', title: T.BK.ok(made.plants.length) });
}

// ---------------------------------------------------------------- 등록
function nextUnknownNumber() {
  let max = 0;
  for (const p of st.plants) {
    const m = /^이름 모를 식물 (\d+)$/.exec(p.nickname);
    if (m) max = Math.max(max, +m[1]);
  }
  return max + 1;
}
const photoFailed = () => { const f = !!st.photoSaveFailed; st.photoSaveFailed = false; return f; };
async function savePhotoFrom(item, { quiet = false } = {}) {
  const id = uid();
  try {
    await st.db.put('photos', { id, mime: 'image/jpeg', main: await item.main.arrayBuffer(), thumb: await item.thumb.arrayBuffer() });
    return id;
  } catch (e) {
    if (quiet) st.photoSaveFailed = true; // 등록 알림에 덮이지 않게 등록이 끝난 뒤 알림
    else if (e?.name === 'QuotaExceededError') toast(T.B11);
    return null;
  }
}
/** spec: {catalogId?, scientificName?, nameStatus, commonNameRef?} */
async function register(spec, { withPhoto = true } = {}) {
  const f = st.find;
  // 이름 찾기 화면에서는 그 사진의 식물, 도감에서는 이름을 정하던 식물. 다른 화면에서 온 등록은 늘 새 식물
  const now = new Date().toISOString();
  const targetId = route().name === 'find' ? f.forPlantId : st.renameTarget;
  // 판별 이력은 그 사진으로 등록할 때만(도감에서 따로 고른 식물에 앞 사진의 결과가 붙지 않게)
  const byPhoto = route().name === 'find' || (withPhoto && f.items.length > 0) || (targetId && f.forPlantId === targetId);
  const hist = byPhoto && f.outcome?.ok && f.outcome.results[0] ? [{ at: now, topScientificName: f.outcome.results[0].sci, score: f.outcome.results[0].score, engineVersion: f.outcome.version || '' }] : [];
  const e = spec.catalogId ? CAT_BY_ID.get(spec.catalogId) || null : null;
  if (route().name === 'find') st.leftFlow = 'find';
  const target = targetId ? st.plants.find((p) => p.id === targetId) : null;
  if (target) {
    // 이름 정하기(2-8): 기록·사진·애칭 유지. 단, 애칭이 옛 식물 이름 그대로면 새 이름으로, 사진이 없던 식물이면 찍은 사진을 붙임
    const newName = spec.varietyKo || (e ? e.nameKo : spec.koName || spec.scientificName);
    const auto = isAutoNick(target.nickname, [target.varietyKo, entryOf(target)?.nameKo, target.koName]);
    const nickname = auto && newName ? nicknames(newName, 1, st.plants.filter((p) => p.id !== target.id).map((p) => p.nickname))[0] : target.nickname;
    const photoId = (target.photoId && st.photoIds.has(target.photoId) ? target.photoId : null) || (f.forPlantId === target.id && f.items[0] ? await savePhotoFrom(f.items[0], { quiet: true }) : null);
    const updated = { ...target, nickname, photoId, catalogId: e?.id || null, scientificName: e?.scientificName || spec.scientificName || null, nameStatus: e ? 'confirmed' : 'not_in_catalog', koName: e ? null : spec.koName || null, varietyKo: spec.varietyKo || null, commonNameRef: spec.commonNameRef || null, idHistory: [...hist, ...(target.idHistory || [])].slice(0, 5) };
    await st.db.savePlant(updated);
    clearFind();
    st.renameTarget = null;
    await loadAll();
    await go(`#/plant/${updated.id}`, { replace: true });
    toast(photoFailed() ? T.B11reg : T.U06);
    const o = updated.water?.override;
    if (e && o && e.id !== target.catalogId) {
      const season = seasonOf(today());
      const mine = intervalFor(updated, e, season).days;
      const theirs = e.water[season].intervalDays[0];
      confirmDialog(T.U05(mine, theirs), '', T.U05yes, T.U05no, async () => {
        await st.db.savePlant({ ...updated, water: { ...updated.water, override: null } });
        await loadAll();
        render();
      });
    }
    return;
  }
  const photoId = withPhoto && f.items[0] ? await savePhotoFrom(f.items[0], { quiet: true }) : null;
  const nickname = (spec.varietyKo ? spec.varietyKo : e ? e.nameKo : spec.nameStatus === 'unknown' ? T.U02(nextUnknownNumber()) : spec.koName || spec.scientificName || T.U02(nextUnknownNumber())).slice(0, 30);
  const plant = {
    id: uid(), nickname, nameStatus: spec.nameStatus, catalogId: e?.id || null,
    scientificName: e ? e.scientificName : spec.scientificName || null, koName: e ? null : spec.koName || null, varietyKo: spec.varietyKo || null, commonNameRef: spec.commonNameRef || null,
    photoId, location: '', acquiredAt: today(), water: { override: null, snoozeUntil: null }, memo: '',
    idHistory: hist, archived: false,
  };
  const first = !st.plants.length;
  await st.db.savePlant(plant);
  if (first) requestPersist();
  if (withPhoto) clearFind();
  await loadAll();
  await go(`#/plant/${plant.id}`, { replace: route().name === 'find' });
  toast(photoFailed() ? T.B11reg : T.F09(eul(nickname)));
  if (activePlants().length >= BACKUP_FROM && !st.settings.lastBackupAt && !st.settings.backupPromptShown) {
    await setSetting('backupPromptShown', true);
    confirmDialog(T.B02(activePlants().length), '', T.B02yes, T.B02no, () => go('#/settings'));
  }
}
function clearFind() {
  for (const it of st.find.items) URL.revokeObjectURL(it.url);
  st.find = { items: [], organs: [], sel: 0, loading: false, outcome: null, forPlantId: null };
}
async function replacePhoto(file) {
  const plantId = st.sheet?.plantId;
  const p = st.plants.find((x) => x.id === plantId);
  if (!p) return;
  try {
    const out = await processPhoto(file);
    const id = uid();
    const photo = { id, mime: 'image/jpeg', main: await out.main.arrayBuffer(), thumb: await out.thumb.arrayBuffer() };
    const at = new Date().toISOString();
    // 한 번에 처리: 중간에 실패하면 옛 사진이 그대로 남음
    await st.db.tx(['plants', 'photos', 'settings'], (s) => {
      s.photos.put(photo);
      s.plants.put({ ...p, photoId: id, updatedAt: at });
      if (p.photoId) s.photos.delete(p.photoId);
      s.settings.put({ key: 'lastChangeAt', value: at });
    });
    closeOverlays();
    await loadAll();
    render();
    toast('대표 사진을 바꿨어요');
  } catch (e) {
    toast(e?.name === 'QuotaExceededError' ? T.B11 : !(e instanceof PhotoError) ? '잠시 후 다시 시도해 주세요' : `${T.E.unreadable.t}. ${T.E.unreadable.p}`);
  }
}

// ---------------------------------------------------------------- 물 기록
const wateredOn = (id, date) => (st.records[id] || []).find((r) => r.type === 'water' && r.date === date);
async function water(id) {
  const before = st.plants.find((p) => p.id === id);
  if (wateredOn(id, today())) { toast('오늘 물 준 기록이 이미 있어요'); return; }
  const act = applyWatered(before, today(), uid);
  await st.db.addRecord(act.record, act.plant);
  await loadAll();
  render();
  const w = waterOf(st.plants.find((p) => p.id === id));
  toast(T.CH.next(fmtMonthDay(w.due)), async () => {
    await st.db.deleteRecord(act.record.id, before);
    await loadAll();
    render();
  }, { mood: 'water', title: T.CH.water(before.nickname) });
}
/** 새로 등록한 식물의 '마지막으로 물 준 날'(며칠 전) */
async function lastWatered(id, daysAgo) {
  const before = st.plants.find((p) => p.id === id);
  const act = applyWatered(before, addDays(today(), -daysAgo), uid);
  await st.db.addRecord(act.record, act.plant);
  await loadAll();
  render();
  const w = waterOf(st.plants.find((p) => p.id === id));
  toast(T.W05(fmtMonthDay(w.isDue ? today() : w.due)), async () => {
    await st.db.deleteRecord(act.record.id, before);
    await loadAll();
    render();
  });
}
async function waterAll(list = dueList().map((x) => x.plant)) {
  const done = [];
  for (const plant of list) {
    // 방금 누른 '물 줬어요'가 아직 화면에 반영되기 전일 수 있어 저장된 기록으로 확인
    if ((await st.db.recordsFor(plant.id)).some((r) => r.type === 'water' && r.date === today())) continue;
    const act = applyWatered(plant, today(), uid);
    await st.db.addRecord(act.record, act.plant);
    done.push({ act, before: plant });
  }
  await loadAll();
  render();
  toast(T.W07(done.length), async () => {
    for (const d of done) await st.db.deleteRecord(d.act.record.id, d.before);
    await loadAll();
    render();
  }, { mood: 'water', title: T.CH.waterAll });
}
async function stillWet(id) {
  const before = st.plants.find((p) => p.id === id);
  const act = applyStillWet(before, today(), uid);
  await st.db.addRecord(act.record, act.plant);
  await loadAll();
  render();
  toast(T.W06, async () => {
    await st.db.deleteRecord(act.record.id, before);
    await loadAll();
    render();
  }, { mood: 'wait', title: T.CH.wait });
}

// ---------------------------------------------------------------- 백업·캘린더
function download(blob, name) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.rel = 'noopener';
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}
async function doExport() {
  const startedAt = new Date().toISOString();
  let blobs;
  try {
    const texts = await exportBackupFiles(st.db, { includePhotos: st.settings.backupPhotos !== false, appVersion: APP_VERSION, catalogVersion: catalogData.catalogVersion });
    blobs = texts.map((t) => new Blob([t], { type: 'application/json' }));
  } catch (e) { // 메모리가 모자라 파일을 만들지 못함: 백업한 날을 적지 않음
    console.error(e);
    openDialog(html`<h2>${T.B12}</h2><p>${T.B12s}</p><div class="acts"><button class="btn btn-primary" data-act="close-overlay">확인</button></div>`);
    return;
  }
  const base = backupFileName();
  // 사진이 많으면 여러 파일(…-1of3.json)로 나뉨. 불러올 때 모두 함께 고르면 됨
  const names = blobs.map((_, i) => (blobs.length > 1 ? base.replace(/\.json$/, `-${i + 1}of${blobs.length}.json`) : base));
  if (blobs.some((x) => x.size >= MAX_FILE_CHARS)) { // 다시 불러올 수 없는 크기의 파일은 만들지 않음
    openDialog(html`<h2>한 파일에 담기엔 많은 사진</h2><p>‘${T.B04t}’를 끄고 다시 만들어 주세요. 식물과 기록은 모두 담겨요.</p><div class="acts"><button class="btn btn-primary" data-act="close-overlay">확인</button></div>`);
    return;
  }
  const files = typeof File === 'function' ? blobs.map((x, i) => new File([x], names[i], { type: 'application/json' })) : null;
  let shared = false;
  let canceled = false;
  let failed = false;
  if (files && navigator.canShare?.({ files }) && /iPhone|iPad|iPod/.test(navigator.userAgent)) {
    // 공유 화면이 취소가 아닌 까닭으로 열리지 못하면(준비가 오래 걸린 경우 등) 저장됐다고 적지 않고 다시 누르게 함
    try { await navigator.share({ files }); shared = true; } catch (e) { canceled = e?.name === 'AbortError'; failed = !canceled; }
  }
  if (!canceled && !failed) { // 저장하지 않고 닫았으면 백업한 날을 적지 않음
    if (!shared) for (const [i, x] of blobs.entries()) { download(x, names[i]); if (i < blobs.length - 1) await new Promise((r) => setTimeout(r, 400)); }
    await st.db.setSetting('lastBackupAt', startedAt);
  }
  await loadAll();
  render();
  toast(canceled ? '백업 파일을 저장하지 않고 닫았어요' : failed ? T.B05fail : blobs.length > 1 ? T.B05n(blobs.length) : shared ? T.B05 : T.B05dl);
}
async function onImportFile(files) {
  files = [...(files || [])].slice(0, 50);
  if (!files.length) return;
  if (files.some((f) => f.size > 200 * 1024 * 1024)) { toast(T.B09); return; }
  const list = [];
  let parsed = null;
  for (const file of files) { // 나눠 담긴 백업은 파일을 하나씩 읽어 합침
    let text;
    try { text = await file.text(); } catch (e) { console.error(e); toast(T.B09); return; }
    parsed = parseBackup(text, { catalogIds: CAT_IDS });
    if (!parsed.ok) break;
    list.push(parsed);
  }
  if (parsed.ok) parsed = combineParsed(list);
  if (!parsed.ok) {
    openDialog(html`<h2>${parsed.error === 'newer' ? T.B10 : T.B09}</h2><div class="acts"><button class="btn btn-primary" data-act="close-overlay">확인</button></div>`);
    return;
  }
  st.dialog = { parsed };
  openDialog(html`<h2>${T.B06t}</h2><p>${T.B06(parsed.counts)}</p>${parsed.missing ? html`<p class="warn">${T.B06miss(parsed.missing)}</p>` : ''}<div class="acts col"><button class="btn btn-primary" data-act="import-merge">${T.B06merge}</button><button class="btn btn-line" data-act="import-replace">${T.B06replace}</button><button class="btn btn-line" data-act="close-overlay">취소</button></div>`);
}
/** 자동 이름에 '무리'가 붙던 때(0.5.0 이전)의 백업인지 */
const olderThan05 = (v) => { const [a, b] = String(v).split('.').map(Number); return !(a > 0 || b >= 5); };
/** 합치기로 대표 사진이 바뀌면 옛 사진이 어디에도 쓰이지 않은 채 남아 공간을 차지하므로 지움 */
async function dropUnusedPhotos() {
  const used = new Set([...await st.db.getAll('plants'), ...await st.db.getAll('records')].map((x) => x.photoId));
  for (const id of await st.db.keys('photos')) if (!used.has(id)) await st.db.delete('photos', id);
}
async function finishImport(parsed, mode) {
  try {
    // 가져온 사진은 모두 다시 인코딩해서 저장(보안 S1). 읽을 수 없는 사진은 빼고 식물만 가져옴
    const data = await reencodeBackupPhotos(parsed.data, processPhoto);
    const c = await importBackup(st.db, data, mode);
    closeOverlays();
    await dropUnusedPhotos();
    if (olderThan05(parsed.appVersion)) await st.db.setSetting('groupNamesFixed', false); // 옛 백업의 자동 이름도 고침
    if (data.plants.length) requestPersist();
    await syncPhotos([]); // 같은 id의 사진이 바뀌었을 수 있어 모두 다시 읽음
    await loadAll();
    render();
    toast(T.B08(c));
  } catch (e) {
    closeOverlays();
    toast(e?.name === 'QuotaExceededError' ? T.B11 : T.B09);
  }
}
function appUrl() {
  return location.href.split('#')[0].split('?')[0].replace(/index\.html$/, '');
}
async function doIcs() {
  const time = st.settings.calendarTime || '08:00';
  const repeat = st.settings.calendarRepeat || 'daily';
  const text = buildIcs({ time, repeat, appUrl: appUrl(), uidHost: location.hostname || 'plant-note.local' });
  download(new Blob([text], { type: 'text/calendar;charset=utf-8' }), 'plant-note-reminder.ics');
  await setSetting('calendarExportedAt', new Date().toISOString());
  render();
  toast(T.A03);
}

// ---------------------------------------------------------------- 동작
const A = {
  go: (arg) => {
    if (arg === '#/settings?about') { go('#/settings'); setTimeout(() => $('#about')?.scrollIntoView({ block: 'center' }), 50); return; }
    go(arg);
  },
  tab: (arg) => {
    if (arg === 'find') { if (st.bulk) go('#/bulk'); else if (!resumeFind()) openPicker('new'); return; }
    go({ today: '#/today', plants: '#/plants', catalog: '#/catalog' }[arg]);
  },
  back: () => {
    if (st.navDepth > 0 && history.length > 1) { st.navDepth -= 1; history.back(); return; }
    const r = route();
    if (r.name === 'check' && r.arg) { go(`#/plant/${r.arg}`, { replace: true }); return; }
    go(r.name === 'plant' || r.name === 'add' || r.name === 'settings' ? '#/plants' : r.name === 'catalog' ? '#/catalog' : r.name === 'find' && r.arg ? '#/find' : r.name === 'bulk' && r.arg ? '#/bulk' : '#/today', { replace: true });
  },
  'open-plant': (id) => go(`#/plant/${id}`),
  'find-start': () => { if (!resumeFind()) openPicker('new'); },
  'bulk-start': () => { if (st.bulk) go('#/bulk'); else openPicker('bulk'); },
  'bulk-split': () => {
    const photos = st.find.items.map((x) => x.main);
    clearFind();
    return startBulk(photos, { replace: true });
  },
  'bulk-run': () => findBulk(),
  'bulk-pause': () => { st.bulk.pausing = true; render(); },
  'bulk-review': () => go('#/bulk/review'),
  'bulk-quit': () => confirmDialog(T.BK.quitT, T.BK.quitS, T.BK.quitY, T.BK.quitN, async () => { clearBulk(); await go('#/today', { replace: true }); }),
  'bulk-more': (key) => { const o = st.bulk.open; if (!o.delete(key)) o.add(key); renderKeep(); },
  'bulk-mode': (arg) => { const [mode, ...key] = arg.split('|'); st.bulk.modes[key.join('|')] = mode; renderKeep(); },
  'bulk-photo': (i) => sheetBulk([st.bulk.items[+i]]),
  'bulk-group': (key) => sheetBulk(bulkGroups().find((g) => g.key === key).items.map((x) => x.it)),
  'bulk-assign': (n) => assignBulk(st.bulk.options[+n]),
  'bulk-later': () => assignBulk(null),
  'bulk-drop': () => { for (const it of st.bulk.chosen) it.off = true; closeOverlays(); renderKeep(); },
  'bulk-undrop': () => { for (const it of st.bulk.items) it.off = false; renderKeep(); },
  'bulk-register': () => registerBulk(),
  'find-for': async (id) => {
    const p = st.plants.find((x) => x.id === id);
    const ph = p?.photoId && (await st.db.get('photos', p.photoId));
    if (ph) {
      clearFind();
      // 저장된 사진도 보내기 전에 다시 인코딩(보안 S1: 백업에서 온 사진의 EXIF·위치 정보 제거)
      let out;
      try {
        out = await processPhoto(new Blob([ph.main], { type: ph.mime }));
      } catch {
        st.find.outcome = { ok: false, kind: 'unreadable' };
        go('#/find/result');
        return;
      }
      st.find = { items: [{ ...out, url: URL.createObjectURL(out.main) }], organs: ['auto'], sel: 0, loading: false, outcome: null, forPlantId: id };
      go('#/find');
    } else {
      openPicker('new', id);
    }
  },
  'add-photo': () => openPicker('add'),
  'sel-photo': (i) => { st.find.sel = +i; render(); },
  organ: (o) => { st.find.organs[st.find.sel] = o; render(); },
  identify: () => runIdentify(),
  'reg-cand': (i) => regCandidate(+i, (c) => ({ catalogId: c.catalogIds[0], nameStatus: 'confirmed' })),
  'reg-member': (arg) => {
    // 같은 무리(속 일치)에서 고르면 '가능성 낮음'처럼 확인 한 번(QA 중4, PM 결정)
    const [i, id] = arg.split(':');
    const c = st.find.outcome?.cards?.[+i];
    if (!c || !c.catalogIds.includes(id)) return;
    const k = T.K02confirm;
    confirmDialog(k.t, k.p, k.yes, k.no, () => register({ catalogId: id, nameStatus: 'confirmed' }, { withPhoto: true }));
  },
  'reg-sci': (i) => regCandidate(+i, (c) => ({ scientificName: c.sci, nameStatus: 'not_in_catalog', koName: candKo(c), commonNameRef: c.commonNames[0] || null })),
  'names-cand': (i) => {
    const c = st.find.outcome?.cards?.[+i];
    if (c) sheetNames(namesFor(c), st.find.items[0]?.url, (o) => register(optionSpec(o), { withPhoto: true }));
  },
  'names-plant': (id) => {
    const p = st.plants.find((x) => x.id === id);
    if (!p) return;
    closeOverlays();
    sheetNames(namesFor(p), st.photoUrls.get(p.photoId)?.thumb, (o) => { st.renameTarget = id; return register(optionSpec(o), { withPhoto: false }); });
  },
  'pick-name': (i) => {
    const o = st.nameOpts[+i];
    closeOverlays();
    if (o) return st.namePick(o);
  },
  'reg-variety': (name) => {
    const v = VARIETIES.entries.find((x) => x.name === name);
    if (v) return register(optionSpec(varietyOption(v)), { withPhoto: st.carryPhoto });
  },
  'reg-catalog': (id) => register({ catalogId: id, nameStatus: 'confirmed' }, { withPhoto: st.carryPhoto }),
  'reg-name': (sci) => {
    const o = lookupKo(sci, KO_IX);
    if (o) return register({ scientificName: o.sci, koName: o.name, nameStatus: 'not_in_catalog' }, { withPhoto: st.carryPhoto });
  },
  'reg-free': () => {
    const name = st.catQ.trim();
    if (name) return register({ koName: name, nameStatus: 'not_in_catalog' }, { withPhoto: st.carryPhoto });
  },
  'choose-catalog': (id) => register({ catalogId: id, nameStatus: 'confirmed' }, { withPhoto: false }),
  'link-catalog': (id) => {
    const e = catalogFor(st.plants.find((p) => p.id === id), CAT);
    if (!e) return;
    st.renameTarget = id;
    return register({ catalogId: e.id, nameStatus: 'confirmed' }, { withPhoto: false });
  },
  'register-unknown': () => register({ nameStatus: 'unknown' }, { withPhoto: false }),
  'register-unknown-photo': () => {
    if (st.find.forPlantId) { const id = st.find.forPlantId; clearFind(); go(`#/plant/${id}`); return; }
    register({ nameStatus: 'unknown' }, { withPhoto: true });
  },
  'lens-catalog': () => {
    const r = route();
    if (r.name === 'plant') st.renameTarget = r.arg;
    else if (st.find.forPlantId) st.renameTarget = st.find.forPlantId;
    else st.carryPhoto = r.name === 'find' && st.find.items.length > 0;
    go('#/catalog');
    setTimeout(() => $('#catSearch')?.focus(), 50);
  },
  'rename-plant': (id) => {
    closeOverlays();
    st.renameTarget = id;
    st.catQ = '';
    st.catF = 'all';
    go('#/catalog');
  },
  filter: (k) => { st.catF = k; $('#catList').innerHTML = String(catalogItems()); for (const b of document.querySelectorAll('.filters button')) { const on = b.dataset.arg === k; b.classList.toggle('on', on); b.setAttribute('aria-selected', on); } },
  water: (id) => water(id),
  'last-water': (arg) => { const [id, n] = arg.split(':'); return lastWatered(id, +n); },
  'more-records': (id) => { st.allRecs = st.allRecs === id ? null : id; render(); },
  'water-all': () => waterAll(),
  place: (l) => { st.loc = l || null; const x = $('.filters').scrollLeft; renderKeep(); $('.filters').scrollLeft = x; },
  'water-place': () => {
    const list = activePlants().filter((p) => p.location === st.loc && !wateredOn(p.id, today()));
    if (list.length) confirmDialog(T.PL02(st.loc, list.length), T.PL02s, T.PL02yes, '취소', () => waterAll(list));
  },
  'fill-place': (l) => { $('#edLoc').value = l; },
  wet: (id) => stillWet(id),
  undo: async () => {
    const fn = st.undo;
    st.undo = null;
    $('#toast').classList.remove('on');
    if (fn) await fn();
  },
  'sheet-record': (id) => { setRecPhoto(null); st.rec = null; sheetRecord(id); },
  'sheet-basis': (id) => sheetBasis(id),
  'note-symptom': (arg) => {
    const [id, sym] = arg.split(':');
    setRecPhoto(null);
    st.rec = { plantId: id, type: 'note', date: today(), note: SYMPTOMS.find((x) => x.id === sym)?.t || '' };
    sheetRecord(id);
  },
  'rec-type': (k) => { st.rec.type = k; keepRecInputs(); sheetRecord(st.rec.plantId); },
  'rec-photo': () => openPicker('record'),
  'rec-photo-off': () => { keepRecInputs(); setRecPhoto(null); sheetRecord(st.rec.plantId); },
  'add-growth': (id) => {
    setRecPhoto(null);
    st.rec = { plantId: id, type: 'note', date: today(), note: '' };
    sheetRecord(id);
    openPicker('record');
  },
  'view-photo': (id) => viewPhoto(id),
  'take-suggest': async (id) => {
    const before = st.plants.find((p) => p.id === id);
    const s = before && suggestionOf(before);
    if (!s) return;
    await st.db.savePlant({ ...before, water: { ...before.water, override: withSeasonInterval(before.water?.override, s.season, s.days) } });
    await loadAll();
    renderKeep();
    toast(T.C08(s.days), async () => { await st.db.savePlant(before); await loadAll(); renderKeep(); });
  },
  'keep-cycle': async (id) => {
    const s = suggestionOf(st.plants.find((p) => p.id === id));
    if (!s) return;
    await setSetting('cycleKept', { ...st.settings.cycleKept, [id]: { season: s.season, days: s.days } });
    renderKeep();
    toast(T.C09kept);
  },
  'more-care': (kind) => { st.allCare = st.allCare === kind ? null : kind; renderKeep(); },
  'care-done': async (arg) => {
    const [kind, id] = arg.split(':');
    const p = st.plants.find((x) => x.id === id);
    if (!p || !careFor(p, kind)?.isDue) return; // 두 번 눌러도 기록은 하나
    const rec = { id: uid(), plantId: id, type: kind, date: today(), note: '' };
    await st.db.addRecord(rec);
    await loadAll();
    renderKeep();
    toast(T.CR[kind].done, async () => { await st.db.deleteRecord(rec.id); await loadAll(); renderKeep(); });
  },
  'care-skip': async (arg) => {
    const [kind, id] = arg.split(':');
    const p = st.plants.find((x) => x.id === id);
    if (!p || !careFor(p, kind)?.isDue) return;
    const before = st.settings.careSkip;
    await setSetting('careSkip', { ...before, [id]: { ...before?.[id], [kind]: skipCareUntil(kind, entryOf(p), today()) } });
    renderKeep();
    toast(T.CR[kind].skipped, async () => { await setSetting('careSkip', before || {}); renderKeep(); });
  },
  'save-record': async () => {
    const date = $('#recDate').value;
    const note = $('#recMemo').value.slice(0, 300);
    if (!isYmd(date) || date > today()) { $('#recWarn').classList.add('on'); return; }
    const p = st.plants.find((x) => x.id === st.rec.plantId);
    // 같은 날 물 기록은 하나만: 이미 있으면 메모만 더함
    const same = st.rec.type === 'water' ? wateredOn(p.id, date) : null;
    let photoId = null;
    if (st.rec.photo) {
      photoId = await savePhotoFrom(st.rec.photo);
      if (!photoId) return; // 저장 공간 부족: 시트를 그대로 두고 안내만
    }
    // 앞서 적은 메모는 지우지 않고 이어 적음. 너무 길면 메모를 따로 남김
    const joined = same ? [same.note, note !== same.note && note].filter(Boolean).join('\n') : note;
    const rec = same && !(photoId && same.photoId) && joined.length <= 300 ? { ...same, note: joined, ...(photoId ? { photoId } : {}) }
      : { id: uid(), plantId: p.id, type: same ? 'note' : st.rec.type, date, note, ...(photoId ? { photoId } : {}) };
    await st.db.addRecord(rec, st.rec.type === 'water' ? { ...p, water: { ...p.water, snoozeUntil: snoozeAfterWater(p, date) } } : null);
    setRecPhoto(null);
    st.rec = null;
    closeOverlays();
    await loadAll();
    await loadPhotos([photoId]);
    renderKeep();
    if (photoId) toast(T.CH.photoSub, null, { mood: 'photo', title: T.CH.photo });
    else toast(T.W10done);
  },
  'del-record': (id) => confirmDialog('이 기록을 지울까요?', Object.values(st.records).flat().some((r) => r.id === id && recPhoto(r)) ? '붙인 사진도 함께 지워져요. 되돌릴 수 없어요.' : Object.values(st.records).flat().some((r) => r.id === id && ['water', 'check_wet'].includes(r.type)) ? '물 확인 날짜가 다시 계산돼요.' : '되돌릴 수 없어요.', '지우기', '취소', async () => {
    // '아직 젖어 있어요'를 지우면 그 기록이 미룬 날짜도 취소
    const rec = Object.values(st.records).flat().find((x) => x.id === id);
    const p = rec?.type === 'check_wet' ? st.plants.find((x) => x.id === rec.plantId) : null;
    const undoSnooze = p?.water?.snoozeUntil && p.water.snoozeUntil === addDays(rec.date, SNOOZE_DAYS);
    await st.db.deleteRecord(id, undoSnooze ? { ...p, water: { ...p.water, snoozeUntil: null } } : null, rec?.photoId || null);
    closeOverlays();
    await loadAll();
    renderKeep();
    toast('기록을 지웠어요');
  }, { danger: true }),
  'sheet-cycle': (id) => { st.cycle = null; sheetCycle(id); },
  cyc: (d) => { st.cycle.val = Math.min(60, Math.max(1, st.cycle.val + +d)); sheetCycle(st.cycle.plantId); },
  'cyc-all': () => { st.cycle.all = !st.cycle.all; sheetCycle(st.cycle.plantId); },
  'save-cycle': async () => {
    const p = st.plants.find((x) => x.id === st.cycle.plantId);
    const season = seasonOf(today());
    const old = p.water?.override;
    const override = st.cycle.all ? { mode: 'all', days: st.cycle.val }
      : { mode: 'season', spring: null, summer: null, autumn: null, winter: null, ...(old?.mode === 'season' ? old : {}), [season]: st.cycle.val };
    await st.db.savePlant({ ...p, water: { ...p.water, override } });
    const v = st.cycle.val;
    closeOverlays();
    await loadAll();
    render();
    toast(T.C08(v));
  },
  'reset-cycle': async () => {
    const p = st.plants.find((x) => x.id === st.cycle.plantId);
    await st.db.savePlant({ ...p, water: { ...p.water, override: null } });
    closeOverlays();
    await loadAll();
    render();
    toast(T.C08resetDone);
  },
  'sheet-edit': (id) => sheetEdit(id),
  'save-edit': async () => {
    const p = st.plants.find((x) => x.id === st.sheet.plantId);
    const nickname = $('#edNick').value.trim();
    const acquiredAt = $('#edAcq').value;
    if (!nickname || nickname.length > 30) { $('#edWarn').textContent = '애칭은 1~30자로 적어 주세요.'; $('#edWarn').classList.add('on'); return; }
    if (!isYmd(acquiredAt) || acquiredAt > today()) { $('#edWarn').textContent = T.W11; $('#edWarn').classList.add('on'); return; }
    await st.db.savePlant({ ...p, nickname, location: $('#edLoc').value.trim().slice(0, 30), acquiredAt, memo: $('#edMemo').value.slice(0, 500) });
    closeOverlays();
    await loadAll();
    render();
    toast('바꿨어요');
  },
  'change-photo': () => openPicker('replace-photo'),
  'delete-plant': () => {
    const id = st.sheet.plantId;
    confirmDialog('이 식물과 기록을 모두 지울까요?', '지우면 되돌릴 수 없어요. 먼저 백업 파일을 만들어 두면 안전해요.', '지우기', '취소', async () => {
      const p = st.plants.find((x) => x.id === id);
      const recs = st.records[id] || [];
      await st.db.tx(['plants', 'records', 'photos', 'settings'], (s) => {
        s.plants.delete(id);
        for (const r of recs) { s.records.delete(r.id); if (r.photoId) s.photos.delete(r.photoId); }
        if (p.photoId) s.photos.delete(p.photoId);
        s.settings.put({ key: 'lastChangeAt', value: new Date().toISOString() });
      });
      closeOverlays();
      await loadAll();
      go('#/plants', { replace: true });
      toast('식물을 지웠어요');
    }, { danger: true });
  },
  'close-overlay': () => closeOverlays(),
  'dialog-yes': async () => { const fn = st.dialog?.onYes; closeOverlays(); if (fn) await fn(); },
  'confirm-low': async () => { const fn = st.dialog?.onYes; closeOverlays(); if (fn) await fn(); },
  'rescue-export': async () => { st.db ||= await openDb(); await doExport(); },
  'rescue-reload': () => location.reload(),
  'toggle-photos': async () => { await setSetting('backupPhotos', st.settings.backupPhotos === false); render(); },
  'toggle-demo': async () => {
    const q = new URLSearchParams(location.search);
    if (q.has('mock')) { q.delete('mock'); history.replaceState(null, '', `${location.pathname}${q.toString() ? `?${q}` : ''}${location.hash}`); }
    await setSetting('demoMode', mockMode() !== 'demo');
    render();
  },
  export: () => doExport(),
  import: () => { const i = $('#importInput'); i.value = ''; i.click(); },
  'import-merge': () => finishImport(st.dialog.parsed, 'merge'),
  'import-replace': () => {
    const parsed = st.dialog.parsed;
    confirmDialog(T.B07, '', T.B07yes, T.B07no, () => finishImport(parsed, 'replace'), { danger: true });
  },
  install: async () => {
    const ev = st.installPrompt;
    if (!ev) { sheetInstall(); return; }
    st.installPrompt = null; // 한 번만 쓸 수 있음
    ev.prompt();
    if ((await ev.userChoice)?.outcome === 'accepted') { await setSetting('installHideUntil', '9999-12-31'); renderKeep(); }
  },
  'install-later': async () => { await setSetting('installHideUntil', addDays(today(), INSTALL_SNOOZE_DAYS)); renderKeep(); toast(T.IN08); },
  'text-size': async (k) => { await setSetting('textSize', k); applyTextSize(); renderKeep(); },
  'cal-repeat': async (k) => { await setSetting('calendarRepeat', k); render(); },
  ics: () => doIcs(),
};
// 저장·등록 단추: 처리가 끝나기 전에 또 눌러도 한 번만. 누른 직후 같은 자리에 올라온 다른 단추(다음 식물 등)도 잠깐 받지 않음
const ONCE = new Set(['water', 'wet', 'water-all', 'last-water', 'care-done', 'care-skip', 'take-suggest', 'keep-cycle', 'save-record', 'save-edit', 'save-cycle', 'reset-cycle',
  'reg-cand', 'reg-sci', 'reg-catalog', 'reg-name', 'reg-free', 'reg-variety', 'choose-catalog', 'link-catalog', 'register-unknown', 'register-unknown-photo', 'pick-name', 'import-merge', 'export', 'ics']);
const TAP_MS = 400; // 두 번 누르기는 보통 0.3초 안
const TAP_PX = 30;
const running = new Set();
let lastTap = null;
function isRepeatTap(act, arg, ev) {
  if (running.has(`${act}|${arg}`)) return true;
  return ev.detail > 0 && !!lastTap && ev.timeStamp - lastTap.t < TAP_MS && Math.hypot(ev.clientX - lastTap.x, ev.clientY - lastTap.y) < TAP_PX;
}
function regCandidate(i, specOf) {
  const c = st.find.outcome?.cards?.[i];
  if (!c) return;
  const doIt = () => register(specOf(c), { withPhoto: true });
  if (c.level === 'low') confirmDialog(T.P04t, T.P04s, T.P04yes, T.P04no, doIt);
  else doIt();
}

// ---------------------------------------------------------------- 시작
const SHELL = html`
  <main id="view" class="view" tabindex="-1"></main>
  <div class="dock" id="dock"></div>
  <div class="cta-dock" id="ctaDock"></div>
  <span class="demo-flag" id="demoFlag" hidden>${T.N03flag}</span>
  <nav class="tabbar" aria-label="하단 탭">
    <button class="tab" data-act="tab" data-arg="today" data-tab="today"><span class="tab-ic">${icon('i-today')}</span>${T.G01[0]}<span class="badge" id="badge" hidden>0</span></button>
    <button class="tab" data-act="tab" data-arg="plants" data-tab="plants"><span class="tab-ic">${icon('i-plants')}</span>${T.G01[1]}</button>
    <button class="tab" data-act="tab" data-arg="find" data-tab="find"><span class="tab-ic">${icon('i-find')}</span>${T.G01[2]}</button>
    <button class="tab" data-act="tab" data-arg="catalog" data-tab="catalog"><span class="tab-ic">${icon('i-book')}</span>${T.G01[3]}</button>
  </nav>
  <div class="toast" id="toast" role="status" aria-live="polite"><span id="toastArt"></span><p id="toastMsg"></p><button data-act="undo" id="toastBtn">되돌리기</button></div>
  <div class="scrim" id="scrim" data-act="close-overlay"></div>
  <div class="sheet" id="sheet" role="dialog" aria-modal="true"></div>
  <div class="dialog" id="dialog" role="alertdialog" aria-modal="true"></div>
  <input type="file" id="picker" accept="image/*" multiple hidden>
  <input type="file" id="importInput" accept=".json,application/json" multiple hidden>`;

/** 새 버전이 받아졌을 때 바로 다시 열어도 되는지(입력·등록하던 것이 없을 때만) */
export function canReload() {
  const busy = st.bulk || st.find.items.length || st.renameTarget || $('#scrim')?.classList.contains('on') || $('#toast')?.classList.contains('on');
  return !busy && ['today', 'plants', 'plant'].includes(route().name) && !/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName || '');
}

export async function start({ preview = false } = {}) {
  st.preview = preview;
  document.body.insertAdjacentHTML('afterbegin', SPRITE);
  $('#app').innerHTML = String(SHELL);

  document.addEventListener('click', (ev) => {
    const el = ev.target.closest('[data-act]');
    if (!el || el.disabled) return;
    const fn = A[el.dataset.act];
    if (!fn) return;
    if (el.tagName === 'A') ev.preventDefault();
    const { act, arg } = el.dataset;
    if (isRepeatTap(act, arg, ev)) return;
    const key = ONCE.has(act) ? `${act}|${arg}` : null;
    if (key) running.add(key);
    // 다른 단추를 눌렀으면 새 동작으로 봄. 키보드·보조 기술로 누른 것(detail 0)은 자리가 없어 빼 둠
    lastTap = key && ev.detail > 0 ? { t: ev.timeStamp, x: ev.clientX, y: ev.clientY } : null;
    // 사진 고르기·공유는 누른 순간에 바로 불러야 열리므로 미루지 않고 실행
    new Promise((res) => { res(fn(arg, el, ev)); }).catch((e) => { console.error(e); toast('잠시 후 다시 시도해 주세요'); }).finally(() => running.delete(key));
  });
  picker().addEventListener('change', (e) => onPicked([...e.target.files]));
  $('#importInput').addEventListener('change', (e) => onImportFile(e.target.files));
  document.addEventListener('input', (e) => {
    if (e.target.id === 'catSearch') { st.catQ = e.target.value.slice(0, 40); $('#catList').innerHTML = String(catalogItems()); }
  });
  document.addEventListener('change', async (e) => {
    if (e.target.id === 'calTime' && /^\d{2}:\d{2}$/.test(e.target.value)) { await setSetting('calendarTime', e.target.value); render(); }
    if (e.target.id === 'bulkDex' && CAT_BY_ID.has(e.target.value)) assignBulk(entryTarget(e.target.value, CAT_BY_ID.get(e.target.value).nameKo));
    if (e.target.id === 'recDate') $('#recWarn')?.classList.toggle('on', e.target.value > today());
  });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeOverlays(); });
  // 후보 카드 길게 누르기 → 일치 정도(%)
  let pressTimer = null;
  document.addEventListener('pointerdown', (e) => {
    const card = e.target.closest('.cand');
    if (!card || e.target.closest('button')) return;
    pressTimer = setTimeout(() => card.classList.toggle('show-pct'), 500);
  });
  for (const t of ['pointerup', 'pointercancel', 'pointerleave', 'scroll']) document.addEventListener(t, () => clearTimeout(pressTimer), true);
  document.addEventListener('contextmenu', (e) => { const card = e.target.closest('.cand'); if (card) { e.preventDefault(); card.classList.add('show-pct'); } });

  addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); st.installPrompt = e; if (st.db && route().name === 'today' && !$('#scrim').classList.contains('on')) renderKeep(); });
  if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
  addEventListener('popstate', onPopState);
  addEventListener('hashchange', () => { 
    hideOverlays();
    st.allRecs = null;
    if (route().name !== 'catalog') { st.renameTarget = null; st.carryPhoto = false; } // 도감을 벗어나면 이름 정하기를 그만둔 것
    render();
    // 앞으로 갈 때는 맨 위, 뒤로(화면의 뒤로 단추·휴대폰 뒤로 가기) 돌아올 때는 보던 자리
    scrollTo(0, movingForward ? 0 : scrollMem.get(location.hash || '#/today') || 0);
    movingForward = false;
    const r = route();
    if (st.leftFlow === r.name) { // 등록을 마치고 뒤로 왔는데 남은 것이 없는 화면이면 그 앞 화면으로
      const empty = r.name === 'find' ? !st.find.items.length && !st.find.outcome : !st.bulk;
      if (empty) { st.leftFlow = null; st.navDepth = Math.max(0, st.navDepth - 1); history.back(); }
    }
  });
  addEventListener('beforeunload', (e) => { if (st.bulk && st.bulk.phase !== 'ready') e.preventDefault(); }); // 찾은 이름은 아직 저장 전
  addEventListener('scroll', markScrolled, { passive: true });
  addEventListener('resize', syncDockPadding);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) render(); });
  // 켜 둔 채 자정을 넘기면 오늘 화면을 새 날짜로 다시 그림(창이 열려 있거나 글을 적는 중이면 다음 확인 때)
  let shownDay = today();
  setInterval(() => {
    if (today() === shownDay || document.hidden) return;
    if ($('#scrim')?.classList.contains('on') || /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName || '')) return;
    shownDay = today();
    render();
  }, 60000);
  // 저장소 열기·읽기가 실패해도 복구 화면(백업·설정)으로(보안 S2)
  try {
    st.db = await openDb();
    await loadAll();
  } catch (e) {
    st.failed = true;
    showRecovery(e);
    return;
  }
  applyTextSize();
  render();
}
