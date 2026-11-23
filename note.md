## note for next update, please read this

for next update, do update github workflow to make release version have a proper description according what's really updated, do that for git release and git tag automatic. i dont know how tho, your call.

## queued for the next minor version bump

- URL layout and auto-import feature is implemented and can ship with the next minor release:
  - Grid layout parameters: `?cols` / `?columns` / `?layout`, `?spans`, `?rows`.
  - Workspace auto-import: `?import` / `?settings` (remote JSON URL or inline payload), `?data` / `?workspace` (inline encoded JSON).
  - Export -> Share Link tab for grid-layout and full-workspace links.
  - Tauri CSP allows HTTPS remote imports.
- When bumping the minor version, keep these in sync: `package.json`, `package-lock.json`, `src-tauri/tauri.conf.json`, `src-tauri/Cargo.toml`, and `APP_VERSION` in `src/App.tsx`.
- Do not build or tag yet; build and tag when the next minor version is ready.
