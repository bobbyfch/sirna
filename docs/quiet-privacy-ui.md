# Quiet Privacy · UI contract

## Import, review, export

1. **Home:** give file import one primary action before quick tools. Keep text mode available and disclose examples and help on demand. Local history is opt-in via shared settings.
2. **Workbench:** lead with the preview. Keep the primary action and contextual tools in one dock. With a redaction pending, show **Apply** and withhold other export controls until it is applied. Preserve existing original-version export policy.
3. **Review:** show recognized findings and clear limitations before export. Layout changes must not alter processing or receipts.

## Layout and controls

- **Phone (<768 px):** stack preview and inspector. Reserve safe-area space for the fixed dock; use sticky docking in short landscape.
- **Tablet (768–1023 px):** split preview and inspector adaptively; share the bottom dock.
- **Desktop (≥1024 px):** size the workspace to the viewport, bound inspector scrolling and keep a shared bottom dock.
- **Surface and icons:** use semantic light/dark tokens, solid content and translucent navigation only when appropriate. Preserve high-contrast and reduced-transparency fallbacks. Use Lucide for action glyphs; brand marks are separate.

## Verification

Run the [release checks](privacy-assurance.md#release-checks). The responsive suite checks 9 viewport geometries in two themes, covering home, workbench and redaction. It records screenshots and checks header/dock geometry, export and language interactions, history disclosure and unexpected requests. Inspect screenshots separately; a geometry pass is not visual or accessibility certification.

Do not add dependencies or change processing and receipt engines for a layout-only edit. Verify in the browser before claiming release readiness.
