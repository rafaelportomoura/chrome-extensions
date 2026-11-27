// Background worker: opens the new-tab Preview and downloads files for the content script.
import { downloadFileText } from "./download-source";
import { log } from "./log";
import {
  type DownloadResponse,
  isDownloadMessage,
  OPEN_TAB_TYPE,
  type OpenTabMessage,
} from "./messages";
import { PreviewError } from "./preview-error";
import { openSnapshotTab } from "./snapshot";

chrome.runtime.onMessage.addListener(
  (message: OpenTabMessage | unknown, _sender, sendResponse: (r: DownloadResponse) => void) => {
    if (isDownloadMessage(message)) {
      log("download requested", message.fileId);
      downloadFileText(message.fileId, message.authUser)
        .then((text) => sendResponse({ text }))
        .catch((error: unknown) => {
          log("download failed", error);
          sendResponse({
            error: error instanceof PreviewError ? error.message : "could not download the file",
          });
        });
      return true;
    }
    const open = message as OpenTabMessage | undefined;
    if (open?.type !== OPEN_TAB_TYPE) return false;
    log("open-tab message received", open.snapshot.fileName);
    openSnapshotTab(open.snapshot).catch((error: unknown) => log("open tab failed", error));
    return false;
  },
);
