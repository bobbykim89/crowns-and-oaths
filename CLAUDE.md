@AGENTS.md

## Claude Code

- **Phase workflow:** spec, then plan, then the developer approves, then execution, then a whole-branch
  review by a fresh reviewer on the most capable model, then one fix pass with each fix RED→GREEN. The
  developer usually picks native execution.
- **Codex reviews PRs.** Read its comments with `gh pr view <n> --comments` and
  `gh api repos/{owner}/{repo}/pulls/<n>/comments`. Treat each as a claim to verify against the code
  (superpowers:receiving-code-review): fix the real ones test-first, and reply on the PR with the reason for
  each one you decline.
- **Asking Codex directly:** the Codex CLI (0.173+) has no MCP server; call it through Bash.
  `codex review --base master` reviews the current branch, and
  `codex exec --sandbox read-only "<question>"` gets a second opinion.
