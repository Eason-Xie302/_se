import Dexie, { type Table } from 'dexie';
import {
  computeEventStatus,
  getTodayDateString,
  normalizeEventDatePoint,
  normalizeTimeZone,
} from '../core/dateUtils';
import type {
  DeleteImportLogResult,
  ExecuteImportBatchParams,
  ExecuteImportBatchResult,
  Game,
  GameEvent,
  GameEventInput,
  GameInput,
  GameVersion,
  GameVersionInput,
  ImportLog,
  UserEventProgress,
} from '../core/types';

/**
 * GameTime 本機 IndexedDB 資料庫（Local-First）
 * - version(1)：第一階段 games 與 events（嚴禁修改，確保既有資料無痛升級）
 * - version(2)：第二階段新增 versions 資料表，支援每款遊戲多版本歷史管理（嚴禁修改）
 * - version(3)：第三階段新增 importLogs 資料表，記錄公告匯入摘要與新建活動 ID 供安全回滾（嚴禁修改）
 * - 第 3.5 階段之 userProgress 為選填欄位且於純邏輯層篩選，無需額外索引，維持 version(3) 零遷移風險
 */
export class GameTimeDB extends Dexie {
  games!: Table<Game, string>;
  events!: Table<GameEvent, string>;
  versions!: Table<GameVersion, string>;
  importLogs!: Table<ImportLog, string>;

  constructor() {
    super('GameTimeDB');

    this.version(1).stores({
      games: 'id, name, region, isActive, updatedAt',
      events:
        'id, gameId, versionId, type, status, sourceType, sourceLogId, updatedAt',
    });

    this.version(2).stores({
      games: 'id, name, region, isActive, updatedAt',
      events:
        'id, gameId, versionId, type, status, sourceType, sourceLogId, updatedAt',
      versions: 'id, gameId, name, startDate, endDate, updatedAt',
    });

    this.version(3).stores({
      games: 'id, name, region, isActive, updatedAt',
      events:
        'id, gameId, versionId, type, status, sourceType, sourceLogId, updatedAt',
      versions: 'id, gameId, name, startDate, endDate, updatedAt',
      importLogs: 'id, gameId, versionId, sourceMode, createdAt',
    });
  }
}

export const db = new GameTimeDB();

/**
 * 產生全域唯一 ID
 */
export function generateId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `gt_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

/**
 * 內部輔助：當遊戲有填寫 currentVersion 時，自動與 versions 資料表同步（需在 rw 交易內呼叫）
 */
async function syncVersionForGameTx(
  gameId: string,
  versionNameRaw: string,
  releaseDateRaw: string | null,
  timezone: string,
  nowIso: string,
  noteText: string
): Promise<boolean> {
  const versionName = versionNameRaw.trim();
  if (!versionName) return false;

  const existingVersions = await db.versions
    .where('gameId')
    .equals(gameId)
    .toArray();

  const normalizedTarget = versionName.toLowerCase();
  const matched = existingVersions.find(
    (v) => v.name.trim().toLowerCase() === normalizedTarget
  );

  if (!matched) {
    const startDate =
      releaseDateRaw && releaseDateRaw.trim()
        ? releaseDateRaw.trim()
        : getTodayDateString(new Date(), timezone);

    const newVersion: GameVersion = {
      id: generateId(),
      gameId,
      name: versionName,
      startDate,
      endDate: null,
      notes: noteText,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    await db.versions.add(newVersion);
    return true;
  }

  if (
    releaseDateRaw &&
    releaseDateRaw.trim() &&
    matched.startDate !== releaseDateRaw.trim()
  ) {
    await db.versions.update(matched.id, {
      startDate: releaseDateRaw.trim(),
      updatedAt: nowIso,
    });
  }

  return false;
}

// =========================
// 遊戲（Game）CRUD 操作
// =========================

export async function createGame(input: GameInput): Promise<Game> {
  return db.transaction('rw', db.games, db.versions, async () => {
    const now = new Date().toISOString();
    const timezone = normalizeTimeZone(input.timezone);
    const currentVersion = input.currentVersion.trim();
    const versionReleaseDate = input.versionReleaseDate
      ? input.versionReleaseDate.trim()
      : null;

    const game: Game = {
      ...input,
      id: generateId(),
      name: input.name.trim(),
      iconOrCover: input.iconOrCover.trim(),
      timezone,
      currentVersion,
      versionReleaseDate,
      createdAt: now,
      updatedAt: now,
    };

    await db.games.add(game);

    if (currentVersion) {
      await syncVersionForGameTx(
        game.id,
        currentVersion,
        versionReleaseDate,
        timezone,
        now,
        '由遊戲設定自動連動建立'
      );
    }

    return game;
  });
}

export async function updateGame(
  id: string,
  changes: Partial<GameInput>
): Promise<void> {
  await db.transaction('rw', db.games, db.versions, async () => {
    const existing = await db.games.get(id);
    if (!existing) {
      throw new Error('找不到指定的遊戲資料');
    }

    const now = new Date().toISOString();
    const next: Partial<Game> = {
      ...changes,
      updatedAt: now,
    };

    if (typeof changes.name === 'string') {
      next.name = changes.name.trim();
    }
    if (typeof changes.iconOrCover === 'string') {
      next.iconOrCover = changes.iconOrCover.trim();
    }
    if (typeof changes.timezone === 'string') {
      next.timezone = normalizeTimeZone(changes.timezone);
    }
    if (typeof changes.currentVersion === 'string') {
      next.currentVersion = changes.currentVersion.trim();
    }
    if (changes.versionReleaseDate !== undefined) {
      next.versionReleaseDate = changes.versionReleaseDate
        ? changes.versionReleaseDate.trim()
        : null;
    }

    await db.games.update(id, next);

    const effectiveVersion =
      next.currentVersion !== undefined
        ? next.currentVersion
        : existing.currentVersion;
    const effectiveReleaseDate =
      next.versionReleaseDate !== undefined
        ? next.versionReleaseDate
        : existing.versionReleaseDate;
    const effectiveTimezone =
      next.timezone !== undefined ? next.timezone : existing.timezone;

    if (effectiveVersion.trim()) {
      await syncVersionForGameTx(
        id,
        effectiveVersion,
        effectiveReleaseDate,
        effectiveTimezone,
        now,
        '由遊戲設定自動連動建立'
      );
    }
  });
}

/**
 * 第 3.5 階段新增：一鍵檢查所有既有遊戲，將有填 currentVersion 但 versions 表尚無對應紀錄的項目補建至版本歷史
 */
export async function syncMissingGameVersions(): Promise<number> {
  return db.transaction('rw', db.games, db.versions, async () => {
    const allGames = await db.games.toArray();
    const now = new Date().toISOString();
    let createdCount = 0;

    for (const game of allGames) {
      if (!game.currentVersion.trim()) continue;
      const created = await syncVersionForGameTx(
        game.id,
        game.currentVersion,
        game.versionReleaseDate,
        game.timezone,
        now,
        '由既有遊戲設定一鍵同步補建'
      );
      if (created) {
        createdCount += 1;
      }
    }

    return createdCount;
  });
}

export async function toggleGameActive(
  id: string,
  isActive: boolean
): Promise<void> {
  await db.games.update(id, {
    isActive,
    updatedAt: new Date().toISOString(),
  });
}

/**
 * 查詢指定遊戲底下關聯的活動數量（刪除遊戲前必做檢查）
 */
export async function countEventsByGameId(gameId: string): Promise<number> {
  return db.events.where('gameId').equals(gameId).count();
}

/**
 * 查詢指定遊戲底下關聯的版本數量
 */
export async function countVersionsByGameId(gameId: string): Promise<number> {
  return db.versions.where('gameId').equals(gameId).count();
}

/**
 * 交易式刪除遊戲，並同步刪除其底下所有關聯活動、版本紀錄與匯入紀錄
 */
export async function deleteGameWithEvents(gameId: string): Promise<number> {
  return db.transaction(
    'rw',
    db.games,
    db.events,
    db.versions,
    db.importLogs,
    async () => {
      const deletedEventsCount = await db.events
        .where('gameId')
        .equals(gameId)
        .delete();
      await db.versions.where('gameId').equals(gameId).delete();
      await db.importLogs.where('gameId').equals(gameId).delete();
      await db.games.delete(gameId);
      return deletedEventsCount;
    }
  );
}

// =========================
// 版本歷史（GameVersion）CRUD 操作
// =========================

/**
 * 新增遊戲版本（完整保留舊版本與既有歷史活動）
 */
export async function createVersion(
  input: GameVersionInput
): Promise<GameVersion> {
  const now = new Date().toISOString();
  const version: GameVersion = {
    id: generateId(),
    gameId: input.gameId,
    name: input.name.trim(),
    startDate: input.startDate.trim(),
    endDate: input.endDate ? input.endDate.trim() : null,
    notes: input.notes.trim(),
    createdAt: now,
    updatedAt: now,
  };

  await db.versions.add(version);
  return version;
}

/**
 * 編輯既有遊戲版本
 */
export async function updateVersion(
  id: string,
  changes: Partial<GameVersionInput>
): Promise<void> {
  const existing = await db.versions.get(id);
  if (!existing) {
    throw new Error('找不到指定的版本資料');
  }

  const next: Partial<GameVersion> = {
    ...changes,
    updatedAt: new Date().toISOString(),
  };

  if (typeof changes.name === 'string') {
    next.name = changes.name.trim();
  }
  if (typeof changes.startDate === 'string') {
    next.startDate = changes.startDate.trim();
  }
  if (changes.endDate !== undefined) {
    next.endDate = changes.endDate ? changes.endDate.trim() : null;
  }
  if (typeof changes.notes === 'string') {
    next.notes = changes.notes.trim();
  }

  await db.versions.update(id, next);
}

/**
 * 查詢歸屬於指定版本的活動筆數
 */
export async function countEventsByVersionId(
  versionId: string
): Promise<number> {
  return db.events.where('versionId').equals(versionId).count();
}

/**
 * 刪除指定版本，並將該版本底下活動與匯入紀錄的 versionId 解除關聯（設為 null），完整保留資料本體
 */
export async function deleteVersionAndUnlinkEvents(
  versionId: string
): Promise<number> {
  return db.transaction(
    'rw',
    db.versions,
    db.events,
    db.importLogs,
    async () => {
      const now = new Date().toISOString();
      const unlinkedCount = await db.events
        .where('versionId')
        .equals(versionId)
        .modify({
          versionId: null,
          updatedAt: now,
        });
      await db.importLogs
        .where('versionId')
        .equals(versionId)
        .modify({
          versionId: null,
        });
      await db.versions.delete(versionId);
      return unlinkedCount;
    }
  );
}

// =========================
// 活動（GameEvent）CRUD 操作
// =========================

export async function createEvent(input: GameEventInput): Promise<GameEvent> {
  const now = new Date().toISOString();
  const normalizedStart = normalizeEventDatePoint(input.startAt);
  const normalizedEnd = normalizeEventDatePoint(input.endAt);
  const computedStatus = computeEventStatus(
    normalizedStart,
    normalizedEnd,
    input.status
  );

  const event: GameEvent = {
    ...input,
    id: generateId(),
    versionId: input.versionId || null,
    name: input.name.trim(),
    startAt: normalizedStart,
    endAt: normalizedEnd,
    status: computedStatus,
    officialUrl: input.officialUrl ? input.officialUrl.trim() : null,
    userProgress: input.userProgress ?? 'todo',
    notes: input.notes.trim(),
    createdAt: now,
    updatedAt: now,
  };

  await db.events.add(event);
  return event;
}

export async function updateEvent(
  id: string,
  input: GameEventInput
): Promise<void> {
  const existing = await db.events.get(id);
  if (!existing) {
    throw new Error('找不到指定的活動資料');
  }

  const normalizedStart = normalizeEventDatePoint(input.startAt);
  const normalizedEnd = normalizeEventDatePoint(input.endAt);
  const computedStatus = computeEventStatus(
    normalizedStart,
    normalizedEnd,
    input.status
  );

  await db.events.update(id, {
    gameId: input.gameId,
    versionId: input.versionId || null,
    name: input.name.trim(),
    type: input.type,
    startAt: normalizedStart,
    endAt: normalizedEnd,
    status: computedStatus,
    officialUrl: input.officialUrl ? input.officialUrl.trim() : null,
    sourceType: input.sourceType,
    sourceLogId: input.sourceLogId,
    isManuallyEdited: true,
    userProgress: input.userProgress ?? existing.userProgress ?? 'todo',
    notes: input.notes.trim(),
    updatedAt: new Date().toISOString(),
  });
}

/**
 * 第 3.5 階段新增：一鍵快速切換活動的玩家處理進度（未完成 / 已清完 / 已跳過）
 */
export async function updateEventProgress(
  id: string,
  userProgress: UserEventProgress
): Promise<void> {
  const existing = await db.events.get(id);
  if (!existing) {
    throw new Error('找不到指定的活動資料');
  }

  await db.events.update(id, {
    userProgress,
    updatedAt: new Date().toISOString(),
  });
}

export async function deleteEvent(id: string): Promise<void> {
  await db.events.delete(id);
}

// =========================
// 公告匯入（ImportLog）交易操作
// =========================

/**
 * 單一交易批次寫入匯入活動並建立 ImportLog
 * - 新建活動：標記 sourceType='import'、sourceLogId=logId、isManuallyEdited=false、userProgress='todo'，並存入 createdEventIds
 * - 更新活動：僅允許更新同 gameId 之既有活動，保留玩家既有的 userProgress 勾選紀錄，絕不存入 createdEventIds
 */
export async function executeImportBatch(
  params: ExecuteImportBatchParams
): Promise<ExecuteImportBatchResult> {
  return db.transaction('rw', db.events, db.importLogs, async () => {
    const logId = generateId();
    const now = new Date().toISOString();
    const createdEventIds: string[] = [];
    let createdCount = 0;
    let updatedCount = 0;
    let skippedCount = 0;

    for (const item of params.items) {
      if (item.action === 'skip') {
        skippedCount += 1;
        continue;
      }

      const trimmedName = item.name.trim();
      if (!trimmedName) {
        skippedCount += 1;
        continue;
      }

      const normalizedStart = normalizeEventDatePoint(item.startAt);
      const normalizedEnd = normalizeEventDatePoint(item.endAt);
      const computedStatus = computeEventStatus(
        normalizedStart,
        normalizedEnd,
        item.status
      );

      if (item.action === 'create') {
        const newEventId = generateId();
        const newEvent: GameEvent = {
          id: newEventId,
          gameId: params.gameId,
          versionId: params.versionId || null,
          name: trimmedName,
          type: item.type,
          startAt: normalizedStart,
          endAt: normalizedEnd,
          status: computedStatus,
          officialUrl: null,
          sourceType: 'import',
          sourceLogId: logId,
          isManuallyEdited: false,
          userProgress: 'todo',
          notes: item.notes.trim(),
          createdAt: now,
          updatedAt: now,
        };

        await db.events.add(newEvent);
        createdEventIds.push(newEventId);
        createdCount += 1;
      } else if (item.action === 'update') {
        if (!item.targetEventId) {
          skippedCount += 1;
          continue;
        }

        const existing = await db.events.get(item.targetEventId);
        if (!existing || existing.gameId !== params.gameId) {
          skippedCount += 1;
          continue;
        }

        await db.events.update(existing.id, {
          versionId:
            params.versionId !== null ? params.versionId : existing.versionId,
          name: trimmedName,
          type: item.type,
          startAt: normalizedStart,
          endAt: normalizedEnd,
          status: computedStatus,
          sourceType: 'import',
          sourceLogId: logId,
          isManuallyEdited: false,
          userProgress: existing.userProgress ?? 'todo',
          notes: item.notes.trim(),
          updatedAt: now,
        });
        updatedCount += 1;
      }
    }

    const log: ImportLog = {
      id: logId,
      gameId: params.gameId,
      versionId: params.versionId || null,
      sourceMode: params.sourceMode,
      rawText: params.rawText,
      createdCount,
      updatedCount,
      skippedCount,
      createdEventIds,
      createdAt: now,
    };

    await db.importLogs.add(log);

    return {
      log,
      createdCount,
      updatedCount,
      skippedCount,
    };
  });
}

/**
 * 刪除匯入歷史紀錄，並可選擇是否安全回滾該次新建且未曾手動修改的活動
 * - 原有被更新的活動（不在 createdEventIds 中）絕對不會被刪除
 * - 該次新建但事後已被手動修改（isManuallyEdited === true）的活動會受到保護保留
 */
export async function deleteImportLog(
  logId: string,
  options: { rollbackCreatedEvents: boolean }
): Promise<DeleteImportLogResult> {
  return db.transaction('rw', db.importLogs, db.events, async () => {
    const log = await db.importLogs.get(logId);
    if (!log) {
      return {
        deletedEventsCount: 0,
        protectedEventsCount: 0,
      };
    }

    const now = new Date().toISOString();
    let deletedEventsCount = 0;
    let protectedEventsCount = 0;

    if (options.rollbackCreatedEvents) {
      for (const eventId of log.createdEventIds) {
        const target = await db.events.get(eventId);
        if (!target) continue;

        if (target.isManuallyEdited) {
          protectedEventsCount += 1;
          if (target.sourceLogId === logId) {
            await db.events.update(target.id, {
              sourceLogId: null,
              updatedAt: now,
            });
          }
        } else {
          await db.events.delete(target.id);
          deletedEventsCount += 1;
        }
      }
    }

    // 解除其餘仍引用此 logId 的活動關聯（包含原有被更新的舊活動，或不回滾時的新建活動）
    await db.events
      .where('sourceLogId')
      .equals(logId)
      .modify({
        sourceLogId: null,
        updatedAt: now,
      });

    await db.importLogs.delete(logId);

    return {
      deletedEventsCount,
      protectedEventsCount,
    };
  });
}

// =========================
// 資料庫工具操作（設定頁使用）
// =========================

export async function clearAllData(): Promise<void> {
  await db.transaction(
    'rw',
    db.games,
    db.events,
    db.versions,
    db.importLogs,
    async () => {
      await db.events.clear();
      await db.versions.clear();
      await db.importLogs.clear();
      await db.games.clear();
    }
  );
}