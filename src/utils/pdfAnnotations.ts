export type AnnotationColor = 'amber' | 'emerald' | 'rose';
export type AnnotationDocKind = 'notification' | 'syllabus';

export interface PdfTextHighlight {
  id: string;
  docKind: AnnotationDocKind;
  quote: string;
  note: string;
  color: AnnotationColor;
  createdAtMs: number;
}

export interface PdfPinnedNote {
  id: string;
  docKind: AnnotationDocKind;
  surface: 'sheet' | 'external';
  /** Percentage coordinates (0–100) relative to the document surface */
  xPct: number;
  yPct: number;
  text: string;
  color: AnnotationColor;
  createdAtMs: number;
}

export interface PdfAreaHighlight {
  id: string;
  docKind: AnnotationDocKind;
  surface: 'external';
  /** Percentage box coordinates (0–100) relative to the external PDF viewport */
  xPct: number;
  yPct: number;
  wPct: number;
  hPct: number;
  note: string;
  color: AnnotationColor;
  createdAtMs: number;
}

export interface PostPdfAnnotations {
  textHighlights: PdfTextHighlight[];
  pinnedNotes: PdfPinnedNote[];
  areaHighlights: PdfAreaHighlight[];
}

export const EMPTY_POST_ANNOTATIONS: PostPdfAnnotations = {
  textHighlights: [],
  pinnedNotes: [],
  areaHighlights: [],
};

export const ANNOTATION_COLOR_META: Record<
  AnnotationColor,
  {
    label: string;
    swatchClass: string;
    markClass: string;
    pinClass: string;
    areaClass: string;
    borderTintClass: string;
  }
> = {
  amber: {
    label: 'Key Instruction',
    swatchClass: 'bg-amber-400 border-amber-600',
    markClass: 'bg-amber-200/85 text-stone-950 rounded-xs px-0.5',
    pinClass: 'bg-amber-500 text-stone-950 ring-amber-200',
    areaClass: 'bg-amber-300/35 border-amber-500/75',
    borderTintClass: 'border-amber-300/90 dark:border-amber-700/70',
  },
  emerald: {
    label: 'Verified / Ready',
    swatchClass: 'bg-emerald-400 border-emerald-600',
    markClass: 'bg-emerald-200/80 text-stone-950 rounded-xs px-0.5',
    pinClass: 'bg-emerald-600 text-white ring-emerald-200',
    areaClass: 'bg-emerald-300/30 border-emerald-500/75',
    borderTintClass: 'border-emerald-300/90 dark:border-emerald-700/70',
  },
  rose: {
    label: 'Critical Warning',
    swatchClass: 'bg-rose-400 border-rose-600',
    markClass: 'bg-rose-200/85 text-stone-950 rounded-xs px-0.5',
    pinClass: 'bg-[#8B1E24] text-white ring-rose-200',
    areaClass: 'bg-rose-300/35 border-rose-500/75',
    borderTintClass: 'border-rose-300/90 dark:border-rose-700/70',
  },
};

const STORAGE_PREFIX = 'indian_stats_pdf_annotations_v1:';

function clampPct(value: number): number {
  if (!Number.isFinite(value)) return 50;
  return Math.max(2, Math.min(98, Math.round(value * 10) / 10));
}

function isAnnotationColor(val: unknown): val is AnnotationColor {
  return val === 'amber' || val === 'emerald' || val === 'rose';
}

function isDocKind(val: unknown): val is AnnotationDocKind {
  return val === 'notification' || val === 'syllabus';
}

export function createAnnotationId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

export function loadPostPdfAnnotations(postId: string): PostPdfAnnotations {
  if (!postId || typeof window === 'undefined') return EMPTY_POST_ANNOTATIONS;
  try {
    const raw = window.localStorage.getItem(`${STORAGE_PREFIX}${postId}`);
    if (!raw) return EMPTY_POST_ANNOTATIONS;
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return EMPTY_POST_ANNOTATIONS;

    const record = parsed as Record<string, unknown>;
    const textHighlights: PdfTextHighlight[] = Array.isArray(record.textHighlights)
      ? record.textHighlights
          .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
          .map((item) => ({
            id: typeof item.id === 'string' ? item.id : createAnnotationId('hl'),
            docKind: isDocKind(item.docKind) ? item.docKind : 'notification',
            quote: typeof item.quote === 'string' ? item.quote.trim().slice(0, 280) : '',
            note: typeof item.note === 'string' ? item.note.slice(0, 400) : '',
            color: isAnnotationColor(item.color) ? item.color : 'amber',
            createdAtMs: typeof item.createdAtMs === 'number' ? item.createdAtMs : Date.now(),
          }))
          .filter((item) => item.quote.length >= 2)
      : [];

    const pinnedNotes: PdfPinnedNote[] = Array.isArray(record.pinnedNotes)
      ? record.pinnedNotes
          .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
          .map((item) => ({
            id: typeof item.id === 'string' ? item.id : createAnnotationId('pin'),
            docKind: isDocKind(item.docKind) ? item.docKind : 'notification',
            surface: (item.surface === 'external' ? 'external' : 'sheet') as 'sheet' | 'external',
            xPct: clampPct(Number(item.xPct)),
            yPct: clampPct(Number(item.yPct)),
            text: typeof item.text === 'string' ? item.text.slice(0, 400) : '',
            color: isAnnotationColor(item.color) ? item.color : 'amber',
            createdAtMs: typeof item.createdAtMs === 'number' ? item.createdAtMs : Date.now(),
          }))
      : [];

    const areaHighlights: PdfAreaHighlight[] = Array.isArray(record.areaHighlights)
      ? record.areaHighlights
          .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
          .map((item) => ({
            id: typeof item.id === 'string' ? item.id : createAnnotationId('area'),
            docKind: isDocKind(item.docKind) ? item.docKind : 'notification',
            surface: 'external' as const,
            xPct: clampPct(Number(item.xPct)),
            yPct: clampPct(Number(item.yPct)),
            wPct: Math.max(2, Math.min(96, Number(item.wPct) || 10)),
            hPct: Math.max(1.5, Math.min(80, Number(item.hPct) || 4)),
            note: typeof item.note === 'string' ? item.note.slice(0, 400) : '',
            color: isAnnotationColor(item.color) ? item.color : 'amber',
            createdAtMs: typeof item.createdAtMs === 'number' ? item.createdAtMs : Date.now(),
          }))
      : [];

    return { textHighlights, pinnedNotes, areaHighlights };
  } catch {
    return EMPTY_POST_ANNOTATIONS;
  }
}

export function savePostPdfAnnotations(postId: string, data: PostPdfAnnotations): void {
  if (!postId || typeof window === 'undefined') return;
  try {
    const isEmpty =
      data.textHighlights.length === 0 &&
      data.pinnedNotes.length === 0 &&
      data.areaHighlights.length === 0;
    if (isEmpty) {
      window.localStorage.removeItem(`${STORAGE_PREFIX}${postId}`);
    } else {
      window.localStorage.setItem(`${STORAGE_PREFIX}${postId}`, JSON.stringify(data));
    }
  } catch {
    // Ignore storage quota errors
  }
}

export interface TextHighlightSegment {
  text: string;
  highlight?: PdfTextHighlight;
}

/**
 * Splits a plain string into non-overlapping highlighted and unhighlighted segments
 * for safe React JSX rendering (never uses raw HTML injection).
 */
export function segmentTextWithHighlights(
  source: string,
  highlights: PdfTextHighlight[]
): TextHighlightSegment[] {
  if (!source || highlights.length === 0) {
    return [{ text: source }];
  }

  const lowerSource = source.toLowerCase();
  const candidates = highlights
    .filter((h) => h.quote.trim().length >= 2)
    .sort((a, b) => b.quote.length - a.quote.length);

  if (candidates.length === 0) {
    return [{ text: source }];
  }

  interface MatchSpan {
    start: number;
    end: number;
    highlight: PdfTextHighlight;
  }

  const spans: MatchSpan[] = [];
  for (const hl of candidates) {
    const needle = hl.quote.trim().toLowerCase();
    let searchFrom = 0;
    while (searchFrom < lowerSource.length) {
      const idx = lowerSource.indexOf(needle, searchFrom);
      if (idx === -1) break;
      const end = idx + needle.length;
      const overlaps = spans.some((s) => idx < s.end && end > s.start);
      if (!overlaps) {
        spans.push({ start: idx, end, highlight: hl });
      }
      searchFrom = end;
    }
  }

  if (spans.length === 0) {
    return [{ text: source }];
  }

  spans.sort((a, b) => a.start - b.start);

  const segments: TextHighlightSegment[] = [];
  let cursor = 0;
  for (const span of spans) {
    if (span.start > cursor) {
      segments.push({ text: source.slice(cursor, span.start) });
    }
    segments.push({
      text: source.slice(span.start, span.end),
      highlight: span.highlight,
    });
    cursor = span.end;
  }
  if (cursor < source.length) {
    segments.push({ text: source.slice(cursor) });
  }
  return segments;
}

export function formatAnnotationsSummaryText(
  postTitle: string,
  docKind: AnnotationDocKind,
  annotations: PostPdfAnnotations
): string {
  const docLabel =
    docKind === 'syllabus' ? 'Syllabus & Exam Pattern Brochure' : 'Official Notification Document';
  const highlights = annotations.textHighlights.filter((h) => h.docKind === docKind);
  const pins = annotations.pinnedNotes.filter((p) => p.docKind === docKind);
  const areas = annotations.areaHighlights.filter((a) => a.docKind === docKind);

  const out: string[] = [`${postTitle}`, `Document: ${docLabel}`, ''];

  if (highlights.length > 0) {
    out.push('Highlighted Exam Instructions:');
    highlights.forEach((h, idx) => {
      const tag = ANNOTATION_COLOR_META[h.color].label;
      out.push(`${idx + 1}. [${tag}] "${h.quote}"${h.note ? ` — Note: ${h.note}` : ''}`);
    });
    out.push('');
  }

  if (pins.length > 0) {
    out.push('Pinned Candidate Notes:');
    pins.forEach((p, idx) => {
      const tag = ANNOTATION_COLOR_META[p.color].label;
      out.push(`${idx + 1}. [${tag}] ${p.text || '(Empty note pin)'}`);
    });
    out.push('');
  }

  if (areas.length > 0) {
    out.push('Marked PDF Regions:');
    areas.forEach((a, idx) => {
      const tag = ANNOTATION_COLOR_META[a.color].label;
      out.push(`${idx + 1}. [${tag}] ${a.note || 'Highlighted instruction region on external PDF'}`);
    });
  }

  return out.join('\n').trim();
}
