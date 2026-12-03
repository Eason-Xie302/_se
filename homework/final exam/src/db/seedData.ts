import { format } from 'date-fns';
import { tz } from '@date-fns/tz';
import {
  computeEventStatus,
  createUnknownDatePoint,
  getOffsetDateString,
} from '../core/dateUtils';
import type { Game, GameEvent, GameVersion } from '../core/types';
import { db, generateId } from './db';

/**
 * 載入一組可自由編輯與刪除的多遊戲範例資料（含版本歷史與活動歸屬）。
 * 包含：
 * - 3 款遊戲、6 筆版本紀錄（每款遊戲皆有舊版本＋目前版本）
 * - 三大分類：卡池 / 活動 / 高難挑戰
 * - 倒數急迫分級：12 小時內（紅）、7 天內（橘黃）、超過 7 天（一般色）
 * - 同日多活動截止高峰日（+4 天同時有 2 筆活動截止，供分析頁呈現）
 * - 單邊日期（僅開始日）、雙邊未知日期與同名獨立活動範例
 */
export async function loadSampleData(): Promise<{
  gamesAdded: number;
  versionsAdded: number;
  eventsAdded: number;
}> {
  const now = new Date();
  const isoNow = now.toISOString();

  // 動態計算「約 12 小時後」的台北日期與時分，確保永遠可看到紅色急迫倒數
  const plus12h = new Date(now.getTime() + 12 * 60 * 60 * 1000);
  const plus12hDate = format(plus12h, 'yyyy-MM-dd', { in: tz('Asia/Taipei') });
  const plus12hTime = format(plus12h, 'HH:mm', { in: tz('Asia/Taipei') });

  const hsrId = generateId();
  const wuwaId = generateId();
  const akId = generateId();

  const hsrV31Id = generateId();
  const hsrV32Id = generateId();
  const wuwaV23Id = generateId();
  const wuwaV24Id = generateId();
  const akOldVerId = generateId();
  const akCurVerId = generateId();

  const sampleGames: Game[] = [
    {
      id: hsrId,
      name: '崩壞：星穹鐵道',
      iconOrCover: '🚂',
      color: '#8294F5',
      region: '亞服',
      timezone: 'Asia/Taipei',
      currentVersion: '3.2',
      versionReleaseDate: getOffsetDateString(-10, now, 'Asia/Taipei'),
      isActive: true,
      createdAt: isoNow,
      updatedAt: isoNow,
    },
    {
      id: wuwaId,
      name: '鳴潮',
      iconOrCover: '🌊',
      color: '#55B9CC',
      region: '台服',
      timezone: 'Asia/Taipei',
      currentVersion: '2.4',
      versionReleaseDate: getOffsetDateString(-6, now, 'Asia/Taipei'),
      isActive: true,
      createdAt: isoNow,
      updatedAt: isoNow,
    },
    {
      id: akId,
      name: '明日方舟',
      iconOrCover: '🛡️',
      color: '#55BBA7',
      region: '日服',
      timezone: 'Asia/Tokyo',
      currentVersion: 'SideStory 復刻',
      versionReleaseDate: getOffsetDateString(-4, now, 'Asia/Tokyo'),
      isActive: true,
      createdAt: isoNow,
      updatedAt: isoNow,
    },
  ];

  const sampleVersions: GameVersion[] = [
    {
      id: hsrV31Id,
      gameId: hsrId,
      name: '3.1「門扉之啟，王座之終」',
      startDate: getOffsetDateString(-52, now, 'Asia/Taipei'),
      endDate: getOffsetDateString(-11, now, 'Asia/Taipei'),
      notes: '舊版本歸檔紀錄：包含上期主線活動與限時卡池。',
      createdAt: isoNow,
      updatedAt: isoNow,
    },
    {
      id: hsrV32Id,
      gameId: hsrId,
      name: '3.2「走過安眠地的花叢」',
      startDate: getOffsetDateString(-10, now, 'Asia/Taipei'),
      endDate: getOffsetDateString(31, now, 'Asia/Taipei'),
      notes: '目前進行中版本，週年福利與雙倍掉落集中於本版本。',
      createdAt: isoNow,
      updatedAt: isoNow,
    },
    {
      id: wuwaV23Id,
      gameId: wuwaId,
      name: '2.3「焰行夏曲慶團圓」',
      startDate: getOffsetDateString(-48, now, 'Asia/Taipei'),
      endDate: getOffsetDateString(-7, now, 'Asia/Taipei'),
      notes: '舊版本歸檔紀錄。',
      createdAt: isoNow,
      updatedAt: isoNow,
    },
    {
      id: wuwaV24Id,
      gameId: wuwaId,
      name: '2.4「輕擲歡呼之冕」',
      startDate: getOffsetDateString(-6, now, 'Asia/Taipei'),
      endDate: null,
      notes: '目前版本，下半結束日期尚未最終公告。',
      createdAt: isoNow,
      updatedAt: isoNow,
    },
    {
      id: akOldVerId,
      gameId: akId,
      name: '危機合約賽季檔期',
      startDate: getOffsetDateString(-22, now, 'Asia/Tokyo'),
      endDate: getOffsetDateString(-5, now, 'Asia/Tokyo'),
      notes: '上期日服高難挑戰賽季。',
      createdAt: isoNow,
      updatedAt: isoNow,
    },
    {
      id: akCurVerId,
      gameId: akId,
      name: 'SideStory 復刻檔期',
      startDate: getOffsetDateString(-4, now, 'Asia/Tokyo'),
      endDate: getOffsetDateString(14, now, 'Asia/Tokyo'),
      notes: '目前日服復刻活動與限定尋訪檔期。',
      createdAt: isoNow,
      updatedAt: isoNow,
    },
  ];

  const makeEvent = (
    partial: Omit<
      GameEvent,
      | 'id'
      | 'sourceType'
      | 'sourceLogId'
      | 'isManuallyEdited'
      | 'createdAt'
      | 'updatedAt'
    >
  ): GameEvent => {
    return {
      ...partial,
      id: generateId(),
      status: computeEventStatus(
        partial.startAt,
        partial.endAt,
        partial.status,
        now
      ),
      sourceType: 'manual',
      sourceLogId: null,
      isManuallyEdited: false,
      createdAt: isoNow,
      updatedAt: isoNow,
    };
  };

  const sampleEvents: GameEvent[] = [
    // 1. 卡池：12 小時內結束（醒目紅）
    makeEvent({
      gameId: hsrId,
      versionId: hsrV32Id,
      name: '上半限定角色卡池「星海巡航」',
      type: 'character_banner',
      startAt: {
        date: getOffsetDateString(-10, now, 'Asia/Taipei'),
        time: '11:00',
        timezone: 'Asia/Taipei',
        precision: 'datetime',
      },
      endAt: {
        date: plus12hDate,
        time: plus12hTime,
        timezone: 'Asia/Taipei',
        precision: 'datetime',
      },
      status: 'ongoing',
      officialUrl: null,
      notes: '距離卡池結束剩不到 1 天，最後確認星瓊與保底抽數。',
    }),
    // 2. 活動：剩餘 4 天（一週內橘黃色；與事件 7 同日截止以觸發同日截止高峰）
    makeEvent({
      gameId: hsrId,
      versionId: hsrV32Id,
      name: '雙倍素材掉落活動',
      type: 'limited_event',
      startAt: {
        date: getOffsetDateString(-2, now, 'Asia/Taipei'),
        time: '04:00',
        timezone: 'Asia/Taipei',
        precision: 'datetime',
      },
      endAt: {
        date: getOffsetDateString(4, now, 'Asia/Taipei'),
        time: '03:59',
        timezone: 'Asia/Taipei',
        precision: 'datetime',
      },
      status: 'ongoing',
      officialUrl: null,
      notes: '每日 12 次雙倍獎勵，優先刷行跡材料。',
    }),
    // 3. 高難挑戰：剩餘 15 天（超過 7 天，一般文字色）
    makeEvent({
      gameId: hsrId,
      versionId: hsrV32Id,
      name: '混沌回憶・星穹演武（本期）',
      type: 'high_difficulty_challenge',
      startAt: {
        date: getOffsetDateString(-6, now, 'Asia/Taipei'),
        time: '04:00',
        timezone: 'Asia/Taipei',
        precision: 'datetime',
      },
      endAt: {
        date: getOffsetDateString(15, now, 'Asia/Taipei'),
        time: '03:59',
        timezone: 'Asia/Taipei',
        precision: 'datetime',
      },
      status: 'ongoing',
      officialUrl: null,
      notes: '12 層滿星 800 星瓊，下半弱點雷與量子。',
    }),
    // 4. 舊版本歷史活動範例（星鐵 3.1）
    makeEvent({
      gameId: hsrId,
      versionId: hsrV31Id,
      name: '3.1 下半復刻角色卡池',
      type: 'rerun_banner',
      startAt: {
        date: getOffsetDateString(-32, now, 'Asia/Taipei'),
        time: '12:00',
        timezone: 'Asia/Taipei',
        precision: 'datetime',
      },
      endAt: {
        date: getOffsetDateString(-12, now, 'Asia/Taipei'),
        time: '11:59',
        timezone: 'Asia/Taipei',
        precision: 'datetime',
      },
      status: 'ended',
      officialUrl: null,
      notes: '3.1 版本歷史卡池存檔。',
    }),
    // 5. 前瞻預告：雙邊日期未知（待公布）
    makeEvent({
      gameId: hsrId,
      versionId: null,
      name: '3.3 版本前瞻特別節目與連動活動',
      type: 'version_update',
      startAt: createUnknownDatePoint('Asia/Taipei'),
      endAt: createUnknownDatePoint('Asia/Taipei'),
      status: 'tba',
      officialUrl: null,
      notes: '官方前瞻僅先釋出名稱，待公告確認後補上詳細時間與兌換碼截止日。',
    }),
    // 6. 活動：同名但屬於鳴潮（獨立資料不合併），未來 7 天內即將開始
    makeEvent({
      gameId: wuwaId,
      versionId: wuwaV24Id,
      name: '雙倍素材掉落活動',
      type: 'limited_event',
      startAt: {
        date: getOffsetDateString(2, now, 'Asia/Taipei'),
        time: '04:00',
        timezone: 'Asia/Taipei',
        precision: 'datetime',
      },
      endAt: {
        date: getOffsetDateString(9, now, 'Asia/Taipei'),
        time: '03:59',
        timezone: 'Asia/Taipei',
        precision: 'datetime',
      },
      status: 'upcoming',
      officialUrl: null,
      notes: '與星鐵同名但屬於鳴潮，各自獨立管理聲骸／突破素材排程。',
    }),
    // 7. 高難挑戰：與事件 2 同日（+4 天）截止，觸發「多活動同日截止」警示
    makeEvent({
      gameId: wuwaId,
      versionId: wuwaV24Id,
      name: '逆境深塔・深境區輪替',
      type: 'high_difficulty_challenge',
      startAt: {
        date: getOffsetDateString(-9, now, 'Asia/Taipei'),
        time: '04:00',
        timezone: 'Asia/Taipei',
        precision: 'datetime',
      },
      endAt: {
        date: getOffsetDateString(4, now, 'Asia/Taipei'),
        time: '03:59',
        timezone: 'Asia/Taipei',
        precision: 'datetime',
      },
      status: 'ongoing',
      officialUrl: null,
      notes: '左右塔與中塔共 30 星，與星鐵雙倍素材同日截止，記得提早清完。',
    }),
    // 8. 卡池：僅日期精度，剩餘 12 天（超過 7 天，一般文字色）
    makeEvent({
      gameId: wuwaId,
      versionId: wuwaV24Id,
      name: '限定武器喚取「潮汐迴響」',
      type: 'weapon_banner',
      startAt: {
        date: getOffsetDateString(-5, now, 'Asia/Taipei'),
        time: null,
        timezone: 'Asia/Taipei',
        precision: 'date',
      },
      endAt: {
        date: getOffsetDateString(12, now, 'Asia/Taipei'),
        time: null,
        timezone: 'Asia/Taipei',
        precision: 'date',
      },
      status: 'ongoing',
      officialUrl: null,
      notes: '武器池不歪，視共鳴者抽出情況決定是否補專武。',
    }),
    // 9. 單邊日期（僅知開始日、結束日未知）
    makeEvent({
      gameId: wuwaId,
      versionId: wuwaV24Id,
      name: '限時探索委託任務',
      type: 'limited_quest',
      startAt: {
        date: getOffsetDateString(5, now, 'Asia/Taipei'),
        time: null,
        timezone: 'Asia/Taipei',
        precision: 'date',
      },
      endAt: createUnknownDatePoint('Asia/Taipei'),
      status: 'unconfirmed',
      officialUrl: null,
      notes: '官方目前只公告開啟日期，結束日待確認。',
    }),
    // 10. 卡池：日服（UTC+9），剩餘 2 天（一週內橘黃色＋即將結束）
    makeEvent({
      gameId: akId,
      versionId: akCurVerId,
      name: '限定復刻尋訪（日服）',
      type: 'rerun_banner',
      startAt: {
        date: getOffsetDateString(-4, now, 'Asia/Tokyo'),
        time: '16:00',
        timezone: 'Asia/Tokyo',
        precision: 'datetime',
      },
      endAt: {
        date: getOffsetDateString(2, now, 'Asia/Tokyo'),
        time: '03:59',
        timezone: 'Asia/Tokyo',
        precision: 'datetime',
      },
      status: 'ongoing',
      officialUrl: null,
      notes: '注意日服時間為 UTC+9（台灣時間為 02:59 截止）。',
    }),
    // 11. 舊版本歷史高難挑戰範例（明日方舟舊賽季）
    makeEvent({
      gameId: akId,
      versionId: akOldVerId,
      name: '危機合約・淨罪作戰',
      type: 'high_difficulty_challenge',
      startAt: {
        date: getOffsetDateString(-20, now, 'Asia/Tokyo'),
        time: '16:00',
        timezone: 'Asia/Tokyo',
        precision: 'datetime',
      },
      endAt: {
        date: getOffsetDateString(-6, now, 'Asia/Tokyo'),
        time: '03:59',
        timezone: 'Asia/Tokyo',
        precision: 'datetime',
      },
      status: 'ended',
      officialUrl: null,
      notes: '已拿完鍍層蝕刻章與主要獎勵，完整保留於舊版本歷史。',
    }),
  ];

  await db.transaction('rw', db.games, db.versions, db.events, async () => {
    await db.games.bulkAdd(sampleGames);
    await db.versions.bulkAdd(sampleVersions);
    await db.events.bulkAdd(sampleEvents);
  });

  return {
    gamesAdded: sampleGames.length,
    versionsAdded: sampleVersions.length,
    eventsAdded: sampleEvents.length,
  };
}