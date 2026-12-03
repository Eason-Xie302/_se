import { EVENT_STATUS_LABELS, EVENT_TYPE_LABELS } from './constants';
import type {
  EventDatePoint,
  GameEvent,
  ImportAction,
  ImportFieldDiff,
  ImportMatchResult,
  ImportMatchStatus,
  ParsedEventDraft,
} from './types';

export interface MatchOptions {
  /** 認定為重複活動的相似度門檻（預設 0.72） */
  similarityThreshold?: number;
}

const DEFAULT_SIMILARITY_THRESHOLD = 0.72;

/**
 * 公告標題常見的前綴類型標籤（用於同類型或無前綴比對時擷取核心活動名稱）
 */
const EVENT_PREFIX_STRIP_REGEX =
  /^(?:角色活動祈願|角色活动祈愿|角色祈願|角色祈愿|角色躍遷|角色跃迁|角色喚取|角色唤取|角色卡池|武器活動祈願|武器活动祈愿|武器祈願|武器祈愿|武器躍遷|武器跃迁|武器喚取|武器唤取|武器卡池|武器池|光錐躍遷|光锥跃迁|復刻卡池|复刻卡池|復刻祈願|复刻祈愿|限定卡池|限定招募|限定尋訪|限定寻访|高難挑戰|高难挑战|高難度挑戰|高难度挑战|限時活動|限时活动|限時任務|限时任务|主題活動|主题活动|版本更新|停服維護|停服维护)+/i;

/**
 * 將活動名稱正規化（全形轉半形、小寫、去除括號標點與空白），方便進行跨格式比對
 */
export function normalizeEventName(name: string): string {
  return name
    .replace(/[Ａ-Ｚａ-ｚ０-９]/g, (ch) =>
      String.fromCharCode(ch.charCodeAt(0) - 0xfee0)
    )
    .toLowerCase()
    .replace(
      /[\s【】[\]「」『』()（）<>《》〈〉:：\-–—_.,，。、!！?？/\\|·•・'"`~～]+/g,
      ''
    )
    .trim();
}

function stripEventPrefix(normalizedName: string): {
  core: string;
  hadPrefix: boolean;
} {
  const core = normalizedName.replace(EVENT_PREFIX_STRIP_REGEX, '').trim();
  if (core.length >= 2 && core !== normalizedName) {
    return { core, hadPrefix: true };
  }
  return { core: normalizedName, hadPrefix: false };
}

/**
 * 計算兩個正規化字串的 Sørensen–Dice 字元雙連詞（Bigram）相似度（0 ~ 1）
 */
function diceSimilarity(a: string, b: string): number {
  if (!a || !b) return 0;
  if (a === b) return 1;
  if (a.length < 2 || b.length < 2) {
    return a === b ? 1 : 0;
  }

  const bigramsA = new Map<string, number>();
  for (let i = 0; i < a.length - 1; i += 1) {
    const gram = a.slice(i, i + 2);
    bigramsA.set(gram, (bigramsA.get(gram) ?? 0) + 1);
  }

  let intersection = 0;
  for (let i = 0; i < b.length - 1; i += 1) {
    const gram = b.slice(i, i + 2);
    const count = bigramsA.get(gram) ?? 0;
    if (count > 0) {
      intersection += 1;
      bigramsA.set(gram, count - 1);
    }
  }

  return (2 * intersection) / (a.length - 1 + (b.length - 1));
}

/**
 * 計算兩個活動名稱之間的相似度（0 ~ 1）
 * - 同類型或其中一方不含類型前綴時，允許比對去除前綴後的核心名稱
 * - 不同類型且雙方皆帶明確前綴時，嚴格保留完整名稱避免將「角色池」與「武器池」誤判為重複
 */
export function computeEventNameSimilarity(
  draftName: string,
  existingName: string,
  sameEventType: boolean
): number {
  const normA = normalizeEventName(draftName);
  const normB = normalizeEventName(existingName);

  if (!normA || !normB) return 0;
  if (normA === normB) return 1;

  let bestScore = diceSimilarity(normA, normB);

  // 包含關係加權（例如「混沌回憶：星穹試煉」與「混沌回憶星穹試煉上期」）
  const shorterLen = Math.min(normA.length, normB.length);
  const longerLen = Math.max(normA.length, normB.length);
  if (
    shorterLen >= 3 &&
    (normA.includes(normB) || normB.includes(normA)) &&
    shorterLen / longerLen >= 0.55
  ) {
    bestScore = Math.max(bestScore, 0.8 + (shorterLen / longerLen) * 0.15);
  }

  // 僅在同類型或其中一方無前綴時，才比對去前綴核心名稱
  const strippedA = stripEventPrefix(normA);
  const strippedB = stripEventPrefix(normB);
  const canCompareCore =
    sameEventType || !strippedA.hadPrefix || !strippedB.hadPrefix;

  if (canCompareCore && (strippedA.hadPrefix || strippedB.hadPrefix)) {
    if (strippedA.core === strippedB.core && strippedA.core.length >= 2) {
      bestScore = Math.max(bestScore, 0.94);
    } else {
      const coreScore = diceSimilarity(strippedA.core, strippedB.core) * 0.95;
      bestScore = Math.max(bestScore, coreScore);
    }
  }

  return Number(Math.min(1, bestScore).toFixed(4));
}

function formatDatePointSummary(
  point: EventDatePoint,
  includeTimezone: boolean
): string {
  if (point.precision === 'unknown' || !point.date) {
    return '尚未公布';
  }
  const base =
    point.precision === 'datetime' && point.time
      ? `${point.date} ${point.time}`
      : point.date;
  return includeTimezone ? `${base} (${point.timezone})` : base;
}

function areDatePointsEqual(a: EventDatePoint, b: EventDatePoint): boolean {
  const aUnknown = a.precision === 'unknown' || !a.date;
  const bUnknown = b.precision === 'unknown' || !b.date;
  if (aUnknown && bUnknown) return true;
  if (aUnknown !== bUnknown) return false;

  return (
    a.precision === b.precision &&
    a.date === b.date &&
    (a.time ?? null) === (b.time ?? null) &&
    a.timezone === b.timezone
  );
}

/**
 * 計算既有活動與草稿之間的關鍵欄位差異（供預覽畫面高亮顯示）
 */
export function computeEventDiffs(
  existing: GameEvent,
  draft: Pick<
    ParsedEventDraft,
    'name' | 'type' | 'startAt' | 'endAt' | 'status' | 'notes'
  >
): ImportFieldDiff[] {
  const diffs: ImportFieldDiff[] = [];

  if (existing.name.trim() !== draft.name.trim()) {
    diffs.push({
      field: 'name',
      label: '活動名稱',
      before: existing.name,
      after: draft.name.trim(),
    });
  }

  if (existing.type !== draft.type) {
    diffs.push({
      field: 'type',
      label: '活動類型',
      before: EVENT_TYPE_LABELS[existing.type],
      after: EVENT_TYPE_LABELS[draft.type],
    });
  }

  if (!areDatePointsEqual(existing.startAt, draft.startAt)) {
    const showTz = existing.startAt.timezone !== draft.startAt.timezone;
    diffs.push({
      field: 'startAt',
      label: '開始時間',
      before: formatDatePointSummary(existing.startAt, showTz),
      after: formatDatePointSummary(draft.startAt, showTz),
    });
  }

  if (!areDatePointsEqual(existing.endAt, draft.endAt)) {
    const showTz = existing.endAt.timezone !== draft.endAt.timezone;
    diffs.push({
      field: 'endAt',
      label: '結束時間',
      before: formatDatePointSummary(existing.endAt, showTz),
      after: formatDatePointSummary(draft.endAt, showTz),
    });
  }

  if (existing.status !== draft.status) {
    diffs.push({
      field: 'status',
      label: '活動狀態',
      before: EVENT_STATUS_LABELS[existing.status],
      after: EVENT_STATUS_LABELS[draft.status],
    });
  }

  if (existing.notes.trim() !== draft.notes.trim()) {
    diffs.push({
      field: 'notes',
      label: '備註說明',
      before: existing.notes.trim() || '（無）',
      after: draft.notes.trim() || '（無）',
    });
  }

  return diffs;
}

/**
 * 將單筆草稿與「同一 gameId 底下」的既有活動清單進行比對
 */
export function matchSingleDraft(
  draft: ParsedEventDraft,
  existingEvents: readonly GameEvent[],
  targetGameId: string,
  options: MatchOptions = {}
): ImportMatchResult {
  const threshold = options.similarityThreshold ?? DEFAULT_SIMILARITY_THRESHOLD;

  // 嚴格隔離：僅比對同一款遊戲底下的既有活動，不同遊戲即使同名絕不誤判重複
  const sameGameEvents = existingEvents.filter(
    (ev) => ev.gameId === targetGameId
  );

  let bestEvent: GameEvent | null = null;
  let bestScore = 0;

  for (const candidate of sameGameEvents) {
    const score = computeEventNameSimilarity(
      draft.name,
      candidate.name,
      draft.type === candidate.type
    );

    if (score > bestScore) {
      bestScore = score;
      bestEvent = candidate;
    } else if (
      score === bestScore &&
      bestEvent !== null &&
      candidate.updatedAt > bestEvent.updatedAt
    ) {
      bestEvent = candidate;
    }
  }

  if (!bestEvent || bestScore < threshold) {
    return {
      draftId: draft.draftId,
      matchStatus: 'new',
      similarity: bestEvent ? bestScore : 0,
      matchedEvent: null,
      defaultAction: 'create',
      diffs: [],
    };
  }

  const diffs = computeEventDiffs(bestEvent, draft);

  if (bestEvent.isManuallyEdited) {
    const matchStatus: ImportMatchStatus = 'protected_manual';
    const defaultAction: ImportAction = 'skip';
    return {
      draftId: draft.draftId,
      matchStatus,
      similarity: bestScore,
      matchedEvent: bestEvent,
      defaultAction,
      diffs,
    };
  }

  return {
    draftId: draft.draftId,
    matchStatus: 'update_available',
    similarity: bestScore,
    matchedEvent: bestEvent,
    defaultAction: 'update',
    diffs,
  };
}

/**
 * 批次比對整份公告草稿陣列與同遊戲既有活動
 */
export function matchDraftsAgainstEvents(
  drafts: readonly ParsedEventDraft[],
  existingEvents: readonly GameEvent[],
  targetGameId: string,
  options: MatchOptions = {}
): ImportMatchResult[] {
  return drafts.map((draft) =>
    matchSingleDraft(draft, existingEvents, targetGameId, options)
  );
}