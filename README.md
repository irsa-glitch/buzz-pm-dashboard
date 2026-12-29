# Buzz project health

Read-only project health dashboard for Buzz Interactive. The Trello board **Project Management** is the source of truth. The app only reads the board.

## Run locally

```bash
npm run dev
```

Without `TRELLO_API_KEY` and `TRELLO_TOKEN`, the dashboard uses fictional sample data.

## Live board

Set `TRELLO_API_KEY` and `TRELLO_TOKEN` as app secrets. Never put those values in the repo or logs.
