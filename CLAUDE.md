@AGENTS.md

## Claude Code

- **Phase workflow:** spec, then plan, then the developer approves, then execution, then a whole-branch
  review by a fresh reviewer on the most capable model, then one fix pass with each fix RED→GREEN. The
  developer usually picks native execution.
- **Codex reviews PRs automatically** when a PR is opened or marked ready (turned on 2026-12-02). Commits
  pushed after that are not reviewed on their own: comment `@codex review` to review the latest commit, and
  only with the developer's approval, since it posts from their account. Codex keeps a summary comment on
  the PR showing which commit it last reviewed, and posts its findings as inline comments. Read them with
  `gh api repos/{owner}/{repo}/issues/<n>/comments` and `gh api repos/{owner}/{repo}/pulls/<n>/comments`
  (`gh pr view --comments` fails on a GitHub API deprecation). A 👍 reaction from Codex on the PR means it
  found nothing. Treat each finding as a claim to verify against the code (superpowers:receiving-code-review):
  fix the real ones test-first, and reply on the PR with the reason for each one you decline.
- **Asking Codex directly:** the Codex CLI (0.173+) has no MCP server; call it through Bash.
  `codex review --base master` reviews the current branch, and
  `codex exec --sandbox read-only "<question>"` gets a second opinion.
