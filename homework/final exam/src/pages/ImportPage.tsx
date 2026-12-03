import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type DragEvent,
} from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ClipboardPaste,
  Copy,
  FileText,
  Gamepad2,
  History,
  Image as ImageIcon,
  Info,
  Loader2,
  Sparkles,
  Upload,
  Wand2,
  X,
} from 'lucide-react';
import { ImportHistoryTab } from '../components/ImportHistoryTab';
import { ImportPreviewList } from '../components/ImportPreviewList';
import {
  matchDraftsAgainstEvents,
  matchSingleDraft,
} from '../core/importMatcher';
import { parseAnnouncementText } from '../core/importParser';
import type {
  ExecuteImportBatchParams,
  Game,
  GameEvent,
  GameVersion,
  ImportAction,
  ImportBatchItemInput,
  ImportLog,
  ImportPreviewItem,
  ImportSourceMode,
  ParsedEventDraft,
} from '../core/types';
import {
  DEFAULT_OCR_LANGUAGES,
  isOcrCancelledError,
  recognizeImageText,
  validateOcrImageFile,
  type OcrLanguageSelection,
  type OcrProgressInfo,
} from '../utils/ocr';

interface ImportPageProps {
  games: Game[];
  versions: GameVersion[];
  events: GameEvent[];
  importLogs: ImportLog[];
  onExecuteImport: (params: ExecuteImportBatchParams) => Promise<void>;
  onDeleteImportLog: (
    logId: string,
    rollbackCreatedEvents: boolean
  ) => Promise<void>;
  onOpenNewGame: () => void;
  onNavigateToEvents: () => void;
}

type ImportPageTab = 'import' | 'history';

const SAMPLE_ANNOUNCEMENT_TEXT = `1. 【角色活動祈願】流光星海
活動時間：2026/12/01 12:00 ~ 2026/12/22 14:59
說明：限定五星角色出現機率大幅提升

2. 【武器卡池】星辰光錐
開放時間：2026/12/01 12:00 ~ 2026/12/22 14:59

3. 高難挑戰「危局強襲戰」
挑戰時間：12/15 04:00 - 01/05 03:59

4. 【限時活動】冬日星際嘉年華（日期尚未公布，敬請期待）`;

/**
 * 專為 GameTime 純文字規則解析器設計的零成本 AI 轉檔提示詞
 * 確保免費版 ChatGPT / Gemini 辨識花俏版本日曆圖後，輸出的文字能 100% 精準解析入庫
 */
const AI_CONVERSION_PROMPT = `請幫我讀取這張遊戲官方版本日曆／活動一覽圖片，把圖中所有卡池、限時活動、高難挑戰與版本維護整理成純文字清單，讓我貼進 GameTime 工具直接解析匯入。

請嚴格遵守以下輸出格式（不要加上開場白、結語或 Markdown 程式碼框）：
1. 每一項活動獨立一段，用編號開頭，標題前務必加上以下七種標籤之一：
   【角色卡池】【武器卡池】【復刻卡池】【限時活動】【限時任務】【高難挑戰】【版本更新】
2. 日期時間請統一轉成半形格式：
   活動時間：YYYY/MM/DD HH:mm ~ YYYY/MM/DD HH:mm
   - 若圖中沒有明確時分，請只寫日期：活動時間：YYYY/MM/DD ~ YYYY/MM/DD
   - 若圖中沒寫年份，請依圖片上下文補上西元年；若只有開始日請寫「YYYY/MM/DD HH:mm 起」，若只有結束日請寫「版本更新後 ~ YYYY/MM/DD HH:mm」
   - 若圖片標示時間未定、敬請期待或尚未公布，請直接寫在標題後「（日期尚未公布）」，絕對不要猜測或捏造日期
3. 如有重點獎勵或備註，可在下一行加「說明：...」（沒有則省略）。

輸出範例：
1. 【角色卡池】流光星海
活動時間：2026/12/01 12:00 ~ 2026/12/22 14:59
說明：五星限定角色機率提升

2. 【高難挑戰】逆境深塔
活動時間：2026/12/08 04:00 ~ 2026/12/22 03:59

3. 【限時活動】冬日星際嘉年華（日期尚未公布）`;

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

async function copyTextToClipboard(text: string): Promise<boolean> {
  if (
    typeof navigator !== 'undefined' &&
    navigator.clipboard &&
    typeof navigator.clipboard.writeText === 'function'
  ) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // 瀏覽器權限受限時退回 textarea 複製法
    }
  }

  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.focus();
    textarea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

export function ImportPage({
  games,
  versions,
  events,
  importLogs,
  onExecuteImport,
  onDeleteImportLog,
  onOpenNewGame,
  onNavigateToEvents,
}: ImportPageProps) {
  const [activeTab, setActiveTab] = useState<ImportPageTab>('import');
  const [inputMode, setInputMode] = useState<ImportSourceMode>('text');

  // 目標遊戲與選填版本
  const [selectedGameId, setSelectedGameId] = useState<string>(() => {
    const firstActive = games.find((g) => g.isActive);
    return firstActive?.id ?? games[0]?.id ?? '';
  });
  const [selectedVersionId, setSelectedVersionId] = useState<string>('');

  // 文字輸入與來源追蹤
  const [rawText, setRawText] = useState('');
  const [parsedSourceMode, setParsedSourceMode] =
    useState<ImportSourceMode>('text');
  const [parseFeedback, setParseFeedback] = useState<string | null>(null);

  // AI 轉檔提示詞複製狀態
  const [promptCopied, setPromptCopied] = useState(false);
  const [showPromptPreview, setShowPromptPreview] = useState(false);

  // 截圖 OCR 狀態
  const [ocrLanguages, setOcrLanguages] = useState<OcrLanguageSelection>(
    DEFAULT_OCR_LANGUAGES
  );
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewImageUrl, setPreviewImageUrl] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [isRecognizing, setIsRecognizing] = useState(false);
  const [ocrProgress, setOcrProgress] = useState<OcrProgressInfo | null>(null);
  const [ocrError, setOcrError] = useState<string | null>(null);
  const [ocrSummary, setOcrSummary] = useState<string | null>(null);

  // 預覽與匯入執行狀態
  const [previewItems, setPreviewItems] = useState<ImportPreviewItem[]>([]);
  const [isExecuting, setIsExecuting] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const ocrAbortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    if (games.length === 0) {
      setSelectedGameId('');
      setSelectedVersionId('');
      return;
    }
    const exists = games.some((g) => g.id === selectedGameId);
    if (!exists) {
      const fallback = games.find((g) => g.isActive) ?? games[0];
      setSelectedGameId(fallback.id);
      setSelectedVersionId('');
    }
  }, [games, selectedGameId]);

  useEffect(() => {
    return () => {
      if (previewImageUrl) {
        URL.revokeObjectURL(previewImageUrl);
      }
    };
  }, [previewImageUrl]);

  useEffect(() => {
    return () => {
      ocrAbortRef.current?.abort();
    };
  }, []);

  useEffect(() => {
    if (!promptCopied) return;
    const timer = window.setTimeout(() => setPromptCopied(false), 2500);
    return () => window.clearTimeout(timer);
  }, [promptCopied]);

  const targetGame = useMemo(
    () => games.find((g) => g.id === selectedGameId),
    [games, selectedGameId]
  );

  const gameVersions = useMemo(
    () =>
      versions
        .filter((v) => v.gameId === selectedGameId)
        .sort((a, b) => b.startDate.localeCompare(a.startDate)),
    [versions, selectedGameId]
  );

  const targetVersion = useMemo(
    () => gameVersions.find((v) => v.id === selectedVersionId),
    [gameVersions, selectedVersionId]
  );

  const handleCopyAiPrompt = async () => {
    const copied = await copyTextToClipboard(AI_CONVERSION_PROMPT);
    if (copied) {
      setPromptCopied(true);
    } else {
      setShowPromptPreview(true);
    }
  };

  const handleSelectGame = (nextGameId: string) => {
    setSelectedGameId(nextGameId);
    setSelectedVersionId('');

    const nextGame = games.find((g) => g.id === nextGameId);
    if (!nextGame || previewItems.length === 0) return;

    setPreviewItems((prev) => {
      const updatedDrafts = prev.map((item) => ({
        ...item.draft,
        startAt: { ...item.draft.startAt, timezone: nextGame.timezone },
        endAt: { ...item.draft.endAt, timezone: nextGame.timezone },
      }));
      const nextMatches = matchDraftsAgainstEvents(
        updatedDrafts,
        events,
        nextGame.id
      );

      return updatedDrafts.map((draft, idx) => {
        const match = nextMatches[idx];
        return {
          draft,
          match,
          selected: match.defaultAction !== 'skip',
          action: match.defaultAction,
        };
      });
    });
  };

  const handleSelectImageFile = useCallback((file: File) => {
    const validation = validateOcrImageFile(file);
    if (!validation.valid) {
      setOcrError(validation.error);
      return;
    }

    setOcrError(null);
    setOcrSummary(null);
    setOcrProgress(null);
    setSelectedFile(file);

    const objectUrl = URL.createObjectURL(file);
    setPreviewImageUrl((prevUrl) => {
      if (prevUrl) {
        URL.revokeObjectURL(prevUrl);
      }
      return objectUrl;
    });
  }, []);

  const handleClearImage = () => {
    ocrAbortRef.current?.abort();
    setIsRecognizing(false);
    setSelectedFile(null);
    setOcrProgress(null);
    setOcrError(null);
    setOcrSummary(null);
    setPreviewImageUrl((prevUrl) => {
      if (prevUrl) {
        URL.revokeObjectURL(prevUrl);
      }
      return null;
    });
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  useEffect(() => {
    if (activeTab !== 'import' || inputMode !== 'ocr') {
      return;
    }

    const handlePaste = (event: ClipboardEvent) => {
      const items = event.clipboardData?.items;
      if (!items) return;

      for (const item of Array.from(items)) {
        if (item.type.startsWith('image/')) {
          const pastedFile = item.getAsFile();
          if (pastedFile) {
            event.preventDefault();
            const ext = pastedFile.type.split('/')[1] || 'png';
            const namedFile =
              pastedFile.name && pastedFile.name.trim().length > 0
                ? pastedFile
                : new File([pastedFile], `clipboard-screenshot.${ext}`, {
                    type: pastedFile.type,
                  });
            handleSelectImageFile(namedFile);
            break;
          }
        }
      }
    };

    window.addEventListener('paste', handlePaste);
    return () => window.removeEventListener('paste', handlePaste);
  }, [activeTab, inputMode, handleSelectImageFile]);

  const handleFileInputChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      handleSelectImageFile(file);
    }
  };

  const handleDragOver = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      handleSelectImageFile(file);
    }
  };

  const handleRunOcr = async () => {
    if (!selectedFile) {
      setOcrError('請先上傳、拖放或以 Ctrl+V 貼上公告截圖。');
      return;
    }

    ocrAbortRef.current?.abort();
    const controller = new AbortController();
    ocrAbortRef.current = controller;

    setIsRecognizing(true);
    setOcrError(null);
    setOcrSummary(null);
    setOcrProgress({
      stage: 'loading_engine',
      progress: 2,
      message: '準備啟動本機 OCR 辨識引擎...',
      rawStatus: 'init',
    });

    try {
      const result = await recognizeImageText(selectedFile, {
        languages: ocrLanguages,
        signal: controller.signal,
        onProgress: (info) => setOcrProgress(info),
      });

      setRawText(result.text);
      setParsedSourceMode('ocr');
      setParseFeedback(null);

      const seconds = (result.durationMs / 1000).toFixed(1);
      if (result.text.trim()) {
        setOcrSummary(
          `辨識完成（耗時 ${seconds} 秒，信心度 ${result.confidence}%，語言：${result.languages.join(' + ')}）。請於下方文字框微調錯字後，再點擊「解析公告文字」。`
        );
      } else {
        setOcrError(
          '辨識完成但未擷取到有效文字，若圖片為複雜背景或版本甘特圖，建議使用下方「複製 AI 轉檔提示詞」流程。'
        );
      }
    } catch (error) {
      if (isOcrCancelledError(error)) {
        setOcrProgress(null);
        setOcrSummary('已手動中止圖片文字辨識。');
      } else {
        setOcrProgress(null);
        setOcrError(
          error instanceof Error ? error.message : '圖片辨識發生未知錯誤'
        );
      }
    } finally {
      setIsRecognizing(false);
      if (ocrAbortRef.current === controller) {
        ocrAbortRef.current = null;
      }
    }
  };

  const handleCancelOcr = () => {
    ocrAbortRef.current?.abort();
  };

  const handleParseText = () => {
    if (!targetGame) {
      setParseFeedback('請先選擇或建立一款目標遊戲，再進行公告解析。');
      return;
    }

    if (!rawText.trim()) {
      setParseFeedback('請先貼上官方公告文字，或先執行截圖 OCR 辨識。');
      return;
    }

    const drafts = parseAnnouncementText(rawText, {
      defaultTimezone: targetGame.timezone,
    });

    if (drafts.length === 0) {
      setPreviewItems([]);
      setParseFeedback('無法從文字中切出活動草稿，請確認內容格式後重試。');
      return;
    }

    const matches = matchDraftsAgainstEvents(drafts, events, targetGame.id);
    const items: ImportPreviewItem[] = drafts.map((draft, idx) => {
      const match = matches[idx];
      return {
        draft,
        match,
        selected: match.defaultAction !== 'skip',
        action: match.defaultAction,
      };
    });

    setParsedSourceMode(inputMode);
    setPreviewItems(items);
    setParseFeedback(null);
  };

  const handleToggleSelect = (draftId: string) => {
    setPreviewItems((prev) =>
      prev.map((item) =>
        item.draft.draftId === draftId
          ? { ...item, selected: !item.selected }
          : item
      )
    );
  };

  const handleToggleSelectAll = (selected: boolean) => {
    setPreviewItems((prev) => prev.map((item) => ({ ...item, selected })));
  };

  const handleChangeAction = (draftId: string, action: ImportAction) => {
    setPreviewItems((prev) =>
      prev.map((item) => {
        if (item.draft.draftId !== draftId) return item;
        return {
          ...item,
          action,
          selected: action === 'skip' ? false : true,
        };
      })
    );
  };

  const handleUpdateDraft = (
    draftId: string,
    updater: (draft: ParsedEventDraft) => ParsedEventDraft
  ) => {
    setPreviewItems((prev) =>
      prev.map((item) => {
        if (item.draft.draftId !== draftId) return item;
        const nextDraft = updater(item.draft);
        const nextMatch = selectedGameId
          ? matchSingleDraft(nextDraft, events, selectedGameId)
          : item.match;

        const prevMatchedId = item.match.matchedEvent?.id ?? null;
        const nextMatchedId = nextMatch.matchedEvent?.id ?? null;

        let nextAction = item.action;
        let nextSelected = item.selected;

        if (prevMatchedId !== nextMatchedId) {
          nextAction = nextMatch.defaultAction;
          nextSelected = nextMatch.defaultAction !== 'skip';
        } else if (nextAction === 'update' && !nextMatch.matchedEvent) {
          nextAction = 'create';
        }

        return {
          draft: nextDraft,
          match: nextMatch,
          selected: nextSelected,
          action: nextAction,
        };
      })
    );
  };

  const handleRemoveDraft = (draftId: string) => {
    setPreviewItems((prev) =>
      prev.filter((item) => item.draft.draftId !== draftId)
    );
  };

  const handleClearPreview = () => {
    setPreviewItems([]);
  };

  const handleConfirmImport = async () => {
    if (!targetGame || previewItems.length === 0) return;

    const batchItems: ImportBatchItemInput[] = previewItems.map((item) => {
      const effectiveAction: ImportAction = item.selected
        ? item.action
        : 'skip';
      return {
        action: effectiveAction,
        targetEventId:
          effectiveAction === 'update'
            ? (item.match.matchedEvent?.id ?? null)
            : null,
        name: item.draft.name,
        type: item.draft.type,
        startAt: item.draft.startAt,
        endAt: item.draft.endAt,
        status: item.draft.status,
        notes: item.draft.notes,
      };
    });

    setIsExecuting(true);
    try {
      await onExecuteImport({
        gameId: targetGame.id,
        versionId: selectedVersionId || null,
        sourceMode: parsedSourceMode,
        rawText,
        items: batchItems,
      });

      setPreviewItems([]);
      setRawText('');
      setOcrSummary(null);
      setParseFeedback(null);
      setActiveTab('history');
    } finally {
      setIsExecuting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* 頁面標題與分頁切換 */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#EDF3FC]">
            公告匯入中心
          </h1>
          <p className="mt-1 text-sm text-[#9AABC2]">
            完全本機執行：貼上官方公告文字、搭配免費 AI 轉檔複雜版本日曆圖，或使用本機截圖 OCR 快速入庫。
          </p>
        </div>

        <div className="inline-flex rounded-xl border border-[#2B3D57] bg-[#131F32] p-1">
          <button
            type="button"
            onClick={() => setActiveTab('import')}
            className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors ${
              activeTab === 'import'
                ? 'bg-[#8294F5] text-[#0E1625]'
                : 'text-[#9AABC2] hover:text-[#EDF3FC]'
            }`}
          >
            <Wand2 className="h-3.5 w-3.5" />
            匯入新公告
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('history')}
            className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors ${
              activeTab === 'history'
                ? 'bg-[#8294F5] text-[#0E1625]'
                : 'text-[#9AABC2] hover:text-[#EDF3FC]'
            }`}
          >
            <History className="h-3.5 w-3.5" />
            匯入歷史紀錄
            <span
              className={`rounded-md px-1.5 py-0.5 text-[10px] ${
                activeTab === 'history'
                  ? 'bg-[#0E1625]/20 text-[#0E1625]'
                  : 'bg-[#1A2940] text-[#9AABC2]'
              }`}
            >
              {importLogs.length}
            </span>
          </button>
        </div>
      </div>

      {activeTab === 'history' ? (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#2B3D57] bg-[#131F32] px-4 py-3 text-xs text-[#9AABC2]">
            <span>
              共保留{' '}
              <strong className="text-[#EDF3FC]">{importLogs.length}</strong>{' '}
              筆本機公告匯入紀錄，可檢視原始文字並安全回滾該次新建且未手動修改的活動。
            </span>
            <button
              type="button"
              onClick={onNavigateToEvents}
              className="font-medium text-[#55B9CC] hover:underline"
            >
              前往活動列表檢視 →
            </button>
          </div>

          <ImportHistoryTab
            importLogs={importLogs}
            games={games}
            versions={versions}
            events={events}
            onDeleteLog={onDeleteImportLog}
          />
        </div>
      ) : games.length === 0 ? (
        <section className="rounded-2xl border border-[#2B3D57] bg-[#1A2940] p-10 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl border border-[#2B3D57] bg-[#131F32] text-[#8294F5]">
            <Gamepad2 className="h-6 w-6" />
          </div>
          <h2 className="mt-4 text-base font-semibold text-[#EDF3FC]">
            尚未建立任何遊戲
          </h2>
          <p className="mt-1.5 text-xs text-[#9AABC2]">
            匯入公告前必須先指定目標遊戲（用於承襲預設時區與隔離同遊戲重複比對）。請先新增一款遊戲再開始使用。
          </p>
          <button
            type="button"
            onClick={onOpenNewGame}
            className="mt-5 inline-flex items-center gap-2 rounded-xl bg-[#8294F5] px-4 py-2 text-sm font-semibold text-[#0E1625] hover:bg-[#93A3F8] transition-colors"
          >
            <Gamepad2 className="h-4 w-4" />
            立即新增遊戲
          </button>
        </section>
      ) : (
        <div className="space-y-6">
          {/* 步驟 1：選擇目標遊戲與歸屬版本 */}
          <section className="rounded-2xl border border-[#2B3D57] bg-[#1A2940] p-5 sm:p-6">
            <div className="flex items-center justify-between gap-2 border-b border-[#2B3D57]/80 pb-3.5">
              <h2 className="text-sm font-semibold text-[#EDF3FC]">
                步驟 1：指定目標遊戲與歸屬版本
              </h2>
              {targetGame && (
                <span className="rounded-md border border-[#2B3D57] bg-[#131F32] px-2.5 py-1 text-[11px] text-[#55B9CC]">
                  預設承襲時區：{targetGame.timezone}
                </span>
              )}
            </div>

            <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
              <div>
                <label
                  htmlFor="import-target-game"
                  className="mb-1.5 block text-xs font-medium text-[#9AABC2]"
                >
                  目標遊戲 <span className="text-[#E47B88]">*</span>
                </label>
                <select
                  id="import-target-game"
                  value={selectedGameId}
                  onChange={(e) => handleSelectGame(e.target.value)}
                  className="w-full rounded-xl border border-[#2B3D57] bg-[#131F32] px-3 py-2.5 text-sm text-[#EDF3FC] focus:border-[#8294F5] focus:outline-none"
                >
                  {games.map((game) => (
                    <option key={game.id} value={game.id}>
                      {game.name}（{game.region}・{game.timezone}
                      {game.isActive ? '' : '・已隱藏'}）
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="import-target-version"
                  className="mb-1.5 block text-xs font-medium text-[#9AABC2]"
                >
                  歸屬版本（選填）
                </label>
                <select
                  id="import-target-version"
                  value={selectedVersionId}
                  onChange={(e) => setSelectedVersionId(e.target.value)}
                  className="w-full rounded-xl border border-[#2B3D57] bg-[#131F32] px-3 py-2.5 text-sm text-[#EDF3FC] focus:border-[#8294F5] focus:outline-none"
                >
                  <option value="">不指定版本（稍後可於活動中補選）</option>
                  {gameVersions.map((ver) => (
                    <option key={ver.id} value={ver.id}>
                      {ver.name}（{ver.startDate} 起）
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </section>

          {/* 步驟 2：輸入來源（純文字貼上 / 截圖本機 OCR + 免費 AI 轉檔提示詞） */}
          <section className="rounded-2xl border border-[#2B3D57] bg-[#1A2940] p-5 sm:p-6 space-y-5">
            <div className="flex flex-col gap-3 border-b border-[#2B3D57]/80 pb-4 sm:flex-row sm:items-center sm:justify-between">
              <h2 className="text-sm font-semibold text-[#EDF3FC]">
                步驟 2：輸入官方公告內容
              </h2>

              <div className="inline-flex rounded-xl border border-[#2B3D57] bg-[#131F32] p-1">
                <button
                  type="button"
                  onClick={() => setInputMode('text')}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                    inputMode === 'text'
                      ? 'bg-[#55B9CC] text-[#0E1625]'
                      : 'text-[#9AABC2] hover:text-[#EDF3FC]'
                  }`}
                >
                  <FileText className="h-3.5 w-3.5" />
                  純文字貼上
                </button>
                <button
                  type="button"
                  onClick={() => setInputMode('ocr')}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                    inputMode === 'ocr'
                      ? 'bg-[#55B9CC] text-[#0E1625]'
                      : 'text-[#9AABC2] hover:text-[#EDF3FC]'
                  }`}
                >
                  <ImageIcon className="h-3.5 w-3.5" />
                  截圖本機 OCR
                </button>
              </div>
            </div>

            {/* 截圖 OCR 上傳與辨識區塊 */}
            {inputMode === 'ocr' && (
              <div className="space-y-4 rounded-xl border border-[#2B3D57] bg-[#131F32] p-4">
                {/* 誠實適用情境提示 */}
                <div className="flex items-start gap-2.5 rounded-xl border border-[#E4B65F]/40 bg-[#E4B65F]/10 px-3.5 py-2.5 text-xs leading-relaxed text-[#E4B65F]">
                  <Info className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>
                    <strong>辨識建議：</strong>
                    本機 OCR 適合白底黑字／純文字公告截圖；若為花俏背景的版本甘特圖或長條活動日曆，建議改用下方「複製 AI 轉檔提示詞」，交給免費版 ChatGPT / Gemini 轉成標準文字後貼回解析，準確率高非常多！
                  </span>
                </div>

                <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                  <div className="text-xs font-semibold text-[#EDF3FC]">
                    瀏覽器本機 Tesseract.js 截圖文字辨識（無需付費 API）
                  </div>
                  <div className="flex flex-wrap items-center gap-3 text-xs">
                    <span className="rounded-md border border-[#55B9CC]/35 bg-[#55B9CC]/10 px-2 py-0.5 text-[11px] text-[#55B9CC]">
                      預設：繁體中文 + 英文
                    </span>
                    <label className="inline-flex cursor-pointer items-center gap-1.5 text-[#EDF3FC]">
                      <input
                        type="checkbox"
                        checked={ocrLanguages.includeSimChinese}
                        disabled={isRecognizing}
                        onChange={(e) =>
                          setOcrLanguages((prev) => ({
                            ...prev,
                            includeSimChinese: e.target.checked,
                          }))
                        }
                        className="h-3.5 w-3.5 rounded border-[#2B3D57] bg-[#0E1625] accent-[#8294F5]"
                      />
                      加選簡體中文
                    </label>
                    <label className="inline-flex cursor-pointer items-center gap-1.5 text-[#EDF3FC]">
                      <input
                        type="checkbox"
                        checked={ocrLanguages.includeJapanese}
                        disabled={isRecognizing}
                        onChange={(e) =>
                          setOcrLanguages((prev) => ({
                            ...prev,
                            includeJapanese: e.target.checked,
                          }))
                        }
                        className="h-3.5 w-3.5 rounded border-[#2B3D57] bg-[#0E1625] accent-[#8294F5]"
                      />
                      加選日文
                    </label>
                  </div>
                </div>

                {/* 拖放／點選／Ctrl+V 上傳區域 */}
                <div
                  onDragOver={handleDragOver}
                  onDragLeave={handleDragLeave}
                  onDrop={handleDrop}
                  className={`rounded-xl border-2 border-dashed p-5 text-center transition-colors ${
                    isDragging
                      ? 'border-[#55B9CC] bg-[#55B9CC]/10'
                      : 'border-[#2B3D57] bg-[#0E1625]/70 hover:border-[#8294F5]/60'
                  }`}
                >
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    onChange={handleFileInputChange}
                    className="hidden"
                  />

                  {!previewImageUrl ? (
                    <div className="space-y-3 py-2">
                      <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-xl border border-[#2B3D57] bg-[#131F32] text-[#55B9CC]">
                        <Upload className="h-5 w-5" />
                      </div>
                      <div>
                        <p className="text-sm font-medium text-[#EDF3FC]">
                          拖放遊戲公告截圖至此，或直接按{' '}
                          <kbd className="rounded border border-[#2B3D57] bg-[#1A2940] px-1.5 py-0.5 text-xs text-[#55B9CC]">
                            Ctrl + V
                          </kbd>{' '}
                          貼上剪貼簿圖片
                        </p>
                        <p className="mt-1 text-xs text-[#9AABC2]">
                          支援 PNG / JPG / JPEG / WEBP（上限 15 MB）；建議裁切純文字區域以提升準確率與速度。
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center justify-center gap-2">
                        <button
                          type="button"
                          onClick={() => fileInputRef.current?.click()}
                          className="inline-flex items-center gap-1.5 rounded-xl border border-[#2B3D57] bg-[#1A2940] px-3.5 py-2 text-xs font-semibold text-[#EDF3FC] hover:border-[#8294F5] transition-colors"
                        >
                          <Upload className="h-3.5 w-3.5" />
                          選擇截圖檔案
                        </button>
                        <span className="inline-flex items-center gap-1 text-[11px] text-[#9AABC2]">
                          <ClipboardPaste className="h-3.5 w-3.5 text-[#55B9CC]" />
                          本分頁已啟用剪貼簿截圖監聽
                        </span>
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-3 text-left">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="text-xs text-[#EDF3FC]">
                          <span className="font-medium">
                            {selectedFile?.name ?? '剪貼簿截圖'}
                          </span>
                          {selectedFile && (
                            <span className="ml-2 text-[#9AABC2]">
                              ({formatFileSize(selectedFile.size)})
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => fileInputRef.current?.click()}
                            disabled={isRecognizing}
                            className="rounded-lg border border-[#2B3D57] bg-[#1A2940] px-2.5 py-1 text-xs text-[#EDF3FC] hover:border-[#8294F5] disabled:opacity-40"
                          >
                            更換圖片
                          </button>
                          <button
                            type="button"
                            onClick={handleClearImage}
                            className="inline-flex items-center gap-1 rounded-lg border border-[#2B3D57] bg-[#1A2940] px-2.5 py-1 text-xs text-[#9AABC2] hover:border-[#E47B88]/60 hover:text-[#E47B88]"
                          >
                            <X className="h-3.5 w-3.5" />
                            移除
                          </button>
                        </div>
                      </div>

                      <div className="overflow-hidden rounded-lg border border-[#2B3D57] bg-[#0E1625] p-2">
                        <img
                          src={previewImageUrl}
                          alt="待辨識的遊戲公告截圖預覽"
                          className="mx-auto max-h-72 rounded object-contain"
                        />
                      </div>

                      {ocrProgress && (
                        <div className="space-y-1.5 rounded-lg border border-[#2B3D57] bg-[#131F32] p-3">
                          <div className="flex items-center justify-between text-xs">
                            <span className="flex items-center gap-1.5 text-[#EDF3FC]">
                              {isRecognizing ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin text-[#55B9CC]" />
                              ) : (
                                <CheckCircle2 className="h-3.5 w-3.5 text-[#55BBA7]" />
                              )}
                              {ocrProgress.message}
                            </span>
                            <span className="font-mono font-semibold text-[#55B9CC]">
                              {ocrProgress.progress}%
                            </span>
                          </div>
                          <div className="h-2 overflow-hidden rounded-full bg-[#0E1625]">
                            <div
                              className="h-full rounded-full bg-gradient-to-r from-[#8294F5] to-[#55B9CC] transition-all duration-200"
                              style={{ width: `${ocrProgress.progress}%` }}
                            />
                          </div>
                        </div>
                      )}

                      <div className="flex flex-wrap items-center justify-end gap-2">
                        {isRecognizing ? (
                          <button
                            type="button"
                            onClick={handleCancelOcr}
                            className="inline-flex items-center gap-1.5 rounded-xl border border-[#E47B88]/50 bg-[#E47B88]/15 px-4 py-2 text-xs font-semibold text-[#E47B88] hover:bg-[#E47B88]/25 transition-colors"
                          >
                            <X className="h-3.5 w-3.5" />
                            中止辨識
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => void handleRunOcr()}
                            className="inline-flex items-center gap-1.5 rounded-xl bg-[#55B9CC] px-4 py-2 text-xs font-semibold text-[#0E1625] hover:bg-[#69C7D9] transition-colors"
                          >
                            <ImageIcon className="h-3.5 w-3.5" />
                            開始本機 OCR 辨識
                          </button>
                        )}
                      </div>
                    </div>
                  )}
                </div>

                {ocrError && (
                  <div className="flex items-start gap-2 rounded-xl border border-[#E47B88]/45 bg-[#E47B88]/10 px-3.5 py-2.5 text-xs text-[#E47B88]">
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                    <span>{ocrError}</span>
                  </div>
                )}

                {ocrSummary && !ocrError && (
                  <div className="flex items-start gap-2 rounded-xl border border-[#55BBA7]/40 bg-[#55BBA7]/10 px-3.5 py-2.5 text-xs text-[#55BBA7]">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                    <span>{ocrSummary}</span>
                  </div>
                )}
              </div>
            )}

            {/* 複雜版本日曆圖專用：免費外部 AI 轉檔提示詞輔助卡 */}
            <div className="rounded-xl border border-[#8294F5]/35 bg-[#131F32] p-4 space-y-3">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="space-y-1">
                  <div className="flex items-center gap-2 text-xs font-semibold text-[#EDF3FC]">
                    <Sparkles className="h-4 w-4 text-[#8294F5]" />
                    花俏版本日曆圖／甘特圖專用：免費 AI 轉檔流程（零 API 費用）
                  </div>
                  <p className="text-[11px] leading-relaxed text-[#9AABC2]">
                    複製下方提示詞連同官方版本日曆圖片貼給免費 ChatGPT 或 Gemini，再把回覆結果貼回下方文字框即可一鍵 100% 精準解析。
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => void handleCopyAiPrompt()}
                    className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition-colors ${
                      promptCopied
                        ? 'bg-[#55BBA7] text-[#0E1625]'
                        : 'bg-[#8294F5] text-[#0E1625] hover:bg-[#93A3F8]'
                    }`}
                  >
                    {promptCopied ? (
                      <>
                        <Check className="h-3.5 w-3.5" />
                        已複製轉檔提示詞！
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" />
                        複製 AI 轉檔提示詞（免費 ChatGPT / Gemini 適用）
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => setShowPromptPreview((v) => !v)}
                    className="inline-flex items-center gap-1 rounded-xl border border-[#2B3D57] bg-[#1A2940] px-2.5 py-2 text-[11px] text-[#9AABC2] hover:text-[#EDF3FC]"
                  >
                    {showPromptPreview ? (
                      <>
                        收合內容
                        <ChevronUp className="h-3.5 w-3.5" />
                      </>
                    ) : (
                      <>
                        檢視內容
                        <ChevronDown className="h-3.5 w-3.5" />
                      </>
                    )}
                  </button>
                </div>
              </div>

              {showPromptPreview && (
                <pre className="max-h-56 overflow-auto whitespace-pre-wrap rounded-lg border border-[#2B3D57] bg-[#0E1625] p-3 font-mono text-[11px] leading-relaxed text-[#EDF3FC]/90">
                  {AI_CONVERSION_PROMPT}
                </pre>
              )}
            </div>

            {/* 可編輯公告文字框（純文字貼上、AI 轉檔結果與 OCR 結果共用） */}
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label
                  htmlFor="import-announcement-textarea"
                  className="text-xs font-medium text-[#9AABC2]"
                >
                  {inputMode === 'ocr'
                    ? 'OCR 辨識結果（可先微調錯字或日期符號，再點擊「解析公告文字」）'
                    : '貼上官方公告文字或 AI 轉檔結果（支援整篇版本前瞻、繁中／簡中／日文日期格式）'}
                </label>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setRawText(SAMPLE_ANNOUNCEMENT_TEXT);
                      setParseFeedback(null);
                    }}
                    className="inline-flex items-center gap-1 rounded-lg border border-[#2B3D57] bg-[#131F32] px-2.5 py-1 text-[11px] font-medium text-[#55B9CC] hover:border-[#55B9CC]/60 transition-colors"
                  >
                    <Sparkles className="h-3 w-3" />
                    填入範例公告
                  </button>
                  {rawText.trim().length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        setRawText('');
                        setParseFeedback(null);
                      }}
                      className="rounded-lg border border-[#2B3D57] bg-[#131F32] px-2.5 py-1 text-[11px] text-[#9AABC2] hover:text-[#E47B88] transition-colors"
                    >
                      清空文字
                    </button>
                  )}
                </div>
              </div>

              <textarea
                id="import-announcement-textarea"
                rows={8}
                value={rawText}
                onChange={(e) => {
                  setRawText(e.target.value);
                  setParseFeedback(null);
                }}
                placeholder={`範例：\n1. 【角色卡池】流光星海\n活動時間：2026/12/01 12:00 ~ 2026/12/22 14:59\n\n2. 【高難挑戰】危局強襲戰\n挑戰時間：12/15 04:00 - 01/05 03:59`}
                className="w-full rounded-xl border border-[#2B3D57] bg-[#0E1625] p-3.5 font-mono text-xs leading-relaxed text-[#EDF3FC] placeholder:text-[#9AABC2]/45 focus:border-[#8294F5] focus:outline-none"
              />

              {parseFeedback && (
                <div className="flex items-center gap-2 rounded-xl border border-[#E4B65F]/45 bg-[#E4B65F]/10 px-3.5 py-2 text-xs text-[#E4B65F]">
                  <AlertCircle className="h-4 w-4 shrink-0" />
                  <span>{parseFeedback}</span>
                </div>
              )}

              <div className="flex flex-col gap-2 pt-1 sm:flex-row sm:items-center sm:justify-between">
                <p className="text-[11px] text-[#9AABC2]">
                  日期未知的前瞻活動會自動保留為「尚未公布」（絕不填假日期）；無年份區間會自動推算並標記待確認。
                </p>
                <button
                  type="button"
                  onClick={handleParseText}
                  disabled={!rawText.trim() || !targetGame || isRecognizing}
                  className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-[#8294F5] px-5 py-2.5 text-sm font-semibold text-[#0E1625] hover:bg-[#93A3F8] transition-colors disabled:cursor-not-allowed disabled:opacity-45"
                >
                  <Wand2 className="h-4 w-4" />
                  解析公告文字
                </button>
              </div>
            </div>
          </section>

          {/* 步驟 3：匯入預覽、重複比對、行內編輯與確認寫入 */}
          <ImportPreviewList
            items={previewItems}
            targetGame={targetGame}
            targetVersion={targetVersion}
            isExecuting={isExecuting}
            onToggleSelect={handleToggleSelect}
            onToggleSelectAll={handleToggleSelectAll}
            onChangeAction={handleChangeAction}
            onUpdateDraft={handleUpdateDraft}
            onRemoveDraft={handleRemoveDraft}
            onConfirmImport={handleConfirmImport}
            onClearPreview={handleClearPreview}
          />
        </div>
      )}
    </div>
  );
}