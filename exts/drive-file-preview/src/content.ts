// Content script on drive.google.com, in every frame: adds the Preview to Drive's file viewer,
// whether it fills the page (a /file/d/<id>/view link) or is framed over a folder.
import { readViewerText } from "./dom-source";
import { extensionRuntime } from "./extension-context";
import { previewPage } from "./file-type";
import { log } from "./log";
import { DOWNLOAD_TYPE, type DownloadMessage, type DownloadResponse } from "./messages";
import { PreviewController } from "./preview-controller";
import { PreviewError } from "./preview-error";
import { watchViewer } from "./viewer";

async function downloadFileText(file: {
  fileId: string | null;
  authUser: number;
}): Promise<string> {
  if (!file.fileId) throw new PreviewError("file not found");
  const message: DownloadMessage = {
    type: DOWNLOAD_TYPE,
    fileId: file.fileId,
    authUser: file.authUser,
  };
  const response = (await extensionRuntime().sendMessage(message)) as DownloadResponse | undefined;
  if (!response) throw new PreviewError("could not download the file");
  if ("error" in response) throw new PreviewError(response.error);
  return response.text;
}

const controller = new PreviewController({
  win: window,
  readViewerText: () => readViewerText(document),
  downloadFileText,
  previewUrl: (kind) => extensionRuntime().getURL(previewPage(kind)),
  sendMessage: (message) => extensionRuntime().sendMessage(message),
});

watchViewer(
  document,
  (file) => void controller.show(file),
  () => controller.isIntact(),
);

document.addEventListener("visibilitychange", () => log("page is now", document.visibilityState));
