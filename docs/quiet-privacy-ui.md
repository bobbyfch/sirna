# Quiet Privacy — UI contract

- Home: one primary file input before quick tools; text mode remains available, examples and help are disclosures. History is opt-in and controlled by the shared settings menu.
- Workbench: preview first; the output action and contextual tool rail share a single navigation dock. Pending redaction switches the primary action to Apply; other export controls are withheld until applied. Original-version export policy and processing engine are unchanged.
- Mobile (<768 px): stacked preview/inspector, fixed action dock with safe-area reserve; short landscape uses sticky docking.
- Tablet (768–1023 px): adaptive split preview and inspector with shared bottom dock. Desktop (>=1024 px): viewport workspace, bounded inspector scroll, shared bottom action dock.
- Material: semantic light/dark surface tokens; translucent navigation only, solid content, high contrast/reduced-transparency fallback. Lucide action glyphs; brand marks are exempt.
- QA: `npm run verify`, `npm run test:responsive`, screenshot artifacts across 9 viewport geometries × 2 themes (18 cases, home/workbench/redact). The script checks header/dock geometry, export and language interactions, history disclosure and unexpected network requests. Visual review is separate from automated geometry checks.
- No new dependencies, no processing engine or receipt engine changes. Browser testing must pass before claiming release-ready; no accessibility certification.
