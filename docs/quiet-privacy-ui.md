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

## Visual direction and library review

Reviewed on **2026-12-15**. Sirna keeps its own wordmark, privacy-first character and local-only workflow. The home screen now gives file import the largest, clearest target, places the four frequent tools in a compact icon-led rail, and explains each tool in one short line. Pine, warm off-white and signal lime provide a small set of product-specific cues. Surfaces stay matte, with color reserved for selection and status.

The current React, Tailwind CSS v4, Motion and Lucide stack remains in place. Tailwind v4 already provides container-query support, so the home layout can adapt to the available width without another grid or styling framework. Motion remains limited to short state transitions, and Lucide remains the shared action-icon set.

| Option reviewed | Decision | Reason |
| --- | --- | --- |
| Base UI 1.9 | Added for the settings popover | MIT-licensed, unstyled React primitives with keyboard and focus behavior, collision-aware positioning and a small, bounded use in the app. |
| Radix UI | Kept as a credible alternative | Mature accessible primitives, though adding a second headless UI layer for one popover would not improve this codebase. |
| Existing custom popover | Replaced for settings | The previous document listeners and manual focus restoration added interaction code that the settings panel did not need to own. |
| New visual framework | Not added | Existing CSS tokens and Tailwind v4 cover the revised layout and responsive behavior. |

This is a dated library check, not a claim that download counts prove quality. Base UI's release notes showed 1.9.0 as the latest release checked on this date. Recheck compatibility and maintenance before expanding it beyond the settings control. Sources: [Base UI releases](https://base-ui.com/react/overview/releases), [Base UI overview](https://base-ui.com/react/overview/about), [Base UI popover](https://base-ui.com/react/components/popover), [Tailwind CSS v4](https://tailwindcss.com/blog/tailwindcss-v4), [Radix UI release history](https://github.com/radix-ui/website/blob/main/data/primitives/docs/overview/releases.mdx).

## Verification

Run the [release checks](privacy-assurance.md#release-checks). The responsive suite checks 9 viewport geometries in two themes, covering home, workbench and redaction. It records screenshots and checks header/dock geometry, export and language interactions, history disclosure and unexpected requests. Inspect screenshots separately; a geometry pass is not visual or accessibility certification.

Keep design changes scoped. A new UI dependency must have a concrete interaction or accessibility benefit, current maintenance, a compatible license and a bounded use. Do not change processing or receipt engines for a layout edit. Verify in the browser before claiming release readiness.
