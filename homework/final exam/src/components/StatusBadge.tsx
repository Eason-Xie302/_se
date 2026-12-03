import {
  EVENT_CATEGORY_GROUP_LABELS,
  EVENT_STATUS_LABELS,
  EVENT_TYPE_LABELS,
} from '../core/constants';
import type {
  CountdownUrgency,
  EventCategoryGroup,
  Game,
  GameEventStatus,
  GameEventType,
} from '../core/types';

/**
 * 霧藍銀河狀態色：
 * 進行中 #55BBA7 | 即將開始 #8294F5 | 即將結束 #E47B88 | 待公布 #E4B65F | 已結束 #8492A6
 */
const STATUS_STYLE_MAP: Record<GameEventStatus, string> = {
  tba: 'bg-[#E4B65F]/15 text-[#E4B65F] border-[#E4B65F]/35',
  unconfirmed: 'bg-[#E4B65F]/12 text-[#E4B65F] border-[#E4B65F]/30',
  confirmed: 'bg-[#55B9CC]/15 text-[#55B9CC] border-[#55B9CC]/35',
  upcoming: 'bg-[#8294F5]/15 text-[#8294F5] border-[#8294F5]/40',
  ongoing: 'bg-[#55BBA7]/15 text-[#55BBA7] border-[#55BBA7]/40',
  ended: 'bg-[#8492A6]/10 text-[#8492A6] border-[#2B3D57]',
};

export function StatusBadge({
  status,
  isEndingSoon = false,
}: {
  status: GameEventStatus;
  isEndingSoon?: boolean;
}) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span
        className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium ${STATUS_STYLE_MAP[status]}`}
      >
        {status === 'ongoing' && (
          <span className="h-1.5 w-1.5 rounded-full bg-[#55BBA7]" />
        )}
        {EVENT_STATUS_LABELS[status]}
      </span>
      {isEndingSoon && (
        <span className="inline-flex items-center rounded-full border border-[#E47B88]/45 bg-[#E47B88]/15 px-2 py-0.5 text-xs font-medium text-[#E47B88]">
          即將結束
        </span>
      )}
    </span>
  );
}

/**
 * 活動類型採用低調中性色，降低畫面彩色標籤雜訊
 */
export function EventTypeBadge({ type }: { type: GameEventType }) {
  return (
    <span className="inline-flex items-center rounded-md border border-[#2B3D57] bg-[#131F32] px-2 py-0.5 text-xs font-medium text-[#9AABC2]">
      {EVENT_TYPE_LABELS[type]}
    </span>
  );
}

/**
 * 三大分組微標籤（卡池／活動／高難挑戰）
 */
export function CategoryGroupBadge({ group }: { group: EventCategoryGroup }) {
  const accentDot =
    group === 'banner'
      ? 'bg-[#8294F5]'
      : group === 'challenge'
        ? 'bg-[#E47B88]'
        : 'bg-[#55B9CC]';

  return (
    <span className="inline-flex items-center gap-1.5 rounded-md border border-[#2B3D57] bg-[#0E1625]/80 px-2 py-0.5 text-[11px] font-medium text-[#9AABC2]">
      <span className={`h-1.5 w-1.5 rounded-full ${accentDot}`} />
      {EVENT_CATEGORY_GROUP_LABELS[group]}
    </span>
  );
}

/**
 * 倒數期限文字樣式：
 * - critical（<= 24 小時）：醒目紅 #E47B88
 * - warning（<= 7 天／一週）：橘黃色 #E4B65F
 * - normal（> 7 天）：一般文字色 #EDF3FC
 * - unknown（尚未公布）：待公布色 #E4B65F
 * - ended（已結束）：低調灰 #8492A6
 */
export function getCountdownTextClass(urgency: CountdownUrgency): string {
  switch (urgency) {
    case 'critical':
      return 'text-[#E47B88] font-semibold';
    case 'warning':
      return 'text-[#E4B65F] font-medium';
    case 'unknown':
      return 'text-[#E4B65F]';
    case 'ended':
      return 'text-[#8492A6]';
    case 'normal':
    default:
      return 'text-[#EDF3FC]';
  }
}

export function CountdownBadge({
  text,
  urgency,
}: {
  text: string;
  urgency: CountdownUrgency;
}) {
  const pillStyle: Record<CountdownUrgency, string> = {
    critical:
      'border-[#E47B88]/50 bg-[#E47B88]/15 text-[#E47B88] font-semibold',
    warning:
      'border-[#E4B65F]/45 bg-[#E4B65F]/15 text-[#E4B65F] font-medium',
    normal: 'border-[#2B3D57] bg-[#131F32] text-[#EDF3FC]',
    unknown: 'border-[#E4B65F]/35 bg-[#E4B65F]/10 text-[#E4B65F]',
    ended: 'border-[#2B3D57]/70 bg-[#0E1625] text-[#8492A6]',
  };

  return (
    <span
      className={`inline-flex items-center rounded-lg border px-2.5 py-1 text-xs ${pillStyle[urgency]}`}
    >
      {text}
    </span>
  );
}

function isImageUrl(value: string): boolean {
  return /^https?:\/\//i.test(value) || value.startsWith('data:image/');
}

export function GameAvatar({
  game,
  size = 'md',
}: {
  game?: Pick<Game, 'name' | 'iconOrCover' | 'color'>;
  size?: 'sm' | 'md' | 'lg';
}) {
  const sizeClass =
    size === 'sm'
      ? 'h-6 w-6 text-xs rounded-md'
      : size === 'lg'
        ? 'h-12 w-12 text-xl rounded-xl'
        : 'h-9 w-9 text-base rounded-lg';

  const color = game?.color || '#8294F5';
  const iconValue = game?.iconOrCover?.trim() || '';
  const fallbackChar = (game?.name?.trim() || 'G').slice(0, 1);

  if (iconValue && isImageUrl(iconValue)) {
    return (
      <img
        src={iconValue}
        alt={game?.name || '遊戲圖示'}
        className={`${sizeClass} shrink-0 object-cover border border-[#2B3D57]`}
      />
    );
  }

  return (
    <span
      className={`${sizeClass} inline-flex shrink-0 items-center justify-center font-semibold text-[#EDF3FC] border shadow-sm`}
      style={{
        backgroundColor: `${color}24`,
        borderColor: `${color}66`,
      }}
      aria-hidden="true"
    >
      {iconValue || fallbackChar}
    </span>
  );
}

export function GameBadge({ game }: { game?: Game }) {
  if (!game) {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-md border border-[#2B3D57] bg-[#131F32] px-2 py-0.5 text-xs text-[#9AABC2]">
        未知遊戲
      </span>
    );
  }

  return (
    <span
      className="inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-xs font-medium text-[#EDF3FC]"
      style={{
        backgroundColor: `${game.color}18`,
        borderColor: `${game.color}55`,
      }}
    >
      <span
        className="h-2 w-2 rounded-full shrink-0"
        style={{ backgroundColor: game.color }}
      />
      <span className="truncate max-w-[140px]">{game.name}</span>
      {!game.isActive && (
        <span className="text-[10px] text-[#9AABC2]">(已隱藏)</span>
      )}
    </span>
  );
}