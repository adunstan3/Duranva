# Duranva project guide

Code repository: https://github.com/adunstan3/Duranva

The agreed features are in [feature-list.md](feature-list.md). Colours, fonts and logos are in [branding](branding/).

## Commands

- `npm install`: install dependencies
- `npm run dev`: run the app with live reload
- `npm run typecheck` and `npm run lint`: static checks
- `npm run test:unit`: unit tests for the scene, geometry and history
- `npm run test:e2e`: build the app and run the Playwright tests
- `npm run demo`: open the app and the website with a local server in between, to try sharing as two people
- `npm run server`: start a local server with made-up people, which also serves the website, see [server](server/README.md)
- `npm run release`: build the installer into `release/`. Add `-- --publish` to put it on GitHub Releases

End-to-end tests must run without showing app windows on the user's screen. The test fixture sets `DURANVA_HEADLESS=1`, which keeps the window hidden and renders it off-screen. Launch the app through that fixture in every test.

When checking the app by hand, drive it through Playwright too. Never take over the user's mouse, keyboard or screen.

## Git workflow

1. Start each feature or fix on its own branch from an up-to-date `main`. Never commit directly to `main`. The only exception is the first commit, if the repository is empty.
2. Name branches by type: `feat/arrow-snapping`, `fix/paste-crash`, `docs/readme`, `chore/ci-setup`.
3. Keep each pull request to one feature or fix, with tests for the behaviour it changes.
4. Run the relevant tests before opening the pull request. Report failures and anything untested honestly.
5. Title pull requests `type: short description`, for example `feat: snap arrow ends to shapes`. Types: `feat`, `fix`, `docs`, `chore`, `refactor`, `test`, `perf`, `build`, `ci`.
6. Fill in every section of the [pull request template](.github/pull_request_template.md).
7. Squash merge, using the pull request title as the commit title, then delete the branch. Who approves depends on the phase below.

### Releases

Version numbers are `major.minor.patch`. Which one goes up depends on where the app is:

- **Now, before beta testing:** the last number, for example 0.3.0 to 0.3.1, whatever the release contains.
- **Once it goes to beta testers:** the middle number.
- **Once it's deployed to its final place:** the first number.

The user says when a new stage starts.

1. In [release-notes.md](release-notes.md), change the heading to the new version and list what's new, in a few short, plain sentences. People see this list when they're offered the update. Raise the version in `package.json` in the same `chore: release x.y.z` pull request and merge it.
2. From an up-to-date `main`, run `npm run release -- --publish`. Installed copies offer the new version the next time they start.

Each release also has the installer as `Duranva-Setup.exe`, so https://github.com/adunstan3/Duranva/releases/latest/download/Duranva-Setup.exe always leads to the newest one. Never rename it. The link needs a GitHub sign-in with access to the repository.

The script builds from a clean copy in a short temporary folder, because the installer tools can't open very long paths. It adds the read-only update token, so installers must only be shared inside the company.

### Review phases

**Current phase: initial build.**

- **Initial build:** Claude merges its own pull requests once the relevant tests pass, without waiting for the user. Descriptions still need to be complete, because they are the shared history of the work. Write "Self-merged during the initial build" under Review feedback, plus any feedback the user has given.
- **Human review:** starts when the user says so, once the bulk of the app is finished. From then on, the user reviews and approves each pull request before it is merged. Record their feedback, and what was done about it, in the description.

Never commit tokens, passwords or other secrets. The read-only update token is kept outside the repository, in `.duranva/token.txt` in the user's home folder. Never print it.
