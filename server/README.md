# Duranva server

Shares drawings between people. What it will become, and what has been decided, is in the [server plan](../server-plan.md).

```powershell
npm run server
```

This starts a local server at http://127.0.0.1:4780 that only your own computer can reach. Open that address in Edge or Chrome for the website. It has made-up people instead of Microsoft sign-in, and a PostgreSQL database inside it, so there is nothing to install. The database is empty each time. To keep it, set `DURANVA_SERVER_DATA` to a folder. `DURANVA_SERVER_PORT` changes the port.

To try sharing, run `npm run demo`. It opens the app and the website with a local server in between. Sign in as someone else in each. Everything on the server is gone once the app is closed.

A copy of the app that isn't installed connects to the address in `DURANVA_SERVER`. Installed copies don't know of a server yet, so sharing only shows in them during a [demo for testers](../server-plan.md#the-demo-in-the-installed-app).

- `app.ts`: the addresses that the server answers
- `drawings.ts`: drawings, folders and sharing, and who may do what
- `comments.ts`: comments and mentions
- `live.ts`: people working on a drawing at the same time. The rules for combining changes are in [live](../src/renderer/src/live), because the app uses them too
- `website.ts`: serves the website, with strict rules for what the page may load. Its code is in [src/web](../src/web), and the rest is the app's own interface
- `classification.ts`: refuses drawings with a classification that isn't allowed
- `database.ts`: the tables
- `local/`: the made-up people. Nothing outside that folder may use them, so that they can't end up on the real server

The tests are in [tests/unit/server](../tests/unit/server) and run with the other unit tests.
