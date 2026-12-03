import { describe, expect, it } from 'vitest';
import {
  computeEventDiffs,
  computeEventNameSimilarity,
  matchDraftsAgainstEvents,
  normalizeEventName,
} from '../../src/core/importMatcher';
import type { GameEvent, ParsedEventDraft } from '../../src/core/types';

function makeEvent(overrides: Partial<GameEvent>): GameEvent {
  return {
    id: 'ev_1',
    gameId: 'game_a',
    versionId: null,
    name: '【角色活動祈願】流光星海',
    type: 'character_banner',
    startAt: {
      date: '2026-12-01',
      time: '12:00',
      timezone: 'Asia/Taipei',
      precision: 'datetime',
    },
    endAt: {
      date: '2026-12-20',
      time: '14:59',
      timezone: 'Asia/Taipei',
      precision: 'datetime',
    },
    status: 'confirmed',
    officialUrl: null,
    sourceType: 'import',
    sourceLogId: 'log_0',
    isManuallyEdited: false,
    notes: '',
    createdAt: '2026-11-20T00:00:00.000Z',
    updatedAt: '2026-11-20T00:00:00.000Z',
    ...overrides,
  };
}

function makeDraft(overrides: Partial<ParsedEventDraft>): ParsedEventDraft {
  return {
    draftId: 'draft_1',
    name: '【角色活動祈願】流光星海',
    type: 'character_banner',
    startAt: {
      date: '2026-12-01',
      time: '12:00',
      timezone: 'Asia/Taipei',
      precision: 'datetime',
    },
    endAt: {
      date: '2026-12-22',
      time: '14:59',
      timezone: 'Asia/Taipei',
      precision: 'datetime',
    },
    status: 'confirmed',
    notes: '更新延長兩天',
    rawSegment: '【角色活動祈願】流光星海',
    confidence: 'high',
    warnings: [],
    ...overrides,
  };
}

describe('importMatcher - 同遊戲重複比對與手動修改保護', () => {
  it('normalizeEventName 能去除全形、括號與標點空白', () => {
    expect(normalizeEventName('【角色活動祈願】流光星海！')).toBe(
      '角色活動祈願流光星海'
    );
    expect(normalizeEventName('角色活動祈願「流光星海」')).toBe(
      '角色活動祈願流光星海'
    );
  });

  it('同遊戲內未手動修改的既有同名活動應預設為「更新既有活動」並列出差異', () => {
    const existing = [makeEvent({ id: 'ev_a1', isManuallyEdited: false })];
    const drafts = [makeDraft({ draftId: 'draft_1' })];

    const results = matchDraftsAgainstEvents(drafts, existing, 'game_a');

    expect(results).toHaveLength(1);
    expect(results[0].matchStatus).toBe('update_available');
    expect(results[0].defaultAction).toBe('update');
    expect(results[0].matchedEvent?.id).toBe('ev_a1');
    expect(results[0].similarity).toBe(1);
    expect(results[0].diffs.map((d) => d.field)).toEqual(['endAt', 'notes']);
  });

  it('同遊戲內已手動修改（isManuallyEdited: true）的活動必須啟用保護並預設為「略過」', () => {
    const existing = [makeEvent({ id: 'ev_manual', isManuallyEdited: true })];
    const drafts = [makeDraft({ draftId: 'draft_1' })];

    const results = matchDraftsAgainstEvents(drafts, existing, 'game_a');

    expect(results).toHaveLength(1);
    expect(results[0].matchStatus).toBe('protected_manual');
    expect(results[0].defaultAction).toBe('skip');
    expect(results[0].matchedEvent?.id).toBe('ev_manual');
    expect(results[0].diffs.length).toBeGreaterThan(0);
  });

  it('跨遊戲嚴格隔離：不同遊戲即使活動完全同名也絕不可誤判重複', () => {
    const existing = [
      makeEvent({
        id: 'ev_other_game',
        gameId: 'game_b',
        name: '【限時活動】週年慶典',
        isManuallyEdited: true,
      }),
    ];
    const drafts = [
      makeDraft({
        draftId: 'draft_1',
        name: '【限時活動】週年慶典',
      }),
    ];

    const results = matchDraftsAgainstEvents(drafts, existing, 'game_a');

    expect(results).toHaveLength(1);
    expect(results[0].matchStatus).toBe('new');
    expect(results[0].defaultAction).toBe('create');
    expect(results[0].matchedEvent).toBeNull();
    expect(results[0].similarity).toBe(0);
  });

  it('能比對僅差異在括號或類型前綴的同款遊戲活動', () => {
    const existing = [
      makeEvent({
        id: 'ev_short',
        name: '流光星海',
        type: 'character_banner',
        isManuallyEdited: false,
      }),
    ];
    const drafts = [
      makeDraft({
        draftId: 'draft_1',
        name: '【角色活動祈願】流光星海',
        type: 'character_banner',
      }),
    ];

    const results = matchDraftsAgainstEvents(drafts, existing, 'game_a');

    expect(results[0].matchStatus).toBe('update_available');
    expect(results[0].matchedEvent?.id).toBe('ev_short');
    expect(results[0].similarity).toBeGreaterThanOrEqual(0.9);
  });

  it('不同類型的角色卡池與武器卡池不會因共有短名稱而誤判重複', () => {
    const score = computeEventNameSimilarity(
      '【武器卡池】星海',
      '【角色卡池】星海',
      false
    );
    expect(score).toBeLessThan(0.72);
  });

  it('完全不同的活動名稱應判定為「新增」', () => {
    const existing = [
      makeEvent({ id: 'ev_1', name: '冬日茶會', type: 'limited_event' }),
    ];
    const drafts = [
      makeDraft({
        draftId: 'draft_1',
        name: '高難挑戰「危局強襲戰」',
        type: 'high_difficulty_challenge',
      }),
    ];

    const results = matchDraftsAgainstEvents(drafts, existing, 'game_a');

    expect(results[0].matchStatus).toBe('new');
    expect(results[0].defaultAction).toBe('create');
    expect(results[0].matchedEvent).toBeNull();
  });

  it('computeEventDiffs 能正確呈現「尚未公布」補齊為明確日期的差異', () => {
    const existing = makeEvent({
      startAt: {
        date: null,
        time: null,
        timezone: 'Asia/Taipei',
        precision: 'unknown',
      },
      endAt: {
        date: null,
        time: null,
        timezone: 'Asia/Taipei',
        precision: 'unknown',
      },
      status: 'tba',
      notes: '',
    });

    const draft = makeDraft({
      startAt: {
        date: '2026-12-01',
        time: '12:00',
        timezone: 'Asia/Taipei',
        precision: 'datetime',
      },
      endAt: {
        date: '2026-12-22',
        time: '14:59',
        timezone: 'Asia/Taipei',
        precision: 'datetime',
      },
      status: 'confirmed',
      notes: '',
    });

    const diffs = computeEventDiffs(existing, draft);
    const startDiff = diffs.find((d) => d.field === 'startAt');
    expect(startDiff).toEqual({
      field: 'startAt',
      label: '開始時間',
      before: '尚未公布',
      after: '2026-12-01 12:00',
    });
  });
});