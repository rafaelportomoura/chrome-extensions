// Reads the file id and the signed-in account from Drive's URLs and page.

/** The file id of a `/file/d/<id>/view` URL, or null. */
export function fileIdFromUrl(url: string): string | null {
  return /\/file\/d\/([\w-]+)/.exec(new URL(url).pathname)?.[1] ?? null;
}

/** The account index of a `/u/<n>/` path or an `authuser` parameter; 0 when absent. */
export function authUserFromUrl(url: string): number {
  const parsed = new URL(url);
  const param = parsed.searchParams.get("authuser");
  const fromPath = /\/u\/(\d+)(?:\/|$)/.exec(parsed.pathname)?.[1];
  const value = Number.parseInt(param ?? fromPath ?? "0", 10);
  return Number.isInteger(value) && value >= 0 ? value : 0;
}

/** The URL that downloads a file with the signed-in session of the given account. */
export function downloadUrl(fileId: string, authUser: number): string {
  return `https://drive.google.com/u/${authUser}/uc?export=download&id=${encodeURIComponent(fileId)}`;
}

/**
 * The id of the file a viewer opened over a folder shows: that viewer's URL carries no id, so the
 * folder list's row with the same name provides it. Null when no row, or more than one, matches.
 */
export function fileIdFromRows(doc: Document, fileName: string): string | null {
  const ids = new Set<string>();
  for (const row of doc.querySelectorAll("[data-id]")) {
    const id = row.getAttribute("data-id");
    const label = row.getAttribute("aria-label") ?? row.textContent ?? "";
    if (id && label.includes(fileName)) ids.add(id);
  }
  const [only] = ids;
  return ids.size === 1 && only ? only : null;
}

/** The page that holds the viewer: the parent frame when the viewer is framed, else the page. */
function hostPage(win: Window): Window {
  try {
    if (win.parent !== win && win.parent.location.origin === win.location.origin) return win.parent;
  } catch {
    // A parent of another origin is not readable; the viewer's own page is the best there is.
  }
  return win;
}

/** The file id and account for the viewer in `win`, whichever of the two Drive layouts it is. */
export function viewerIdentity(
  win: Window,
  fileName: string,
): { fileId: string | null; authUser: number } {
  const page = hostPage(win);
  return {
    fileId:
      fileIdFromUrl(win.location.href) ??
      fileIdFromUrl(page.location.href) ??
      fileIdFromRows(page.document, fileName),
    authUser: authUserFromUrl(page.location.href),
  };
}
