# Contributing to the Deep Wiki Inspector

DEWKIN lives at <https://github.com/Huji/dewkin>. Issues and pull requests go
there, and pull requests target the `master` branch. Please do not open them
against the upstream `ricordisamoa/dewkin` repository.

Security problems should not be reported in a public issue; contact the
maintainers privately instead (see the Toolforge tool page).

## Getting started

DEWKIN is a static page: there is no build step.

* Run `npm ci` once, then `npm test` before sending a pull request. It runs
  ESLint (`npm run lint`), the i18n message check (`npm run banana`) and the
  unit tests (`npm run unit`, using Node's built-in test runner). Continuous
  integration runs the same command.
* Unit tests live in `test/`. The app is split into
  scripts (`util.js`, `stats.js`, `api.js`, `localizer.js`, `inspector.js`) sharing the
  `window.dewkin` namespace; `test/helpers.js` loads them in Node. Add tests for new pure logic.
* `npm run smoke` loads the real page in headless Chromium against mocked API responses and
  checks the tabs, the General tab, the charts and the status bar. It is not part of `npm test`.
  Run `npx playwright install chromium` once (or set `PW_CHANNEL=chrome` to use an installed
  Chrome). The CDN libraries are served from `node_modules`, so keep the devDependency versions
  of jquery, bootstrap, bootstrap-icons, d3 and leaflet equal to those in `index.html`.
* To try the app, serve the folder over HTTP. Opening `index.html` directly
  (`file://`) does not work, because the translation files cannot be loaded.
  Permalinks are path-based (`/User_name@enwiki`), so the server must fall back
  to `index.html` for such paths.

## JavaScript

* Stick with ECMAScript 5's [strict mode][strict mode]. The ESLint
  configuration (`wikimedia( 'common' )`) enforces ES5-compatible code; do not
  use newer syntax without changing it.
* Follow the [MediaWiki coding conventions][CC].
* [Document][CC-doc] every function and method with JSDoc. Lint enforces this
  for named functions and methods; short inline callbacks are exempt.
* Load third-party libraries from the [cdnjs mirror][cdnjs] on Toolforge
  (`tools-static.wmflabs.org`). It is the preferred, privacy-compliant way to
  load JavaScript libraries on Toolforge. Do not vendor libraries or use other
  CDNs; only use versions available on the mirror.
  A weekly GitHub Actions workflow (`.github/workflows/cdn-libraries.yml`, using
  `test/cdn-check.js`) compares the versions in `index.html` with the latest npm releases, and
  opens or updates a single issue when a library is behind (and whether the mirror already has
  the newer version). Dependabot cannot see these URLs.
* Use jQuery `Deferred`s and `Promise`s instead of callbacks.
* Work with dates in UTC, e.g. use `Date#getUTCDate()` instead of
  `Date#getDate()`, and the UTC variants of date formatters in D3. Mixtures of
  local and UTC times are likely to cause subtle bugs.
* Treat everything that comes from a wiki (titles, comments, group names, ...)
  as untrusted: escape it with `util.escapeHtml` before putting it in HTML.

## Internationalization

Interface messages live in `i18n/<language code>.json`.

* Add new messages to `en.json` and document them in `qqq.json` (the check
  fails if a message is undocumented or unused).
* Only English (and the `qqq` documentation) is shipped for now, since the tool is used
  almost only in English; other languages fall back to it.
* To translate, copy `en.json` to a new `i18n/<language code>.json` (only the
  base language code, e.g. `fa`, not `fa-IR`) and translate the values. Missing
  messages fall back to English.
* Names of months, weekdays and user groups come from the inspected wiki, not
  from these files.
* Run `npm test` to validate the files.

## Releasing and deploying

1. Make sure `master` is green (`npm test`, and `npm run smoke` for changes to the page).
2. Bump the version in `package.json` and in `MediaWikiApi.userAgent` (`api.js`). A unit test
   fails if the two differ. Use a minor version for new features and a patch version for fixes.
3. Commit, e.g. "Release 0.6.0", through a pull request, and merge it.
4. Tag the merge commit and push the tag: `git tag v0.6.0 && git push origin v0.6.0`.
5. Deploy: on Toolforge, become the tool account and pull `master` in the directory the tool
   serves (the page is static, so there is nothing to build or restart).

Browsers may keep serving stale scripts and styles for a while after a deploy, because the file
names do not change. Cache-busting was considered in [#43](https://github.com/Huji/dewkin/issues/43)
and not planned; a hard reload picks up a new version.

[strict mode]: https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Strict_mode
[CC]: https://www.mediawiki.org/wiki/Manual:Coding_conventions/JavaScript
[CC-doc]: https://www.mediawiki.org/wiki/Manual:Coding_conventions/JavaScript#Documentation
[cdnjs]: https://cdnjs.toolforge.org/
