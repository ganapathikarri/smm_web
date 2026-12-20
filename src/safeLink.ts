/** Render text instead of a link if stored or provider-supplied data is unsafe. */
export function safeLink(raw: string | null | undefined): string | undefined {
  if (!raw || !/^https?:\/\//i.test(raw) || /[\u0000-\u0020\u007f\\]/.test(raw)) return;
  try {
    const url = new URL(raw);
    if (!url.hostname || url.username || url.password) return;
    return url.href;
  } catch { return; }
}
