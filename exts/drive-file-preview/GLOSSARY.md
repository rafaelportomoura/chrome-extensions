# File Preview for Google Drive

Renders HTML, Markdown and Excalidraw files inside Google Drive's file viewer.

## Language

**File viewer**:
Drive's viewer that shows a file over the folder list, or on its own at the file's link.
_Avoid_: Attachment viewer, previewer, popup, lightbox

**Preview**:
The file rendered by the extension, as its author meant it to be seen.
_Avoid_: Render, view, display

**Source view**:
Drive's own view of a text file, showing its source code.
_Avoid_: Code view, raw view

**Content source**:
Where the extension reads a file's text from.
_Avoid_: Loader, provider

**Canvas**:
The endless plane an Excalidraw Preview is drawn on, which the user pans and zooms.
_Avoid_: Board, stage, whiteboard

**Snapshot**:
A copy of a Preview's content taken when it is opened in a new tab.
_Avoid_: Cache, copy
