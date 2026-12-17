# Forgeworks AI fork maintenance

Forgeworks AI is an independent desktop distribution of Atomic Agent. Preserve upstream MIT notices and attribution.

## Branch policy

- upstream-sync: pristine upstream main, fast-forward only; no custom commits.
- develop: custom features and reviewed upstream merges.
- main: qualified releases only.

## Synchronization

From a clean checkout, configure upstream once:
```sh
git remote add upstream https://github.com/AtomicBot-ai/atomic-agent.git
git fetch upstream
git switch upstream-sync
git merge --ff-only upstream/main
git push origin upstream-sync
git switch develop
git switch -c sync/upstream-YYYYMMDD
git merge --no-ff upstream-sync
```

Resolve conflicts on the integration branch, never by resetting develop or discarding custom features. Review upstream workflow changes before enabling or running them. Run core lint, tests, build, desktop tests and native smoke checks before opening a PR to develop. Do not publish upstream packages or use upstream signing credentials. Promote to main only after qualification.

## Customization boundaries

Keep branding, package identity, state directory and update channel independent. Do not migrate or delete existing user data automatically. Prefer additive feature modules and narrow integration points. Project Sources must enforce project scope in the runtime and treat imported text as untrusted data. Add regression tests for each custom feature and run them on every synchronization.

No desktop rebranding, updater isolation or automated synchronization is implemented by this policy document alone.
