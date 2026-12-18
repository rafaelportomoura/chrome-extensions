# Climbee theme

A Chrome theme in the Climbee brand: an Ink (Grafite) frame and toolbar, Bone (Cera) text and an
outline Amber hexagon on the New Tab page background. It holds no code, only colors and one image.

## How it works

- `static/manifest.json` declares the theme colors, taken from the Climbee palette: frame `#161615`,
  toolbar `#2C2C2A`, text `#F5F4EF`, muted tab text `#8A8A83`, New Tab links `#FC9400`.
- `static/images/ntp.png` is the New Tab background, 3840x2160, rendered from `art/ntp.html`: one
  brand hexagon in outline bleeding off the right edge, the "b" symbol small in the bottom-left
  corner, the center left calm for the search box and shortcuts.
- `pnpm --filter climbee-theme build` copies `static/` into `dist/`.

## Change the artwork

Edit `art/ntp.html`, then run `pnpm --filter climbee-theme render` (needs Google Chrome in
`/Applications`; pass another binary as an argument). The PNG is committed, so a plain build does
not need Chrome.

## Limitations

- Chrome allows one theme at a time; installing it replaces the current theme, and "Reset to
  default" in Settings > Appearance removes it.
- A theme loaded unpacked shows a Developer mode warning like any unpacked extension.
- Chrome may lighten or darken some surfaces (omnibox, dialogs) on its own to keep contrast.
