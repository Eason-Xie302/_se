/**
 * 瀏覽器本機 Tesseract.js 截圖 OCR 工具
 * - 全程透過動態載入 import('tesseract.js')，不影響首頁初始載入，亦不干擾 Vitest node 環境
 * - 預設啟用繁體中文（chi_tra）+ 英文（eng），可加選簡體中文（chi_sim）與日文（jpn）
 * - 辨識結束或取消時強制呼叫 worker.terminate() 釋放瀏覽器記憶體資源
 */

export interface OcrLanguageSelection {
  /** 加選簡體中文（chi_sim） */
  includeSimChinese: boolean;
  /** 加選日文（jpn） */
  includeJapanese: boolean;
}

export type OcrProgressStage =
  | 'loading_engine'
  | 'downloading_lang'
  | 'initializing'
  | 'recognizing'
  | 'done';

export interface OcrProgressInfo {
  stage: OcrProgressStage;
  /** 0 ~ 100 的整數百分比 */
  progress: number;
  /** 繁體中文進度說明 */
  message: string;
  /** Tesseract 原始狀態字串 */
  rawStatus: string;
}

export interface OcrRecognitionOptions {
  languages?: OcrLanguageSelection;
  onProgress?: (info: OcrProgressInfo) => void;
  signal?: AbortSignal;
}

export interface OcrRecognitionResult {
  text: string;
  /** 辨識平均信心度（0 ~ 100） */
  confidence: number;
  /** 本次啟用的語言代碼清單 */
  languages: string[];
  /** 辨識耗時（毫秒） */
  durationMs: number;
}

export const DEFAULT_OCR_LANGUAGES: OcrLanguageSelection = {
  includeSimChinese: false,
  includeJapanese: false,
};

export const ACCEPTED_OCR_MIME_TYPES = [
  'image/png',
  'image/jpeg',
  'image/webp',
] as const;

const ACCEPTED_OCR_EXTENSIONS = /\.(?:png|jpe?g|webp)$/i;
const MAX_OCR_IMAGE_SIZE_BYTES = 15 * 1024 * 1024; // 15 MB

/**
 * 辨識遭使用者手動取消時擲出的專用錯誤
 */
export class OcrCancelledError extends Error {
  constructor(message = '已取消圖片文字辨識') {
    super(message);
    this.name = 'OcrCancelledError';
  }
}

export function isOcrCancelledError(error: unknown): boolean {
  return error instanceof OcrCancelledError;
}

/**
 * 依據使用者勾選項目組合 Tesseract 語言清單（預設固定包含繁體中文 + 英文）
 */
export function buildOcrLanguageList(
  selection: OcrLanguageSelection = DEFAULT_OCR_LANGUAGES
): string[] {
  const langs: string[] = ['chi_tra', 'eng'];
  if (selection.includeSimChinese) {
    langs.push('chi_sim');
  }
  if (selection.includeJapanese) {
    langs.push('jpn');
  }
  return langs;
}

/**
 * 驗證上傳或貼上的截圖檔案格式與大小（僅支援 PNG / JPG / JPEG / WEBP，上限 15 MB）
 */
export function validateOcrImageFile(file: File): {
  valid: boolean;
  error: string | null;
} {
  const mime = file.type.toLowerCase();
  const hasValidMime = (ACCEPTED_OCR_MIME_TYPES as readonly string[]).includes(
    mime
  );
  const hasValidExt = ACCEPTED_OCR_EXTENSIONS.test(file.name);

  if (!hasValidMime && !hasValidExt) {
    return {
      valid: false,
      error: '不支援的圖片格式，請上傳 PNG、JPG、JPEG 或 WEBP 截圖。',
    };
  }

  if (file.size <= 0) {
    return {
      valid: false,
      error: '圖片檔案為空，請重新選擇或貼上截圖。',
    };
  }

  if (file.size > MAX_OCR_IMAGE_SIZE_BYTES) {
    return {
      valid: false,
      error: '圖片檔案超過 15 MB 上限，請先裁切公告文字區域後再進行辨識。',
    };
  }

  return { valid: true, error: null };
}

/**
 * 輕度清理 CJK OCR 常見多餘空白（移除中／日文字間誤插空白，完整保留日期時間與英文空白）
 */
export function cleanOcrText(rawText: string): string {
  const normalized = rawText.replace(/\r\n?/g, '\n');

  const lines = normalized.split('\n').map((line) => {
    let cleaned = line.trim();
    // 連續執行兩次以處理三個以上相鄰 CJK 字元中間被插入空白的狀況
    const cjkSpaceRegex =
      /([\u4e00-\u9fff\u3040-\u30ff\u3000-\u303f\uff00-\uffef])[ \t]+([\u4e00-\u9fff\u3040-\u30ff\u3000-\u303f\uff00-\uffef])/g;
    cleaned = cleaned.replace(cjkSpaceRegex, '$1$2');
    cleaned = cleaned.replace(cjkSpaceRegex, '$1$2');
    return cleaned;
  });

  // 壓縮超過兩行的連續空白行
  const collapsed: string[] = [];
  let consecutiveEmpty = 0;
  for (const line of lines) {
    if (line.length === 0) {
      consecutiveEmpty += 1;
      if (consecutiveEmpty <= 1) {
        collapsed.push('');
      }
    } else {
      consecutiveEmpty = 0;
      collapsed.push(line);
    }
  }

  return collapsed.join('\n').trim();
}

/**
 * 將 Tesseract 內部日誌狀態轉換為繁體中文進度資訊
 */
function mapLoggerStatus(
  rawStatus: string,
  rawProgress: number
): OcrProgressInfo {
  const clamped = Math.max(0, Math.min(1, Number.isFinite(rawProgress) ? rawProgress : 0));
  const lower = rawStatus.toLowerCase();

  if (lower.includes('loading tesseract core')) {
    return {
      stage: 'loading_engine',
      progress: Math.round(5 + clamped * 15),
      message: '正在載入本機 OCR 核心引擎...',
      rawStatus,
    };
  }

  if (lower.includes('loading language')) {
    return {
      stage: 'downloading_lang',
      progress: Math.round(20 + clamped * 30),
      message: `正在下載／讀取語言包（${Math.round(clamped * 100)}%）...`,
      rawStatus,
    };
  }

  if (lower.includes('initializing')) {
    return {
      stage: 'initializing',
      progress: Math.round(50 + clamped * 10),
      message: '正在初始化辨識模型...',
      rawStatus,
    };
  }

  if (lower.includes('recognizing text')) {
    return {
      stage: 'recognizing',
      progress: Math.round(60 + clamped * 38),
      message: `正在辨識截圖文字（${Math.round(clamped * 100)}%）...`,
      rawStatus,
    };
  }

  return {
    stage: 'initializing',
    progress: Math.round(clamped * 100),
    message: '正在準備本機 OCR 環境...',
    rawStatus,
  };
}

/**
 * 將例外錯誤轉為使用者易讀的繁體中文說明
 */
function formatOcrError(error: unknown): Error {
  if (error instanceof OcrCancelledError) {
    return error;
  }

  const rawMessage = error instanceof Error ? error.message : String(error);
  const lower = rawMessage.toLowerCase();

  if (
    lower.includes('network') ||
    lower.includes('failed to fetch') ||
    lower.includes('load')
  ) {
    return new Error(
      '下載 OCR 語言包失敗，請確認網路連線正常後再重試（初次辨識需下載語言模型至瀏覽器快取）。'
    );
  }

  if (lower.includes('decode') || lower.includes('image')) {
    return new Error('無法讀取此圖片內容，請確認截圖未損毀或重新截圖貼上。');
  }

  return new Error(`圖片辨識失敗：${rawMessage || '發生未知錯誤'}`);
}

/**
 * 於瀏覽器本機執行 Tesseract.js 圖片文字辨識
 * - 結束或中止時自動呼叫 worker.terminate() 釋放資源
 */
export async function recognizeImageText(
  image: File | Blob | string,
  options: OcrRecognitionOptions = {}
): Promise<OcrRecognitionResult> {
  const { languages = DEFAULT_OCR_LANGUAGES, onProgress, signal } = options;

  if (signal?.aborted) {
    throw new OcrCancelledError();
  }

  const startTime = Date.now();
  const langList = buildOcrLanguageList(languages);
  const langString = langList.join('+');

  onProgress?.({
    stage: 'loading_engine',
    progress: 3,
    message: '正在動態載入 Tesseract.js 模組...',
    rawStatus: 'dynamic import',
  });

  const tesseract = await import('tesseract.js');

  if (signal?.aborted) {
    throw new OcrCancelledError();
  }

  let worker: Awaited<ReturnType<typeof tesseract.createWorker>> | null = null;
  let terminated = false;

  const safeTerminate = async () => {
    if (worker && !terminated) {
      terminated = true;
      try {
        await worker.terminate();
      } catch {
        // Worker 已中止或釋放時略過錯誤
      }
    }
  };

  const handleAbort = () => {
    void safeTerminate();
  };

  signal?.addEventListener('abort', handleAbort, { once: true });

  try {
    worker = await tesseract.createWorker(langString, undefined, {
      logger: (log: { status?: string; progress?: number }) => {
        if (signal?.aborted) return;
        const status = typeof log.status === 'string' ? log.status : '';
        const progress = typeof log.progress === 'number' ? log.progress : 0;
        onProgress?.(mapLoggerStatus(status, progress));
      },
    });

    if (signal?.aborted) {
      throw new OcrCancelledError();
    }

    const result = await worker.recognize(image);

    if (signal?.aborted) {
      throw new OcrCancelledError();
    }

    const cleanedText = cleanOcrText(result.data.text ?? '');
    const confidence = Number.isFinite(result.data.confidence)
      ? Math.round(result.data.confidence)
      : 0;

    onProgress?.({
      stage: 'done',
      progress: 100,
      message: '截圖文字辨識完成',
      rawStatus: 'done',
    });

    return {
      text: cleanedText,
      confidence,
      languages: langList,
      durationMs: Date.now() - startTime,
    };
  } catch (error) {
    if (signal?.aborted || isOcrCancelledError(error)) {
      throw new OcrCancelledError();
    }
    throw formatOcrError(error);
  } finally {
    signal?.removeEventListener('abort', handleAbort);
    await safeTerminate();
  }
}