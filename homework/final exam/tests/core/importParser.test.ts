import { describe, expect, it } from 'vitest';
import {
  inferEventType,
  parseAnnouncementText,
} from '../../src/core/importParser';

describe('importParser - 純文字公告解析引擎', () => {
  const refDate = new Date('2026-11-26T10:00:00+08:00');

  it('空白或純換行輸入應回傳空陣列', () => {
    expect(parseAnnouncementText('')).toEqual([]);
    expect(parseAnnouncementText('   \n\n\t  ')).toEqual([]);
  });

  it('能正確解析標準 YYYY/MM/DD HH:mm ~ YYYY/MM/DD HH:mm 並繼承遊戲時區', () => {
    const text = `
【角色活動祈願】流光星海
活動時間：2026/12/01 12:00 ~ 2026/12/22 14:59
說明：限定五星角色出現機率大幅提升
    `;

    const drafts = parseAnnouncementText(text, {
      defaultTimezone: 'Asia/Tokyo',
      referenceDate: refDate,
    });

    expect(drafts).toHaveLength(1);
    const draft = drafts[0];
    expect(draft.name).toBe('【角色活動祈願】流光星海');
    expect(draft.type).toBe('character_banner');
    expect(draft.startAt).toEqual({
      date: '2026-12-01',
      time: '12:00',
      timezone: 'Asia/Tokyo',
      precision: 'datetime',
    });
    expect(draft.endAt).toEqual({
      date: '2026-12-22',
      time: '14:59',
      timezone: 'Asia/Tokyo',
      precision: 'datetime',
    });
    expect(draft.status).toBe('confirmed');
    expect(draft.confidence).toBe('high');
    expect(draft.warnings).toHaveLength(0);
    expect(draft.notes).toContain('限定五星角色出現機率大幅提升');
  });

  it('能正確解析 YYYY年MM月DD日 與「至」區間（僅日期精度，time 為 null）', () => {
    const text = `
限時活動「冬日茶會」
期間：2026年12月5日 至 2026年12月18日
    `;

    const drafts = parseAnnouncementText(text, {
      defaultTimezone: 'Asia/Taipei',
      referenceDate: refDate,
    });

    expect(drafts).toHaveLength(1);
    expect(drafts[0].type).toBe('limited_event');
    expect(drafts[0].startAt).toEqual({
      date: '2026-12-05',
      time: null,
      timezone: 'Asia/Taipei',
      precision: 'date',
    });
    expect(drafts[0].endAt).toEqual({
      date: '2026-12-18',
      time: null,
      timezone: 'Asia/Taipei',
      precision: 'date',
    });
    expect(drafts[0].status).toBe('confirmed');
  });

  it('能處理無年份跨年區間（MM/DD HH:mm - MM/DD HH:mm）並標記待確認警告', () => {
    const text = `
高難挑戰「危局強襲戰」
挑戰時間：12/20 04:00 - 01/10 03:59
    `;

    const drafts = parseAnnouncementText(text, {
      defaultTimezone: 'Asia/Taipei',
      referenceDate: refDate,
    });

    expect(drafts).toHaveLength(1);
    expect(drafts[0].type).toBe('high_difficulty_challenge');
    expect(drafts[0].startAt.date).toBe('2026-12-20');
    expect(drafts[0].startAt.time).toBe('04:00');
    expect(drafts[0].endAt.date).toBe('2027-01-10');
    expect(drafts[0].endAt.time).toBe('03:59');
    expect(drafts[0].status).toBe('unconfirmed');
    expect(drafts[0].warnings.some((w) => w.includes('未標示年份'))).toBe(true);
  });

  it('年底參考日解析無年份的一月公告應自動推算為隔年', () => {
    const text = '限時任務「新年簽到」 01/05 ~ 01/20';

    const drafts = parseAnnouncementText(text, {
      defaultTimezone: 'Asia/Taipei',
      referenceDate: refDate,
    });

    expect(drafts).toHaveLength(1);
    expect(drafts[0].type).toBe('limited_quest');
    expect(drafts[0].startAt.date).toBe('2027-01-05');
    expect(drafts[0].endAt.date).toBe('2027-01-20');
    expect(drafts[0].status).toBe('unconfirmed');
  });

  it('能正確解析同日維護時間區間（YYYY/MM/DD HH:mm ~ HH:mm）', () => {
    const text = `
3.4 版本更新停服維護公告
維護時間：2026/12/03 06:00 ～ 11:00
    `;

    const drafts = parseAnnouncementText(text, {
      defaultTimezone: 'Asia/Taipei',
      referenceDate: refDate,
    });

    expect(drafts).toHaveLength(1);
    expect(drafts[0].type).toBe('version_update');
    expect(drafts[0].startAt).toEqual({
      date: '2026-12-03',
      time: '06:00',
      timezone: 'Asia/Taipei',
      precision: 'datetime',
    });
    expect(drafts[0].endAt).toEqual({
      date: '2026-12-03',
      time: '11:00',
      timezone: 'Asia/Taipei',
      precision: 'datetime',
    });
  });

  it('僅有單邊開始日期時，結束時間必須嚴格保持 unknown 且為 null', () => {
    const text = '【武器卡池】星辰光錐 2026/12/10 12:00 起開放';

    const drafts = parseAnnouncementText(text, {
      defaultTimezone: 'Asia/Taipei',
      referenceDate: refDate,
    });

    expect(drafts).toHaveLength(1);
    expect(drafts[0].type).toBe('weapon_banner');
    expect(drafts[0].startAt.date).toBe('2026-12-10');
    expect(drafts[0].startAt.time).toBe('12:00');
    expect(drafts[0].endAt).toEqual({
      date: null,
      time: null,
      timezone: 'Asia/Taipei',
      precision: 'unknown',
    });
    expect(drafts[0].status).toBe('unconfirmed');
  });

  it('「版本更新後 ~ 結束日」與「單邊截止日」應將開始時間保持 unknown', () => {
    const text = `
1. 復刻卡池「舊日回響」 版本更新後 ~ 2026/12/30 03:59
2. 限時活動「雙倍掉落」 截至 2026/12/18 23:59 結束
    `;

    const drafts = parseAnnouncementText(text, {
      defaultTimezone: 'Asia/Taipei',
      referenceDate: refDate,
    });

    expect(drafts).toHaveLength(2);

    expect(drafts[0].type).toBe('rerun_banner');
    expect(drafts[0].startAt).toEqual({
      date: null,
      time: null,
      timezone: 'Asia/Taipei',
      precision: 'unknown',
    });
    expect(drafts[0].endAt.date).toBe('2026-12-30');
    expect(drafts[0].endAt.time).toBe('03:59');

    expect(drafts[1].type).toBe('limited_event');
    expect(drafts[1].startAt.precision).toBe('unknown');
    expect(drafts[1].startAt.date).toBeNull();
    expect(drafts[1].endAt.date).toBe('2026-12-18');
    expect(drafts[1].endAt.time).toBe('23:59');
  });

  it('前瞻公告僅有活動名稱無日期時，絕不填入假日期並標記為 tba', () => {
    const text = '【限時活動】星際嘉年華（日期尚未公布，敬請期待）';

    const drafts = parseAnnouncementText(text, {
      defaultTimezone: 'Asia/Taipei',
      referenceDate: refDate,
    });

    expect(drafts).toHaveLength(1);
    expect(drafts[0].name).toBe('【限時活動】星際嘉年華');
    expect(drafts[0].startAt).toEqual({
      date: null,
      time: null,
      timezone: 'Asia/Taipei',
      precision: 'unknown',
    });
    expect(drafts[0].endAt).toEqual({
      date: null,
      time: null,
      timezone: 'Asia/Taipei',
      precision: 'unknown',
    });
    expect(drafts[0].status).toBe('tba');
    expect(drafts[0].confidence).toBe('low');
  });

  it('能一次貼上整篇版本前瞻彙整公告，自動切出多筆活動並過濾問候語雜訊', () => {
    const fullAnnouncement = `
親愛的開拓者您好，以下為 3.4 版本活動一覽：

1. 角色躍遷「破曉之翼」
開放時間：2026/12/03 12:00 ~ 2026/12/24 14:59

2. 光錐武器池「流光定影」
開放時間：2026/12/03 12:00 ~ 2026/12/24 14:59

3. 高難挑戰「混沌回憶：星穹試煉」
挑戰時間：2026-12-08 04:00 ~ 2027-01-19 03:59

4. 【復刻卡池】白晝旅人（時間待定）

感謝您一直以來的支持與愛護！
    `;

    const drafts = parseAnnouncementText(fullAnnouncement, {
      defaultTimezone: 'Asia/Taipei',
      referenceDate: refDate,
    });

    expect(drafts).toHaveLength(4);
    expect(drafts.map((d) => d.type)).toEqual([
      'character_banner',
      'weapon_banner',
      'high_difficulty_challenge',
      'rerun_banner',
    ]);
    expect(drafts[0].name).toContain('破曉之翼');
    expect(drafts[2].startAt.date).toBe('2026-12-08');
    expect(drafts[2].endAt.date).toBe('2027-01-19');
    expect(drafts[3].status).toBe('tba');
    expect(drafts[3].startAt.date).toBeNull();
  });

  it('能容錯 OCR 常見空白、全形符號與日文星期格式', () => {
    const jpOcrText = `
■ ピックアップガチャ「蒼空の祈り」
開催期間：２０２６年１２月１０日(木) １２：００ ～ ２０２６ / １２ / ２４ １１ : ５９
    `;

    const drafts = parseAnnouncementText(jpOcrText, {
      defaultTimezone: 'Asia/Tokyo',
      referenceDate: refDate,
    });

    expect(drafts).toHaveLength(1);
    expect(drafts[0].type).toBe('character_banner');
    expect(drafts[0].startAt).toEqual({
      date: '2026-12-10',
      time: '12:00',
      timezone: 'Asia/Tokyo',
      precision: 'datetime',
    });
    expect(drafts[0].endAt).toEqual({
      date: '2026-12-24',
      time: '11:59',
      timezone: 'Asia/Tokyo',
      precision: 'datetime',
    });
  });

  it('inferEventType 優先順序正確區分復刻／武器／角色／高難／任務／活動', () => {
    expect(inferEventType('限定角色復刻祈願')).toBe('rerun_banner');
    expect(inferEventType('限定武器光錐躍遷')).toBe('weapon_banner');
    expect(inferEventType('角色活動祈願「星海」')).toBe('character_banner');
    expect(inferEventType('限時高難度深淵挑戰活動')).toBe(
      'high_difficulty_challenge'
    );
    expect(inferEventType('7日登入簽到活動')).toBe('limited_quest');
    expect(inferEventType('全新版本更新維護')).toBe('version_update');
  });
});