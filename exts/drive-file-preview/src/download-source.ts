// Fallback content source: downloads the file with the user's own Drive session. It runs in the
// background worker, whose host permission lets it follow Drive's redirect to the download host.

import { downloadUrl } from "./drive-url";
import { MAX_PREVIEW_BYTES } from "./file-type";
import { PreviewError, TOO_LARGE_REASON } from "./preview-error";

export const BLOCKED_REASON = "Drive does not allow downloading this file";

/** Downloads the text of a Drive file; throws a PreviewError with the reason when it cannot. */
export async function downloadFileText(
  fileId: string,
  authUser: number,
  fetchFn: typeof fetch = fetch,
): Promise<string> {
  const response = await fetchFn(downloadUrl(fileId, authUser), { credentials: "include" });
  if (response.status === 403 || response.status === 404) throw new PreviewError(BLOCKED_REASON);
  if (!response.ok) throw new PreviewError(`Drive returned ${response.status}`);
  const length = Number(response.headers.get("content-length"));
  if (length > MAX_PREVIEW_BYTES) throw new PreviewError(TOO_LARGE_REASON);
  return response.text();
}
