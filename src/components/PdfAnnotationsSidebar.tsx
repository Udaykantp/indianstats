import React, { useState } from 'react';
import {
  Check,
  Copy,
  Highlighter,
  Plus,
  StickyNote,
  Trash2,
  X,
} from 'lucide-react';
import {
  ANNOTATION_COLOR_META,
  AnnotationColor,
  AnnotationDocKind,
  PdfAreaHighlight,
  PdfPinnedNote,
  PdfTextHighlight,
} from '../utils/pdfAnnotations';

interface PdfAnnotationsSidebarProps {
  docKind: AnnotationDocKind;
  activeColor: AnnotationColor;
  textHighlights: PdfTextHighlight[];
  pinnedNotes: PdfPinnedNote[];
  areaHighlights: PdfAreaHighlight[];
  focusedId: string | null;
  onFocusItem: (id: string) => void;
  onUpdateTextHighlightNote: (id: string, note: string) => void;
  onUpdateTextHighlightColor: (id: string, color: AnnotationColor) => void;
  onDeleteTextHighlight: (id: string) => void;
  onUpdatePinnedNote: (id: string, text: string) => void;
  onUpdatePinnedNoteColor: (id: string, color: AnnotationColor) => void;
  onDeletePinnedNote: (id: string) => void;
  onUpdateAreaHighlightNote: (id: string, note: string) => void;
  onDeleteAreaHighlight: (id: string) => void;
  onAddQuickNote: (text: string, color: AnnotationColor) => void;
  onCopySummary: () => Promise<void>;
  onClearAllForDoc: () => void;
  onClose: () => void;
}

const COLOR_OPTIONS: AnnotationColor[] = ['amber', 'emerald', 'rose'];

export const PdfAnnotationsSidebar: React.FC<PdfAnnotationsSidebarProps> = ({
  docKind,
  activeColor,
  textHighlights,
  pinnedNotes,
  areaHighlights,
  focusedId,
  onFocusItem,
  onUpdateTextHighlightNote,
  onUpdateTextHighlightColor,
  onDeleteTextHighlight,
  onUpdatePinnedNote,
  onUpdatePinnedNoteColor,
  onDeletePinnedNote,
  onUpdateAreaHighlightNote,
  onDeleteAreaHighlight,
  onAddQuickNote,
  onCopySummary,
  onClearAllForDoc,
  onClose,
}) => {
  const [colorFilter, setColorFilter] = useState<AnnotationColor | 'all'>('all');
  const [quickNoteText, setQuickNoteText] = useState('');
  const [confirmClear, setConfirmClear] = useState(false);
  const [copiedSummary, setCopiedSummary] = useState(false);

  const totalCount = textHighlights.length + pinnedNotes.length + areaHighlights.length;

  const filteredHighlights =
    colorFilter === 'all'
      ? textHighlights
      : textHighlights.filter((h) => h.color === colorFilter);
  const filteredPins =
    colorFilter === 'all' ? pinnedNotes : pinnedNotes.filter((p) => p.color === colorFilter);
  const filteredAreas =
    colorFilter === 'all'
      ? areaHighlights
      : areaHighlights.filter((a) => a.color === colorFilter);

  const visibleCount = filteredHighlights.length + filteredPins.length + filteredAreas.length;

  const handleQuickAddSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = quickNoteText.trim();
    if (!cleaned) return;
    onAddQuickNote(cleaned, activeColor);
    setQuickNoteText('');
  };

  const handleCopyClick = async () => {
    await onCopySummary();
    setCopiedSummary(true);
    window.setTimeout(() => setCopiedSummary(false), 1800);
  };

  return (
    <aside
      aria-label="Marked Exam Instructions and Notes"
      className="no-print absolute inset-0 z-30 md:static md:inset-auto md:z-auto w-full md:w-[300px] lg:w-[320px] shrink-0 md:border-l border-stone-200/90 dark:border-stone-800 bg-white dark:bg-[#11161D] flex flex-col min-h-0"
    >
      {/* Header */}
      <div className="px-3.5 py-2.5 border-b border-stone-200/80 dark:border-stone-800 flex items-center justify-between gap-2 shrink-0">
        <div className="min-w-0">
          <h3 className="text-xs font-bold text-stone-900 dark:text-stone-100 truncate">
            Marked Instructions
          </h3>
          <p className="text-[11px] font-mono-tabular text-stone-500 dark:text-stone-400">
            {totalCount} saved · {docKind === 'syllabus' ? 'Syllabus' : 'Notice'}
          </p>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {totalCount > 0 && (
            <button
              type="button"
              onClick={() => void handleCopyClick()}
              title="Copy all marked instructions"
              className="inline-flex items-center gap-1 rounded-lg border border-stone-200 dark:border-stone-700 px-2.5 sm:px-2 min-h-[36px] sm:min-h-0 sm:py-1 text-xs sm:text-[11px] font-medium text-stone-700 dark:text-stone-200 hover:border-stone-400 transition-colors cursor-pointer whitespace-nowrap"
            >
              {copiedSummary ? (
                <Check className="w-3.5 h-3.5 sm:w-3 sm:h-3 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
              ) : (
                <Copy className="w-3.5 h-3.5 sm:w-3 sm:h-3" aria-hidden="true" />
              )}
              <span>{copiedSummary ? 'Copied' : 'Copy'}</span>
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label="Close annotations panel"
            className="w-9 h-9 sm:w-7 sm:h-7 inline-flex items-center justify-center rounded-lg text-stone-500 hover:text-stone-900 dark:hover:text-stone-100 hover:bg-stone-100 dark:hover:bg-stone-800 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4 sm:w-3.5 sm:h-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Color Filter Strip */}
      <div className="px-3.5 py-2 border-b border-stone-100 dark:border-stone-800/80 flex items-center gap-1.5 overflow-x-auto no-scrollbar shrink-0">
        <button
          type="button"
          aria-pressed={colorFilter === 'all'}
          onClick={() => setColorFilter('all')}
          className={`px-2.5 sm:px-2 min-h-[34px] sm:min-h-0 sm:py-1 rounded-md text-xs sm:text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
            colorFilter === 'all'
              ? 'bg-stone-900 text-white dark:bg-stone-100 dark:text-stone-950'
              : 'text-stone-500 dark:text-stone-400 hover:bg-stone-100 dark:hover:bg-stone-800'
          }`}
        >
          All ({totalCount})
        </button>
        {COLOR_OPTIONS.map((c) => {
          const count =
            textHighlights.filter((h) => h.color === c).length +
            pinnedNotes.filter((p) => p.color === c).length +
            areaHighlights.filter((a) => a.color === c).length;
          return (
            <button
              key={c}
              type="button"
              aria-pressed={colorFilter === c}
              onClick={() => setColorFilter((prev) => (prev === c ? 'all' : c))}
              className={`inline-flex items-center gap-1.5 px-2.5 sm:px-2 min-h-[34px] sm:min-h-0 sm:py-1 rounded-md text-xs sm:text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                colorFilter === c
                  ? 'bg-stone-200/90 text-stone-950 dark:bg-stone-800 dark:text-white'
                  : 'text-stone-600 dark:text-stone-400 hover:bg-stone-100 dark:hover:bg-stone-800/70'
              }`}
            >
              <span
                aria-hidden="true"
                className={`w-2.5 h-2.5 rounded-full border ${ANNOTATION_COLOR_META[c].swatchClass}`}
              />
              <span className="font-mono-tabular">{count}</span>
            </button>
          );
        })}
      </div>

      {/* Quick Exam Instruction Note Form */}
      <form
        onSubmit={handleQuickAddSubmit}
        className="px-3.5 py-2.5 border-b border-stone-100 dark:border-stone-800/80 bg-[#FAFAF8] dark:bg-[#0D1117] flex items-center gap-2 shrink-0"
      >
        <input
          type="text"
          value={quickNoteText}
          onChange={(e) => setQuickNoteText(e.target.value)}
          maxLength={240}
          placeholder="Add exam instruction reminder..."
          aria-label="Add exam instruction reminder"
          className="flex-1 min-w-0 h-10 sm:h-8 rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-[#161B22] px-2.5 text-sm sm:text-xs text-stone-900 dark:text-stone-100 placeholder:text-stone-400 focus:outline-none focus:border-[#8B1E24] dark:focus:border-[#F87171]"
        />
        <button
          type="submit"
          disabled={!quickNoteText.trim()}
          aria-label="Save note"
          className="h-10 sm:h-8 px-3 sm:px-2.5 inline-flex items-center justify-center gap-1 rounded-lg bg-[#8B1E24] hover:bg-[#73171D] dark:bg-[#C8373E] text-white text-xs font-semibold disabled:opacity-40 transition-colors cursor-pointer shrink-0"
        >
          <Plus className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Add</span>
        </button>
      </form>

      {/* Annotations Feed */}
      <div className="flex-1 min-h-0 overflow-y-auto p-3 space-y-2.5">
        {visibleCount === 0 ? (
          <div className="py-6 px-3 text-center space-y-2">
            <Highlighter className="w-6 h-6 text-stone-300 dark:text-stone-600 mx-auto" aria-hidden="true" />
            <p className="text-xs font-semibold text-stone-700 dark:text-stone-200">
              {totalCount === 0 ? 'No instructions marked yet' : 'No notes match this color'}
            </p>
            <p className="text-[11px] text-stone-500 dark:text-stone-400 leading-relaxed">
              {totalCount === 0
                ? 'Choose Highlight to mark key dates or clauses, or Pin Note to drop numbered reminders directly on the document.'
                : 'Switch to All to see your other saved highlights and notes.'}
            </p>
          </div>
        ) : (
          <>
            {/* Text Highlights */}
            {filteredHighlights.map((hl) => {
              const meta = ANNOTATION_COLOR_META[hl.color];
              const isFocused = focusedId === hl.id;
              return (
                <div
                  key={hl.id}
                  onClick={() => onFocusItem(hl.id)}
                  className={`rounded-xl border p-2.5 space-y-2 transition-colors cursor-pointer ${
                    isFocused
                      ? `${meta.borderTintClass} bg-stone-50 dark:bg-[#161D27]`
                      : 'border-stone-200/80 dark:border-stone-800 bg-white dark:bg-[#141A22] hover:border-stone-300 dark:hover:border-stone-700'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <span className="inline-flex items-center gap-1.5 font-semibold text-stone-700 dark:text-stone-300">
                      <Highlighter className="w-3 h-3 shrink-0" aria-hidden="true" />
                      <span>{meta.label}</span>
                    </span>
                    <div
                      className="flex items-center gap-1.5 sm:gap-1"
                      onClick={(e) => e.stopPropagation()}
                    >
                      {COLOR_OPTIONS.map((c) => (
                        <button
                          key={c}
                          type="button"
                          onClick={() => onUpdateTextHighlightColor(hl.id, c)}
                          aria-label={`Change highlight color to ${ANNOTATION_COLOR_META[c].label}`}
                          className={`w-4 h-4 sm:w-3.5 sm:h-3.5 rounded-full border cursor-pointer transition-transform ${
                            ANNOTATION_COLOR_META[c].swatchClass
                          } ${hl.color === c ? 'ring-2 ring-offset-1 ring-stone-500 scale-110' : 'opacity-65 hover:opacity-100'}`}
                        />
                      ))}
                      <button
                        type="button"
                        onClick={() => onDeleteTextHighlight(hl.id)}
                        aria-label="Delete highlight"
                        className="ml-1 p-1.5 sm:p-1 rounded text-stone-400 hover:text-rose-600 dark:hover:text-rose-400 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4 sm:w-3.5 sm:h-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </div>

                  <p className="text-xs leading-relaxed text-stone-800 dark:text-stone-200 break-words">
                    <mark className={meta.markClass}>{hl.quote}</mark>
                  </p>

                  <input
                    type="text"
                    value={hl.note}
                    onClick={(e) => e.stopPropagation()}
                    onChange={(e) => onUpdateTextHighlightNote(hl.id, e.target.value)}
                    maxLength={240}
                    placeholder="Add note to this highlight..."
                    aria-label="Highlight note"
                    className="w-full h-9 sm:h-7 rounded-md border border-stone-200/80 dark:border-stone-700/80 bg-[#FAFAF8] dark:bg-[#0D1117] px-2.5 sm:px-2 text-xs sm:text-[11px] text-stone-800 dark:text-stone-200 placeholder:text-stone-400 focus:outline-none focus:border-[#8B1E24] dark:focus:border-[#F87171]"
                  />
                </div>
              );
            })}

            {/* Pinned Notes */}
            {filteredPins.map((pin) => {
              const pinIndex = pinnedNotes.findIndex((p) => p.id === pin.id) + 1;
              const meta = ANNOTATION_COLOR_META[pin.color];
              const isFocused = focusedId === pin.id;
              return (
                <div
                  key={pin.id}
                  onClick={() => onFocusItem(pin.id)}
                  className={`rounded-xl border p-2.5 space-y-2 transition-colors cursor-pointer ${
                    isFocused
                      ? `${meta.borderTintClass} bg-stone-50 dark:bg-[#161D27]`
                      : 'border-stone-200/80 dark:border-stone-800 bg-white dark:bg-[#141A22] hover:border-stone-300 dark:hover:border-stone-700'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <span className="inline-flex items-center gap-1.5 font-semibold text-stone-700 dark:text-stone-300">
                      <span
                        className={`w-4 h-4 rounded-full inline-flex items-center justify-center text-[10px] font-bold font-mono-tabular ${meta.pinClass}`}
                      >
                        {pinIndex}
                      </span>
                      <StickyNote className="w-3 h-3 shrink-0" aria-hidden="true" />
                      <span>Pinned Note</span>
                    </span>
                    <div
                      className="flex items-center gap-1.5 sm:gap-1"
                      onClick={(e) => e.stopPropagation()}
                    >
                      {COLOR_OPTIONS.map((c) => (
                        <button
                          key={c}
                          type="button"
                          onClick={() => onUpdatePinnedNoteColor(pin.id, c)}
                          aria-label={`Change pin color to ${ANNOTATION_COLOR_META[c].label}`}
                          className={`w-4 h-4 sm:w-3.5 sm:h-3.5 rounded-full border cursor-pointer transition-transform ${
                            ANNOTATION_COLOR_META[c].swatchClass
                          } ${pin.color === c ? 'ring-2 ring-offset-1 ring-stone-500 scale-110' : 'opacity-65 hover:opacity-100'}`}
                        />
                      ))}
                      <button
                        type="button"
                        onClick={() => onDeletePinnedNote(pin.id)}
                        aria-label="Delete pinned note"
                        className="ml-1 p-1.5 sm:p-1 rounded text-stone-400 hover:text-rose-600 dark:hover:text-rose-400 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4 sm:w-3.5 sm:h-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </div>

                  <textarea
                    rows={2}
                    value={pin.text}
                    onClick={(e) => e.stopPropagation()}
                    onChange={(e) => onUpdatePinnedNote(pin.id, e.target.value)}
                    maxLength={320}
                    placeholder="Write exam instruction reminder..."
                    aria-label={`Pinned note ${pinIndex}`}
                    className="w-full rounded-md border border-stone-200/80 dark:border-stone-700/80 bg-[#FAFAF8] dark:bg-[#0D1117] px-2.5 sm:px-2 py-2 sm:py-1.5 text-sm sm:text-xs text-stone-900 dark:text-stone-100 placeholder:text-stone-400 focus:outline-none focus:border-[#8B1E24] dark:focus:border-[#F87171] resize-none"
                  />
                </div>
              );
            })}

            {/* External PDF Highlight Regions */}
            {filteredAreas.map((area, idx) => {
              const meta = ANNOTATION_COLOR_META[area.color];
              const isFocused = focusedId === area.id;
              return (
                <div
                  key={area.id}
                  onClick={() => onFocusItem(area.id)}
                  className={`rounded-xl border p-2.5 space-y-2 transition-colors cursor-pointer ${
                    isFocused
                      ? `${meta.borderTintClass} bg-stone-50 dark:bg-[#161D27]`
                      : 'border-stone-200/80 dark:border-stone-800 bg-white dark:bg-[#141A22] hover:border-stone-300 dark:hover:border-stone-700'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <span className="inline-flex items-center gap-1.5 font-semibold text-stone-700 dark:text-stone-300">
                      <span
                        aria-hidden="true"
                        className={`w-2.5 h-2.5 rounded-xs border ${meta.swatchClass}`}
                      />
                      <span>PDF Highlight #{idx + 1}</span>
                    </span>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onDeleteAreaHighlight(area.id);
                      }}
                      aria-label="Delete highlighted region"
                      className="p-1.5 sm:p-1 rounded text-stone-400 hover:text-rose-600 dark:hover:text-rose-400 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4 sm:w-3.5 sm:h-3.5" aria-hidden="true" />
                    </button>
                  </div>

                  <input
                    type="text"
                    value={area.note}
                    onClick={(e) => e.stopPropagation()}
                    onChange={(e) => onUpdateAreaHighlightNote(area.id, e.target.value)}
                    maxLength={240}
                    placeholder="Label this highlighted PDF area..."
                    aria-label={`PDF Highlight ${idx + 1} note`}
                    className="w-full h-9 sm:h-7 rounded-md border border-stone-200/80 dark:border-stone-700/80 bg-[#FAFAF8] dark:bg-[#0D1117] px-2.5 sm:px-2 text-xs sm:text-[11px] text-stone-800 dark:text-stone-200 placeholder:text-stone-400 focus:outline-none focus:border-[#8B1E24] dark:focus:border-[#F87171]"
                  />
                </div>
              );
            })}
          </>
        )}
      </div>

      {/* Footer Clear Action */}
      {totalCount > 0 && (
        <div className="px-3.5 py-2 border-t border-stone-200/80 dark:border-stone-800 bg-[#FAFAF8] dark:bg-[#0D1117] flex items-center justify-between gap-2 text-[11px] shrink-0">
          <span className="text-stone-500 dark:text-stone-400">Saved locally &amp; in PDF export</span>
          {confirmClear ? (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  onClearAllForDoc();
                  setConfirmClear(false);
                }}
                className="font-bold text-rose-600 dark:text-rose-400 hover:underline cursor-pointer"
              >
                Confirm Clear
              </button>
              <button
                type="button"
                onClick={() => setConfirmClear(false)}
                className="text-stone-500 hover:text-stone-900 dark:hover:text-stone-100 cursor-pointer"
              >
                Cancel
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmClear(true)}
              className="font-medium text-stone-500 hover:text-rose-600 dark:hover:text-rose-400 transition-colors cursor-pointer"
            >
              Clear All
            </button>
          )}
        </div>
      )}
    </aside>
  );
};
