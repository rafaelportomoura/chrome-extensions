// Google Drive file viewer selectors. Drive's class names are obfuscated and change, so these
// rely on ARIA roles and structure: the file's text is a single <pre> inside a role="document"
// block, inside the role="main" area that covers the whole viewer.

/** The element that holds the file's text, whole and in order. */
export const TEXT_SELECTOR = '[role="document"] > pre';
/** The viewer's area: it covers the header, the toolbar and the content. */
export const MAIN_SELECTOR = '[role="main"]';
/** The file name in the viewer's header. */
export const NAME_SELECTOR = ".a6Vetd";
/** The toolbar's download button, whose label depends on Drive's language. */
export const DOWNLOAD_LABEL = /^(baixar|download|descargar)$/i;
