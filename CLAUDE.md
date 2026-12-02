@AGENTS.md

## Claude Code

- **Phase workflow:** spec, then plan, then the developer approves, then execution, then a whole-branch
  review by a fresh reviewer on the most capable model, then one fix pass with each fix RED→GREEN. The
  developer usually picks native execution.
- **Codex reviews PRs** when someone comments `@codex review` on the PR (automatic reviews are off unless
  the developer turns them on in Codex's settings). It posts a summary on the PR and its findings as
  inline comments; read them with `gh api repos/{owner}/{repo}/issues/<n>/comments` and
  `gh api repos/{owner}/{repo}/pulls/<n>/comments` (`gh pr view --comments` fails on a GitHub API
  deprecation). A 👍 reaction from Codex on the PR means it found nothing. Treat each as a claim to verify against the code
  (superpowers:receiving-code-review): fix the real ones test-first, and reply on the PR with the reason for
  each one you decline.
- **Asking Codex directly:** the Codex CLI (0.173+) has no MCP server; call it through Bash.
  `codex review --base master` reviews the current branch, and
  `codex exec --sandbox read-only "<question>"` gets a second opinion.
