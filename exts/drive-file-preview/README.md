# File Preview for Google Drive

Google Drive's file viewer shows HTML, Markdown and Excalidraw files as source code. This extension
renders them in place: open the file and its Preview replaces the Source view, with a
"Preview / Source" toggle and an "Open in new tab" button at the right of the viewer's toolbar.

Built with `pnpm --filter drive-file-preview build`; load `exts/drive-file-preview/dist` with
**Load unpacked**. It reuses the rendering of `exts/jira-attachment-preview` (copied, not
imported): the sandbox pages, Markdown, Excalidraw and Canvas modules are the same.

## Code map

| File                                                                      | Role                                                                            |
| ------------------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| `src/content.ts`, `src/preview-controller.ts`                             | Content script: watches the viewer, loads the file, frames the Preview, toggle. |
| `src/viewer.ts`, `src/selectors.ts`                                       | File viewer DOM: file name, text, controls, Preview host, cleanup.              |
| `src/dom-source.ts`                                                       | Primary content source: the text the viewer already holds.                      |
| `src/download-source.ts`, `src/drive-url.ts`                              | Fallback: file id, account, and the download with the user's session.           |
| `src/extension-context.ts`                                                | Detects a content script orphaned by an extension reload.                       |
| `src/file-type.ts`                                                        | Supported extensions and the 5 MB limit.                                        |
| `src/preview.ts`, `src/preview-render.ts`, `static/preview.html`          | Sandbox page that renders one Preview.                                          |
| `src/markdown.ts`, `static/preview.css`, `src/front-matter.ts`            | Markdown to sanitised HTML, code highlighting, Mermaid diagrams, light/dark.    |
| `src/excalidraw.ts`, `src/excalidraw-render.ts`, `static/excalidraw.html` | Sandbox page that draws one Excalidraw Preview with `@excalidraw/utils`.        |
| `src/excalidraw-scene.ts`, `src/canvas.ts`, `src/canvas-view.ts`          | Reads the scene; the Canvas: pan, zoom and the zoom control.                    |
| `src/messages.ts`, `src/preview-frame.ts`                                 | Messages between the scripts and pages; frames the preview page.                |
| `src/background.ts`, `src/snapshot.ts`                                    | Background worker: downloads files, stores a snapshot, opens the new-tab page.  |
| `src/tab.ts`, `src/tab-page.ts`, `static/tab.html`                        | New-tab page: shows a snapshot, or says it expired.                             |

## How it works

1. The content script runs in every frame of `drive.google.com`, because the viewer lives in two
   layouts: filling the page at a `/file/d/<id>/view` link, or framed (`/viewer/main`, same
   origin) over a folder. In either, when the page shows a text file whose name ends in `.html`,
   `.htm`, `.md`, `.markdown`, `.excalidraw` or `.excalidraw.json` (any case), it adds the
   controls and shows a spinner naming the step the load is at. Other files are left alone.
2. The content comes from the viewer itself: Drive renders the whole file as one `<pre>` inside a
   `role="document"` block. Drive's class names are obfuscated, so the extension relies on ARIA
   roles and structure, plus the one class that carries the file name.
3. If the viewer shows no text, the background worker downloads the file with
   `https://drive.google.com/u/<n>/uc?export=download&id=<id>`, using the user's own Drive
   session and the account of the tab (`/u/<n>/`). The id comes from the link or, in the framed
   layout, from the folder list's row with the same name (skipped when two rows share the name).
4. The Preview is the extension's sandbox page, framed over the viewer below its toolbar, with the
   same rendering as the Jira extension: HTML runs with its scripts in an opaque origin;
   Markdown is GitHub-flavoured with highlighted code, Mermaid and front matter; Excalidraw is
   drawn on a Canvas. It follows the viewer's theme (its background colour, else the browser's
   `prefers-color-scheme`).
5. "Source" hides the Preview and shows Drive's view unchanged. "Open in new tab" stores a
   snapshot in `chrome.storage.session` and opens it in an extension page.
6. If the file cannot be loaded or is larger than 5 MB, Drive's Source view stays and the reason
   shows next to the toolbar controls. When the owner blocks downloads and the viewer shows no
   text, the reason is "Drive does not allow downloading this file".

Every step is logged to the page console with the `[drive-file-preview]` prefix. In the framed
layout, pick the viewer frame in the console's context selector.

## Permissions

| Permission                                                                   | Why                                                                     |
| ---------------------------------------------------------------------------- | ----------------------------------------------------------------------- |
| `storage`                                                                    | Holds the new-tab snapshot in session storage until the browser closes. |
| Content scripts on `https://drive.google.com/*`, all frames                  | Reads the file viewer, which can be a frame.                            |
| `host_permissions` for `drive.google.com` and `drive.usercontent.google.com` | The download fallback and Drive's redirect to the download host.        |

Nothing leaves the browser: the file is read from the page or from Drive itself.

## Limitations

- `drive.google.com` only; not Google Docs, Sheets or the Drive desktop app.
- Relative URLs inside a file (`img/logo.png`, `style.css`) do not resolve; absolute URLs load.
- The Preview's sandbox page allows inline scripts, `eval` and remote `https:` scripts, the same
  deliberate exception as the Jira extension: the scripts are the file's, and all of it runs in an
  opaque origin with no access to Drive or the extension. Forms and popups are blocked.
- The viewer's selectors depend on Drive's current markup; if Drive changes it, the controls
  stop appearing (see `src/selectors.ts`).
- The download fallback is unverified against Drive's real download host: if its redirect needs a
  different host than `drive.usercontent.google.com`, add that exact host to `host_permissions`.
- After the extension is reloaded at `chrome://extensions`, Drive tabs that were already open keep
  an orphaned content script. The controls then show "extension was reloaded: reload this page".
- The new-tab Preview is a snapshot and expires when the browser closes.
- Excalidraw Previews are view only, and the Excalidraw page bundles ~19 MB, loaded only for
  drawings.
