import { describe, expect, it } from "vitest";
import { readViewerText, readViewerTextNow } from "../src/dom-source";
import { openViewer } from "./fixtures/viewer";

describe("readViewerTextNow", () => {
  it("returns the text of the viewer, whole", () => {
    openViewer("a.html", "<p>x</p>\n<p>y</p>");
    expect(readViewerTextNow(document)).toBe("<p>x</p>\n<p>y</p>");
  });

  it("returns null when the viewer shows no text", () => {
    expect(readViewerTextNow(document)).toBeNull();
  });
});

describe("readViewerText", () => {
  it("waits for the text to appear", async () => {
    setTimeout(() => openViewer("a.html", "late"), 50);
    expect(await readViewerText(document, 1000)).toBe("late");
  });

  it("gives up with null", async () => {
    expect(await readViewerText(document, 150)).toBeNull();
  });
});
