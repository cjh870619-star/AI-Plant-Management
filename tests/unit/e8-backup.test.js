// E8 백업: 왕복 완전 일치 · 손상 파일 거부(데이터 불변) · 상위 버전 거부 · 합치기/바꾸기
import { describe, it, expect, beforeEach } from 'vitest';
import { IDBFactory } from 'fake-indexeddb';
import { openDb } from '../../src/lib/db.js';
import { exportBackup, serializeBackup, parseBackup, importBackup, backupFileName, exportBackupFiles, combineParsed, bufToDataUrl, dataUrlToBuf } from '../../src/lib/backup.js';

let db, t;
const now = () => new Date(t);
beforeEach(async () => {
  t = Date.parse('2026-12-12T00:30:00Z');
  db = await openDb({ name: 'b', idb: new IDBFactory(), now });
});

const bytes = (n, seed) => Uint8Array.from({ length: n }, (_, i) => (i * 31 + seed) & 255).buffer;
// 사진은 JPEG 매직 넘버(FF D8 FF)로 시작해야 함(재작업: 가져오기 시 mime·바이트 대조)
const jpegBytes = (n, seed) => { const b = new Uint8Array(bytes(n, seed)); b.set([0xff, 0xd8, 0xff]); return b.buffer; };
async function seed(target = db, prefix = '') {
  for (let i = 0; i < 5; i++) {
    await target.put('photos', { id: `${prefix}ph${i}`, mime: 'image/jpeg', main: jpegBytes(300 + i, i), thumb: jpegBytes(40, i + 9) });
    await target.savePlant({
      id: `${prefix}p${i}`, nickname: `식물 ${i} <b>`, nameStatus: i === 4 ? 'unknown' : 'confirmed',
      catalogId: i === 4 ? null : 'monstera-deliciosa', scientificName: i === 4 ? null : 'Monstera deliciosa', commonNameRef: null,
      photoId: `${prefix}ph${i}`, location: '거실', acquiredAt: '2026-12-01', memo: '메모 "따옴표"',
      water: { override: i === 1 ? { mode: 'all', days: 9 } : null, snoozeUntil: null },
      idHistory: [{ at: '2026-12-01T00:00:00.000Z', topScientificName: 'Monstera deliciosa', score: 0.8, engineVersion: 'v' }],
      archived: false,
    });
  }
  for (let j = 0; j < 20; j++) {
    await target.addRecord({ id: `${prefix}r${j}`, plantId: `${prefix}p${j % 5}`, type: ['water', 'fertilizer', 'repot', 'check_wet', 'note'][j % 5], date: `2026-11-${String(10 + j).padStart(2, '0')}`, note: j % 5 === 4 ? '잎 끝 마름' : '' });
  }
}
const dump = async (d) => ({
  plants: (await d.getAll('plants')).sort((a, b) => a.id.localeCompare(b.id)),
  records: (await d.getAll('records')).sort((a, b) => a.id.localeCompare(b.id)),
  photos: (await d.getAll('photos')).sort((a, b) => a.id.localeCompare(b.id)).map((p) => ({ ...p, main: [...new Uint8Array(p.main)], thumb: [...new Uint8Array(p.thumb)] })),
});

describe('E8 백업 파일', () => {
  it('파일 이름은 한국 시각 기준', () => {
    expect(backupFileName(new Date('2026-12-12T00:30:00Z'))).toBe('plant-note-backup-20261212-0930.json');
  });
  it('ArrayBuffer ↔ data URL', () => {
    const b = bytes(1000, 3);
    const url = bufToDataUrl(b, 'image/jpeg');
    expect(url.startsWith('data:image/jpeg;base64,')).toBe(true);
    expect([...new Uint8Array(dataUrlToBuf(url))]).toEqual([...new Uint8Array(b)]);
  });
  it('형식 필드·개수', async () => {
    await seed();
    const b = await exportBackup(db, { includePhotos: true, now, appVersion: '0.1.0', catalogVersion: '2026-12-12' });
    expect(b).toMatchObject({ format: 'plant-note-backup', formatVersion: 1, includesPhotos: true, counts: { plants: 5, records: 20, photos: 5 }, catalogVersion: '2026-12-12' });
    expect(b.exportedAt).toBe('2026-12-12T09:30:00+09:00');
  });
  it('왕복: 내보내기 → 모두 삭제 → 가져오기(바꾸기) = 완전 일치(식물 5·기록 20·사진 5)', async () => {
    await seed();
    const before = await dump(db);
    const text = serializeBackup(await exportBackup(db, { includePhotos: true, now }));
    await db.clearAll();
    expect((await dump(db)).plants.length).toBe(0);
    const p = parseBackup(text);
    expect(p.ok).toBe(true);
    expect(p.counts).toEqual({ plants: 5, records: 20, photos: 5 });
    await importBackup(db, p.data, 'replace');
    expect(await dump(db)).toEqual(before);
  });
  it('내용만 만들 때는 마지막 백업 시각을 적지 않음(파일이 실제로 만들어진 뒤 화면에서 적음)', async () => {
    await seed();
    const b = await exportBackup(db, { includePhotos: false, now });
    expect(b.settings.lastBackupAt).toBe('2026-12-12T00:30:00.000Z');
    expect(await db.getSetting('lastBackupAt')).toBeUndefined();
  });
  it('합치기: 두 쪽에 다 있는 기록은 백업에만 있는 메모·사진을 채우고, 이 기기에서 적은 것은 지킴', async () => {
    const r = (id, over) => ({ id, plantId: 'p', type: 'note', date: '2026-12-01', note: '', createdAt: '2026-12-01T00:00:00.000Z', ...over });
    await db.put('plants', { id: 'p', nickname: '가', updatedAt: '2026-12-01T00:00:00.000Z' });
    await db.put('photos', { id: 'mine', mime: 'image/jpeg', main: new ArrayBuffer(4), thumb: new ArrayBuffer(4) });
    for (const x of [r('a', { note: '첫째' }), r('b', { note: '여기서 고침' }), r('c', { photoId: 'mine' })]) await db.put('records', x);
    const ph = (id) => ({ id, mime: 'image/jpeg', main: new ArrayBuffer(4), thumb: new ArrayBuffer(4) });
    await importBackup(db, { plants: [], photos: [ph('p1'), ph('p2')], records: [r('a', { note: '첫째\n둘째', photoId: 'p1' }), r('b', { note: '옛 메모' }), r('c', { photoId: 'p2' })] }, 'merge');
    const got = Object.fromEntries((await db.getAll('records')).map((x) => [x.id, [x.note, x.photoId || null]]));
    expect(got).toMatchObject({ a: ['첫째\n둘째', 'p1'], b: ['여기서 고침', null], c: ['', 'mine'] });
  });
  it('바꾸기: 사진 없이 만든 백업이어도 이 기기에 있는 같은 사진은 지우지 않고, 쓰이지 않는 사진만 지움', async () => {
    await seed();
    const b = JSON.parse(serializeBackup(await exportBackup(db, { includePhotos: false, now })));
    await db.put('photos', { id: 'extra', mime: 'image/jpeg', main: new ArrayBuffer(4), thumb: new ArrayBuffer(4) });
    await importBackup(db, b, 'replace');
    expect((await db.keys('photos')).sort()).toEqual(['ph0', 'ph1', 'ph2', 'ph3', 'ph4']);
    expect((await db.get('plants', 'p0')).photoId).toBe('ph0');
  });
  it('가져오기: 없는 사진을 가리키는 값은 비우고, 식물이 없는 기록은 가져오지 않음', async () => {
    await seed();
    const b = JSON.parse(serializeBackup(await exportBackup(db, { includePhotos: false, now })));
    b.records.push({ id: 'orphan', plantId: 'nope', type: 'note', date: '2026-12-01', note: '', createdAt: '2026-12-01T00:00:00.000Z' });
    await db.clearAll();
    await importBackup(db, b, 'replace');
    expect((await db.getAll('plants')).every((p) => p.photoId === null)).toBe(true);
    expect(await db.get('records', 'orphan')).toBeUndefined();
  });
  it('사진이 많으면 여러 파일로 나누고, 함께 불러오면 모두 돌아옴', async () => {
    await seed();
    await db.setSetting('careSkip', { p0: { repot: '2027-06-01' } });
    await db.setSetting('textSize', 'large');
    const texts = await exportBackupFiles(db, { includePhotos: true, now, partChars: 1000 });
    expect(texts.length).toBeGreaterThan(1);
    const parsed = texts.map((t) => parseBackup(t));
    expect(parsed.every((p) => p.ok)).toBe(true);
    expect(parsed[0].part).toMatchObject({ index: 1, of: texts.length });
    expect(parsed[1].data.plants).toEqual([]);
    const all = combineParsed([...parsed].reverse()); // 고른 순서와 상관없이
    expect(all.counts).toEqual({ plants: 5, records: 20, photos: 5 });
    expect(all.missing).toBe(0);
    expect(combineParsed(parsed.slice(0, 1)).missing).toBe(texts.length - 1);
    const other = await openDb({ name: 'split', idb: new IDBFactory(), now });
    await importBackup(other, all.data, 'replace');
    expect((await other.keys('photos')).length).toBe(5);
    expect(await other.getSetting('careSkip')).toEqual({ p0: { repot: '2027-06-01' } });
    expect(await other.getSetting('textSize')).toBe('large');
  });
  it('사진이 적으면 한 파일이고 나눔 표시가 없음. 이상한 설정값은 받지 않음', async () => {
    await seed();
    const texts = await exportBackupFiles(db, { includePhotos: true, now });
    expect(texts.length).toBe(1);
    const b = JSON.parse(texts[0]);
    expect(b.part).toBeUndefined();
    b.settings = { calendarTime: '07:30', textSize: '<b>', careSkip: { '__proto__x!': { repot: '2027-01-01' }, p0: { repot: 'bad', fertilizer: '2027-02-01' } }, cycleKept: { p1: { season: 'spring', days: 999 } } };
    expect(parseBackup(JSON.stringify(b)).data.settings).toEqual({ calendarTime: '07:30', careSkip: { p0: { fertilizer: '2027-02-01' } }, cycleKept: {} });
  });
  it('사진 제외 내보내기', async () => {
    await seed();
    const b = await exportBackup(db, { includePhotos: false, now });
    expect(b.photos).toEqual([]);
    expect(b.counts.photos).toBe(0);
    expect(b.includesPhotos).toBe(false);
  });
  it('합치기: 같은 id는 updatedAt 최신 쪽, 기록은 합집합', async () => {
    await seed();
    const text = serializeBackup(await exportBackup(db, { includePhotos: true, now }));
    // 기기에서 p0을 나중에 고침(더 최신) / p1은 백업이 더 최신이 되도록 기기 쪽을 옛날 시각으로
    t += 60_000;
    const p0 = await db.get('plants', 'p0');
    await db.savePlant({ ...p0, nickname: '기기에서 고친 이름' });
    await db.put('plants', { ...(await db.get('plants', 'p1')), nickname: '옛 이름', updatedAt: '2020-01-01T00:00:00.000Z' });
    await db.addRecord({ id: 'local-only', plantId: 'p0', type: 'water', date: '2026-12-12' });
    await db.delete('records', 'r3');
    const p = parseBackup(text);
    await importBackup(db, p.data, 'merge');
    expect((await db.get('plants', 'p0')).nickname).toBe('기기에서 고친 이름');
    expect((await db.get('plants', 'p1')).nickname).toBe('식물 1 <b>');
    const ids = (await db.getAll('records')).map((r) => r.id);
    expect(ids).toContain('local-only');
    expect(ids).toContain('r3');
    expect(ids.length).toBe(21);
  });
  it('가져오기 중간 실패 → 아무것도 바뀌지 않음(한 트랜잭션)', async () => {
    await seed();
    const text = serializeBackup(await exportBackup(db, { includePhotos: true, now }));
    const other = await openDb({ name: 'c', idb: new IDBFactory(), now });
    await other.savePlant({ id: 'keep', nickname: '그대로', nameStatus: 'unknown', catalogId: null, scientificName: null, photoId: null, acquiredAt: '2026-12-12', water: { override: null, snoozeUntil: null }, archived: false });
    const before = await dump(other);
    const failing = { ...other, tx: (names, fn) => other.tx(names, (s) => { fn(s); throw new Error('boom'); }) };
    await expect(importBackup(failing, parseBackup(text).data, 'replace')).rejects.toThrow('boom');
    expect(await dump(other)).toEqual(before);
  });
});

describe('E8 손상·버전 검사(외부 입력)', () => {
  const good = async () => { await seed(); return JSON.parse(serializeBackup(await exportBackup(db, { includePhotos: true, now }))); };
  const bad = {
    'JSON 아님': () => 'not json{',
    '빈 문자열': () => '',
    'format 다름': (b) => ({ ...b, format: 'other' }),
    'plants 배열 아님': (b) => ({ ...b, plants: {} }),
    '기록 type 잘못': (b) => { b.records[0].type = 'dance'; return b; },
    '기록 날짜 형식': (b) => { b.records[0].date = '12/12/2026'; return b; },
    '기록 plantId 없음': (b) => { delete b.records[0].plantId; return b; },
    '애칭 31자': (b) => { b.plants[0].nickname = '가'.repeat(31); return b; },
    '한국 이름 41자': (b) => { b.plants[0].koName = '가'.repeat(41); return b; },
    '한국 이름 숫자': (b) => { b.plants[0].koName = 5; return b; },
    'nameStatus 잘못': (b) => { b.plants[0].nameStatus = 'x'; return b; },
    '사진 data URL 아님': (b) => { b.photos[0].main = 'javascript:alert(1)'; return b; },
    '사진 형식 svg': (b) => { b.photos[0].main = 'data:image/svg+xml;base64,PHN2Zz4='; return b; },
    'id 중복': (b) => { b.plants[1].id = b.plants[0].id; return b; },
    '주기 0일': (b) => { b.plants[0].water.override = { mode: 'all', days: 0 }; return b; },
    'formatVersion 문자열': (b) => ({ ...b, formatVersion: '1' }),
  };
  for (const [name, fn] of Object.entries(bad)) {
    it(`거부: ${name} — 기존 데이터 불변`, async () => {
      const b = await good();
      const before = await dump(db);
      const out = fn(b);
      const p = parseBackup(typeof out === 'string' ? out : JSON.stringify(out));
      expect(p).toMatchObject({ ok: false, error: 'corrupt' });
      expect(await dump(db)).toEqual(before);
    });
  }
  it('상위 formatVersion → newer 로 거부', async () => {
    const b = await good();
    expect(parseBackup(JSON.stringify({ ...b, formatVersion: 2 }))).toMatchObject({ ok: false, error: 'newer' });
  });
  it('알 수 없는 필드는 버리고 정해진 필드만 남김', async () => {
    const b = await good();
    b.plants[0].evil = '<img onerror=alert(1)>';
    const p = parseBackup(JSON.stringify(b));
    expect(p.ok).toBe(true);
    expect('evil' in p.data.plants[0]).toBe(false);
  });
});
