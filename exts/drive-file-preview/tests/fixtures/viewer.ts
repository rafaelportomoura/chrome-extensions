// Minimal copy of Google Drive's file viewer DOM: only the roles and structure the extension uses.

export function viewerHtml(fileName: string, text: string): string {
  const escaped = text.replace(/&/g, "&amp;").replace(/</g, "&lt;");
  return `
<div role="main" style="position:absolute">
  <div class="header"><span class="a6Vetd">${fileName}</span></div>
  <div class="toolbar"><button aria-label="Download" type="button"></button></div>
  <div class="content"><div role="document"><pre></pre></div></div>
</div>`.replace("<pre></pre>", `<pre>${escaped}</pre>`);
}

export function openViewer(fileName = "proto.html", text = "<p>hello</p>"): void {
  document.body.innerHTML = viewerHtml(fileName, text);
}

/** What Drive does on next/previous: swaps the file name and text in place. */
export function switchFile(fileName: string, text: string): void {
  const name = document.querySelector(".a6Vetd");
  const pre = document.querySelector("pre");
  if (name) name.textContent = fileName;
  if (pre) pre.textContent = text;
}

export function closeViewer(): void {
  document.querySelector('[role="main"]')?.remove();
}

/** A row of the folder list, which carries the file's id. */
export function addRow(id: string, fileName: string): void {
  const row = document.createElement("div");
  row.setAttribute("data-id", id);
  row.textContent = fileName;
  document.body.append(row);
}
