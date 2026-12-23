# Duranva project guide

Code repository: https://github.com/adunstan3/Duranva

The agreed features are in [feature-list.md](feature-list.md). Colours, fonts and logos are in [branding](branding/).

## Git workflow

1. Start each feature or fix on its own branch from an up-to-date `main`. Never commit directly to `main`. The only exception is the first commit, if the repository is empty.
2. Name branches by type: `feat/arrow-snapping`, `fix/paste-crash`, `docs/readme`, `chore/ci-setup`.
3. Keep each pull request to one feature or fix, with tests for the behaviour it changes.
4. Run the relevant tests before opening the pull request. Report failures and anything untested honestly.
5. Title pull requests `type: short description`, for example `feat: snap arrow ends to shapes`. Types: `feat`, `fix`, `docs`, `chore`, `refactor`, `test`, `perf`, `build`, `ci`.
6. Fill in every section of the [pull request template](.github/pull_request_template.md).
7. Squash merge, using the pull request title as the commit title, then delete the branch. Who approves depends on the phase below.

### Review phases

**Current phase: initial build.**

- **Initial build:** Claude merges its own pull requests once the relevant tests pass, without waiting for the user. Descriptions still need to be complete, because they are the shared history of the work. Write "Self-merged during the initial build" under Review feedback, plus any feedback the user has given.
- **Human review:** starts when the user says so, once the bulk of the app is finished. From then on, the user reviews and approves each pull request before it is merged. Record their feedback, and what was done about it, in the description.

Never commit tokens, passwords or other secrets.
