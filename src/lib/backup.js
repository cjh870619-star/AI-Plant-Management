// E8 백업 내보내기·가져오기 (11_plan 3-5). 가져온 파일은 외부 입력 → 필드 단위로 엄격히 검사.
import { kstIsoString, kstParts, isYmd } from './dates.js';

export const FORMAT = 'plant-note-backup';
export const FORMAT_VERSION = 1;
export const MAX_FILE_CHARS = 200 * 1024 * 1024;
export const PART_CHARS = 40 * 1024 * 1024; // 사진이 이보다 많으면 여러 파일로 나눔(한 파일에 사진 100장 안팎)
export const MAX_PLANTS = 5000;
export const MAX_RECORDS = 200000;

export function bufToDataUrl(buf, mime) {
  const b = new Uint8Array(buf);
  let s = '';
  for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000));
  return `data:${mime};base64,${btoa(s)}`;
}
export function dataUrlToBuf(url) {
  const m = /^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/]*={0,2})$/.exec(url);
  if (!m) throw new Error('bad data url');
  const bin = atob(m[2]);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out.buffer;
}

export function backupFileName(now = new Date()) {
  const p = kstParts(now);
  const z = (n) => String(n).padStart(2, '0');
  return `plant-note-backup-${p.y}${z(p.mo)}${z(p.d)}-${z(p.h)}${z(p.mi)}.json`;
}

/** 백업 내용만 만든다. '마지막 백업' 날짜는 파일이 실제로 만들어진 뒤 부른 쪽에서 적는다 */
export async function exportBackup(db, { includePhotos = true, now = () => new Date(), appVersion = '0.1.0', catalogVersion = '' } = {}) {
  const [plants, records, photosRaw, calendarTime, calendarRepeat, textSize, careSkip, cycleKept] = await Promise.all([
    db.getAll('plants'), db.getAll('records'), includePhotos ? db.getAll('photos') : [], db.getSetting('calendarTime', '08:00'),
    db.getSetting('calendarRepeat'), db.getSetting('textSize'), db.getSetting('careSkip'), db.getSetting('cycleKept'),
  ]);
  const photos = photosRaw.map((p) => ({ id: p.id, mime: p.mime, main: bufToDataUrl(p.main, p.mime), thumb: bufToDataUrl(p.thumb, 'image/jpeg') }));
  const t = now();
  return {
    format: FORMAT, formatVersion: FORMAT_VERSION, exportedAt: kstIsoString(t), appVersion, catalogVersion,
    includesPhotos: includePhotos,
    counts: { plants: plants.length, records: records.length, photos: photos.length },
    plants, records, photos,
    settings: { calendarTime, lastBackupAt: t.toISOString(), ...(calendarRepeat ? { calendarRepeat } : {}), ...(textSize ? { textSize } : {}), ...(careSkip ? { careSkip } : {}), ...(cycleKept ? { cycleKept } : {}) },
  };
}
const photoChars = (p) => Math.ceil((p.main.byteLength + p.thumb.byteLength) * 4 / 3) + 200;
/**
 * 백업 파일들(JSON 문자열 배열)을 만든다. 사진이 많으면 여러 파일로 나눈다.
 * 첫 파일에 식물·기록·설정과 사진 첫 묶음, 나머지 파일에는 사진만 담는다. 사진은 묶음마다 바꿔 담아 메모리를 아낀다.
 */
export async function exportBackupFiles(db, { includePhotos = true, partChars = PART_CHARS, ...opt } = {}) {
  const base = await exportBackup(db, { ...opt, includePhotos: false });
  if (!includePhotos) return [serializeBackup(base)];
  const raw = await db.getAll('photos');
  const groups = [[]];
  let size = 0;
  for (const p of raw) {
    const c = photoChars(p);
    if (size + c > partChars && groups.at(-1).length) { groups.push([]); size = 0; }
    groups.at(-1).push(p);
    size += c;
  }
  const setId = base.exportedAt;
  const conv = (g) => g.map((p) => ({ id: p.id, mime: p.mime, main: bufToDataUrl(p.main, p.mime), thumb: bufToDataUrl(p.thumb, 'image/jpeg') }));
  return groups.map((g, i) => {
    const part = groups.length > 1 ? { part: { index: i + 1, of: groups.length, setId } } : {};
    const head = { ...base, includesPhotos: true, counts: { ...base.counts, photos: raw.length }, ...part };
    return serializeBackup(i === 0 ? { ...head, photos: conv(g) } : { ...head, plants: [], records: [], settings: {}, photos: conv(g) });
  });
}
export const serializeBackup = (b) => JSON.stringify(b);

// ---------- 검사 ----------
class Bad extends Error {}
const must = (c, msg) => { if (!c) throw new Bad(msg); };
const isStr = (v, min = 0, max = Infinity) => typeof v === 'string' && v.length >= min && v.length <= max;
const ID_RE = /^[A-Za-z0-9_-]{1,64}$/;
const ID = { test: (v) => typeof v === 'string' && ID_RE.test(v) }; // undefined가 'undefined' 문자열로 통과하지 않게
const ISO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,3})?(Z|[+-]\d{2}:\d{2})$/;
const optStr = (v, max) => (v === undefined || v === null ? null : (must(isStr(v, 0, max), 'str'), v));
const intIn = (v, a, b) => Number.isInteger(v) && v >= a && v <= b;

function cleanOverride(o) {
  if (o === null || o === undefined) return null;
  must(typeof o === 'object', 'override');
  if (o.mode === 'all') { must(intIn(o.days, 1, 60), 'days'); return { mode: 'all', days: o.days }; }
  must(o.mode === 'season', 'mode');
  const out = { mode: 'season' };
  for (const s of ['spring', 'summer', 'autumn', 'winter']) {
    must(o[s] === null || o[s] === undefined || intIn(o[s], 1, 60), 'season days');
    out[s] = o[s] ?? null;
  }
  return out;
}

// 도감 id 검사(보안 S2): 목록을 받으면 실제 도감 id만, 없으면 최소한 Object.prototype 이름은 막음
const PROTO_NAMES = new Set(Object.getOwnPropertyNames(Object.prototype));
function knownCatalogId(id, catalogIds) {
  if (id === null) return null;
  if (catalogIds) return catalogIds.has(id) ? id : null;
  return PROTO_NAMES.has(id) ? null : id;
}

function cleanPlant(p, catalogIds) {
  must(p && typeof p === 'object', 'plant');
  must(ID.test(p.id), 'plant id');
  must(isStr(p.nickname, 1, 30), 'nickname');
  must(['confirmed', 'unknown', 'not_in_catalog'].includes(p.nameStatus), 'nameStatus');
  must(p.catalogId === null || ID.test(p.catalogId), 'catalogId');
  must(p.scientificName === null || isStr(p.scientificName, 1, 120), 'sci');
  must(p.photoId === null || p.photoId === undefined || ID.test(p.photoId), 'photoId');
  must(isYmd(p.acquiredAt), 'acquiredAt');
  must(p.water && typeof p.water === 'object', 'water');
  must(p.water.snoozeUntil === null || p.water.snoozeUntil === undefined || isYmd(p.water.snoozeUntil), 'snooze');
  must(ISO.test(p.createdAt) && ISO.test(p.updatedAt), 'times');
  must(typeof p.archived === 'boolean', 'archived');
  const hist = p.idHistory === undefined ? [] : p.idHistory;
  must(Array.isArray(hist) && hist.length <= 5, 'idHistory');
  // 도감에 없는 id(또는 __proto__·constructor 등)는 버리고 '이름 모름'으로(기록·사진은 유지)
  const catalogId = knownCatalogId(p.catalogId, catalogIds);
  const nameStatus = p.catalogId !== null && catalogId === null && p.nameStatus === 'confirmed' ? 'unknown' : p.nameStatus;
  return {
    id: p.id, nickname: p.nickname, nameStatus, catalogId, scientificName: p.scientificName,
    ...(p.koName !== undefined ? { koName: optStr(p.koName, 40) } : {}), ...(p.varietyKo ? { varietyKo: optStr(p.varietyKo, 40) } : {}), commonNameRef: optStr(p.commonNameRef, 80), photoId: p.photoId ?? null, location: optStr(p.location, 30) ?? '',
    acquiredAt: p.acquiredAt,
    water: { override: cleanOverride(p.water.override), snoozeUntil: p.water.snoozeUntil ?? null },
    memo: optStr(p.memo, 500) ?? '',
    idHistory: hist.map((h) => {
      must(h && ISO.test(h.at) && isStr(h.topScientificName, 1, 120) && typeof h.score === 'number' && h.score >= 0 && h.score <= 1, 'hist');
      return { at: h.at, topScientificName: h.topScientificName, score: h.score, engineVersion: optStr(h.engineVersion, 40) ?? '' };
    }),
    // 앞날로 적힌 수정 시각은 지금으로 당김(합치기에서 늘 이기는 것을 막음)
    createdAt: p.createdAt, updatedAt: Date.parse(p.updatedAt) > Date.now() + 86400000 ? new Date().toISOString() : p.updatedAt, archived: p.archived,
  };
}
function cleanRecord(r) {
  must(r && typeof r === 'object', 'record');
  must(ID.test(r.id) && ID.test(r.plantId), 'record ids');
  must(['water', 'fertilizer', 'repot', 'check_wet', 'note'].includes(r.type), 'type');
  must(isYmd(r.date), 'date');
  must(ISO.test(r.createdAt), 'createdAt');
  must(r.photoId === null || r.photoId === undefined || ID.test(r.photoId), 'record photoId');
  return { id: r.id, plantId: r.plantId, type: r.type, date: r.date, note: optStr(r.note, 300) ?? '', ...(r.photoId ? { photoId: r.photoId } : {}), createdAt: r.createdAt };
}
/** 바이트 앞부분(매직 넘버)으로 본 이미지 형식. 모르면 null */
export function sniffImage(buf) {
  const b = new Uint8Array(buf);
  if (b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg';
  if (b.length >= 8 && [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a].every((v, i) => b[i] === v)) return 'image/png';
  if (b.length >= 12 && String.fromCharCode(...b.subarray(0, 4)) === 'RIFF' && String.fromCharCode(...b.subarray(8, 12)) === 'WEBP') return 'image/webp';
  return null;
}
function cleanPhoto(p) {
  must(p && typeof p === 'object' && ID.test(p.id), 'photo');
  must(['image/jpeg', 'image/png', 'image/webp'].includes(p.mime), 'mime');
  must(isStr(p.main, 1, 30 * 1024 * 1024) && isStr(p.thumb, 1, 2 * 1024 * 1024), 'photo size');
  let main, thumb;
  try {
    main = dataUrlToBuf(p.main);
    thumb = dataUrlToBuf(p.thumb);
  } catch { throw new Bad('photo data'); }
  must(sniffImage(main) === p.mime && sniffImage(thumb) !== null, 'photo magic');
  return { id: p.id, mime: p.mime, main, thumb };
}

/**
 * 가져온 사진을 모두 다시 인코딩(보안 S1: EXIF·위치 정보·주석 세그먼트 제거).
 * reencode(Blob) → {main: Blob, thumb: Blob}(앱에서는 photo.js processPhoto). 실패한 사진은 빼고, 그 사진을 쓰던 식물·기록은 photoId를 비움.
 */
export async function reencodeBackupPhotos(data, reencode) {
  const photos = [];
  const dropped = new Set();
  for (const ph of data.photos) {
    try {
      const out = await reencode(new Blob([ph.main], { type: ph.mime }));
      photos.push({ id: ph.id, mime: 'image/jpeg', main: await out.main.arrayBuffer(), thumb: await out.thumb.arrayBuffer() });
    } catch {
      dropped.add(ph.id);
    }
  }
  const plants = data.plants.map((p) => (p.photoId && dropped.has(p.photoId) ? { ...p, photoId: null } : p));
  const records = data.records.map((r) => (r.photoId && dropped.has(r.photoId) ? { ...r, photoId: null } : r));
  return { ...data, plants, records, photos };
}
/** 설정: 아는 항목만, 값의 모양을 확인해 받음 */
function cleanSettings(s) {
  const out = {};
  if (!s || typeof s !== 'object') return out;
  if (/^\d{2}:\d{2}$/.test(s.calendarTime ?? '')) out.calendarTime = s.calendarTime;
  if (['daily', 'every2', 'monThu'].includes(s.calendarRepeat)) out.calendarRepeat = s.calendarRepeat;
  if (['normal', 'large'].includes(s.textSize)) out.textSize = s.textSize;
  const byPlant = (v, clean) => {
    if (!v || typeof v !== 'object' || Array.isArray(v)) return null;
    const o = {};
    for (const [id, x] of Object.entries(v).slice(0, MAX_PLANTS)) { const c = ID.test(id) && x && typeof x === 'object' ? clean(x) : null; if (c) o[id] = c; }
    return o;
  };
  const skip = byPlant(s.careSkip, (x) => { const o = {}; for (const k of ['fertilizer', 'repot']) if (isYmd(x[k])) o[k] = x[k]; return Object.keys(o).length ? o : null; });
  if (skip) out.careSkip = skip;
  const kept = byPlant(s.cycleKept, (x) => (['spring', 'summer', 'autumn', 'winter'].includes(x.season) && intIn(x.days, 1, 60) ? { season: x.season, days: x.days } : null));
  if (kept) out.cycleKept = kept;
  return out;
}
/** 여러 파일로 나눈 백업을 하나로 합침. 같은 사진·식물이 겹치면 앞 파일 것을 씀 */
export function combineParsed(list) {
  const main = list.find((p) => p.data.plants.length || p.data.records.length) || list[0];
  const seen = { plants: new Set(), records: new Set(), photos: new Set() };
  const data = { plants: [], records: [], photos: [], settings: main.data.settings };
  for (const p of [main, ...list.filter((x) => x !== main)]) for (const k of ['plants', 'records', 'photos']) for (const x of p.data[k]) if (!seen[k].has(x.id)) { seen[k].add(x.id); data[k].push(x); }
  const sets = new Map();
  for (const p of list) if (p.part) sets.set(p.part.setId, { of: p.part.of, have: (sets.get(p.part.setId)?.have || new Set()).add(p.part.index) });
  const missing = [...sets.values()].reduce((n, s) => n + (s.of - s.have.size), 0);
  return { ok: true, part: null, missing, appVersion: main.appVersion, data, counts: { plants: data.plants.length, records: data.records.length, photos: data.photos.length } };
}
const uniq = (arr) => new Set(arr.map((x) => x.id)).size === arr.length;

/**
 * @param {string} text
 * @param {{catalogIds?: Set<string>}} [opt] catalogIds: 실제 도감 id(없는 id는 null + 이름 모름)
 * @returns {{ok:true, data, counts} | {ok:false, error:'corrupt'|'newer'}}
 */
export function parseBackup(text, { catalogIds } = {}) {
  try {
    must(typeof text === 'string' && text.length > 0 && text.length < MAX_FILE_CHARS, 'size');
    let b;
    try { b = JSON.parse(text); } catch { throw new Bad('json'); }
    must(b && typeof b === 'object' && b.format === FORMAT, 'format');
    must(Number.isInteger(b.formatVersion) && b.formatVersion >= 1, 'version');
    if (b.formatVersion > FORMAT_VERSION) return { ok: false, error: 'newer' };
    must(Array.isArray(b.plants) && Array.isArray(b.records) && Array.isArray(b.photos ?? []), 'arrays');
    const plants = b.plants.map((p) => cleanPlant(p, catalogIds));
    const records = b.records.map(cleanRecord);
    const photos = (b.photos ?? []).map(cleanPhoto);
    must(uniq(plants) && uniq(records) && uniq(photos), 'dup id');
    must(b.plants.length <= MAX_PLANTS && b.records.length <= MAX_RECORDS, 'too many');
    const settings = cleanSettings(b.settings);
    const part = b.part && intIn(b.part.index, 1, 999) && intIn(b.part.of, b.part.index, 999) && isStr(b.part.setId, 1, 40) ? { index: b.part.index, of: b.part.of, setId: b.part.setId } : null;
    return { ok: true, part, appVersion: isStr(b.appVersion, 1, 20) ? b.appVersion : '', data: { plants, records, photos, settings }, counts: { plants: plants.length, records: records.length, photos: photos.length } };
  } catch (e) {
    if (e instanceof Bad) return { ok: false, error: 'corrupt' };
    return { ok: false, error: 'corrupt' };
  }
}

/** 두 기기에 다 있는 기록: 이 기기 내용을 지키면서, 백업에만 있는 메모·사진을 채운다. 바뀔 것이 없으면 null */
function fillRecord(mine, theirs, photoIds) {
  const note = theirs.note && theirs.note !== mine.note && theirs.note.includes(mine.note) ? theirs.note : mine.note;
  const photoId = mine.photoId || (photoIds.has(theirs.photoId) ? theirs.photoId : null);
  return note === mine.note && photoId === (mine.photoId || null) ? null : { ...mine, note, ...(photoId ? { photoId } : {}) };
}

/** 한 트랜잭션으로 반영. mode: 'merge'(같은 id는 updatedAt 최신, 기록 합집합) | 'replace'(전부 지우고 복원) */
export async function importBackup(db, data, mode = 'merge') {
  const existing = mode === 'merge' ? new Map((await db.getAll('plants')).map((p) => [p.id, p])) : new Map();
  const existingRecords = mode === 'merge' ? new Map((await db.getAll('records')).map((r) => [r.id, r])) : new Map();
  const existingPhotos = mode === 'merge' ? new Set((await db.getAll('photos')).map((r) => r.id)) : new Set();
  const plants = data.plants.filter((p) => !existing.has(p.id) || p.updatedAt > existing.get(p.id).updatedAt);
  const incoming = new Set(data.photos.map((p) => p.id));
  const records = data.records.map((r) => (existingRecords.has(r.id) ? fillRecord(existingRecords.get(r.id), r, incoming) : r)).filter(Boolean);
  const photos = data.photos.filter((p) => mode === 'replace' || !existingPhotos.has(p.id) || plants.some((pl) => pl.photoId === p.id));
  // 바꾸기: 백업에 사진이 빠져 있어도(사진 없이 만든 백업) 이 기기에 같은 사진이 있으면 그 사진은 지우지 않음
  const devicePhotos = mode === 'replace' ? new Set(await db.keys('photos')) : existingPhotos;
  const hasPhoto = (id) => incoming.has(id) || devicePhotos.has(id);
  const wanted = new Set([...data.plants, ...data.records].map((x) => x.photoId).filter(Boolean));
  const plantIds = new Set([...data.plants.map((p) => p.id), ...existing.keys()]);
  // 없는 사진을 가리키는 값은 비우고, 식물이 없는 기록은 가져오지 않음
  const clean = (x) => {
    if (!x.photoId || hasPhoto(x.photoId)) return x;
    const { photoId, ...rest } = x;
    return 'nickname' in x ? { ...rest, photoId: null } : rest;
  };
  const plantsOut = plants.map(clean);
  const recordsOut = records.filter((r) => plantIds.has(r.plantId)).map(clean);
  const current = { careSkip: await db.getSetting('careSkip'), cycleKept: await db.getSetting('cycleKept') };
  await db.tx(['plants', 'records', 'photos', 'settings'], (s) => {
    if (mode === 'replace') {
      s.plants.clear(); s.records.clear();
      for (const id of devicePhotos) if (!wanted.has(id) || incoming.has(id)) s.photos.delete(id);
    }
    for (const p of plantsOut) s.plants.put(p);
    for (const r of recordsOut) s.records.put(r);
    for (const p of photos) s.photos.put(p);
    const set = data.settings || {};
    if (set.calendarTime) s.settings.put({ key: 'calendarTime', value: set.calendarTime });
    // 화면 설정은 바꾸기일 때만 옮기고, 식물별 '넘기기'·'주기 그대로 두기'는 이 기기 것을 지키며 합침
    if (mode === 'replace') for (const k of ['calendarRepeat', 'textSize']) if (set[k]) s.settings.put({ key: k, value: set[k] });
    for (const k of ['careSkip', 'cycleKept']) if (set[k]) s.settings.put({ key: k, value: mode === 'replace' ? set[k] : { ...set[k], ...(current[k] || {}) } });
    s.settings.put({ key: 'lastChangeAt', value: new Date().toISOString() });
  });
  return { plants: data.plants.length, records: data.records.length, photos: data.photos.length };
}
