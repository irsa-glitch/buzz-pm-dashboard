# Buzz project health

Read-only project health dashboard for Buzz Interactive. The Trello board **Project Management** is the source of truth. The app only reads the board.

## Run locally

```bash
npm run dev
```

Without `BUZZ_TRELLO_KEY` and `BUZZ_TRELLO_TOKEN`, the dashboard uses fictional sample data.

The page stays locked until `BUZZ_DASHBOARD_PASSWORD` is set. The password is checked on the server.

## Live board

Set `BUZZ_TRELLO_KEY`, `BUZZ_TRELLO_TOKEN`, and `BUZZ_DASHBOARD_PASSWORD` as app secrets. Never put those values in the repo or logs.
