import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUpRight,
  BookOpen,
  Download,
  FileText,
  Globe,
  Highlighter,
  Link2,
  Loader2,
  Maximize2,
  MessageSquareText,
  Minimize2,
  MousePointer2,
  Printer,
  RotateCcw,
  StickyNote,
  Trash2,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { SarkariPost } from '../types/portal';
import { usePortal } from '../contexts/PortalContext';
import {
  buildNotificationPdfBlob,
  buildSyllabusBrochurePdfBlob,
  detectSyllabusDocumentUrl,
  getSyllabusBrochureBlueprint,
  isDirectPdfUrl,
  sanitizePreviewHttpsUrl,
} from '../utils/pdfGenerator';
import {
  ANNOTATION_COLOR_META,
  AnnotationColor,
  createAnnotationId,
  formatAnnotationsSummaryText,
  loadPostPdfAnnotations,
  PdfAreaHighlight,
  PdfPinnedNote,
  PdfTextHighlight,
  PostPdfAnnotations,
  savePostPdfAnnotations,
  segmentTextWithHighlights,
} from '../utils/pdfAnnotations';
import { PdfAnnotationsSidebar } from './PdfAnnotationsSidebar';
import { formatSafeIsoDate } from '../utils/safeHelpers';

export type PdfDocumentKind = 'notification' | 'syllabus';

interface NotificationPdfPreviewerProps {
  post: SarkariPost;
  compact?: boolean;
  inModal?: boolean;
  initialDocument?: PdfDocumentKind;
  initialExternalUrl?: string;
  documentLabel?: string;
  onDocumentChange?: (doc: PdfDocumentKind) => void;
}

type PreviewMode = 'sheet' | 'external';
type ExternalEngine = 'gview' | 'native';
type AnnotationTool = 'read' | 'highlight' | 'pin';

const COLOR_OPTIONS: AnnotationColor[] = ['amber', 'emerald', 'rose'];

interface HighlightableTextProps {
  text: string;
  highlights: PdfTextHighlight[];
  tool: AnnotationTool;
  focusedId: string | null;
  onQuickHighlight: (clause: string) => void;
  onFocusHighlight: (id: string) => void;
}

const HighlightableText: React.FC<HighlightableTextProps> = ({
  text,
  highlights,
  tool,
  focusedId,
  onQuickHighlight,
  onFocusHighlight,
}) => {
  const segments = useMemo(
    () => segmentTextWithHighlights(text, highlights),
    [text, highlights]
  );

  const handleClick = (e: React.MouseEvent) => {
    if (tool !== 'highlight') return;
    const selected = window.getSelection()?.toString().trim() || '';
    if (selected.length >= 2) return;
    const trimmed = text.trim();
    if (trimmed.length < 2) return;
    e.stopPropagation();
    onQuickHighlight(trimmed);
  };

  return (
    <span
      onClick={handleClick}
      title={tool === 'highlight' ? 'Drag to select words or click to highlight this line' : undefined}
      className={
        tool === 'highlight'
          ? 'cursor-text rounded-xs transition-colors hover:bg-amber-100/55'
          : undefined
      }
    >
      {segments.map((seg, idx) =>
        seg.highlight ? (
          <mark
            key={`${seg.highlight.id}_${idx}`}
            onClick={(e) => {
              e.stopPropagation();
              onFocusHighlight(seg.highlight!.id);
            }}
            title={seg.highlight.note || ANNOTATION_COLOR_META[seg.highlight.color].label}
            className={`${ANNOTATION_COLOR_META[seg.highlight.color].markClass} cursor-pointer transition-shadow ${
              focusedId === seg.highlight.id ? 'ring-2 ring-stone-900 ring-offset-1' : ''
            }`}
          >
            {seg.text}
          </mark>
        ) : (
          <React.Fragment key={idx}>{seg.text}</React.Fragment>
        )
      )}
    </span>
  );
};

interface DragDraft {
  startX: number;
  startY: number;
  curX: number;
  curY: number;
}

export const NotificationPdfPreviewer: React.FC<NotificationPdfPreviewerProps> = ({
  post,
  compact = false,
  inModal = false,
  initialDocument,
  initialExternalUrl,
  documentLabel,
  onDocumentChange,
}) => {
  const { getLocalizedTitle, getLocalizedSummary, t, pushToast } = usePortal();

  const resolvedInitialDoc: PdfDocumentKind =
    initialDocument ?? (post.section === 'syllabus' ? 'syllabus' : 'notification');

  const officialNotifUrl = useMemo(
    () => sanitizePreviewHttpsUrl(post.notificationUrl || ''),
    [post.notificationUrl]
  );

  const officialSyllabusUrl = useMemo(() => detectSyllabusDocumentUrl(post), [post]);

  const safeOverrideUrl = useMemo(
    () => sanitizePreviewHttpsUrl(initialExternalUrl || ''),
    [initialExternalUrl]
  );

  const [activeDoc, setActiveDoc] = useState<PdfDocumentKind>(resolvedInitialDoc);

  const preferredDocUrl = useMemo(() => {
    if (safeOverrideUrl && activeDoc === resolvedInitialDoc) {
      return safeOverrideUrl;
    }
    return activeDoc === 'syllabus' ? officialSyllabusUrl : officialNotifUrl;
  }, [safeOverrideUrl, activeDoc, resolvedInitialDoc, officialSyllabusUrl, officialNotifUrl]);

  const hasDirectPdf = useMemo(() => isDirectPdfUrl(preferredDocUrl), [preferredDocUrl]);

  const [mode, setMode] = useState<PreviewMode>(hasDirectPdf ? 'external' : 'sheet');
  const [engine, setEngine] = useState<ExternalEngine>('gview');
  const [zoom, setZoom] = useState<number>(100);
  const [customPdfInput, setCustomPdfInput] = useState<string>(hasDirectPdf ? preferredDocUrl : '');
  const [activeExternalUrl, setActiveExternalUrl] = useState<string>(
    hasDirectPdf ? preferredDocUrl : ''
  );
  const [showUrlLoader, setShowUrlLoader] = useState(false);
  const [iframeLoading, setIframeLoading] = useState(false);
  const [expanded, setExpanded] = useState(false);

  // Annotation & Highlighting state
  const [annotations, setAnnotations] = useState<PostPdfAnnotations>(() =>
    loadPostPdfAnnotations(post.id)
  );
  const [tool, setTool] = useState<AnnotationTool>('read');
  const [activeColor, setActiveColor] = useState<AnnotationColor>('amber');
  const [showAnnotationsPanel, setShowAnnotationsPanel] = useState(false);
  const [focusedAnnotationId, setFocusedAnnotationId] = useState<string | null>(null);
  const [openPinId, setOpenPinId] = useState<string | null>(null);
  const [pendingSelectionText, setPendingSelectionText] = useState('');
  const [dragDraft, setDragDraft] = useState<DragDraft | null>(null);

  const sheetSurfaceRef = useRef<HTMLDivElement | null>(null);
  const externalOverlayRef = useRef<HTMLDivElement | null>(null);

  const syllabusBlueprint = useMemo(() => getSyllabusBrochureBlueprint(post), [post]);

  const updateAnnotations = (updater: (prev: PostPdfAnnotations) => PostPdfAnnotations) => {
    setAnnotations((prev) => {
      const next = updater(prev);
      savePostPdfAnnotations(post.id, next);
      return next;
    });
  };

  // Reload saved annotations whenever post changes
  useEffect(() => {
    setAnnotations(loadPostPdfAnnotations(post.id));
    setFocusedAnnotationId(null);
    setOpenPinId(null);
    setPendingSelectionText('');
    setDragDraft(null);
  }, [post.id]);

  // Sync when switching posts or opening modal with a specific document / URL
  useEffect(() => {
    setActiveDoc(resolvedInitialDoc);
    const startUrl =
      safeOverrideUrl ||
      (resolvedInitialDoc === 'syllabus' ? officialSyllabusUrl : officialNotifUrl);
    const direct = isDirectPdfUrl(startUrl);
    setMode(direct ? 'external' : 'sheet');
    setActiveExternalUrl(direct ? startUrl : '');
    setCustomPdfInput(direct ? startUrl : '');
    setShowUrlLoader(false);
    setIframeLoading(direct);
    setZoom(100);
    setPendingSelectionText('');
    setOpenPinId(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [post.id, resolvedInitialDoc, safeOverrideUrl]);

  // Safety fallback so blocked external government iframes cannot leave spinner stuck forever
  useEffect(() => {
    if (!iframeLoading) return;
    const timer = window.setTimeout(() => setIframeLoading(false), 6000);
    return () => window.clearTimeout(timer);
  }, [iframeLoading, activeExternalUrl, engine]);

  // Allow Escape key to exit expanded fullscreen preview
  useEffect(() => {
    if (!expanded) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setExpanded(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [expanded]);

  const docTextHighlights = useMemo(
    () => annotations.textHighlights.filter((h) => h.docKind === activeDoc),
    [annotations.textHighlights, activeDoc]
  );

  const docPinnedNotes = useMemo(
    () => annotations.pinnedNotes.filter((p) => p.docKind === activeDoc),
    [annotations.pinnedNotes, activeDoc]
  );

  const docSheetPins = useMemo(
    () => docPinnedNotes.filter((p) => p.surface === 'sheet'),
    [docPinnedNotes]
  );

  const docExternalPins = useMemo(
    () => docPinnedNotes.filter((p) => p.surface === 'external'),
    [docPinnedNotes]
  );

  const docAreaHighlights = useMemo(
    () => annotations.areaHighlights.filter((a) => a.docKind === activeDoc),
    [annotations.areaHighlights, activeDoc]
  );

  const activeDocAnnotationCount =
    docTextHighlights.length + docPinnedNotes.length + docAreaHighlights.length;

  const handleSelectDocument = (doc: PdfDocumentKind) => {
    setActiveDoc(doc);
    onDocumentChange?.(doc);
    const nextUrl = doc === 'syllabus' ? officialSyllabusUrl : officialNotifUrl;
    const direct = isDirectPdfUrl(nextUrl);
    setActiveExternalUrl(direct ? nextUrl : '');
    setCustomPdfInput(direct ? nextUrl : '');
    setMode(direct ? 'external' : 'sheet');
    setIframeLoading(direct);
    setShowUrlLoader(false);
    setZoom(100);
    setPendingSelectionText('');
    setOpenPinId(null);
    setDragDraft(null);
  };

  const addTextHighlight = (rawQuote: string, openSidebarAfter = false) => {
    const quote = rawQuote.replace(/\s+/g, ' ').trim().slice(0, 260);
    if (quote.length < 2) return;

    const existing = docTextHighlights.find(
      (h) => h.quote.toLowerCase() === quote.toLowerCase()
    );
    if (existing) {
      updateAnnotations((prev) => ({
        ...prev,
        textHighlights: prev.textHighlights.map((h) =>
          h.id === existing.id ? { ...h, color: activeColor } : h
        ),
      }));
      setFocusedAnnotationId(existing.id);
      if (openSidebarAfter) setShowAnnotationsPanel(true);
      return;
    }

    const created: PdfTextHighlight = {
      id: createAnnotationId('hl'),
      docKind: activeDoc,
      quote,
      note: '',
      color: activeColor,
      createdAtMs: Date.now(),
    };
    updateAnnotations((prev) => ({
      ...prev,
      textHighlights: [created, ...prev.textHighlights],
    }));
    setFocusedAnnotationId(created.id);
    if (openSidebarAfter) setShowAnnotationsPanel(true);
    pushToast(
      'Instruction highlighted',
      `${ANNOTATION_COLOR_META[activeColor].label} saved to this document`,
      'success'
    );
  };

  const handleSheetSelectionCapture = () => {
    const selection = window.getSelection();
    if (!selection || selection.isCollapsed) {
      setPendingSelectionText('');
      return;
    }
    const anchor = selection.anchorNode;
    const container = sheetSurfaceRef.current;
    if (!container || !anchor || !container.contains(anchor)) {
      return;
    }
    const cleaned = selection.toString().replace(/\s+/g, ' ').trim();
    if (cleaned.length < 3) {
      setPendingSelectionText('');
      return;
    }
    if (tool === 'highlight') {
      addTextHighlight(cleaned, false);
      selection.removeAllRanges();
      setPendingSelectionText('');
    } else if (tool === 'read') {
      setPendingSelectionText(cleaned.slice(0, 260));
    }
  };

  const handleSheetSurfaceClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (tool !== 'pin') return;
    const target = e.target as HTMLElement;
    if (target.closest('[data-pin-ui="true"]')) return;
    const rect = sheetSurfaceRef.current?.getBoundingClientRect();
    if (!rect || rect.width === 0 || rect.height === 0) return;

    const xPct = Math.max(4, Math.min(96, Math.round(((e.clientX - rect.left) / rect.width) * 1000) / 10));
    const yPct = Math.max(3, Math.min(97, Math.round(((e.clientY - rect.top) / rect.height) * 1000) / 10));

    const newPin: PdfPinnedNote = {
      id: createAnnotationId('pin'),
      docKind: activeDoc,
      surface: 'sheet',
      xPct,
      yPct,
      text: '',
      color: activeColor,
      createdAtMs: Date.now(),
    };

    updateAnnotations((prev) => ({
      ...prev,
      pinnedNotes: [...prev.pinnedNotes, newPin],
    }));
    setOpenPinId(newPin.id);
    setFocusedAnnotationId(newPin.id);
  };

  const handleExternalOverlayPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement;
    if (target.closest('[data-pin-ui="true"]')) return;
    const rect = externalOverlayRef.current?.getBoundingClientRect();
    if (!rect || rect.width === 0 || rect.height === 0) return;

    const xPct = Math.max(2, Math.min(98, ((e.clientX - rect.left) / rect.width) * 100));
    const yPct = Math.max(2, Math.min(98, ((e.clientY - rect.top) / rect.height) * 100));

    if (tool === 'pin') {
      const newPin: PdfPinnedNote = {
        id: createAnnotationId('pin'),
        docKind: activeDoc,
        surface: 'external',
        xPct: Math.round(xPct * 10) / 10,
        yPct: Math.round(yPct * 10) / 10,
        text: '',
        color: activeColor,
        createdAtMs: Date.now(),
      };
      updateAnnotations((prev) => ({
        ...prev,
        pinnedNotes: [...prev.pinnedNotes, newPin],
      }));
      setOpenPinId(newPin.id);
      setFocusedAnnotationId(newPin.id);
      return;
    }

    if (tool === 'highlight') {
      e.currentTarget.setPointerCapture(e.pointerId);
      setDragDraft({ startX: xPct, startY: yPct, curX: xPct, curY: yPct });
    }
  };

  const handleExternalOverlayPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragDraft) return;
    const rect = externalOverlayRef.current?.getBoundingClientRect();
    if (!rect || rect.width === 0 || rect.height === 0) return;
    const curX = Math.max(1, Math.min(99, ((e.clientX - rect.left) / rect.width) * 100));
    const curY = Math.max(1, Math.min(99, ((e.clientY - rect.top) / rect.height) * 100));
    setDragDraft((prev) => (prev ? { ...prev, curX, curY } : null));
  };

  const handleExternalOverlayPointerUp = () => {
    if (!dragDraft) return;
    const left = Math.min(dragDraft.startX, dragDraft.curX);
    const top = Math.min(dragDraft.startY, dragDraft.curY);
    const width = Math.abs(dragDraft.curX - dragDraft.startX);
    const height = Math.abs(dragDraft.curY - dragDraft.startY);
    setDragDraft(null);

    if (width < 2 || height < 1.2) return;

    const newArea: PdfAreaHighlight = {
      id: createAnnotationId('area'),
      docKind: activeDoc,
      surface: 'external',
      xPct: Math.round(left * 10) / 10,
      yPct: Math.round(top * 10) / 10,
      wPct: Math.round(width * 10) / 10,
      hPct: Math.round(height * 10) / 10,
      note: '',
      color: activeColor,
      createdAtMs: Date.now(),
    };
    updateAnnotations((prev) => ({
      ...prev,
      areaHighlights: [newArea, ...prev.areaHighlights],
    }));
    setFocusedAnnotationId(newArea.id);
    setShowAnnotationsPanel(true);
    pushToast('PDF region highlighted', 'Add a label in the Marked Instructions panel.', 'success');
  };

  const handleAddQuickNote = (text: string, color: AnnotationColor) => {
    const newPin: PdfPinnedNote = {
      id: createAnnotationId('pin'),
      docKind: activeDoc,
      surface: mode,
      xPct: 90,
      yPct: Math.min(88, 14 + docPinnedNotes.length * 8),
      text,
      color,
      createdAtMs: Date.now(),
    };
    updateAnnotations((prev) => ({
      ...prev,
      pinnedNotes: [...prev.pinnedNotes, newPin],
    }));
    setFocusedAnnotationId(newPin.id);
  };

  const handleFocusAnnotation = (id: string) => {
    setFocusedAnnotationId(id);
    const matchedPin = docPinnedNotes.find((p) => p.id === id);
    if (matchedPin) {
      setOpenPinId(matchedPin.id);
    }
  };

  const handleCopyAnnotationsSummary = async () => {
    const summaryText = formatAnnotationsSummaryText(
      getLocalizedTitle(post),
      activeDoc,
      annotations
    );
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(summaryText);
      } else {
        const ta = document.createElement('textarea');
        ta.value = summaryText;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
      }
      pushToast('Marked instructions copied', 'Ready to paste into your exam notes.', 'success');
    } catch {
      pushToast('Copy unavailable', 'Download the PDF to export all saved notes.', 'alert');
    }
  };

  const handleClearAllForDoc = () => {
    updateAnnotations((prev) => ({
      textHighlights: prev.textHighlights.filter((h) => h.docKind !== activeDoc),
      pinnedNotes: prev.pinnedNotes.filter((p) => p.docKind !== activeDoc),
      areaHighlights: prev.areaHighlights.filter((a) => a.docKind !== activeDoc),
    }));
    setFocusedAnnotationId(null);
    setOpenPinId(null);
    pushToast('Annotations cleared', 'Removed saved marks for this document.', 'info');
  };

  const externalIframeSrc = useMemo(() => {
    const safe = sanitizePreviewHttpsUrl(activeExternalUrl);
    if (!safe) return '';
    if (engine === 'gview') {
      return `https://docs.google.com/gview?embedded=true&url=${encodeURIComponent(safe)}`;
    }
    return `${safe}#toolbar=1&navpanes=0&view=FitH`;
  }, [activeExternalUrl, engine]);

  const officialHost = useMemo(() => {
    const target = activeExternalUrl || preferredDocUrl || post.officialWebsite || post.applyUrl;
    try {
      return new URL(target).hostname.replace(/^www\./, '');
    } catch {
      return '';
    }
  }, [activeExternalUrl, preferredDocUrl, post.officialWebsite, post.applyUrl]);

  const handleDownloadGeneratedPdf = () => {
    try {
      const isSyllabus = activeDoc === 'syllabus';
      const blob = isSyllabus
        ? buildSyllabusBrochurePdfBlob(post, annotations)
        : buildNotificationPdfBlob(post, annotations);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = isSyllabus
        ? `${post.id}_syllabus_brochure.pdf`
        : `${post.id}_official_notification_summary.pdf`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.setTimeout(() => URL.revokeObjectURL(url), 1500);
      pushToast(
        isSyllabus ? 'Syllabus Brochure PDF downloaded' : 'Notification PDF downloaded',
        activeDocAnnotationCount > 0
          ? `Included ${activeDocAnnotationCount} marked exam instruction${activeDocAnnotationCount > 1 ? 's' : ''}`
          : `${post.title.slice(0, 60)}`,
        'success'
      );
    } catch {
      pushToast('Download failed', 'Could not generate PDF file right now.', 'alert');
    }
  };

  const handleLoadCustomPdf = (e: React.FormEvent) => {
    e.preventDefault();
    const safe = sanitizePreviewHttpsUrl(customPdfInput);
    if (!safe) {
      pushToast('Valid HTTPS URL required', 'Enter an https:// link to a PDF document.', 'alert');
      return;
    }
    setActiveExternalUrl(safe);
    setMode('external');
    setIframeLoading(true);
    setShowUrlLoader(false);
  };

  const handleZoomOut = () => setZoom((z) => Math.max(75, z - 15));
  const handleZoomIn = () => setZoom((z) => Math.min(145, z + 15));

  const updatedDateLabel = formatSafeIsoDate(post.updatedAtMs, 'Verified');

  const sourceLink = sanitizePreviewHttpsUrl(
    activeExternalUrl || preferredDocUrl || post.notificationUrl || post.officialWebsite || post.applyUrl
  );

  const openPin = openPinId ? docPinnedNotes.find((p) => p.id === openPinId) ?? null : null;
  const openPinIndex = openPin ? docPinnedNotes.findIndex((p) => p.id === openPin.id) + 1 : 0;

  const renderPinMarker = (pin: PdfPinnedNote, pinIndex: number) => {
    const meta = ANNOTATION_COLOR_META[pin.color];
    const isOpen = openPinId === pin.id;
    const alignRight = pin.xPct > 55;
    const alignBottom = pin.yPct > 72;

    return (
      <div
        key={pin.id}
        data-pin-ui="true"
        style={{ left: `${pin.xPct}%`, top: `${pin.yPct}%` }}
        className="no-print absolute z-20 -translate-x-1/2 -translate-y-1/2 pointer-events-auto"
      >
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            setOpenPinId((prev) => (prev === pin.id ? null : pin.id));
            setFocusedAnnotationId(pin.id);
          }}
          aria-label={`Pinned note ${pinIndex}: ${pin.text || 'Empty note'}`}
          className={`w-7 h-7 sm:w-6 sm:h-6 rounded-full inline-flex items-center justify-center text-xs sm:text-[11px] font-bold font-mono-tabular shadow-md ring-2 transition-transform cursor-pointer ${meta.pinClass} ${
            isOpen || focusedAnnotationId === pin.id ? 'scale-115 ring-stone-900' : 'hover:scale-110'
          }`}
        >
          {pinIndex}
        </button>

        {isOpen && (
          <div
            onClick={(e) => e.stopPropagation()}
            className={`hidden sm:block absolute z-30 w-60 max-w-[min(240px,calc(100vw-3rem))] rounded-xl border border-stone-200 dark:border-stone-700 bg-white dark:bg-[#161B22] shadow-xl p-2.5 space-y-2 text-left ${
              alignRight ? 'right-0' : 'left-0'
            } ${alignBottom ? 'bottom-8' : 'top-8'}`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-bold text-stone-800 dark:text-stone-100">
                Note #{pinIndex} · {meta.label}
              </span>
              <div className="flex items-center gap-1">
                {COLOR_OPTIONS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() =>
                      updateAnnotations((prev) => ({
                        ...prev,
                        pinnedNotes: prev.pinnedNotes.map((p) =>
                          p.id === pin.id ? { ...p, color: c } : p
                        ),
                      }))
                    }
                    aria-label={`Set note color to ${ANNOTATION_COLOR_META[c].label}`}
                    className={`w-3.5 h-3.5 rounded-full border cursor-pointer ${
                      ANNOTATION_COLOR_META[c].swatchClass
                    } ${pin.color === c ? 'ring-2 ring-offset-1 ring-stone-500' : 'opacity-65'}`}
                  />
                ))}
                <button
                  type="button"
                  onClick={() => {
                    updateAnnotations((prev) => ({
                      ...prev,
                      pinnedNotes: prev.pinnedNotes.filter((p) => p.id !== pin.id),
                    }));
                    setOpenPinId(null);
                  }}
                  aria-label="Delete pinned note"
                  className="ml-0.5 p-0.5 text-stone-400 hover:text-rose-600 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => setOpenPinId(null)}
                  aria-label="Close note popover"
                  className="p-0.5 text-stone-400 hover:text-stone-700 dark:hover:text-stone-200 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </div>
            </div>

            <textarea
              rows={2}
              autoFocus
              value={pin.text}
              maxLength={320}
              onChange={(e) =>
                updateAnnotations((prev) => ({
                  ...prev,
                  pinnedNotes: prev.pinnedNotes.map((p) =>
                    p.id === pin.id ? { ...p, text: e.target.value } : p
                  ),
                }))
              }
              placeholder="Mark important exam rule, cutoff, or document requirement..."
              aria-label={`Edit pinned note ${pinIndex}`}
              className="w-full rounded-lg border border-stone-200 dark:border-stone-700 bg-[#FAFAF8] dark:bg-[#0D1117] px-2 py-1.5 text-xs text-stone-900 dark:text-stone-100 placeholder:text-stone-400 focus:outline-none focus:border-[#8B1E24] resize-none"
            />
          </div>
        )}
      </div>
    );
  };

  const toolHint =
    tool === 'highlight'
      ? mode === 'external'
        ? 'Drag over PDF to draw a highlight box'
        : 'Drag across words or tap any line to highlight'
      : tool === 'pin'
        ? 'Click anywhere on the document to pin a note'
        : mode === 'sheet'
          ? 'Select any text to highlight or switch tools'
          : 'Switch to Highlight or Pin Note to mark PDF';

  const hlProps = {
    highlights: docTextHighlights,
    tool,
    focusedId: focusedAnnotationId,
    onQuickHighlight: (clause: string) => addTextHighlight(clause, false),
    onFocusHighlight: (id: string) => {
      setFocusedAnnotationId(id);
      setShowAnnotationsPanel(true);
    },
  };

  return (
    <div
      className={`flex flex-col ${
        inModal
          ? 'rounded-none border-0 sm:rounded-xl sm:border'
          : 'rounded-xl border'
      } border-stone-200/90 dark:border-stone-800 bg-stone-100/75 dark:bg-[#0B0F14] overflow-hidden ${
        expanded && !inModal ? 'fixed inset-2 sm:inset-6 z-50 shadow-2xl' : 'h-full'
      }`}
    >
      {/* Document Selector Strip (Notification Document vs Syllabus Brochure) */}
      <div className="no-print flex items-center justify-between gap-2 px-2.5 sm:px-3.5 py-1.5 sm:py-2 border-b border-stone-200/80 dark:border-stone-800 bg-[#FAFAF8] dark:bg-[#0D1117] overflow-x-auto no-scrollbar shrink-0">
        <div
          role="group"
          aria-label="Document Type"
          className="inline-flex items-center rounded-lg bg-stone-200/70 dark:bg-stone-900 p-0.5 text-xs w-full sm:w-auto"
        >
          <button
            type="button"
            aria-pressed={activeDoc === 'notification'}
            onClick={() => handleSelectDocument('notification')}
            className={`flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 px-2.5 sm:px-3 min-h-[36px] sm:min-h-0 sm:py-1.5 rounded-md font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeDoc === 'notification'
                ? 'bg-white text-stone-950 shadow-xs dark:bg-[#1C232E] dark:text-white'
                : 'text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-100'
            }`}
          >
            <FileText className="w-3.5 h-3.5 text-[#8B1E24] dark:text-[#F87171] shrink-0" aria-hidden="true" />
            <span className="sm:hidden">Notification</span>
            <span className="hidden sm:inline">Official Notification</span>
          </button>
          <button
            type="button"
            aria-pressed={activeDoc === 'syllabus'}
            onClick={() => handleSelectDocument('syllabus')}
            className={`flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 px-2.5 sm:px-3 min-h-[36px] sm:min-h-0 sm:py-1.5 rounded-md font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeDoc === 'syllabus'
                ? 'bg-white text-stone-950 shadow-xs dark:bg-[#1C232E] dark:text-white'
                : 'text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-100'
            }`}
          >
            <BookOpen className="w-3.5 h-3.5 text-[#135E5A] dark:text-teal-400 shrink-0" aria-hidden="true" />
            <span className="sm:hidden">Syllabus</span>
            <span className="hidden sm:inline">Syllabus Brochure</span>
          </button>
        </div>

        <div className="hidden sm:flex items-center gap-2 text-[11px] font-mono-tabular text-stone-500 dark:text-stone-400 min-w-0">
          {documentLabel && (
            <span className="truncate max-w-[200px] font-sans font-medium text-stone-700 dark:text-stone-300">
              {documentLabel}
            </span>
          )}
          {officialHost && (
            <span className="hidden md:inline truncate max-w-[180px]">{officialHost}</span>
          )}
        </div>
      </div>

      {/* Lightweight PDF Viewer Toolbar */}
      <div className="no-print flex flex-nowrap sm:flex-wrap items-center justify-between gap-2 px-2.5 sm:px-3.5 py-1.5 sm:py-2.5 border-b border-stone-200/80 dark:border-stone-800 bg-white dark:bg-[#11161D] overflow-x-auto no-scrollbar shrink-0">
        {/* Mode Switcher */}
        <div className="flex items-center gap-1.5 shrink-0">
          <div
            role="group"
            aria-label="Document Preview Mode"
            className="inline-flex items-center rounded-lg bg-stone-100 dark:bg-stone-900 p-0.5 text-xs"
          >
            <button
              type="button"
              aria-pressed={mode === 'sheet'}
              onClick={() => setMode('sheet')}
              className={`inline-flex items-center gap-1.5 px-2.5 min-h-[34px] sm:min-h-0 sm:py-1 rounded-md font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                mode === 'sheet'
                  ? 'bg-white text-stone-900 shadow-xs dark:bg-stone-800 dark:text-stone-100'
                  : 'text-stone-500 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-100'
              }`}
            >
              <FileText className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span className="sm:hidden">Sheet</span>
              <span className="hidden sm:inline">
                {activeDoc === 'syllabus' ? 'Brochure Sheet' : 'Notice Sheet'}
              </span>
            </button>
            <button
              type="button"
              aria-pressed={mode === 'external'}
              onClick={() => {
                if (activeExternalUrl) {
                  setMode('external');
                  setIframeLoading(true);
                } else if (hasDirectPdf && preferredDocUrl) {
                  setActiveExternalUrl(preferredDocUrl);
                  setMode('external');
                  setIframeLoading(true);
                } else {
                  setShowUrlLoader(true);
                  setMode('external');
                }
              }}
              className={`inline-flex items-center gap-1.5 px-2.5 min-h-[34px] sm:min-h-0 sm:py-1 rounded-md font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                mode === 'external'
                  ? 'bg-white text-stone-900 shadow-xs dark:bg-stone-800 dark:text-stone-100'
                  : 'text-stone-500 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-100'
              }`}
            >
              <Globe className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span className="sm:hidden">Web PDF</span>
              <span className="hidden sm:inline">External PDF</span>
            </button>
          </div>
        </div>

        {/* Viewer Controls (Zoom, Download PDF, Print, Open Source, Expand) */}
        <div className="flex items-center flex-nowrap sm:flex-wrap gap-1.5 shrink-0">
          {mode === 'sheet' && (
            <div className="hidden sm:inline-flex items-center rounded-lg border border-stone-200 dark:border-stone-800 bg-[#FAFAF8] dark:bg-[#0D1117] text-xs">
              <button
                type="button"
                onClick={handleZoomOut}
                disabled={zoom <= 75}
                aria-label="Zoom out"
                className="p-1.5 text-stone-600 dark:text-stone-300 hover:text-stone-900 dark:hover:text-white disabled:opacity-35 cursor-pointer"
              >
                <ZoomOut className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => setZoom(100)}
                aria-label="Reset zoom"
                className="px-1.5 font-mono-tabular text-[11px] font-medium text-stone-700 dark:text-stone-200 cursor-pointer"
              >
                {zoom}%
              </button>
              <button
                type="button"
                onClick={handleZoomIn}
                disabled={zoom >= 145}
                aria-label="Zoom in"
                className="p-1.5 text-stone-600 dark:text-stone-300 hover:text-stone-900 dark:hover:text-white disabled:opacity-35 cursor-pointer"
              >
                <ZoomIn className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>
          )}

          {mode === 'external' && activeExternalUrl && (
            <div className="inline-flex items-center rounded-lg border border-stone-200 dark:border-stone-800 bg-[#FAFAF8] dark:bg-[#0D1117] p-0.5 text-[11px] shrink-0">
              <button
                type="button"
                onClick={() => {
                  setEngine('gview');
                  setIframeLoading(true);
                }}
                className={`px-2 py-1 rounded font-medium cursor-pointer transition-colors whitespace-nowrap ${
                  engine === 'gview'
                    ? 'bg-white dark:bg-stone-800 text-stone-900 dark:text-stone-100 shadow-xs'
                    : 'text-stone-500 dark:text-stone-400'
                }`}
              >
                <span className="sm:hidden">Docs</span>
                <span className="hidden sm:inline">Docs Reader</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setEngine('native');
                  setIframeLoading(true);
                }}
                className={`px-2 py-1 rounded font-medium cursor-pointer transition-colors whitespace-nowrap ${
                  engine === 'native'
                    ? 'bg-white dark:bg-stone-800 text-stone-900 dark:text-stone-100 shadow-xs'
                    : 'text-stone-500 dark:text-stone-400'
                }`}
              >
                <span className="sm:hidden">Native</span>
                <span className="hidden sm:inline">Native PDF</span>
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={() => setShowUrlLoader((v) => !v)}
            title="Preview any direct HTTPS PDF link"
            aria-label="Load direct HTTPS PDF URL"
            className="inline-flex items-center justify-center gap-1 rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-[#161B22] min-w-[34px] min-h-[34px] sm:min-w-0 sm:min-h-0 px-2 sm:px-2.5 sm:py-1.5 text-xs font-medium text-stone-700 dark:text-stone-200 hover:border-stone-400 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <Link2 className="w-3.5 h-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">PDF URL</span>
          </button>

          <button
            type="button"
            onClick={handleDownloadGeneratedPdf}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#8B1E24] hover:bg-[#73171D] dark:bg-[#C8373E] dark:hover:bg-[#B12E34] px-2.5 sm:px-3 min-h-[34px] sm:min-h-0 sm:py-1.5 text-xs font-semibold text-white transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            <span className="sm:hidden">PDF</span>
            <span className="hidden sm:inline">Download PDF</span>
          </button>

          <button
            type="button"
            onClick={() => window.print()}
            aria-label="Print notification"
            className="hidden sm:inline-flex p-1.5 rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-[#161B22] text-stone-600 dark:text-stone-300 hover:text-stone-900 dark:hover:text-white transition-colors cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" aria-hidden="true" />
          </button>

          {sourceLink && (
            <a
              href={sourceLink}
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Open original official notice in new tab"
              className="inline-flex items-center justify-center gap-1 rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-[#161B22] min-w-[34px] min-h-[34px] sm:min-w-0 sm:min-h-0 px-2 sm:px-2.5 sm:py-1.5 text-xs font-medium text-stone-700 dark:text-stone-200 hover:border-stone-400 transition-colors whitespace-nowrap shrink-0"
            >
              <span className="hidden sm:inline">Source</span>
              <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
            </a>
          )}

          {!compact && !inModal && (
            <button
              type="button"
              onClick={() => setExpanded((e) => !e)}
              aria-label={expanded ? 'Exit fullscreen preview' : 'Expand PDF preview'}
              className="hidden sm:inline-flex p-1.5 rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-[#161B22] text-stone-600 dark:text-stone-300 hover:text-stone-900 dark:hover:text-white transition-colors cursor-pointer"
            >
              {expanded ? (
                <Minimize2 className="w-3.5 h-3.5" aria-hidden="true" />
              ) : (
                <Maximize2 className="w-3.5 h-3.5" aria-hidden="true" />
              )}
            </button>
          )}
        </div>
      </div>

      {/* Optional Direct HTTPS PDF URL Bar */}
      {showUrlLoader && (
        <form
          onSubmit={handleLoadCustomPdf}
          className="no-print flex flex-col sm:flex-row sm:items-center gap-2 px-2.5 sm:px-3.5 py-2.5 border-b border-stone-200/80 dark:border-stone-800 bg-[#FAFAF8] dark:bg-[#0D1117] shrink-0"
        >
          <input
            type="url"
            required
            value={customPdfInput}
            onChange={(e) => setCustomPdfInput(e.target.value)}
            placeholder="Paste official https://...notification.pdf URL"
            aria-label="Official PDF document URL"
            className="w-full sm:flex-1 min-w-0 h-10 sm:h-8 rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-[#161B22] px-3 text-sm sm:text-xs text-stone-900 dark:text-stone-100"
          />
          <div className="flex items-center justify-end gap-2 shrink-0">
            <button
              type="submit"
              className="flex-1 sm:flex-initial h-10 sm:h-8 px-3.5 sm:px-3 rounded-lg bg-stone-900 dark:bg-stone-100 text-white dark:text-stone-900 text-xs font-semibold hover:opacity-90 cursor-pointer whitespace-nowrap shrink-0"
            >
              Load PDF
            </button>
            <button
              type="button"
              onClick={() => setShowUrlLoader(false)}
              aria-label="Close URL loader"
              className="w-10 h-10 sm:w-auto sm:h-auto inline-flex items-center justify-center rounded-lg border border-stone-200 dark:border-stone-700 sm:border-0 sm:p-1.5 text-stone-500 hover:text-stone-700 dark:hover:text-stone-200 cursor-pointer"
            >
              <X className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
            </button>
          </div>
        </form>
      )}

      {/* Annotation & Highlighting Toolbar */}
      <div className="no-print flex flex-nowrap sm:flex-wrap items-center justify-between gap-2 px-2.5 sm:px-3.5 py-1.5 sm:py-2 border-b border-stone-200/80 dark:border-stone-800 bg-[#FAFAF8] dark:bg-[#0D1117] overflow-x-auto no-scrollbar shrink-0">
        <div className="flex items-center flex-nowrap sm:flex-wrap gap-1.5 sm:gap-2 shrink-0">
          <div
            role="group"
            aria-label="Annotation Tool"
            className="inline-flex items-center rounded-lg bg-stone-200/70 dark:bg-stone-900 p-0.5 text-xs"
          >
            <button
              type="button"
              aria-pressed={tool === 'read'}
              onClick={() => {
                setTool('read');
                setDragDraft(null);
              }}
              className={`inline-flex items-center gap-1 sm:gap-1.5 px-2 sm:px-2.5 min-h-[34px] sm:min-h-0 sm:py-1 rounded-md font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                tool === 'read'
                  ? 'bg-white text-stone-950 shadow-xs dark:bg-[#1C232E] dark:text-white'
                  : 'text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-100'
              }`}
            >
              <MousePointer2 className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Read</span>
            </button>
            <button
              type="button"
              aria-pressed={tool === 'highlight'}
              onClick={() => {
                setTool('highlight');
                setPendingSelectionText('');
              }}
              className={`inline-flex items-center gap-1 sm:gap-1.5 px-2 sm:px-2.5 min-h-[34px] sm:min-h-0 sm:py-1 rounded-md font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                tool === 'highlight'
                  ? 'bg-amber-100 text-stone-950 shadow-xs dark:bg-amber-500/20 dark:text-amber-200'
                  : 'text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-100'
              }`}
            >
              <Highlighter className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Highlight</span>
            </button>
            <button
              type="button"
              aria-pressed={tool === 'pin'}
              onClick={() => {
                setTool('pin');
                setPendingSelectionText('');
                setDragDraft(null);
              }}
              className={`inline-flex items-center gap-1 sm:gap-1.5 px-2 sm:px-2.5 min-h-[34px] sm:min-h-0 sm:py-1 rounded-md font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                tool === 'pin'
                  ? 'bg-white text-stone-950 shadow-xs dark:bg-[#1C232E] dark:text-white'
                  : 'text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-100'
              }`}
            >
              <StickyNote className="w-3.5 h-3.5" aria-hidden="true" />
              <span className="sm:hidden">Pin</span>
              <span className="hidden sm:inline">Pin Note</span>
            </button>
          </div>

          {/* Semantic Highlight Color Swatches */}
          <div
            role="group"
            aria-label="Highlight Color"
            className="inline-flex items-center gap-1.5 rounded-lg border border-stone-200/90 dark:border-stone-800 bg-white dark:bg-[#161B22] px-2 min-h-[34px] sm:min-h-0 sm:py-1 shrink-0"
          >
            {COLOR_OPTIONS.map((c) => {
              const meta = ANNOTATION_COLOR_META[c];
              const isActive = activeColor === c;
              return (
                <button
                  key={c}
                  type="button"
                  aria-pressed={isActive}
                  aria-label={`Color: ${meta.label}`}
                  title={meta.label}
                  onClick={() => setActiveColor(c)}
                  className={`w-4.5 h-4.5 sm:w-4 sm:h-4 rounded-full border transition-transform cursor-pointer ${
                    meta.swatchClass
                  } ${
                    isActive
                      ? 'ring-2 ring-offset-1 ring-stone-900 dark:ring-stone-100 dark:ring-offset-[#161B22] scale-110'
                      : 'opacity-70 hover:opacity-100'
                  }`}
                />
              );
            })}
            <span className="hidden md:inline text-[11px] font-medium text-stone-600 dark:text-stone-300 pl-0.5 whitespace-nowrap">
              {ANNOTATION_COLOR_META[activeColor].label}
            </span>
          </div>

          <span className="hidden lg:inline text-[11px] text-stone-500 dark:text-stone-400">
            {toolHint}
          </span>
        </div>

        <button
          type="button"
          aria-pressed={showAnnotationsPanel}
          onClick={() => setShowAnnotationsPanel((v) => !v)}
          className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 min-h-[34px] sm:min-h-0 sm:py-1 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
            showAnnotationsPanel
              ? 'border-[#8B1E24] bg-[#8B1E24]/10 text-[#8B1E24] dark:border-[#F87171] dark:bg-[#F87171]/15 dark:text-[#FCA5A5]'
              : 'border-stone-200 dark:border-stone-700 bg-white dark:bg-[#161B22] text-stone-700 dark:text-stone-200 hover:border-stone-400'
          }`}
        >
          <MessageSquareText className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Notes</span>
          <span className="font-mono-tabular text-[11px] px-1.5 py-0.5 rounded bg-stone-100 dark:bg-stone-800 text-stone-700 dark:text-stone-200">
            {activeDocAnnotationCount}
          </span>
        </button>
      </div>

      {/* Quick Highlight Capture Bar when text is selected in Read mode */}
      {mode === 'sheet' && pendingSelectionText && (
        <div className="no-print flex flex-wrap items-center justify-between gap-2 px-2.5 sm:px-3.5 py-2 border-b border-amber-200 dark:border-amber-800/70 bg-amber-50/90 dark:bg-amber-950/35 text-xs shrink-0">
          <div className="flex items-center gap-2 min-w-0 flex-1">
            <span
              aria-hidden="true"
              className={`w-2.5 h-2.5 rounded-full border shrink-0 ${ANNOTATION_COLOR_META[activeColor].swatchClass}`}
            />
            <span className="truncate text-stone-800 dark:text-stone-100 font-medium">
              &ldquo;{pendingSelectionText}&rdquo;
            </span>
          </div>
          <div className="flex items-center gap-1.5 w-full sm:w-auto justify-end shrink-0">
            <button
              type="button"
              onClick={() => {
                addTextHighlight(pendingSelectionText, false);
                window.getSelection()?.removeAllRanges();
                setPendingSelectionText('');
              }}
              className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-1 rounded-md bg-stone-900 dark:bg-stone-100 text-white dark:text-stone-950 px-2.5 min-h-[36px] sm:min-h-0 sm:py-1 text-xs sm:text-[11px] font-semibold hover:opacity-90 cursor-pointer whitespace-nowrap"
            >
              <Highlighter className="w-3.5 h-3.5 sm:w-3 sm:h-3" aria-hidden="true" />
              <span>Highlight</span>
            </button>
            <button
              type="button"
              onClick={() => {
                addTextHighlight(pendingSelectionText, true);
                window.getSelection()?.removeAllRanges();
                setPendingSelectionText('');
              }}
              className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-1 rounded-md border border-stone-300 dark:border-stone-700 bg-white dark:bg-[#161B22] text-stone-800 dark:text-stone-100 px-2.5 min-h-[36px] sm:min-h-0 sm:py-1 text-xs sm:text-[11px] font-semibold hover:border-stone-500 cursor-pointer whitespace-nowrap"
            >
              <StickyNote className="w-3.5 h-3.5 sm:w-3 sm:h-3" aria-hidden="true" />
              <span>+ Note</span>
            </button>
            <button
              type="button"
              onClick={() => setPendingSelectionText('')}
              aria-label="Dismiss selection highlight bar"
              className="w-9 h-9 sm:w-auto sm:h-auto inline-flex items-center justify-center sm:p-1 text-stone-500 hover:text-stone-800 dark:hover:text-stone-200 cursor-pointer"
            >
              <X className="w-4 h-4 sm:w-3.5 sm:h-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>
      )}

      {/* Viewport Body + Optional Annotations Sidebar */}
      <div
        className={`relative flex flex-col md:flex-row overflow-hidden ${
          inModal
            ? 'flex-1 min-h-0'
            : expanded
              ? 'flex-1 min-h-0'
              : compact
                ? 'h-[65dvh] sm:h-[64vh] max-h-[640px]'
                : 'h-[68dvh] min-h-[420px] sm:h-[620px]'
        }`}
      >
        <div className="relative flex-1 min-w-0 min-h-0 overflow-auto">
          {mode === 'external' ? (
            activeExternalUrl && externalIframeSrc ? (
              <div className="relative w-full h-full flex flex-col bg-stone-100 dark:bg-[#0B0F14]">
                <div className="relative flex-1 min-h-0 flex flex-col">
                  {iframeLoading && (
                    <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-2 bg-stone-100/90 dark:bg-[#0B0F14]/90 text-xs text-stone-600 dark:text-stone-300">
                      <Loader2 className="w-5 h-5 animate-spin text-[#8B1E24] dark:text-[#F87171]" />
                      <span>Loading official PDF document...</span>
                    </div>
                  )}
                  <iframe
                    key={`${engine}-${activeExternalUrl}`}
                    src={externalIframeSrc}
                    title={`Official PDF preview for ${post.title}`}
                    sandbox="allow-scripts allow-same-origin allow-popups allow-forms"
                    referrerPolicy="no-referrer"
                    onLoad={() => setIframeLoading(false)}
                    className="w-full flex-1 border-0 bg-white"
                  />

                  {/* Interactive Markup Overlay for External PDFs */}
                  <div
                    ref={externalOverlayRef}
                    onPointerDown={handleExternalOverlayPointerDown}
                    onPointerMove={handleExternalOverlayPointerMove}
                    onPointerUp={handleExternalOverlayPointerUp}
                    className={`no-print absolute inset-0 z-[5] ${
                      tool === 'highlight'
                        ? 'pointer-events-auto cursor-crosshair select-none'
                        : tool === 'pin'
                          ? 'pointer-events-auto cursor-copy'
                          : 'pointer-events-none'
                    }`}
                  >
                    {docAreaHighlights.map((area, idx) => {
                      const meta = ANNOTATION_COLOR_META[area.color];
                      const isFocused = focusedAnnotationId === area.id;
                      return (
                        <div
                          key={area.id}
                          data-pin-ui="true"
                          onClick={(e) => {
                            e.stopPropagation();
                            setFocusedAnnotationId(area.id);
                            setShowAnnotationsPanel(true);
                          }}
                          title={area.note || `PDF Highlight #${idx + 1}`}
                          style={{
                            left: `${area.xPct}%`,
                            top: `${area.yPct}%`,
                            width: `${area.wPct}%`,
                            height: `${area.hPct}%`,
                          }}
                          className={`pointer-events-auto absolute rounded-xs border-2 cursor-pointer transition-shadow ${meta.areaClass} ${
                            isFocused ? 'ring-2 ring-stone-900 shadow-md' : ''
                          }`}
                        >
                          {area.note && (
                            <span className="absolute -top-5 left-0 max-w-[180px] truncate rounded bg-stone-900/90 px-1.5 py-0.5 text-[10px] font-medium text-white shadow-xs">
                              {area.note}
                            </span>
                          )}
                        </div>
                      );
                    })}

                    {dragDraft && (
                      <div
                        style={{
                          left: `${Math.min(dragDraft.startX, dragDraft.curX)}%`,
                          top: `${Math.min(dragDraft.startY, dragDraft.curY)}%`,
                          width: `${Math.abs(dragDraft.curX - dragDraft.startX)}%`,
                          height: `${Math.abs(dragDraft.curY - dragDraft.startY)}%`,
                        }}
                        className={`absolute rounded-xs border-2 border-dashed ${ANNOTATION_COLOR_META[activeColor].areaClass}`}
                      />
                    )}

                    {docExternalPins.map((pin) => {
                      const pinIndex = docPinnedNotes.findIndex((p) => p.id === pin.id) + 1;
                      return renderPinMarker(pin, pinIndex);
                    })}
                  </div>
                </div>

                <div className="no-print px-3.5 py-2 border-t border-stone-200 dark:border-stone-800 bg-white dark:bg-[#11161D] flex flex-wrap items-center justify-between gap-2 text-[11px] text-stone-500 dark:text-stone-400">
                  <span>
                    {tool === 'read'
                      ? `If the government server blocks inline embedding, switch reader mode or view the formatted ${activeDoc === 'syllabus' ? 'Brochure Sheet' : 'Notice Sheet'}.`
                      : 'Markup mode active over PDF — switch back to Read to scroll or zoom the PDF.'}
                  </span>
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => {
                        setEngine((e) => (e === 'gview' ? 'native' : 'gview'));
                        setIframeLoading(true);
                      }}
                      className="inline-flex items-center gap-1 font-medium text-stone-700 dark:text-stone-200 hover:underline cursor-pointer"
                    >
                      <RotateCcw className="w-3 h-3" aria-hidden="true" />
                      <span>Switch Reader</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setMode('sheet')}
                      className="font-semibold text-[#8B1E24] dark:text-[#F87171] hover:underline cursor-pointer"
                    >
                      Open {activeDoc === 'syllabus' ? 'Brochure Sheet' : 'Notice Sheet'}
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              <div className="h-full flex flex-col items-center justify-center text-center p-8 space-y-4">
                {activeDoc === 'syllabus' ? (
                  <BookOpen className="w-9 h-9 text-[#135E5A] dark:text-teal-400" aria-hidden="true" />
                ) : (
                  <FileText className="w-9 h-9 text-stone-400" aria-hidden="true" />
                )}
                <div className="max-w-md space-y-1.5">
                  <h3 className="text-sm font-bold text-stone-900 dark:text-stone-100">
                    Portal Page Linked (Not a Direct .pdf File)
                  </h3>
                  <p className="text-xs text-stone-500 dark:text-stone-400 leading-relaxed">
                    {post.organization} hosts this{' '}
                    {activeDoc === 'syllabus' ? 'syllabus brochure' : 'official notice'} on its
                    portal ({officialHost || 'official site'}). Read and highlight the complete
                    formatted{' '}
                    {activeDoc === 'syllabus' ? 'Syllabus Brochure Sheet' : 'Official Notice Sheet'}{' '}
                    inside the modal, paste any direct{' '}
                    <span className="font-mono-tabular">.pdf</span> link above, or open the official
                    source portal.
                  </p>
                </div>
                <div className="flex flex-wrap items-center justify-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => setMode('sheet')}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#8B1E24] hover:bg-[#73171D] px-4 py-2 text-xs font-semibold text-white transition-colors cursor-pointer"
                  >
                    {activeDoc === 'syllabus' ? (
                      <BookOpen className="w-3.5 h-3.5" aria-hidden="true" />
                    ) : (
                      <FileText className="w-3.5 h-3.5" aria-hidden="true" />
                    )}
                    <span>
                      View {activeDoc === 'syllabus' ? 'Syllabus Brochure Sheet' : 'Official Notice Sheet'}
                    </span>
                  </button>
                  {sourceLink && (
                    <a
                      href={sourceLink}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-[#161B22] px-4 py-2 text-xs font-medium text-stone-700 dark:text-stone-200 hover:border-stone-500 transition-colors"
                    >
                      <span>Open Official Portal</span>
                      <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
                    </a>
                  )}
                </div>
              </div>
            )
          ) : activeDoc === 'syllabus' ? (
            /* Crisp Official A4 Syllabus & Exam Pattern Brochure Preview */
            <div className="p-2 sm:p-6 flex justify-center">
              <div
                className="w-full max-w-[740px] origin-top transition-transform duration-150"
                style={{
                  transform: zoom !== 100 ? `scale(${zoom / 100})` : undefined,
                  marginBottom: zoom > 100 ? `${(zoom - 100) * 5}px` : undefined,
                }}
              >
                <div
                  ref={sheetSurfaceRef}
                  onMouseUp={handleSheetSelectionCapture}
                  onTouchEnd={handleSheetSelectionCapture}
                  onClick={handleSheetSurfaceClick}
                  className={`relative bg-white text-stone-900 rounded-md border border-stone-300/90 shadow-sm p-3.5 sm:p-8 space-y-5 sm:space-y-6 ${
                    tool === 'pin' ? 'cursor-copy' : ''
                  }`}
                >
                  {/* Pinned Note Markers Layer */}
                  {docSheetPins.map((pin) => {
                    const pinIndex = docPinnedNotes.findIndex((p) => p.id === pin.id) + 1;
                    return renderPinMarker(pin, pinIndex);
                  })}

                  {/* Official Syllabus Brochure Masthead */}
                  <div className="border-b-2 border-[#135E5A] pb-4 flex flex-col sm:flex-row sm:items-end justify-between gap-2.5 sm:gap-3">
                    <div className="min-w-0">
                      <p className="text-[11px] font-bold tracking-wider uppercase text-[#135E5A]">
                        Official Syllabus &amp; Exam Pattern Brochure · Page 1 of 1
                      </p>
                      <h2 className="mt-1.5 text-base sm:text-xl font-extrabold text-stone-950 leading-snug break-words">
                        {getLocalizedTitle(post)}
                      </h2>
                      <p className="mt-1 text-xs font-medium text-stone-600">
                        {post.organization} · {post.category} · {post.qualification}
                      </p>
                    </div>
                    <div className="text-left sm:text-right text-[11px] font-mono-tabular text-stone-500 shrink-0 break-all sm:break-normal">
                      <p>Brochure Ref: {post.id}</p>
                      <p>Updated: {updatedDateLabel}</p>
                    </div>
                  </div>

                  {/* Section 1: Exam Pattern & Selection Stages */}
                  <section className="space-y-2">
                    <h3 className="text-xs font-bold uppercase tracking-wide text-[#135E5A]">
                      1. Selection Stages &amp; Exam Scheme
                    </h3>
                    <p className="text-sm text-stone-700 leading-relaxed">
                      <HighlightableText text={syllabusBlueprint.examPatternSummary} {...hlProps} />
                    </p>
                    <ol className="mt-2 space-y-1.5 text-xs text-stone-800">
                      {syllabusBlueprint.stages.map((stage, idx) => (
                        <li
                          key={stage}
                          className="flex items-start gap-2 rounded-md border border-stone-200/80 bg-stone-50/70 px-3 py-2"
                        >
                          <span className="font-mono-tabular font-bold text-[#135E5A] shrink-0">
                            0{idx + 1}.
                          </span>
                          <span>
                            <HighlightableText text={stage} {...hlProps} />
                          </span>
                        </li>
                      ))}
                    </ol>
                  </section>

                  {/* Section 2: Marking Scheme & Exam Window */}
                  <section className="rounded-lg border border-stone-200 overflow-hidden">
                    <table className="w-full text-left border-collapse text-xs">
                      <tbody className="divide-y divide-stone-200">
                        <tr>
                          <th className="py-2 px-2.5 sm:py-2.5 sm:px-3.5 bg-stone-50 font-semibold text-stone-600 w-[38%] sm:w-1/3">
                            Duration &amp; Marking
                          </th>
                          <td className="py-2 px-2.5 sm:py-2.5 sm:px-3.5 text-stone-900 break-words">
                            <HighlightableText
                              text={syllabusBlueprint.durationAndMarking}
                              {...hlProps}
                            />
                          </td>
                        </tr>
                        <tr>
                          <th className="py-2 px-2.5 sm:py-2.5 sm:px-3.5 bg-stone-50 font-semibold text-stone-600">
                            Expected Exam Schedule
                          </th>
                          <td className="py-2 px-2.5 sm:py-2.5 sm:px-3.5 font-mono-tabular font-semibold text-stone-900 break-words">
                            <HighlightableText
                              text={post.examDate || 'To be notified on board portal'}
                              {...hlProps}
                            />
                          </td>
                        </tr>
                        <tr>
                          <th className="py-2 px-2.5 sm:py-2.5 sm:px-3.5 bg-stone-50 font-semibold text-stone-600">
                            Minimum Qualification
                          </th>
                          <td className="py-2 px-2.5 sm:py-2.5 sm:px-3.5 text-stone-900 break-words">
                            <HighlightableText
                              text={`${post.qualification}${post.ageLimit ? ` · Age: ${post.ageLimit}` : ''}`}
                              {...hlProps}
                            />
                          </td>
                        </tr>
                      </tbody>
                    </table>
                  </section>

                  {/* Section 3: Subject-Wise Syllabus Breakdown */}
                  <section className="space-y-3">
                    <h3 className="text-xs font-bold uppercase tracking-wide text-[#135E5A]">
                      2. Paper-Wise Syllabus &amp; Core Topics
                    </h3>
                    <div className="space-y-3">
                      {syllabusBlueprint.subjects.map((subject) => (
                        <div
                          key={subject.paper}
                          className="rounded-lg border border-stone-200 overflow-hidden"
                        >
                          <div className="px-3.5 py-2 bg-stone-50 border-b border-stone-200 flex flex-wrap items-center justify-between gap-2 text-xs">
                            <span className="font-bold text-stone-900">
                              <HighlightableText text={subject.paper} {...hlProps} />
                            </span>
                            <span className="font-mono-tabular font-semibold text-[#135E5A]">
                              <HighlightableText text={subject.marksOrWeight} {...hlProps} />
                            </span>
                          </div>
                          <ul className="px-3.5 py-2.5 space-y-1.5 text-xs text-stone-700 list-disc list-inside">
                            {subject.topics.map((topic) => (
                              <li key={topic} className="leading-relaxed">
                                <HighlightableText text={topic} {...hlProps} />
                              </li>
                            ))}
                          </ul>
                        </div>
                      ))}
                    </div>
                  </section>

                  {/* Section 4: Document Checklist & Official Syllabus Source */}
                  <section className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="rounded-lg border border-stone-200 p-4 space-y-2">
                      <h3 className="text-xs font-bold uppercase tracking-wide text-[#135E5A] border-b border-stone-200 pb-1.5">
                        3. Mandatory Documents
                      </h3>
                      <ul className="space-y-1.5 text-xs text-stone-700 list-disc list-inside">
                        {syllabusBlueprint.documentChecklist.map((docItem) => (
                          <li key={docItem}>
                            <HighlightableText text={docItem} {...hlProps} />
                          </li>
                        ))}
                      </ul>
                    </div>

                    <div className="rounded-lg border border-stone-200 p-4 space-y-2">
                      <h3 className="text-xs font-bold uppercase tracking-wide text-[#135E5A] border-b border-stone-200 pb-1.5">
                        4. Verified Board Source
                      </h3>
                      <div className="space-y-2 text-xs">
                        {officialSyllabusUrl && (
                          <div>
                            <span className="block text-stone-500 font-medium">
                              Syllabus / Brochure Source
                            </span>
                            <a
                              href={officialSyllabusUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 font-mono-tabular text-[#0000EE] hover:underline break-all"
                            >
                              <span>{officialSyllabusUrl}</span>
                              <ArrowUpRight className="w-3 h-3 shrink-0" aria-hidden="true" />
                            </a>
                          </div>
                        )}
                        {sanitizePreviewHttpsUrl(post.officialWebsite) && (
                          <div>
                            <span className="block text-stone-500 font-medium">
                              Official Recruiting Board
                            </span>
                            <a
                              href={sanitizePreviewHttpsUrl(post.officialWebsite)}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 font-mono-tabular text-[#0000EE] hover:underline break-all"
                            >
                              <span>{sanitizePreviewHttpsUrl(post.officialWebsite)}</span>
                              <ArrowUpRight className="w-3 h-3 shrink-0" aria-hidden="true" />
                            </a>
                          </div>
                        )}
                      </div>
                    </div>
                  </section>

                  {/* Document Footer */}
                  <footer className="pt-3 border-t border-stone-200 text-[11px] text-stone-500 flex flex-wrap items-center justify-between gap-2">
                    <span>
                      Candidate Advisory: Cross-check topic weightage and post-specific syllabus
                      annexures in the board&apos;s official notification PDF.
                    </span>
                    <span className="font-mono-tabular font-semibold text-[#135E5A]">
                      Indian Stats
                    </span>
                  </footer>
                </div>
              </div>
            </div>
          ) : (
            /* Crisp Official A4 Gazette PDF Document Sheet Preview */
            <div className="p-2 sm:p-6 flex justify-center">
              <div
                className="w-full max-w-[740px] origin-top transition-transform duration-150"
                style={{
                  transform: zoom !== 100 ? `scale(${zoom / 100})` : undefined,
                  marginBottom: zoom > 100 ? `${(zoom - 100) * 5}px` : undefined,
                }}
              >
                <div
                  ref={sheetSurfaceRef}
                  onMouseUp={handleSheetSelectionCapture}
                  onTouchEnd={handleSheetSelectionCapture}
                  onClick={handleSheetSurfaceClick}
                  className={`relative bg-white text-stone-900 rounded-md border border-stone-300/90 shadow-sm p-3.5 sm:p-8 space-y-5 sm:space-y-6 ${
                    tool === 'pin' ? 'cursor-copy' : ''
                  }`}
                >
                  {/* Pinned Note Markers Layer */}
                  {docSheetPins.map((pin) => {
                    const pinIndex = docPinnedNotes.findIndex((p) => p.id === pin.id) + 1;
                    return renderPinMarker(pin, pinIndex);
                  })}

                  {/* Official Gazette Masthead */}
                  <div className="border-b-2 border-[#8B1E24] pb-4 flex flex-col sm:flex-row sm:items-end justify-between gap-2.5 sm:gap-3">
                    <div className="min-w-0">
                      <p className="text-[11px] font-bold tracking-wider uppercase text-[#8B1E24]">
                        Official Recruitment Notification Brief · Page 1 of 1
                      </p>
                      <h2 className="mt-1.5 text-base sm:text-xl font-extrabold text-stone-950 leading-snug break-words">
                        {getLocalizedTitle(post)}
                      </h2>
                      <p className="mt-1 text-xs font-medium text-stone-600">
                        {post.organization} · {post.category} · {post.state}
                      </p>
                    </div>
                    <div className="text-left sm:text-right text-[11px] font-mono-tabular text-stone-500 shrink-0 break-all sm:break-normal">
                      <p>Notice ID: {post.id}</p>
                      <p>Verified: {updatedDateLabel}</p>
                    </div>
                  </div>

                  {/* Section 1: Summary */}
                  <section className="space-y-1.5">
                    <h3 className="text-xs font-bold uppercase tracking-wide text-[#8B1E24]">
                      1. Advertisement Summary
                    </h3>
                    <p className="text-sm text-stone-700 leading-relaxed">
                      <HighlightableText
                        text={
                          getLocalizedSummary(post) ||
                          'Official notification published by the recruiting authority. Review eligibility, schedule, and official portal links below.'
                        }
                        {...hlProps}
                      />
                    </p>
                  </section>

                  {/* Section 2: Important Dates & Fees Grid */}
                  <section className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="rounded-lg border border-stone-200 p-4 space-y-2.5">
                      <h3 className="text-xs font-bold uppercase tracking-wide text-[#8B1E24] border-b border-stone-200 pb-1.5">
                        2. Important Dates
                      </h3>
                      <dl className="space-y-1.5 text-xs">
                        <div className="flex justify-between gap-2">
                          <dt className="text-stone-500">Application Begin</dt>
                          <dd className="font-mono-tabular font-semibold text-stone-900">
                            <HighlightableText text={post.startDate || '—'} {...hlProps} />
                          </dd>
                        </div>
                        <div className="flex justify-between gap-2">
                          <dt className="text-stone-500">{t.lastDateLabel}</dt>
                          <dd className="font-mono-tabular font-semibold text-[#8B1E24]">
                            <HighlightableText text={post.lastDate || '—'} {...hlProps} />
                          </dd>
                        </div>
                        <div className="flex justify-between gap-2">
                          <dt className="text-stone-500">{t.examDateLabel}</dt>
                          <dd className="font-mono-tabular font-medium text-stone-900 text-right">
                            <HighlightableText
                              text={post.examDate || 'To be notified'}
                              {...hlProps}
                            />
                          </dd>
                        </div>
                        <div className="flex justify-between gap-2">
                          <dt className="text-stone-500">Admit Card</dt>
                          <dd className="font-mono-tabular font-medium text-stone-900 text-right">
                            <HighlightableText
                              text={post.admitCardDate || 'Before Exam'}
                              {...hlProps}
                            />
                          </dd>
                        </div>
                      </dl>
                    </div>

                    <div className="rounded-lg border border-stone-200 p-4 space-y-2.5">
                      <h3 className="text-xs font-bold uppercase tracking-wide text-[#8B1E24] border-b border-stone-200 pb-1.5">
                        3. Fee &amp; Age Limit
                      </h3>
                      <dl className="space-y-2 text-xs">
                        <div>
                          <dt className="text-stone-500">Application Fee</dt>
                          <dd className="mt-0.5 font-medium text-stone-900">
                            <HighlightableText
                              text={post.applicationFee || 'Refer to official notification'}
                              {...hlProps}
                            />
                          </dd>
                        </div>
                        <div>
                          <dt className="text-stone-500">Age Limit</dt>
                          <dd className="mt-0.5 font-medium text-stone-900">
                            <HighlightableText
                              text={post.ageLimit || 'As per government recruitment rules'}
                              {...hlProps}
                            />
                          </dd>
                        </div>
                      </dl>
                    </div>
                  </section>

                  {/* Section 3: Vacancy & Eligibility Specification Table */}
                  <section className="space-y-2">
                    <h3 className="text-xs font-bold uppercase tracking-wide text-[#8B1E24]">
                      4. Vacancy &amp; Eligibility
                    </h3>
                    <div className="border border-stone-200 rounded-lg overflow-hidden">
                      <table className="w-full text-left border-collapse text-xs">
                        <tbody className="divide-y divide-stone-200">
                          <tr>
                            <th className="py-2 px-2.5 sm:py-2.5 sm:px-3.5 bg-stone-50 font-semibold text-stone-600 w-[38%] sm:w-1/3">
                              Total Vacancies
                            </th>
                            <td className="py-2 px-2.5 sm:py-2.5 sm:px-3.5 font-mono-tabular font-semibold text-stone-900 break-words">
                              <HighlightableText
                                text={
                                  post.vacancies > 0
                                    ? `${post.vacancies.toLocaleString('en-IN')} Posts`
                                    : 'Eligibility / Admission / Examination Notice'
                                }
                                {...hlProps}
                              />
                            </td>
                          </tr>
                          <tr>
                            <th className="py-2 px-2.5 sm:py-2.5 sm:px-3.5 bg-stone-50 font-semibold text-stone-600">
                              Minimum Qualification
                            </th>
                            <td className="py-2 px-2.5 sm:py-2.5 sm:px-3.5 font-medium text-stone-900 break-words">
                              <HighlightableText text={post.qualification} {...hlProps} />
                            </td>
                          </tr>
                          <tr>
                            <th className="py-2 px-2.5 sm:py-2.5 sm:px-3.5 bg-stone-50 font-semibold text-stone-600">
                              Jurisdiction / State
                            </th>
                            <td className="py-2 px-2.5 sm:py-2.5 sm:px-3.5 text-stone-900 break-words">
                              <HighlightableText text={post.state} {...hlProps} />
                            </td>
                          </tr>
                        </tbody>
                      </table>
                    </div>
                  </section>

                  {/* Section 4: Direct Verified Official Links */}
                  <section className="space-y-2">
                    <h3 className="text-xs font-bold uppercase tracking-wide text-[#8B1E24]">
                      5. Official Portal &amp; Verification Links
                    </h3>
                    <div className="border border-stone-200 rounded-lg divide-y divide-stone-200 text-xs">
                      {[
                        { label: t.applyNow, url: sanitizePreviewHttpsUrl(post.applyUrl) },
                        {
                          label: t.officialNotification,
                          url: sanitizePreviewHttpsUrl(post.notificationUrl),
                        },
                        {
                          label: t.downloadAdmitCard,
                          url: sanitizePreviewHttpsUrl(post.admitCardUrl),
                        },
                        {
                          label: t.officialPortal,
                          url: sanitizePreviewHttpsUrl(post.officialWebsite),
                        },
                      ]
                        .filter((item) => Boolean(item.url))
                        .map((item) => (
                          <div
                            key={item.label}
                            className="px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2"
                          >
                            <span className="font-semibold text-stone-700">{item.label}</span>
                            <a
                              href={item.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 font-mono-tabular text-[#0000EE] hover:underline break-all"
                            >
                              <span>{item.url}</span>
                              <ArrowUpRight className="w-3 h-3 shrink-0" aria-hidden="true" />
                            </a>
                          </div>
                        ))}
                    </div>
                  </section>

                  {/* Document Footer */}
                  <footer className="pt-3 border-t border-stone-200 text-[11px] text-stone-500 flex flex-wrap items-center justify-between gap-2">
                    <span>
                      Candidate Notice: Verify full annexures &amp; reservation rules on the official
                      website before final submission.
                    </span>
                    <span className="font-mono-tabular font-semibold text-[#135E5A]">
                      Indian Stats
                    </span>
                  </footer>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Mobile Bottom-Docked Pinned Note Editor (prevents edge clipping on narrow screens) */}
        {openPin && !showAnnotationsPanel && (
          <div
            data-pin-ui="true"
            onClick={(e) => e.stopPropagation()}
            className="no-print sm:hidden absolute inset-x-2 bottom-2 z-30 rounded-2xl border border-stone-200 dark:border-stone-700 bg-white dark:bg-[#161B22] shadow-2xl p-3 space-y-2.5"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-stone-900 dark:text-stone-100">
                Note #{openPinIndex} · {ANNOTATION_COLOR_META[openPin.color].label}
              </span>
              <div className="flex items-center gap-1.5">
                {COLOR_OPTIONS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() =>
                      updateAnnotations((prev) => ({
                        ...prev,
                        pinnedNotes: prev.pinnedNotes.map((p) =>
                          p.id === openPin.id ? { ...p, color: c } : p
                        ),
                      }))
                    }
                    aria-label={`Set note color to ${ANNOTATION_COLOR_META[c].label}`}
                    className={`w-4.5 h-4.5 rounded-full border cursor-pointer ${
                      ANNOTATION_COLOR_META[c].swatchClass
                    } ${openPin.color === c ? 'ring-2 ring-offset-1 ring-stone-500' : 'opacity-65'}`}
                  />
                ))}
                <button
                  type="button"
                  onClick={() => {
                    updateAnnotations((prev) => ({
                      ...prev,
                      pinnedNotes: prev.pinnedNotes.filter((p) => p.id !== openPin.id),
                    }));
                    setOpenPinId(null);
                  }}
                  aria-label="Delete pinned note"
                  className="p-1.5 rounded-lg text-stone-400 hover:text-rose-600 cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => setOpenPinId(null)}
                  aria-label="Close note editor"
                  className="p-1.5 rounded-lg text-stone-500 hover:text-stone-900 dark:hover:text-stone-100 cursor-pointer"
                >
                  <X className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
            </div>
            <textarea
              rows={2}
              autoFocus
              value={openPin.text}
              maxLength={320}
              onChange={(e) =>
                updateAnnotations((prev) => ({
                  ...prev,
                  pinnedNotes: prev.pinnedNotes.map((p) =>
                    p.id === openPin.id ? { ...p, text: e.target.value } : p
                  ),
                }))
              }
              placeholder="Mark important exam rule, cutoff, or document requirement..."
              aria-label={`Edit pinned note ${openPinIndex}`}
              className="w-full rounded-xl border border-stone-200 dark:border-stone-700 bg-[#FAFAF8] dark:bg-[#0D1117] px-3 py-2 text-sm text-stone-900 dark:text-stone-100 placeholder:text-stone-400 focus:outline-none focus:border-[#8B1E24] resize-none"
            />
          </div>
        )}

        {/* Collapsible Marked Instructions Sidebar */}
        {showAnnotationsPanel && (
          <PdfAnnotationsSidebar
            docKind={activeDoc}
            activeColor={activeColor}
            textHighlights={docTextHighlights}
            pinnedNotes={docPinnedNotes}
            areaHighlights={docAreaHighlights}
            focusedId={focusedAnnotationId}
            onFocusItem={handleFocusAnnotation}
            onUpdateTextHighlightNote={(id, note) =>
              updateAnnotations((prev) => ({
                ...prev,
                textHighlights: prev.textHighlights.map((h) =>
                  h.id === id ? { ...h, note } : h
                ),
              }))
            }
            onUpdateTextHighlightColor={(id, color) =>
              updateAnnotations((prev) => ({
                ...prev,
                textHighlights: prev.textHighlights.map((h) =>
                  h.id === id ? { ...h, color } : h
                ),
              }))
            }
            onDeleteTextHighlight={(id) =>
              updateAnnotations((prev) => ({
                ...prev,
                textHighlights: prev.textHighlights.filter((h) => h.id !== id),
              }))
            }
            onUpdatePinnedNote={(id, text) =>
              updateAnnotations((prev) => ({
                ...prev,
                pinnedNotes: prev.pinnedNotes.map((p) => (p.id === id ? { ...p, text } : p)),
              }))
            }
            onUpdatePinnedNoteColor={(id, color) =>
              updateAnnotations((prev) => ({
                ...prev,
                pinnedNotes: prev.pinnedNotes.map((p) => (p.id === id ? { ...p, color } : p)),
              }))
            }
            onDeletePinnedNote={(id) => {
              updateAnnotations((prev) => ({
                ...prev,
                pinnedNotes: prev.pinnedNotes.filter((p) => p.id !== id),
              }));
              if (openPinId === id) setOpenPinId(null);
            }}
            onUpdateAreaHighlightNote={(id, note) =>
              updateAnnotations((prev) => ({
                ...prev,
                areaHighlights: prev.areaHighlights.map((a) =>
                  a.id === id ? { ...a, note } : a
                ),
              }))
            }
            onDeleteAreaHighlight={(id) =>
              updateAnnotations((prev) => ({
                ...prev,
                areaHighlights: prev.areaHighlights.filter((a) => a.id !== id),
              }))
            }
            onAddQuickNote={handleAddQuickNote}
            onCopySummary={handleCopyAnnotationsSummary}
            onClearAllForDoc={handleClearAllForDoc}
            onClose={() => setShowAnnotationsPanel(false)}
          />
        )}
      </div>
    </div>
  );
};

interface NotificationPdfModalProps {
  post: SarkariPost | null;
  initialDocument?: PdfDocumentKind;
  initialExternalUrl?: string;
  documentLabel?: string;
  onClose: () => void;
  onOpenFullPage?: (post: SarkariPost) => void;
}

export const NotificationPdfModal: React.FC<NotificationPdfModalProps> = ({
  post,
  initialDocument,
  initialExternalUrl,
  documentLabel,
  onClose,
  onOpenFullPage,
}) => {
  const { getLocalizedTitle } = usePortal();
  const [modalDoc, setModalDoc] = useState<PdfDocumentKind>(
    initialDocument ?? (post?.section === 'syllabus' ? 'syllabus' : 'notification')
  );
  const [isFullscreen, setIsFullscreen] = useState(false);

  const modalPostId = post?.id ?? '';
  const modalPostSection = post?.section;
  const isModalOpen = Boolean(post);

  useEffect(() => {
    if (!modalPostId) return;
    setModalDoc(initialDocument ?? (modalPostSection === 'syllabus' ? 'syllabus' : 'notification'));
    setIsFullscreen(false);
  }, [modalPostId, modalPostSection, initialDocument]);

  useEffect(() => {
    if (!isModalOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [isModalOpen, onClose]);

  if (!post) return null;

  const headerKicker =
    documentLabel ||
    (modalDoc === 'syllabus'
      ? `Syllabus & Exam Pattern Brochure · ${post.organization}`
      : `Official Notification Document · ${post.organization}`);

  return (
    <div
      className={`fixed inset-0 z-50 no-print flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-xs ${
        isFullscreen ? 'p-0 sm:p-2.5' : 'p-0 sm:p-5'
      }`}
      role="dialog"
      aria-modal="true"
      aria-labelledby="pdf-modal-title"
      onClick={onClose}
    >
      <div
        className={`animate-sheet-up sm:animate-modal-in w-full rounded-t-3xl sm:rounded-2xl border-t sm:border border-stone-200 dark:border-stone-800 bg-white dark:bg-[#11161D] shadow-2xl overflow-hidden flex flex-col pb-safe sm:pb-0 transition-[max-width,height] duration-150 ${
          isFullscreen
            ? 'sm:max-w-[96vw] h-[96dvh] sm:h-[94vh]'
            : 'sm:max-w-5xl xl:max-w-6xl h-[94dvh] sm:h-[88vh]'
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-3.5 sm:px-5 pt-2 pb-2.5 sm:py-3.5 border-b border-stone-200/80 dark:border-stone-800 shrink-0">
          <div
            aria-hidden="true"
            className="sm:hidden w-10 h-1 rounded-full bg-stone-300 dark:bg-stone-700 mx-auto mb-2"
          />
          <div className="flex items-center justify-between gap-2.5 sm:gap-3">
            <div className="min-w-0">
              <p
                className={`text-[11px] font-semibold truncate ${
                  modalDoc === 'syllabus'
                    ? 'text-[#135E5A] dark:text-teal-400'
                    : 'text-[#8B1E24] dark:text-[#F87171]'
                }`}
              >
                {headerKicker}
              </p>
              <h2
                id="pdf-modal-title"
                className="text-sm sm:text-base font-bold text-stone-900 dark:text-stone-100 truncate"
              >
                {getLocalizedTitle(post)}
              </h2>
            </div>

            <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
              {onOpenFullPage && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenFullPage(post);
                  }}
                  className="inline-flex items-center gap-1 rounded-xl sm:rounded-lg border border-stone-200 dark:border-stone-700 px-2.5 sm:px-3 min-h-[38px] sm:min-h-0 sm:py-1.5 text-xs font-medium text-stone-700 dark:text-stone-200 hover:border-stone-400 active:scale-95 transition-all cursor-pointer whitespace-nowrap shrink-0"
                >
                  <span>Full Page</span>
                  <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              )}
              <button
                type="button"
                onClick={() => setIsFullscreen((v) => !v)}
                aria-label={isFullscreen ? 'Restore modal size' : 'Expand PDF modal'}
                className="hidden sm:inline-flex w-8 h-8 items-center justify-center rounded-lg border border-stone-200 dark:border-stone-700 text-stone-500 hover:text-stone-900 dark:hover:text-stone-100 hover:bg-stone-100 dark:hover:bg-stone-800 transition-colors cursor-pointer"
              >
                {isFullscreen ? (
                  <Minimize2 className="w-3.5 h-3.5" aria-hidden="true" />
                ) : (
                  <Maximize2 className="w-3.5 h-3.5" aria-hidden="true" />
                )}
              </button>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close PDF preview"
                className="w-10 h-10 sm:w-8 sm:h-8 inline-flex items-center justify-center rounded-xl sm:rounded-lg text-stone-500 hover:text-stone-900 dark:hover:text-stone-100 hover:bg-stone-100 dark:hover:bg-stone-800 active:scale-95 transition-all cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>

        <div className="p-0 sm:p-3.5 flex-1 min-h-0 flex flex-col">
          <NotificationPdfPreviewer
            post={post}
            compact
            inModal
            initialDocument={initialDocument}
            initialExternalUrl={initialExternalUrl}
            documentLabel={documentLabel}
            onDocumentChange={setModalDoc}
          />
        </div>
      </div>
    </div>
  );
};
