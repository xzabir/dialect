// Browser download helpers for exporter output.
//
// Both functions are thin wrappers around an object URL and a temporary
// anchor. They throw a plain error outside the browser rather than
// failing silently, so server-side callers find out immediately.

/** Keep the file name a name: no paths, no control characters. */
function safeFilename(filename: string): string {
  const base = filename.split(/[\\/]/).pop() ?? '';
  const cleaned = [...base]
    .filter((ch) => ch.charCodeAt(0) > 0x1f && ch.charCodeAt(0) !== 0x7f)
    .join('')
    .trim();
  return cleaned || 'dialect-export';
}

/**
 * Download a Blob as a file.
 *
 * The object URL is revoked after the click has had a chance to start
 * the download.
 */
export function downloadBlob(filename: string, blob: Blob): void {
  if (
    typeof document === 'undefined' ||
    typeof URL === 'undefined' ||
    typeof URL.createObjectURL !== 'function'
  ) {
    throw new Error('downloadBlob needs a browser environment');
  }
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = safeFilename(filename);
  anchor.style.display = 'none';
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 0);
}

/**
 * Download text as a file. Pass a MIME type to match the exporter:
 * "text/css" for CSS variables, "application/json" for design tokens,
 * "image/svg+xml" for SVG, "text/typescript" for a Tailwind theme.
 */
export function downloadText(
  filename: string,
  text: string,
  mimeType = 'text/plain;charset=utf-8',
): void {
  downloadBlob(filename, new Blob([text], { type: mimeType }));
}
