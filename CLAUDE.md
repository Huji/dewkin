# DEWKIN (DEep WiKi INspector)

Static browser app (no build step) that queries the MediaWiki action API client-side and draws D3 charts. Deployed as a Toolforge tool.

## Conventions

- **Third-party libraries load from `tools-static.wmflabs.org`.** This is the Toolforge-hosted cdnjs mirror, the preferred and privacy-compliant way to load JS libraries on Toolforge. Do not vendor libraries or switch to other CDNs (jsDelivr, unpkg, etc.); only bump versions available on that mirror.
- **Issues and PRs go to `Huji/dewkin`** (the fork), never the upstream `ricordisamoa/dewkin`. PRs target `master`.
- **Security fixes:** no public issue; use generic commit/PR wording without vulnerability details.
- **Testing:** `npm test` runs ESLint and the i18n (banana) check. To try the app, serve it over HTTP; opening `index.html` via `file://` breaks loading of `i18n/*.json`. Permalinks are path-based (`/User_name@enwiki`), so a dev server must serve `index.html` for such paths.
- **Style:** the ESLint config uses `wikimedia( 'common' )` (ES5-compatible code); don't introduce ES6+ syntax without changing the config.
- **Commits/PRs:** end commit messages with `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>` and PR bodies with `🤖 Generated with [Claude Code](https://claude.com/claude-code)`.
