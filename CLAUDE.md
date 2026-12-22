# DEWKIN (DEep WiKi INspector)

Static browser app (no build step) that queries the MediaWiki action API client-side and draws D3 charts. Deployed as a Toolforge tool.

**Read [CONTRIBUTING.md](CONTRIBUTING.md) first.** It is the single source of truth for project conventions: repository and PR targets, `npm test`, running the app over HTTP, code style, the Toolforge CDN rule, dates in UTC, escaping wiki content, and i18n. Do not duplicate those rules here; update `CONTRIBUTING.md` instead.

## Notes for Claude

- **Security fixes:** no public issue; use generic commit/PR wording without vulnerability details.
- **Commits/PRs:** end commit messages with `Co-Authored-By: Claude <model name and version you are running as> <noreply@anthropic.com>` and PR bodies with `🤖 Generated with [Claude Code](https://claude.com/claude-code)`.
- Ask before committing, pushing or opening a PR unless the user already said to.
- Never put the user's email or other personal details in requests to external services (e.g. the `Api-User-Agent` string).
