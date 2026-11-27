import { describe, expect, it, vi } from "vitest";
import {
  ADDED_ATTRIBUTE,
  mountControls,
  mountPreviewHost,
  readViewer,
  removeAdded,
  watchViewer,
} from "../src/viewer";
import { addRow, closeViewer, openViewer, switchFile } from "./fixtures/viewer";

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

describe("readViewer", () => {
  it("reads the file name and the account", () => {
    openViewer();
    expect(readViewer(document)).toMatchObject({ name: "proto.html", authUser: 0 });
  });

  it("falls back to the page title for the name", () => {
    openViewer("");
    document.title = "notes.md - Google Drive";
    expect(readViewer(document)?.name).toBe("notes.md");
    document.title = "";
  });

  it("finds the file id from the folder list's row", () => {
    openViewer("proto.html");
    addRow("abc123", "proto.html");
    expect(readViewer(document)?.fileId).toBe("abc123");
  });

  it("returns null when the page shows no text", () => {
    expect(readViewer(document)).toBeNull();
    document.body.innerHTML = '<div role="main"><span class="a6Vetd">a.pdf</span></div>';
    expect(readViewer(document)).toBeNull();
  });
});

describe("watchViewer", () => {
  it("reports open, switch and close", async () => {
    const onChange = vi.fn();
    const stop = watchViewer(document, onChange);
    openViewer();
    await flush();
    switchFile("notes.md", "# notes");
    await flush();
    closeViewer();
    await flush();
    stop();
    expect(onChange.mock.calls.map(([file]) => file?.name ?? null)).toEqual([
      "proto.html",
      "notes.md",
      null,
    ]);
  });

  it("ignores changes that keep the same file", async () => {
    openViewer();
    const onChange = vi.fn();
    const stop = watchViewer(document, onChange);
    document.querySelector(".content")?.append(document.createElement("span"));
    await flush();
    stop();
    expect(onChange).toHaveBeenCalledTimes(1);
  });
});

describe("mountControls", () => {
  function mount() {
    openViewer();
    const file = readViewer(document);
    if (!file) throw new Error("no viewer");
    const handlers = { onPreview: vi.fn(), onSource: vi.fn(), onOpenTab: vi.fn() };
    return { controls: mountControls(file, handlers), handlers, file };
  }

  function buttonNamed(label: string): HTMLButtonElement {
    const found = [...document.querySelectorAll("button")].find((b) => b.textContent === label);
    if (!found) throw new Error(`no ${label} button`);
    return found;
  }

  it("sits in the toolbar's row when it is outside the viewer's main area", () => {
    document.body.innerHTML = '<div class="row"><button aria-label="Download"></button></div>';
    const row = document.querySelector<HTMLElement>(".row");
    const main = document.createElement("div");
    main.setAttribute("role", "main");
    main.innerHTML = '<span class="a6Vetd">a.html</span><div role="document"><pre>x</pre></div>';
    document.body.append(main);
    const file = readViewer(document);
    if (!file || !row) throw new Error("no viewer");
    // jsdom has no layout: make the row count as full width.
    row.getBoundingClientRect = () => ({ width: 1000, top: 0, bottom: 64 }) as DOMRect;
    main.getBoundingClientRect = () => ({ width: 1000, top: 0, bottom: 800 }) as DOMRect;
    const controls = mountControls(file, {
      onPreview: vi.fn(),
      onSource: vi.fn(),
      onOpenTab: vi.fn(),
    });
    expect(controls.root.parentElement).toBe(row);
    removeAdded(document);
    expect(row.style.position).toBe("");
  });

  it("falls back to the viewer's area without a toolbar row", () => {
    document.body.innerHTML =
      '<div role="main"><span class="a6Vetd">a.html</span><div role="document"><pre>x</pre></div></div>';
    const file = readViewer(document);
    if (!file) throw new Error("no viewer");
    const controls = mountControls(file, {
      onPreview: vi.fn(),
      onSource: vi.fn(),
      onOpenTab: vi.fn(),
    });
    expect(controls.root.parentElement).toBe(file.viewer);
  });

  it("calls the handlers and marks the active side", () => {
    const { controls, handlers } = mount();
    controls.setState("preview");
    buttonNamed("Source").click();
    buttonNamed("Preview").click();
    buttonNamed("Open in new tab").click();
    expect(handlers.onSource).toHaveBeenCalled();
    expect(handlers.onPreview).toHaveBeenCalled();
    expect(handlers.onOpenTab).toHaveBeenCalled();
    expect(buttonNamed("Preview").getAttribute("aria-pressed")).toBe("true");
  });

  it("shows the reason and hides the buttons in the error state", () => {
    const { controls } = mount();
    controls.setState("error", "file larger than 5 MB");
    expect(controls.root.querySelector('[role="status"]')?.textContent).toBe(
      "file larger than 5 MB",
    );
    expect(buttonNamed("Preview").hidden).toBe(true);
  });
});

describe("mountPreviewHost", () => {
  it("covers the viewer below the toolbar", () => {
    openViewer();
    const file = readViewer(document);
    if (!file) throw new Error("no viewer");
    const host = mountPreviewHost(file);
    expect(host.parentElement).toBe(file.viewer);
    expect(host.style.top).toBe("128px");
  });

  it("makes a static viewer positioned and cleanup restores it", () => {
    openViewer();
    const file = readViewer(document);
    if (!file) throw new Error("no viewer");
    file.viewer.style.position = "static";
    mountPreviewHost(file);
    expect(file.viewer.style.position).toBe("relative");
    removeAdded(document);
    expect(file.viewer.style.position).toBe("");
  });
});

describe("removeAdded", () => {
  it("removes the controls and the preview host", () => {
    openViewer();
    const file = readViewer(document);
    if (!file) throw new Error("no viewer");
    mountControls(file, { onPreview: vi.fn(), onSource: vi.fn(), onOpenTab: vi.fn() });
    mountPreviewHost(file);
    expect(document.querySelectorAll(`[${ADDED_ATTRIBUTE}]`)).toHaveLength(2);
    removeAdded(document);
    expect(document.querySelectorAll(`[${ADDED_ATTRIBUTE}]`)).toHaveLength(0);
  });
});
