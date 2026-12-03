/**
 * 導覽頁面識別碼（第 3.5 階段：合併首頁懶人包與數據總覽為單一「首頁總覽」，精簡為 8 項）
 */
export type NavPageId =
  | 'home'
  | 'calendar'
  | 'events'
  | 'analytics'
  | 'import'
  | 'games'
  | 'versions'
  | 'settings';

/**
 * 活動時間精度
 * - unknown: 日期尚未公布（嚴禁填入假日期）
 * - date: 僅有日期（YYYY-MM-DD）
 * - datetime: 精確到日期與時分（YYYY-MM-DD + HH:mm）
 */
export type EventDatePrecision = 'unknown' | 'date' | 'datetime';

/**
 * 活動時間節點（嚴格保留時區與精度，避免時區偏移與假日期）
 */
export interface EventDatePoint {
  /** 格式 YYYY-MM-DD；未知時必須為 null */
  date: string | null;
  /** 格式 HH:mm（例如 11:59、03:59）；僅有日期或未知時為 null */
  time: string | null;
  /** IANA 時區字串（例如 Asia/Taipei、Asia/Tokyo），預設承襲所屬遊戲 */
  timezone: string;
  /** 時間精度 */
  precision: EventDatePrecision;
}

/**
 * 跨時區自動換算本地時間顯示結果
 */
export interface LocalizedDatePointDisplay {
  /** 主要顯示文字（跨時區時為換算後的本地時間，否則為原始時間） */
  primaryText: string;
  /** 跨時區換算後的精簡本地時間標籤（例如「台灣時間 02:59」）；未跨時區時為 null */
  localLabel: string | null;
  /** 原始伺服器時間（例如「2026/12/01 03:59 (UTC+9)」）；未跨時區時為 null */
  originalText: string | null;
  /** 是否確實發生跨時區時間換算 */
  isConverted: boolean;
  sourceTimezone: string;
  localTimezone: string;
}

/**
 * 跨時區自動換算活動起訖區間顯示結果
 */
export interface LocalizedDateRangeDisplay {
  primaryText: string;
  originalText: string | null;
  isConverted: boolean;
  localTimezoneLabel: string;
}

/**
 * 遊戲伺服器地區
 */
export type GameRegion =
  | '亞服'
  | '台服'
  | '日服'
  | '全球服'
  | '歐美服'
  | '陸服'
  | '其他';

/**
 * 遊戲主檔資料模型
 */
export interface Game {
  id: string;
  name: string;
  /** 圖片網址或 Emoji，可為空字串 */
  iconOrCover: string;
  /** 十六進位識別色，例如 #8294F5 */
  color: string;
  region: GameRegion;
  /** IANA 時區，預設 Asia/Taipei */
  timezone: string;
  currentVersion: string;
  /** 當前版本上線日（YYYY-MM-DD），未知時為 null */
  versionReleaseDate: string | null;
  /** 是否啟用（false 表示隱藏／暫時封存） */
  isActive: boolean;
  /** ISO 8601 UTC 建立時間 */
  createdAt: string;
  /** ISO 8601 UTC 最後更新時間 */
  updatedAt: string;
}

/**
 * 新增／編輯遊戲表單輸入型別
 */
export type GameInput = Omit<Game, 'id' | 'createdAt' | 'updatedAt'>;

/**
 * 第二階段新增：遊戲版本歷史資料模型（Dexie version(2) versions 資料表）
 */
export interface GameVersion {
  id: string;
  gameId: string;
  /** 版本名稱或代號，例如 3.2「走過安眠地的花叢」 */
  name: string;
  /** 版本開始日（YYYY-MM-DD） */
  startDate: string;
  /** 版本結束日（YYYY-MM-DD），尚未確定或進行中時為 null */
  endDate: string | null;
  /** 版本備註／重點紀錄 */
  notes: string;
  createdAt: string;
  updatedAt: string;
}

/**
 * 新增／編輯版本表單輸入型別
 */
export type GameVersionInput = Omit<
  GameVersion,
  'id' | 'createdAt' | 'updatedAt'
>;

/**
 * 活動細分類型
 */
export type GameEventType =
  | 'character_banner'
  | 'weapon_banner'
  | 'rerun_banner'
  | 'limited_event'
  | 'limited_quest'
  | 'high_difficulty_challenge'
  | 'version_update'
  | 'other';

/**
 * 三大直覺分組：卡池 / 活動 / 高難挑戰
 */
export type EventCategoryGroup = 'banner' | 'event' | 'challenge';

/**
 * 活動倒數視覺緊急度
 * - critical: 24 小時內結束（醒目紅 #E47B88）
 * - warning: 7 天內結束（橘黃色 #E4B65F）
 * - normal: 超過 7 天或尚未開始（一般文字色 #EDF3FC）
 * - unknown: 日期尚未公布／待確認（待公布色 #E4B65F）
 * - ended: 已結束或玩家已標記清完／跳過（低調灰 #8492A6）
 */
export type CountdownUrgency =
  | 'critical'
  | 'warning'
  | 'normal'
  | 'unknown'
  | 'ended';

/**
 * 活動狀態
 */
export type GameEventStatus =
  | 'tba'
  | 'unconfirmed'
  | 'confirmed'
  | 'upcoming'
  | 'ongoing'
  | 'ended';

/**
 * 活動來源類型
 */
export type EventSourceType = 'manual' | 'import';

/**
 * 第 3.5 階段新增：玩家個人活動處理進度
 * - todo: 未完成（預設）
 * - done: 已清完
 * - skipped: 已跳過／略過不抽
 */
export type UserEventProgress = 'todo' | 'done' | 'skipped';

/**
 * 遊戲活動資料模型
 * 注意：不同遊戲即使活動名稱相同，也透過各自獨立的 id 與 gameId 分開儲存，絕不合併。
 */
export interface GameEvent {
  id: string;
  gameId: string;
  /** 第二階段正式啟用：關聯版本歷史 ID（可為 null） */
  versionId: string | null;
  name: string;
  type: GameEventType;
  startAt: EventDatePoint;
  endAt: EventDatePoint;
  status: GameEventStatus;
  officialUrl: string | null;
  sourceType: EventSourceType;
  /** 第三階段正式啟用：關聯匯入紀錄 ID */
  sourceLogId: string | null;
  /** 第三階段正式啟用：標記是否曾由使用者手動修改 */
  isManuallyEdited: boolean;
  /** 第 3.5 階段新增：玩家個人進度（選填，向下相容舊資料，缺省時視為 'todo'） */
  userProgress?: UserEventProgress;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

/**
 * 新增／編輯活動表單輸入型別
 */
export type GameEventInput = Omit<
  GameEvent,
  'id' | 'createdAt' | 'updatedAt'
>;

/**
 * 日期區間驗證結果
 */
export interface DateRangeValidationResult {
  valid: boolean;
  error: string | null;
}

/**
 * 第二階段擴充：精準活動倒數指標（由 src/core/dateUtils.ts 計算）
 */
export interface EventCountdownMetrics {
  status: GameEventStatus;
  urgency: CountdownUrgency;
  /** 主要顯示的倒數文字（未知時為「尚未公布」相關文字，絕不出現 NaN） */
  primaryText: string;
  /** 距離開始剩餘時間文字（尚未開始且開始日已知時提供，否則為 null） */
  timeUntilStartText: string | null;
  /** 距離結束剩餘時間文字（尚未結束且結束日已知時提供，否則為 null） */
  timeUntilEndText: string | null;
  /** 進行中活動已進行天數（進行中且開始日已知時為 >= 0 整數，否則為 null） */
  elapsedDays: number | null;
  /** 是否即將開始（7 天內開始） */
  isStartingSoon: boolean;
  /** 是否即將結束（72 小時內結束） */
  isEndingSoon: boolean;
  /** 距離開始剩餘毫秒數（未知時為 null） */
  remainingStartMs: number | null;
  /** 距離結束剩餘毫秒數（未知時為 null） */
  remainingEndMs: number | null;
}

/**
 * 帶有即時計算狀態、版本關聯、三大分組、玩家進度與精準倒數的檢視用活動物件
 */
export interface EnrichedGameEvent {
  event: GameEvent;
  game: Game | undefined;
  version: GameVersion | undefined;
  categoryGroup: EventCategoryGroup;
  effectiveStatus: GameEventStatus;
  countdownUrgency: CountdownUrgency;
  countdown: EventCountdownMetrics;
  /** 玩家個人進度（永遠正規化為 'todo' | 'done' | 'skipped'） */
  userProgress: UserEventProgress;
  /** 是否已標記「已清完」或「已跳過」 */
  isCompletedOrSkipped: boolean;
  startTimestamp: number | null;
  endTimestamp: number | null;
  hasUnknownDate: boolean;
  isEndingSoon: boolean;
  isStartingSoon: boolean;
}

/**
 * 活動列表排序選項
 */
export type EventSortOption =
  | 'end_asc'
  | 'start_asc'
  | 'start_desc'
  | 'updated_desc'
  | 'name_asc';

/**
 * 左側篩選欄日期預設選項
 */
export type DateRangePreset =
  | 'all'
  | 'today'
  | 'next_7_days'
  | 'next_30_days'
  | 'custom'
  | 'unknown';

/**
 * 共用複合篩選狀態（透過 FilterContext 在「活動日曆」與「活動列表」切換時保留）
 */
export interface SharedFilterState {
  searchQuery: string;
  /** null 表示預設全選「所有啟用中遊戲」；陣列表示使用者手動勾選的遊戲 ID 清單 */
  selectedGameIds: string[] | null;
  /** 三大分組快捷切換（卡池 / 活動 / 高難挑戰 / 全部） */
  categoryGroup: EventCategoryGroup | 'all';
  /** 活動類型多選（空陣列表示不限） */
  selectedTypes: GameEventType[];
  /** 活動狀態多選（空陣列表示不限） */
  selectedStatuses: GameEventStatus[];
  /** 日期範圍篩選預設 */
  datePreset: DateRangePreset;
  /** 自訂區間開始日（YYYY-MM-DD） */
  customStartDate: string | null;
  /** 自訂區間結束日（YYYY-MM-DD） */
  customEndDate: string | null;
  /** 第 3.5 階段新增：是否隱藏「已清完／已跳過」的活動 */
  hideCompletedOrSkipped: boolean;
  sortBy: EventSortOption;
}

/**
 * 首頁總覽統計數據
 */
export interface DashboardStats {
  totalGames: number;
  activeGames: number;
  totalEvents: number;
  ongoingCount: number;
  upcomingCount: number;
  endingSoonCount: number;
  unknownDateCount: number;
  endedCount: number;
  /** 第 3.5 階段新增：已清完或已跳過的活動總數 */
  completedOrSkippedCount: number;
}

/**
 * 未來 30 天單日活動重疊統計
 */
export interface DailyOverlapPoint {
  /** YYYY-MM-DD */
  dateStr: string;
  /** 短標籤，例如 11/21 */
  shortLabel: string;
  /** 當日同時進行中的活動數 */
  activeCount: number;
  /** 當日截止的活動數 */
  endingCount: number;
  /** 當日開始的活動數 */
  startingCount: number;
  /** 當日截止的活動明細（用於 Tooltip 與高峰截止日卡片） */
  endingEvents: EnrichedGameEvent[];
  /** 當日活躍的活動明細 */
  activeEvents: EnrichedGameEvent[];
}

/**
 * 各遊戲活動數量統計（供 Recharts 比較圖使用）
 */
export interface GameActivityComparison {
  gameId: string;
  gameName: string;
  color: string;
  totalCount: number;
  ongoingCount: number;
  upcomingCount: number;
  unknownCount: number;
  endedCount: number;
}

/**
 * 依遊戲分組的活動倒數摘要
 */
export interface GameCountdownGroup {
  game: Game;
  items: EnrichedGameEvent[];
  ongoingCount: number;
  endingSoonCount: number;
}

/**
 * 第 3.5 階段新增：肝度分析過濾選項
 */
export interface AnalyticsFilterOptions {
  /** 排除卡池（僅統計需花時間遊玩的活動與高難挑戰） */
  excludeBanners?: boolean;
  /** 排除已清完或已跳過的活動 */
  excludeCompletedOrSkipped?: boolean;
}

/**
 * 倒數與重疊分析總覽結果（由 src/core/analytics.ts 純函式計算）
 */
export interface AnalyticsOverview {
  /** 目前同時進行中的活動總數 */
  currentConcurrentOngoing: number;
  /** 未來 30 天（含今日）每日分布資料 */
  daily30Days: DailyOverlapPoint[];
  /** 未來 30 天內「同時進行活動最多」的日期（可能有多天並列，若全為 0 則空陣列） */
  peakOverlapDays: DailyOverlapPoint[];
  peakOverlapMaxCount: number;
  /** 未來 30 天內「多個活動同一天結束（>= 2 筆）」的高峰截止日 */
  multiDeadlineDays: DailyOverlapPoint[];
  /** 各遊戲活動數比較 */
  gameComparisons: GameActivityComparison[];
  /** 未來 30 天內有交集的活動（供時間軸檢視使用） */
  timeline30DaysEvents: EnrichedGameEvent[];
  /** 依遊戲分組的倒數清單 */
  countdownByGame: GameCountdownGroup[];
  /** 未來 7 天即將開始的活動 */
  upcoming7Days: EnrichedGameEvent[];
  /** 未來 7 天即將結束的進行中活動 */
  ending7Days: EnrichedGameEvent[];
  /** 未來 30 天內將會開始或進行中的活動總數 */
  activeOrStartingIn30DaysCount: number;
  /** 因「排除卡池」而被濾掉的活動數 */
  excludedBannerCount: number;
  /** 因「排除已清完／跳過」而被濾掉的活動數 */
  excludedCompletedCount: number;
}

// ==================================================
// 第三階段新增：公告匯入中心型別（Dexie version(3)）
// ==================================================

/**
 * 公告匯入來源方式
 * - text: 純文字貼上解析
 * - ocr: 瀏覽器本機 Tesseract.js 截圖辨識
 */
export type ImportSourceMode = 'text' | 'ocr';

/**
 * 匯入歷史紀錄資料模型（Dexie version(3) importLogs 資料表）
 */
export interface ImportLog {
  id: string;
  gameId: string;
  versionId: string | null;
  sourceMode: ImportSourceMode;
  rawText: string;
  createdCount: number;
  updatedCount: number;
  skippedCount: number;
  /** 僅記錄該次「新建」的活動 ID，供日後安全回滾使用（絕不包含原有被更新的活動 ID） */
  createdEventIds: string[];
  /** ISO 8601 UTC 建立時間 */
  createdAt: string;
}

/**
 * 解析信心度
 */
export type ImportConfidence = 'high' | 'medium' | 'low';

/**
 * 純文字公告解析引擎產出的活動草稿
 */
export interface ParsedEventDraft {
  /** 前端暫時草稿識別碼 */
  draftId: string;
  name: string;
  type: GameEventType;
  startAt: EventDatePoint;
  endAt: EventDatePoint;
  status: GameEventStatus;
  notes: string;
  /** 該筆草稿對應的原始公告段落 */
  rawSegment: string;
  confidence: ImportConfidence;
  /** 解析過程中的提示訊息（例如無年份推算、僅單邊日期、尚未公布日期等） */
  warnings: string[];
}

/**
 * 匯入預覽列可執行的動作
 */
export type ImportAction = 'create' | 'update' | 'skip';

/**
 * 同遊戲既有活動比對狀態
 * - new: 無重複，可直接新增
 * - update_available: 找到既有活動且未被手動修改，預設更新
 * - protected_manual: 找到既有活動但已被手動修改，預設略過保護
 */
export type ImportMatchStatus =
  | 'new'
  | 'update_available'
  | 'protected_manual';

/**
 * 更新前後關鍵欄位差異
 */
export interface ImportFieldDiff {
  field: 'name' | 'type' | 'startAt' | 'endAt' | 'status' | 'notes';
  label: string;
  before: string;
  after: string;
}

/**
 * 單筆草稿與同遊戲既有活動的比對結果
 */
export interface ImportMatchResult {
  draftId: string;
  matchStatus: ImportMatchStatus;
  /** 名稱相似度（0 ~ 1） */
  similarity: number;
  matchedEvent: GameEvent | null;
  defaultAction: ImportAction;
  diffs: ImportFieldDiff[];
}

/**
 * 匯入預覽清單中的完整互動項目（草稿 + 比對結果 + 使用者選擇）
 */
export interface ImportPreviewItem {
  draft: ParsedEventDraft;
  match: ImportMatchResult;
  selected: boolean;
  action: ImportAction;
}

/**
 * 單筆確認匯入寫入項目
 */
export interface ImportBatchItemInput {
  action: ImportAction;
  /** 當 action 為 'update' 時指定的目標既有活動 ID */
  targetEventId: string | null;
  name: string;
  type: GameEventType;
  startAt: EventDatePoint;
  endAt: EventDatePoint;
  status: GameEventStatus;
  notes: string;
}

/**
 * 執行批次匯入交易參數
 */
export interface ExecuteImportBatchParams {
  gameId: string;
  versionId: string | null;
  sourceMode: ImportSourceMode;
  rawText: string;
  items: ImportBatchItemInput[];
}

/**
 * 批次匯入交易結果
 */
export interface ExecuteImportBatchResult {
  log: ImportLog;
  createdCount: number;
  updatedCount: number;
  skippedCount: number;
}

/**
 * 刪除匯入紀錄（含可選回滾）結果
 */
export interface DeleteImportLogResult {
  deletedEventsCount: number;
  protectedEventsCount: number;
}