# Sirna maintenance

- `main` is the routine working branch. Keep commits scoped and preserve the existing Cloudflare deployment.
- Read [README.md](README.md), [package.json](package.json), the [privacy gates](docs/privacy-assurance.md) and relevant tests.
- Preserve on-device processing, opt-in local history, explicit permissions, recoverable errors and honest limitations. Never upload user media, add telemetry or weaken privacy for a visual redesign.
- Keep the local-file picker, analysis progress, findings, export and retry explicit. Read the [UI contract](docs/quiet-privacy-ui.md) before redesigning the workbench.

## Interaction changes

Use Apple HIG for interaction semantics, with the web’s native conventions and the project’s existing tokens. Stay with existing controls and accessible primitives. An explicit product direction overrides this default.

- Map the entry point, success path, errors, loading, Back/Cancel/Undo/Retry, state ownership, persistence and focus restoration before changing a flow. Use a one-line check for small changes.
- Choose controls by function: link for destinations, button for actions, switch for immediate booleans, segmented control for a few modes, picker for many options, slider for continuous values, stepper for bounded counts, sidebar/tab for destinations, toolbar for contextual commands, sheet for a temporary task and alert for a critical decision.
- Favor one-column phone layouts, split views only when justified, and visible focus for keyboard or TV remote. Preserve orientation, safe areas, language and text scaling.
- Use semantic tokens. Translucent chrome is optional and needs a solid high-contrast/reduced-transparency fallback; avoid nested glass. Use only licensed assets.
- Verify the affected paths on applicable sizes, input methods, themes, high contrast, reduced motion, large text, keyboard and assistive technology, permissions, loading/offline states and meaningful recovery. Record PASS/FAIL/NOT TESTED; do not claim design or accessibility certification.

Use Material 3 Expressive, Fluent 2, Spectrum 2 or Primer only for a reasoned platform or task exception.

## Dependency security and CI

Use the locked dependency graph and `npm ci`; run `npm run security:deps` before release and when dependencies change. Confirm current upstream advisory ranges and apply compatible fixes with a regenerated lockfile. Never use `npm audit fix --force`, suppress an unresolved finding, invent integrity hashes, or expose the development server by default. Preserve Node LTS security patches and the pinned local Wrangler CLI. Cloudflare Builds owns web deployments, including fail-closed high/critical dependency checks; use GitHub only for distinct verification. Retain exact-commit evidence, report untested runtime paths, and keep private source private. On release, review install scripts, check secrets and source with approved local scanners, and generate an SBOM (`npm sbom --sbom-format=cyclonedx`) without committing private evidence or enabling paid services.
