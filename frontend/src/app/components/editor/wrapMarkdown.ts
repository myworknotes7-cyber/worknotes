export type WrapResult = {
  nextText: string;
  nextSelStart: number;
  nextSelEnd: number;
};

export function wrapSelection(
  text: string,
  selStart: number,
  selEnd: number,
  marker: string
): WrapResult {
  const from = Math.max(0, Math.min(selStart, text.length));
  const to = Math.max(from, Math.min(selEnd, text.length));
  const before = text.slice(0, from);
  const selected = text.slice(from, to);
  const after = text.slice(to);

  if (!selected) {
    const nextText = `${before}${marker}${marker}${after}`;
    const cursor = from + marker.length;
    return { nextText, nextSelStart: cursor, nextSelEnd: cursor };
  }

  const nextText = `${before}${marker}${selected}${marker}${after}`;
  const nextSelStart = from + marker.length;
  const nextSelEnd = to + marker.length;
  return { nextText, nextSelStart, nextSelEnd };
}
