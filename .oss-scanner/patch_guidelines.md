# Patch guidelines

- Keep fixes narrow: change only what the vulnerability needs. Do not add permissions, host
  permissions, network access or runtime dependencies; the extension has none on purpose.
- Keep the content security policy at least as strict as it is.
- Build any text shown in the UI with `textContent` or DOM APIs, never `innerHTML`.
- Add a regression check to `smoke.cjs` that fails before the fix where the problem can be
  driven from Playwright (a test page, a folder state, a navigation).
- Run the smoke test before sending a patch. Locally: Playwright for Node, Chrome for
  Testing, ffmpeg and ffprobe on PATH, then `node smoke.cjs`. Offline, in the image from
  `.oss-scanner/Dockerfile`: `docker run --rm --network none oss-callnote-local`.
- There is no formatter; match the surrounding style (two-space indent, no semicolons).
- Commit messages and code comments in English.
