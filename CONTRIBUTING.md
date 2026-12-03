# Contributing

These are community-maintained Mattermost plugins, not official Mattermost
products. Start with an issue for a substantial feature or compatibility change.

1. Use Node.js 24 and the Go version in `go.mod`.
2. Run `make setup`, then `make test`, `make security`, and `make dist`.
3. On a workstation with Chromium installed, set `CHROMIUM_PATH` and
   `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH` to its executable. Otherwise install
   Chromium using Playwright in the package directory.
4. Open a focused pull request with tests, compatibility notes, and screenshots
   for UI changes. Use conventional commits (`fix(webapp): ...`).

Follow Mattermost's [plugin guidance](https://developers.mattermost.com/integrate/plugins/):
use the host React runtime and theme, prefix styles, enforce authentication
and permissions on the server, validate input, and never put credentials in
URLs, posts, logs, or frontend storage. Include CSRF protection on writes.
Use cluster-safe compare-and-set for shared plugin state.

Do not run live smoke tests against another person's server. Keep test data
synthetic, and never include real credentials or private deployment settings.
Mocked browser tests are not live compatibility certification.

## Releases

Update `plugin.json`, the relevant `package.json` and lockfile, and `CHANGELOG.md`.
Run tests and build the bundle. A `vX.Y.Z` tag matching the manifest runs the
release workflow, producing a `.tar.gz` bundle and SHA-256 checksum.
Never silently replace a published version with different code.

Archives are unsigned community builds. Checksums detect corruption but are
not Mattermost plugin signatures. Marketplace submission/signing is a separate
review, not implied by publishing on GitHub.

## Current development gaps

Broader live-server/version coverage, localization, and closer alignment with
Mattermost Compass components remain follow-ups. Do not claim production
certification or official Marketplace approval.
