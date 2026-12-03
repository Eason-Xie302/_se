import type {
  EventCategoryGroup,
  EventDatePrecision,
  GameEventStatus,
  GameEventType,
  GameRegion,
  UserEventProgress,
} from './types';

export const DEFAULT_TIMEZONE = 'Asia/Taipei';

/** 即將結束標籤門檻：72 小時 */
export const ENDING_SOON_HOURS = 72;

/** 倒數緊急紅色門檻：24 小時內 */
export const CRITICAL_COUNTDOWN_HOURS = 24;

/** 倒數橘黃色門檻：7 天（168 小時）內 */
export const WARNING_COUNTDOWN_HOURS = 24 * 7;

export const GAME_REGIONS: readonly GameRegion[] = [
  '亞服',
  '台服',
  '日服',
  '全球服',
  '歐美服',
  '陸服',
  '其他',
] as const;

export interface TimezoneOption {
  value: string;
  label: string;
}

export const COMMON_TIMEZONES: readonly TimezoneOption[] = [
  { value: 'Asia/Taipei', label: '台北／香港／新加坡 (UTC+8)' },
  { value: 'Asia/Tokyo', label: '東京／首爾 (UTC+9)' },
  { value: 'UTC', label: '世界協調時間 (UTC+0)' },
  { value: 'America/New_York', label: '美東時間 (UTC-5 / -4)' },
  { value: 'America/Los_Angeles', label: '美西時間 (UTC-8 / -7)' },
  { value: 'Europe/Berlin', label: '中歐時間 (UTC+1 / +2)' },
] as const;

/**
 * 第 3.5 階段擴充：涵蓋冷色系與高對比暖色系，避免多款遊戲全部擠在冷藍綠
 */
export const GAME_COLOR_PRESETS: readonly string[] = [
  '#8294F5', // 霧藍紫
  '#55B9CC', // 霧青藍
  '#55BBA7', // 湖水綠
  '#84CC16', // 萊姆綠
  '#E4B65F', // 琥珀金
  '#F59E0B', // 琥珀橘
  '#FB923C', // 亮橘橙
  '#FB7185', // 暖紅
  '#E47B88', // 珊瑚紅
  '#F472B6', // 珊瑚粉
  '#A78BFA', // 薰衣草
  '#38BDF8', // 亮天藍
] as const;

export const EVENT_TYPE_LABELS: Record<GameEventType, string> = {
  character_banner: '角色卡池',
  weapon_banner: '武器卡池',
  rerun_banner: '復刻卡池',
  limited_event: '限時活動',
  limited_quest: '限時任務',
  high_difficulty_challenge: '高難挑戰',
  version_update: '版本更新',
  other: '其他',
};

export const EVENT_TYPE_OPTIONS: readonly {
  value: GameEventType;
  label: string;
  group: EventCategoryGroup;
}[] = [
  { value: 'character_banner', label: '角色卡池', group: 'banner' },
  { value: 'weapon_banner', label: '武器卡池', group: 'banner' },
  { value: 'rerun_banner', label: '復刻卡池', group: 'banner' },
  { value: 'limited_event', label: '限時活動', group: 'event' },
  { value: 'limited_quest', label: '限時任務', group: 'event' },
  {
    value: 'high_difficulty_challenge',
    label: '高難挑戰',
    group: 'challenge',
  },
  { value: 'version_update', label: '版本更新', group: 'event' },
  { value: 'other', label: '其他', group: 'event' },
];

export const EVENT_CATEGORY_GROUP_LABELS: Record<EventCategoryGroup, string> = {
  banner: '卡池',
  event: '活動',
  challenge: '高難挑戰',
};

export const EVENT_CATEGORY_GROUP_OPTIONS: readonly {
  value: EventCategoryGroup;
  label: string;
  description: string;
}[] = [
  {
    value: 'banner',
    label: '卡池',
    description: '角色卡池、武器卡池與復刻卡池',
  },
  {
    value: 'event',
    label: '活動',
    description: '限時活動、限時任務、版本更新與其他',
  },
  {
    value: 'challenge',
    label: '高難挑戰',
    description: '深淵、混沌回憶、逆境深塔、危機合約等高難度常駐輪替或限時挑戰',
  },
];

export function getEventCategoryGroup(type: GameEventType): EventCategoryGroup {
  if (
    type === 'character_banner' ||
    type === 'weapon_banner' ||
    type === 'rerun_banner'
  ) {
    return 'banner';
  }
  if (type === 'high_difficulty_challenge') {
    return 'challenge';
  }
  return 'event';
}

export const EVENT_STATUS_LABELS: Record<GameEventStatus, string> = {
  tba: '待公布',
  unconfirmed: '待確認',
  confirmed: '已確認',
  upcoming: '即將開始',
  ongoing: '進行中',
  ended: '已結束',
};

export const EVENT_STATUS_OPTIONS: readonly {
  value: GameEventStatus;
  label: string;
}[] = [
  { value: 'tba', label: '待公布' },
  { value: 'unconfirmed', label: '待確認' },
  { value: 'confirmed', label: '已確認' },
  { value: 'upcoming', label: '即將開始' },
  { value: 'ongoing', label: '進行中' },
  { value: 'ended', label: '已結束' },
];

export const DATE_PRECISION_LABELS: Record<EventDatePrecision, string> = {
  unknown: '尚未公布',
  date: '僅有日期',
  datetime: '日期與時分',
};

/**
 * 玩家個人活動處理進度標籤
 */
export const USER_PROGRESS_LABELS: Record<UserEventProgress, string> = {
  todo: '未完成',
  done: '已清完',
  skipped: '已跳過',
};

export const USER_PROGRESS_OPTIONS: readonly {
  value: UserEventProgress;
  label: string;
}[] = [
  { value: 'todo', label: '未完成' },
  { value: 'done', label: '已清完' },
  { value: 'skipped', label: '已跳過' },
];

/**
 * 週期性活動「複製至下期」常用天數預設
 */
export const CYCLE_OFFSET_PRESETS: readonly {
  days: number;
  label: string;
  hint: string;
}[] = [
  { days: 14, label: '+14 天', hint: '雙週輪替（深淵／虛構／末日）' },
  { days: 28, label: '+28 天', hint: '四週輪替（逆境深塔／月期）' },
  { days: 30, label: '+30 天', hint: '約 1 個月週期' },
  { days: 42, label: '+42 天', hint: '標準 6 週大版本週期' },
];

/**
 * 常見遊戲簡稱對照表（用於雙週時間軸與月曆長條左側辨識標籤）
 */
const KNOWN_GAME_ABBREVIATIONS: readonly { pattern: RegExp; short: string }[] =
  [
    { pattern: /星穹鐵道|星铁|honkai.*star\s*rail/i, short: '星鐵' },
    { pattern: /終末地|终末地|endfield/i, short: '終末地' },
    { pattern: /明日方舟|arknights/i, short: '方舟' },
    { pattern: /鳴潮|鸣潮|wuthering/i, short: '鳴潮' },
    { pattern: /原神|genshin/i, short: '原神' },
    { pattern: /絕區零|绝区零|zenless/i, short: '絕區零' },
    { pattern: /崩壞3|崩坏3/i, short: '崩3' },
    { pattern: /塵白禁域|尘白禁区|snowbreak/i, short: '塵白' },
    { pattern: /棕色塵埃\s*2|棕色尘埃\s*2|browndust\s*2/i, short: '棕塵2' },
    { pattern: /少女前線\s*2|少女前线\s*2|girls.*frontline\s*2/i, short: '少前2' },
    { pattern: /蔚藍檔案|碧蓝档案|blue\s*archive/i, short: '檔案' },
    { pattern: /碧藍航線|碧蓝航线|azur\s*lane/i, short: '碧藍' },
    { pattern: /妮姬|nikke/i, short: '妮姬' },
    { pattern: /monster\s*hunter\s*now|\bmhn\b/i, short: 'MHN' },
    { pattern: /魔物獵人|怪物猎人|monster\s*hunter/i, short: 'MH' },
  ];

/**
 * 產生簡短醒目的遊戲標籤文字（例如「鳴潮」、「星鐵」、「方舟」）
 */
export function getGameShortLabel(gameName?: string | null): string {
  const trimmed = (gameName ?? '').trim();
  if (!trimmed) return '遊戲';

  for (const entry of KNOWN_GAME_ABBREVIATIONS) {
    if (entry.pattern.test(trimmed)) {
      return entry.short;
    }
  }

  // 若名稱本身已經很短（<= 4 字元）直接原樣顯示
  if (trimmed.length <= 4) {
    return trimmed;
  }

  // 若含冒號（例如「XX：YY」），優先取較簡短的前半段
  const colonParts = trimmed
    .split(/[：:]/)
    .map((p) => p.trim())
    .filter(Boolean);
  if (colonParts.length >= 2 && colonParts[0].length <= 4) {
    return colonParts[0];
  }

  // 純英文／數字名稱取縮寫或前 5 碼；中文名稱取前 3 字
  if (/^[A-Za-z0-9\s\-_]+$/.test(trimmed)) {
    const words = trimmed.split(/\s+/).filter(Boolean);
    if (words.length >= 2) {
      return words
        .map((w) => w[0]?.toUpperCase() ?? '')
        .join('')
        .slice(0, 4);
    }
    return trimmed.slice(0, 5);
  }

  return trimmed.slice(0, 3);
}