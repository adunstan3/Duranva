# Duranva server plan

How people will share drawings and work on them together. This is a plan. The [order of work](#order-of-work) shows what's done.

**In short:** one central server on an unclassified network, with Microsoft sign-in. People reach it from the desktop app or from a website that runs the same code. The desktop app keeps working fully offline with `.drva` files.

## What's decided

| Topic | Decision |
| --- | --- |
| Where it runs | One central server on Durandal's own computer, for unclassified networks only. Nothing is stored in a cloud |
| Ways in | The desktop app and a website, both with sharing and live editing. The desktop app also works offline. The website only works online |
| Sign-in | Microsoft, through Durandal's government version of it. Only the sign-in and the staff directory, never drawings |
| Sharing | With several people at once, and through team folders. No saved groups to begin with, because nothing should need updating by hand |
| Uploading | Makes a new drawing on the server. The local file stays as it is |
| Downloading | Saves a separate `.drva` copy that is no longer linked to the server |
| Bringing an edited copy back | Always becomes a new drawing. Nothing is merged |
| Version history | Shared drawings get their own, on the server |
| Comments | Follow the element they're on, can call out people by name, and stay on the server only |
| Notifications | On the home screen. No emails |
| Classifications | The server holds UNCLASSIFIED and CUI drawings |
| Classification warning | Shown when someone with an internet connection picks SECRET or a custom classification |
| Testing | A local server with made-up users, which can also be used for demos |

## Questions to settle before real use

None of these stop development.

1. **Is the server computer ready for CUI?** Keeping drawings off the cloud should avoid the rules for [cloud storage](https://www.ecfr.gov/current/title-48/chapter-2/subchapter-H/part-252/subpart-252.2/section-252.204-7012), but the computer itself still has to meet Durandal's CUI requirements, which are usually NIST SP 800-171. So do its backups. Whoever handles security at Durandal needs to confirm this. *Suggestion: the real server allows only UNCLASSIFIED until they have.*
2. **Which government version of Microsoft's cloud is it?** GCC High has its own sign-in and directory addresses, and plain GCC uses the ordinary ones. The addresses are therefore settings. Whether the staff directory can be searched there has to be tried. An administrator also has to register the app.
3. **Who looks after the server?** Someone has to do updates, backups and access, and the computer has to stay on.
4. **Do people outside Durandal need access?** *This plan assumes not.*

## Classification rules

### The warning

When someone online picks a classification above CUI, or any custom one, the app asks first:

> **You're connected to the internet. Mark this SECRET?**
> Classified work belongs on a classified network.

- It appears for the whole drawing and for a single section, including when a paste would raise the drawing.
- Being on *a* network isn't enough to show it, because classified networks are networks too. The app counts as online when it can reach the Duranva server or the update service.
- Checking the connection never sends the classification or anything about the drawing.
- This doesn't need the server, so it can be released first.

### What the server accepts

*Suggested:* the server only accepts classifications on its own short list: UNCLASSIFIED and, once where it runs is approved, CUI. Everything else is refused, for three reasons found in the app as it is now:

- **Custom classifications can't be ranked safely.** Each user can drag their own into any order, even below CUI. The server can't rely on that order. If variants such as `CUI//SP-CTI` are needed, an administrator adds them to the list.
- **Old versions keep their old classification.** A `.drva` file contains its saved versions, so a drawing marked CUI today can hold a version marked SECRET. Uploading has to check the drawing, every section and every saved version.
- **Older drawings can have no classification.** Those need one before they can be uploaded.

The server does these checks itself, because an app can be out of date or altered. In a shared drawing, a classification that isn't on the list is refused rather than just warned about.

These checks only read labels. They can't tell whether an unmarked drawing holds classified content. The server therefore also needs an agreed clean-up procedure, in which an administrator locks a drawing and removes it, its versions and its backups.

## What people will see

- **Home screen:** Recent files as now, plus "Shared with me", "My drawings" and team folders once signed in. Without a connection, those show that they're unavailable and everything local still works.
- **Share button:** For a local drawing it uploads a copy, then opens the sharing window. For a shared drawing it goes straight there.
- **Working together:** Everyone's cursor, selection and name, and a list of who's there. Undo only reverses your own changes.
- **Status in the title bar:** "Saved to the server", "Reconnecting" or "Offline".
- **Save a copy:** Downloads a `.drva` file without comments. *Suggested: it records which shared drawing it came from, so an edited copy can be traced when it's uploaded again. This can be switched off for copies going to another network.*

### Sharing

| | Look | Comment | Edit | Share, move and delete |
| --- | --- | --- | --- | --- |
| Viewer | ✓ | ✓ | | |
| Editor | ✓ | ✓ | ✓ | |
| Owner | ✓ | ✓ | ✓ | ✓ |

- People are found by name in the company directory.
- Everything in a team folder is shared with the folder's members. Someone who also has access to a single drawing gets the higher of the two roles.
- Every drawing and folder always has an owner. An administrator can pass on the drawings of someone who has left.
- Deleted drawings can be restored for 30 days.
- Removing someone takes effect immediately, even while they have the drawing open.

*The roles and the 30 days are suggestions.*

### Comments

- A comment goes on an element or a spot on the canvas, with replies underneath. Resolving a thread hides it, and a new reply brings it back.
- People can delete what they wrote, but not a conversation that others have answered in. Owners can delete anything.
- If its element is deleted, a comment stays where the element was.
- Typing `@` offers people who have access. Owners are also offered others, which shares the drawing with them.
- A bell on the home screen counts new mentions. Clicking one opens the drawing at the comment.
- These are separate from the notes in the app today. Notes are part of the drawing, so they stay in `.drva` files.

### Version history

The app already keeps named versions inside each file. For shared drawings, the server keeps the versions instead. It also saves one automatically while people work, and before any restore. People can name a version, look at it, restore it for everyone or open it as a new drawing. Versions already in an uploaded file come along.

Automatic versions stay for 90 days, and named ones until an owner deletes them. While people work, one is kept every half hour, and another before the first change after a break. A downloaded copy comes without the versions.

### Losing the connection

A short interruption is harmless. Changes are kept on the computer and combined when the connection returns. If the app stops meanwhile, they're kept as a draft on the home screen. If access was removed or the drawing was deleted, they can be saved as a new local drawing.

Working offline on purpose uses "Save a copy", which comes back as a new drawing.

## How it works

```
Desktop app ─┐                 ┌─ Accounts, folders, sharing, comments ─┐
             ├── HTTPS / WSS ──┤                                        ├── PostgreSQL
Website ─────┘                 ├─ Live editing ─────────────────────────┘
                               └─ Pictures ── file storage
```

| Part | Choice | Why |
| --- | --- | --- |
| Server | Node and TypeScript | Can reuse the app's code for reading and checking drawings |
| Database | PostgreSQL | Dependable, and easy to host and back up |
| Live editing | Our own, over WebSockets with [ws](https://github.com/websockets/ws). Each change is a small set of new values, and the server puts them all in one order | The server can check the classification in a change before anyone else gets it, and what was deleted is really gone. The first idea was [Yjs](https://docs.yjs.dev/), which combines changes before they can be checked and keeps traces of old ones |
| Website sign-in | MSAL Browser | Microsoft's library for websites |
| Desktop sign-in | MSAL Node, through the normal browser | [Microsoft's route for Electron](https://learn.microsoft.com/en-us/entra/identity-platform/tutorial-v2-nodejs-desktop), where MSAL Browser isn't supported |
| Packaging | To be chosen with whoever looks after the computer | It has to start by itself with the computer, and be easy to update |

The server lives in this repository, in a `server` folder, so it always matches the app.

### What changes in the app

The app is in good shape for this: drawings are plain data, every element has a permanent ID, and every change is already a small operation. These parts need work:

- **Opening and saving:** `DocumentSession` only knows files and drafts. It gets a third kind of place, a drawing on the server.
- **Desktop-only features:** The interface reaches Windows through one list of functions, `DuranvaApi`. The website needs its own version of that list. Updates, screen recording and going back to a previous version are left out there. PDF export goes through the browser's print window, and background removal runs in the browser itself.
- **What stays in the browser:** The website keeps drawings on the server. Only changes that couldn't be sent and a person's own library stay in the browser, also after signing out. That suits computers where everyone has their own Windows account.
- **Calibri:** It can't be bundled, so on computers without it the website shows Carlito, which has the same spacing.
- **Security rules:** The page can only load its own content today. The desktop app's connections go through its main process where possible, and any exception is limited to the one server address.

### Combining changes

| Data | When two people change it at once |
| --- | --- |
| Different elements, or different properties of one | Both changes are kept |
| The same property | The last change wins |
| Text in a shape | Both people's typing is combined |
| A table | The last change wins to begin with, for the table as a whole |
| Two sections moved to the same spot | The second one moves to the closest free place |
| Layer order | Each element gets a sortable position in place of a place in a numbered list, so moves don't disturb each other |
| Pictures | Stored once each, by the fingerprint they already have. They never change |

Three things need particular care:

- **Combined results can break the app's own rules.** Two people can move two sections into the same spot, or one can delete a section while another adds to it. The app needs a repair step that gives every computer the same result.
- **Undo** now assumes one person. In shared drawings it has to follow each person's own changes. Restoring a version is a change like any other, so it can be undone too.
- **Different app versions.** The app drops details that it doesn't recognise, so an older copy could damage a newer drawing. The server tells apps that are too old to update, and only lets them look.

## Security

- Every request and live connection is checked for who it is and what they may do, on the server.
- Only accounts from Durandal's own Microsoft organisation are accepted.
- Sign-in details are kept in Windows' protected storage, never in drawings, logs or feedback reports.
- Everything is encrypted on the way and in storage, including backups.
- A log records sign-ins, sharing, downloads, deletions and refused uploads, without the content of drawings.
- Uploads have size limits and go through the same checks as files opened in the app. Uploaded SVG pictures are only ever shown as images, so nothing inside them can run.
- Restoring from a backup is practised before the first real use, and regularly after that.

## Testing and demos

| What | How |
| --- | --- |
| Who may do what | Tests for every role and action, including people without any access |
| Classification | Tests for the drawing, sections, saved versions, pastes, custom classifications and altered apps |
| Combining changes | Tests that make random changes on several copies in different orders, and check that all end up the same |
| Working together | Playwright runs two windows as different people. It checks edits, cursors, comments and mentions, and cuts one connection and restores it |
| Real sign-in | By hand on a test server, before each release |
| Load | Many people in one large drawing, on the test server |

**Demo:** one command starts everything locally. The sign-in screen offers "Alice", "Bob" and others in place of Microsoft. Open the desktop app as Alice and the website as Bob, side by side.

**The made-up users must never work on the real server.** Their code is left out of the real server's build, rather than switched off by a setting. A test checks that it isn't there.

Automatic tests stay headless, as they are now.

### The demo in the installed app

Testers can start a demo from the home screen, or join one on their network. It's the local server with made-up people, running inside the installed app, and it only takes UNCLASSIFIED drawings. It starts with about 100 made-up drawings from a company of six, in shared project folders. Everything in it is deleted when it ends. Others can only join if whoever starts it allows that, because anyone on the network can then be any of the made-up people, and nothing is encrypted.

It has to go before the final version. These belong to it and nothing else:

- `src/main/demo.ts`, `src/shared/network.ts`, `src/web/insecure.ts`, `src/renderer/src/panels/Demo.tsx`, `server/local/models.ts` and `server/local/samples/`, with `DURANVA_SERVER_SAMPLES` in `server/local/main.ts`
- `demo` in `src/shared/api.ts`, `src/preload/index.ts` and `src/web/api.ts`, and where `src/main/index.ts`, `src/web/main.ts` and `HomeScreen.tsx` use it
- The `dist` lines in `electron-builder.yml` and the two extra builds in `scripts/release.mjs`
- `DURANVA_SERVER_NAMES`, `_HOST`, `_ACCEPTED` and `_MODELS` in `server/local/main.ts`
- `tests/e2e/demo.spec.ts` and `tests/unit/network.test.ts`

## Order of work

Each stage is useful by itself and is split into small pull requests.

1. **Classification warning.** Desktop app only, no server needed. *Done. It checks the update service, and will also check the Duranva server once there is one.*
2. **Groundwork.** The local server, database, made-up users and demo command. The app's interface running in a browser. *Done. See the [local server](server/README.md).*
3. **Sign-in and shared files.** Upload, download, people, team folders, roles and the classification checks. One person edits at a time, and others can look. *Done in the app and on the website, with made-up people. Until there is a real server, installed copies only show it during a demo.*
4. **First real use.** Microsoft sign-in, the test and real servers on Durandal's own computers with encrypted connections, backups and the activity log. A small group tries it with UNCLASSIFIED drawings, then with CUI once that is approved.
5. **Live editing.** Combined changes, cursors, reconnecting and undo for each person. *Done in the app and on the website, ahead of stage 4.*
6. **Version history on the server.** *Done.*
7. **Comments, mentions and the bell.** *Done.*

Stages 1 to 3 don't depend on the questions at the top. Stage 4 does.

## Not included for now

- Saved groups of people
- Emails
- Merging an offline copy back into a shared drawing
- Comments in `.drva` files
- Access for people outside Durandal
- Servers on classified networks
- Phones
