// Primary content source: the viewer already holds the whole file as text in its page.
import { TEXT_SELECTOR } from "./selectors";

/** How long to wait for the text to appear after the viewer shows the file's name. */
export const TEXT_WAIT_MS = 1500;
const POLL_MS = 100;

/** The viewer's full text, or null when the viewer shows no text. */
export function readViewerTextNow(doc: Document): string | null {
  const element = doc.querySelector(TEXT_SELECTOR);
  return element ? (element.textContent ?? "") : null;
}

/** Waits up to `waitMs` for the viewer's text; null when it does not appear. */
export async function readViewerText(doc: Document, waitMs = TEXT_WAIT_MS): Promise<string | null> {
  const deadline = Date.now() + waitMs;
  for (;;) {
    const text = readViewerTextNow(doc);
    if (text !== null || Date.now() >= deadline) return text;
    await new Promise((resolve) => setTimeout(resolve, POLL_MS));
  }
}
