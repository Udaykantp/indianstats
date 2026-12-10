/**
 * Safe clipboard helper with legacy textarea fallback for sandboxed iframes
 * where navigator.clipboard.writeText may be blocked by Permissions-Policy.
 */
export async function copyTextToClipboard(text: string): Promise<boolean> {
  if (!text) return false;

  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fall back to execCommand below
    }
  }

  if (typeof document === 'undefined') return false;
  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.top = '-9999px';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

/**
 * Formats a Unix epoch timestamp (ms) into YYYY-MM-DD without ever throwing
 * RangeError or rendering invalid/1970 epoch dates.
 */
export function formatSafeIsoDate(ms: number | null | undefined, fallback = '—'): string {
  if (typeof ms !== 'number' || !Number.isFinite(ms) || ms <= 0 || ms > 8.64e15) {
    return fallback;
  }
  try {
    return new Date(ms).toISOString().slice(0, 10);
  } catch {
    return fallback;
  }
}
