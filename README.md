# Chatterly

A chat app on MongoDB, Express, React and Node, with Socket.IO for live messages and Gemini for AI features. It is being built one feature at a time. [state.md](state.md) holds the plan, the decisions and what is finished.

## Run it locally

You need Node 24.

```
npm install
npm run dev:memory
```

Open http://localhost:5180. This uses a temporary MongoDB that is empty again after every restart. The first start downloads it (about 435 MB on Windows), which can take a few minutes.

To keep your data, use MongoDB Atlas:

1. Copy `backend/.env.example` to `backend/.env`.
2. Fill in `MONGODB_URI`. In Atlas, allow your IP address under Network Access.
3. Run `npm run dev`.

Every shared component is shown at http://localhost:5180/dev/ui while developing.

## Checks

| Command                                   | What it does                                                               |
| ----------------------------------------- | -------------------------------------------------------------------------- |
| `npm run check`                           | Everything below, at the same time                                         |
| `npm run lint` and `npm run format:check` | Code rules and formatting                                                  |
| `npm run test:backend`                    | API tests against a real MongoDB replica set                               |
| `npm run test:frontend`                   | Component and page tests                                                   |
| `npm run test:e2e`                        | Browser tests against the production build. Needs Google Chrome installed. |

GitHub Actions runs the same checks on every push to `main` and every pull request.

## Deploy

**API on Render**

1. New > Blueprint, then choose this repository. Render reads [render.yaml](render.yaml).
2. Enter `MONGODB_URI`, and `CLIENT_ORIGIN` as the address of the Vercel site.
3. In Atlas, allow access from Render's outbound IP addresses under Network Access.

**Frontend on Vercel**

1. Import the repository and set the root directory to `frontend`.
2. If Render gave the API an address other than `chatterly-api.onrender.com`, change it in [frontend/vercel.json](frontend/vercel.json).

Open `/status` on the Vercel address. It shows whether the API and the database are reachable.
