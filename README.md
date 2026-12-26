# Chatterly

A chat app for the browser: one-to-one and group chats with photos, files, replies, reactions and live ticks. Built with MongoDB, Express, React and Node, with Socket.IO for live updates. AI features with Gemini come next. Try it at https://chatterly-chat.vercel.app. The server sleeps when unused, so the first visit can take about a minute. [state.md](state.md) holds the plan, every decision and what is finished.

![A group chat on a wide screen, in the light theme](docs/chat-light.png)

<img src="docs/phone-list.png" alt="The chat list on a phone, in the dark theme" width="300"> <img src="docs/phone-chat.png" alt="A conversation on a phone, in the dark theme" width="300">

## What it does

- Find people by username. A first message arrives as a request that can be accepted or declined.
- Groups of up to 100 people, with admins.
- Photos and files, uploaded straight from the browser to Cloudinary.
- Reply, edit, delete, react and forward.
- Typing, online and last seen, and sent, delivered and read ticks.
- Messages written offline wait, and go out in order when the connection returns.

## How it works

```mermaid
flowchart LR
  B[React app in the browser]
  V[Vercel: static files]
  A[Express and Socket.IO on Render]
  M[(MongoDB Atlas)]
  C[(Cloudinary)]
  B -- "page, and /api requests" --> V
  V -- "forwards /api" --> A
  B <-- "WebSocket: new messages, ticks, typing" --> A
  A <--> M
  A -- "signs uploads, checks files" --> C
  B -- "uploads and shows files" --> C
```

Requests handle everything that is stored. The server then pushes the result over the socket to everyone concerned.

- **Order without clocks.** Each chat has a counter that is raised in the same transaction that stores the message. Browsers spot a missed message as a gap in the numbers.
- **No doubles.** The browser gives every message an id before sending. A unique index refuses the second copy when a send is repeated.
- **Cheap read state.** One number per member instead of a mark on every message.
- **Sessions that can end.** Access tokens last 15 minutes. Refresh tokens change with every use, live in a cookie that scripts cannot read, and using an old one ends the session.

## Trade-offs

| Choice                                                                        | What it costs                                                             |
| ----------------------------------------------------------------------------- | ------------------------------------------------------------------------- |
| No end-to-end encryption, because AI features on the server have to read text | Whoever runs the server can read messages. The start page says so.        |
| One server, with online state and rate limits in memory                       | A second server would need the Socket.IO Redis adapter and a shared store |
| Files have long random addresses instead of expiring links                    | Anyone who is given an address can open the file                          |
| Render's free plan                                                            | The server sleeps when unused, and takes about a minute to wake           |
| No password reset yet                                                         | Someone who forgets their password loses the account                      |

## Run it locally

You need Node 24.

```
npm install
npm run dev:memory
```

Open http://localhost:5180 and sign in as `priya@example.com` with the password `sample password`. In a private window, sign in as `omar@example.com` to see both sides. This uses a temporary MongoDB with sample data, which starts over after every restart. The first start downloads it (about 435 MB on Windows), which can take a few minutes.

To keep your data, use MongoDB Atlas:

1. Copy `backend/.env.example` to `backend/.env`.
2. Fill in `MONGODB_URI`. In Atlas, allow your IP address under Network Access.
3. Run `npm run dev`.

Every shared component is shown at http://localhost:5180/dev/ui while developing.

The start page has a demo of both sides of a chat, which needs no account or server. After changing the logo or the headline, run `node e2e/scripts/make-images.js` to redraw the link preview and icons.

## Checks

| Command                                   | What it does                                                               |
| ----------------------------------------- | -------------------------------------------------------------------------- |
| `npm run check`                           | Everything below, at the same time                                         |
| `npm run lint` and `npm run format:check` | Code rules and formatting                                                  |
| `npm run test:backend`                    | API tests against a temporary MongoDB replica set                          |
| `npm run test:frontend`                   | Component and page tests                                                   |
| `npm run test:e2e`                        | Browser tests against the production build. Needs Google Chrome installed. |

GitHub Actions runs the same checks on every push to `main` and every pull request.

## Deploy

**API on Render**

1. New > Blueprint, then choose this repository. Render reads [render.yaml](render.yaml).
2. Enter `MONGODB_URI`, the three Cloudinary values, and `CLIENT_ORIGIN` as the address of the Vercel site, without a slash at the end.
3. In Atlas, allow access from Render's outbound IP addresses under Network Access.

**Frontend on Vercel**

1. Import the repository and set the root directory to `frontend`.
2. If Render gave the API an address other than `chatterly-api.onrender.com`, change it in [frontend/vercel.json](frontend/vercel.json).

3. Add `VITE_SOCKET_URL` with the address of the API on Render. Live updates connect to it directly.

Link previews use the project's production address on Vercel. If the project has more than one address, or your own domain, set `SITE_URL` to the one people should use, and deploy again.

**Check once after deploying**

Rate limits count per visitor, so the API must know how many proxies are in front of it. Sign in on the Vercel address, find that request in Render's logs, and look at its `x-forwarded-for` header. Count the addresses from your own to the last one, both included, and set `TRUST_PROXY_HOPS` in [render.yaml](render.yaml) to that number. It is 4 with Vercel in front of Render. Too low makes visitors share limits. Too high lets them make up their address.

If the API does not run at `chatterly-api.onrender.com`, change its address in the Content-Security-Policy of [frontend/vercel.json](frontend/vercel.json) too, both times.

Open `/status` on the Vercel address. It shows whether the API and the database are reachable.
