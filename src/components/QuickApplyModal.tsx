import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowUpRight,
  Check,
  CheckCircle2,
  Copy,
  FileText,
  Globe,
  Loader2,
  RefreshCw,
  ShieldCheck,
  X,
} from 'lucide-react';
import { SarkariPost } from '../types/portal';
import { usePortal } from '../contexts/PortalContext';
import { getPostPath } from '../utils/routes';
import {
  QuickApplyValidationOutcome,
  validateQuickApplyTarget,
} from '../utils/officialLinks';
import { copyTextToClipboard } from '../utils/safeHelpers';

interface QuickApplyModalProps {
  post: SarkariPost | null;
  onClose: () => void;
}

export const QuickApplyModal: React.FC<QuickApplyModalProps> = ({ post, onClose }) => {
  const { getLocalizedTitle, t, pushToast } = usePortal();

  const [checking, setChecking] = useState(false);
  const [outcome, setOutcome] = useState<QuickApplyValidationOutcome | null>(null);
  const [copied, setCopied] = useState(false);

  const requestIdRef = useRef(0);
  const copyTimerRef = useRef<number | null>(null);

  const runValidation = useCallback(async (targetPost: SarkariPost) => {
    const reqId = ++requestIdRef.current;
    setChecking(true);
    setOutcome(null);
    setCopied(false);
    const result = await validateQuickApplyTarget(targetPost);
    if (requestIdRef.current !== reqId) return;
    setOutcome(result);
    setChecking(false);
  }, []);

  const postRef = useRef(post);
  postRef.current = post;
  const activePostId = post?.id ?? null;

  useEffect(() => {
    const target = postRef.current;
    if (!activePostId || !target) {
      requestIdRef.current += 1;
      setOutcome(null);
      setChecking(false);
      setCopied(false);
      return;
    }

    void runValidation(target);

    return () => {
      requestIdRef.current += 1;
    };
  }, [activePostId, runValidation]);

  useEffect(() => {
    if (!activePostId) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activePostId, onClose]);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  if (!post) return null;

  const actionLabel =
    post.section === 'result'
      ? 'Open Official Result'
      : post.section === 'admit_card'
        ? t.downloadAdmitCard
        : post.section === 'answer_key'
          ? 'Open Answer Key'
          : post.section === 'syllabus'
            ? 'Open Official Syllabus'
            : 'Proceed to Official Portal';

  const handleCopyUrl = async () => {
    if (!outcome?.targetUrl) return;
    const ok = await copyTextToClipboard(outcome.targetUrl);
    if (ok) {
      setCopied(true);
      pushToast('Verified URL copied', outcome.targetUrl, 'success');
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
      copyTimerRef.current = window.setTimeout(() => setCopied(false), 2000);
    } else {
      pushToast('Verified URL ready', outcome.targetUrl, 'info');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 no-print flex items-end sm:items-center justify-center bg-black/55 backdrop-blur-xs p-0 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="quick-apply-title"
      onClick={onClose}
    >
      <div
        className="animate-sheet-up sm:animate-modal-in w-full sm:max-w-lg max-h-[90dvh] flex flex-col rounded-t-3xl sm:rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-[#11161D] shadow-2xl overflow-hidden pb-safe sm:pb-0"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Institutional Header with Mobile Bottom-Sheet Drag Handle */}
        <div className="bg-[#8C0101] dark:bg-[#7F1D1D] px-4 sm:px-5 pt-2.5 pb-3.5 sm:py-3.5 text-white shrink-0">
          <div
            aria-hidden="true"
            className="sm:hidden w-10 h-1.5 rounded-full bg-white/35 mx-auto mb-2.5"
          />
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 min-w-0">
              <ShieldCheck className="w-4 h-4 shrink-0 text-white/90" aria-hidden="true" />
              <span className="font-display text-sm font-extrabold tracking-tight truncate">
                Quick Apply · Link Verification
              </span>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Quick Apply"
              className="p-1.5 rounded-md text-white/80 hover:text-white hover:bg-black/20 transition-colors cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="p-4 sm:p-5 space-y-4 overflow-y-auto">
          {/* Post Summary */}
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wide text-[#8C0101] dark:text-[#F87171]">
              {post.organization} · {post.state}
            </p>
            <h2
              id="quick-apply-title"
              className="mt-1 text-base font-bold text-stone-900 dark:text-stone-100 leading-snug"
            >
              {getLocalizedTitle(post)}
            </h2>
            <p className="mt-1 text-xs font-mono-tabular text-stone-500 dark:text-stone-400">
              {post.vacancies > 0
                ? `${post.vacancies.toLocaleString('en-IN')} ${t.vacanciesLabel}`
                : post.category}
              {post.lastDate ? ` · ${t.lastDateLabel}: ${post.lastDate}` : ''}
            </p>
          </div>

          {/* Live Extraction & Validation State */}
          {checking || !outcome ? (
            <div className="rounded-xl border border-stone-200 dark:border-stone-800 bg-[#FAFAF8] dark:bg-[#0D1117] p-5 flex items-center gap-3.5">
              <Loader2
                className="w-5 h-5 animate-spin text-[#8C0101] dark:text-[#F87171] shrink-0"
                aria-hidden="true"
              />
              <div className="min-w-0">
                <p className="text-sm font-semibold text-stone-900 dark:text-stone-100">
                  Extracting &amp; validating official application URL…
                </p>
                <p className="mt-0.5 text-xs text-stone-500 dark:text-stone-400">
                  Checking HTTPS protocol, domain authenticity, and portal reachability.
                </p>
              </div>
            </div>
          ) : outcome.status === 'invalid' ? (
            <div className="rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50/70 dark:bg-red-950/25 p-4 space-y-2">
              <div className="flex items-start gap-2.5">
                <AlertTriangle
                  className="w-4 h-4 text-red-700 dark:text-red-400 shrink-0 mt-0.5"
                  aria-hidden="true"
                />
                <div className="min-w-0">
                  <p className="text-xs font-bold text-red-900 dark:text-red-200">
                    Direct Link Unavailable
                  </p>
                  <p className="mt-0.5 text-xs text-red-800/90 dark:text-red-300/90 leading-relaxed">
                    {outcome.message}
                  </p>
                </div>
              </div>
            </div>
          ) : (
            <div className="rounded-xl border border-stone-200/90 dark:border-stone-800 bg-[#FAFAF8] dark:bg-[#0D1117] p-4 space-y-3">
              {/* Verification Outcome Banner */}
              <div className="flex items-start gap-2.5">
                {outcome.status === 'verified' || outcome.status === 'fallback_verified' ? (
                  <CheckCircle2
                    className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0 mt-0.5"
                    aria-hidden="true"
                  />
                ) : (
                  <Globe
                    className="w-4 h-4 text-[#0B38A8] dark:text-blue-400 shrink-0 mt-0.5"
                    aria-hidden="true"
                  />
                )}
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-bold text-stone-900 dark:text-stone-100">
                    {outcome.status === 'verified'
                      ? 'Verified Official Portal Ready'
                      : outcome.status === 'fallback_verified'
                        ? 'Auto-Switched to Verified Official Portal'
                        : 'Valid Official HTTPS Link Ready'}
                  </p>
                  <p className="mt-0.5 text-xs text-stone-600 dark:text-stone-300 leading-relaxed">
                    {outcome.message}
                  </p>
                </div>
              </div>

              {/* Extracted Destination Details */}
              <div className="rounded-lg border border-stone-200/80 dark:border-stone-800 bg-white dark:bg-[#11161D] px-3.5 py-2.5 space-y-1">
                <div className="flex items-center justify-between gap-2 text-[11px]">
                  <span className="font-semibold text-stone-500 dark:text-stone-400">
                    {outcome.sourceLabel}
                  </span>
                  <span className="font-mono-tabular font-semibold text-emerald-700 dark:text-emerald-400">
                    {outcome.isHttps ? 'HTTPS' : 'HTTP'}
                    {outcome.isOfficialDomain ? ' · Official Govt/Edu' : ''}
                  </span>
                </div>
                <p className="text-xs font-mono-tabular text-[#0B38A8] dark:text-blue-400 break-all">
                  {outcome.targetUrl}
                </p>
              </div>

              {/* Primary Validated Navigation Link (Native Anchor - Iframe & Popup-Safe) */}
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <a
                  href={outcome.targetUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={onClose}
                  className="flex-1 inline-flex items-center justify-center gap-2 rounded-lg bg-[#8C0101] hover:bg-[#73171D] dark:bg-[#C8373E] dark:hover:bg-[#B12E34] px-4 py-2.5 text-xs sm:text-sm font-semibold text-white transition-colors whitespace-nowrap"
                >
                  <span>{actionLabel}</span>
                  <ArrowUpRight className="w-4 h-4 shrink-0" aria-hidden="true" />
                </a>

                <button
                  type="button"
                  onClick={() => void handleCopyUrl()}
                  aria-label="Copy verified official URL"
                  className="inline-flex items-center gap-1.5 rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-[#161B22] px-3 py-2.5 text-xs font-medium text-stone-700 dark:text-stone-200 hover:border-stone-400 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  {copied ? (
                    <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                  )}
                  <span>{copied ? 'Copied' : 'Copy'}</span>
                </button>
              </div>

              {/* Optional Alternate Official Link */}
              {outcome.fallbackCandidate && (
                <div className="pt-2 border-t border-stone-200/70 dark:border-stone-800/80 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="text-stone-500 dark:text-stone-400">
                    Alternate link ({outcome.fallbackCandidate.sourceLabel}):
                  </span>
                  <a
                    href={outcome.fallbackCandidate.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 font-semibold text-[#0B38A8] dark:text-blue-400 hover:underline underline-offset-2"
                  >
                    <span>{outcome.fallbackCandidate.host}</span>
                    <ArrowUpRight className="w-3 h-3" aria-hidden="true" />
                  </a>
                </div>
              )}
            </div>
          )}

          {/* Footer Utilities */}
          <div className="pt-2 border-t border-stone-100 dark:border-stone-800/80 flex flex-wrap items-center justify-between gap-2 text-xs">
            <Link
              to={getPostPath(post.id, post.section === 'admit_card')}
              onClick={onClose}
              className="inline-flex items-center gap-1.5 font-semibold text-stone-700 dark:text-stone-200 hover:text-[#8C0101] dark:hover:text-[#F87171] transition-colors"
            >
              <FileText className="w-3.5 h-3.5" aria-hidden="true" />
              <span>View Full Notice Details</span>
            </Link>

            <button
              type="button"
              disabled={checking}
              onClick={() => void runValidation(post)}
              className="inline-flex items-center gap-1.5 text-stone-500 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-100 disabled:opacity-45 transition-colors cursor-pointer"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${checking ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              <span>Re-check Link</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
