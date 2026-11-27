import { describe, expect, it, vi } from "vitest";
import { BLOCKED_REASON, downloadFileText } from "../src/download-source";
import { PreviewError, TOO_LARGE_REASON } from "../src/preview-error";

function response(body: string, init: ResponseInit = {}): typeof fetch {
  return vi.fn(async () => new Response(body, init)) as unknown as typeof fetch;
}

describe("downloadFileText", () => {
  it("downloads with the session of the tab's account", async () => {
    const fetchFn = response("<p>hi</p>");
    expect(await downloadFileText("abc", 1, fetchFn)).toBe("<p>hi</p>");
    expect(fetchFn).toHaveBeenCalledWith("https://drive.google.com/u/1/uc?export=download&id=abc", {
      credentials: "include",
    });
  });

  it("reports a file Drive does not let the user download", async () => {
    await expect(downloadFileText("abc", 0, response("", { status: 403 }))).rejects.toThrow(
      new PreviewError(BLOCKED_REASON),
    );
  });

  it("reports other failures with the status", async () => {
    await expect(downloadFileText("abc", 0, response("", { status: 500 }))).rejects.toThrow(
      "Drive returned 500",
    );
  });

  it("refuses a file over 5 MB from its declared length", async () => {
    const big = response("x", { headers: { "content-length": String(6 * 1024 * 1024) } });
    await expect(downloadFileText("abc", 0, big)).rejects.toThrow(TOO_LARGE_REASON);
  });
});
