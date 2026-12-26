# Chatterly: project state

This file is the source of truth. If code and this file disagree, one of them is a bug: fix it in the same commit.

**What it is:** a WhatsApp-style chat app on the MERN stack with Gemini features, built as a resume project.

| | |
|---|---|
| Version in progress | v1 |
| Current feature | F0 Project setup |
| Status | F0 built and tested locally. CI and deployment wait for the GitHub, Atlas, Render and Vercel accounts. |
| Last updated | 2026-12-26 |

## How we work

1. One feature at a time, backend and frontend together. The next feature starts only after you approve the current one.
2. Claude builds, tests and explains the main decisions in interview terms. You review and try it.
3. When a feature is finished, this file is updated: tickets ticked, progress table changed, new decisions logged.

**A feature is done when**

- every ticket in it is ticked
- API and socket tests pass, and its Playwright test passes
- it works in light and dark theme, at 375px and 1280px wide, and by keyboard
- loading, empty, error and offline states exist
- the UI has been checked against the anti-slop list below
- you have approved it

**Ticket tags:** `BE` backend, `FE` frontend, `TEST` tests, `OPS` repo, CI and deployment.

## Progress

| Version | Feature | Status |
|---|---|---|
| v1 | F0 Project setup | In review, F0-6 and F0-7 blocked on accounts |
| v1 | F1 Accounts and sessions | Not started |
| v1 | F2 App shell and profile | Not started |
| v1 | F3 People search and chat requests | Not started |
| v1 | F4 One-to-one messaging | Not started |
| v1 | F5 Presence, typing and receipts | Not started |
| v1 | F6 Group chats | Not started |
| v1 | F7 Images and files | Not started |
| v1 | F8 Message actions | Not started |
| v1 | F9 Landing page | Not started |
| v1 | F10 v1 release | Not started |
| v2 | A1 AI foundation | Not started |
| v2 | A2 Assistant chat | Not started |
| v2 | A3 @ai in groups | Not started |
| v2 | A4 Catch-up summaries | Not started |
| v2 | A5 v2 release | Not started |
| v3 | C1 Voice and video calls | Not started |
| v3 | C2 Voice messages | Not started |
| v3 | C3 Status updates | Not started |
| v3 | C4 v3 release | Not started |

## Needed from you

Values go in `.env` files that are never committed. Do not paste them in chat.

| Item | Needed by | Notes |
|---|---|---|
| MongoDB Atlas free cluster and its URI | F0-7 | Goes in `backend/.env` as `MONGODB_URI`, and in Render. Until then `npm run dev:memory` runs on a temporary database. |
| Empty GitHub repo named `chatterly` | F0-6 | Public, so reviewers can read it |
| Render and Vercel accounts linked to that repo | F0-7 | Free plans |
| Cloudinary account | F2-3 | Before F7, turn on "Allow delivery of PDF and ZIP files" in its Security settings. Free accounts block them. |
| Gemini API key | A1 | Free or paid tier, see decision D9 |

## Decisions

Agreed with you on 2026-12-26 unless marked.

| # | Decision | Why |
|---|---|---|
| D1 | One `auth` module and one `user` module, replacing separate `login` and `register` modules | Login and register act on the same record. One schema, one owner. |
| D2 | Email and password only | Your choice. Google sign-in and demo login are not scheduled. |
| D3 | No password reset in v1 | Your choice. Change password while signed in is included in F2. |
| D4 | New chats start as a request | Stops strangers from spamming people. |
| D5 | Files go to Cloudinary, uploaded directly from the browser with a signature from our API | Files survive restarts, reach offline people, and do not pass through our server. |
| D6 | WebRTC is used for calls in v3, not for files | Peer-to-peer files need both people online and leave no history. |
| D7 | MongoDB Atlas free tier | Nothing to install, and it runs as a replica set, so transactions work. |
| D8 | No end-to-end encryption. AI is opt-in per chat. | Server-side AI has to read text. We are open about the trade-off instead of hiding it. |
| D9 | The AI switch tells people their text goes to Google Gemini (Claude's proposal) | Google's terms say free-tier content is used to improve its products and may be seen by reviewers. Paid usage is not. |
| D10 | Vercel for the frontend, Render for the backend | Sockets need a process that stays running. |
| D11 | Own git repo with `backend/` and `frontend/` | One link for the resume, separate from the other office-work projects. |
| D12 | Plain JavaScript with ES modules | You asked for JS. |
| D13 | Vitest, Supertest and Playwright, run in GitHub Actions | Your choice of full coverage including E2E. |
| D14 | npm workspaces with one lockfile (F0) | One install and one set of commands for backend, frontend and E2E. |
| D15 | Tests and `dev:memory` use a temporary MongoDB replica set (F0) | It is the genuine database, so transactions and unique indexes behave as in Atlas. No mocks to keep in step. |
| D16 | The health check answers 200 even when the database is down, and says so in the body (F0) | Render restarts a service whose check fails, and a restart does not fix a database outage. |
| D17 | Tailwind's default palette is removed (F0) | A colour that is not in `tokens.css` cannot be used by accident. |

### Defaults I chose

You were not asked about these. Change any of them before the feature that uses it.

| Topic | Default | Used in |
|---|---|---|
| Username | 3 to 20 characters: a-z, 0-9, underscore. Can be changed. | F1 |
| Password | At least 8 characters, no forced symbols | F1 |
| Sessions | Access token 15 minutes, refresh token 30 days | F1 |
| Finding people | Usernames match by prefix. Email needs an exact match and is never shown in results. | F3 |
| Pending request | The sender can send one message until it is accepted. Declining is not announced to the sender. | F3 |
| Message length | 4,000 characters | F4 |
| Groups | Up to 100 members. You can only add people you already have an accepted chat with. New members do not see earlier messages. | F6 |
| Uploads | Images and files up to 10 MB each, 10 per message. 10 MB is Cloudinary's free limit. | F7 |
| Edit window | 15 minutes, text only | F8 |
| Delete for everyone | Within 48 hours, sender only | F8 |
| Who can turn AI on | Either person in a one-to-one chat, admins in a group. The same people can turn it off. | A1 |
| What AI can read | Only messages sent after it was turned on in that chat | A1 |

## Stack

Versions are the latest on npm on 2026-12-26.

| Area | Choice |
|---|---|
| Runtime | Node 24 |
| API | Express 5.3, Zod 4 for validation, Helmet, express-rate-limit, Pino logs |
| Database | MongoDB Atlas, Mongoose 9 |
| Live updates | Socket.IO 4.8 |
| Auth | jsonwebtoken, bcryptjs |
| Files | Cloudinary |
| AI (v2) | Gemini through `@google/genai`. The model name is an env variable, picked from Google's docs when A1 starts. |
| Frontend | React 19, Vite 8, React Router 8, Redux Toolkit 2 with RTK Query, React Hook Form |
| Styling | Tailwind 4 with our own tokens. No component library. |
| Tests | Vitest 5, Supertest, mongodb-memory-server, Playwright |

## Architecture

### Who does what

- **REST handles every stored change** (send, edit, react, create group). Validation, permissions and rate limits live in one place and are easy to test.
- **Socket.IO pushes the result** to everyone concerned. It also carries small, frequent signals: typing, delivered and read.
- **RTK Query** holds profile, search and member data. **A normalised slice** holds conversations and messages, because sockets write to them constantly.

### Connection between Vercel and Render

- REST calls go to `/api/*` on the Vercel domain, which rewrites them to Render. The refresh cookie is then first-party and works in browsers that block third-party cookies.
- The socket connects straight to Render and sends the access token in its handshake. It does not depend on cookies.
- Render's free service sleeps after 15 minutes without HTTP requests or socket messages and takes about a minute to wake. The app shows a clear "Waking the server" state instead of a frozen screen.

### Data model

| Collection | Main fields | Indexes |
|---|---|---|
| `users` | username, email, passwordHash (never selected by default), name, about, avatar, lastSeenAt | unique username, unique email |
| `sessions` | userId, tokenHash, familyId, expiresAt, revokedAt, userAgent | tokenHash, TTL on expiresAt |
| `conversations` | type (`direct`, `group`, `ai`), directKey, name, avatar, request {status, requestedBy}, lastSeq, lastMessage, ai {enabled, enabledBy, fromSeq} | unique directKey for direct chats |
| `members` | conversationId, userId, role, joinedSeq, leftAt, lastDeliveredSeq, lastReadSeq | unique (conversationId, userId), userId |
| `messages` | conversationId, seq, senderId, clientId, type, text, attachments, replyTo, reactions, forwarded, editedAt, deletedAt, hiddenFor | unique (conversationId, seq), unique (senderId, clientId) |

Three ideas worth being able to explain:

- **`seq`** is a per-conversation counter raised in the same transaction that stores the message. Order never depends on clocks, and paging uses it as the cursor.
- **`clientId`** is created in the browser before sending. If a send is retried after a dropped connection, the unique index stops a duplicate.
- **Read state is one number per member**, not a list on every message. Unread count is `lastSeq - lastReadSeq`, and marking 500 messages as read is one small write.

### Socket events

| Direction | Event | Purpose | Feature |
|---|---|---|---|
| server to client | `message:new`, `message:updated` | New, edited, deleted or reacted message | F4, F8 |
| server to client | `conversation:new`, `conversation:updated`, `conversation:removed` | Chat list changes | F3, F6 |
| server to client | `request:new`, `request:accepted` | Chat requests | F3 |
| client to server | `receipt:delivered`, `receipt:read` | Raise the member's seq number | F5 |
| server to client | `receipt:updated` | Update ticks | F5 |
| both | `typing:start`, `typing:stop` | Typing state, never stored | F5 |
| server to client | `presence:updated` | Online or last seen, only to people who share a chat | F5 |
| server to client | `ai:chunk`, `ai:done`, `ai:error` | Streamed AI reply | A2, A3 |
| both | `call:offer`, `call:answer`, `call:ice`, `call:end` | WebRTC signalling | C1 |

Rooms: `user:<id>` for each person, `conversation:<id>` for each chat. Presence is kept in memory because we run one server. Running more than one would need the Socket.IO Redis adapter.

### API responses

```json
{ "success": true, "data": {}, "message": "optional" }
{ "success": false, "error": { "code": "VALIDATION_ERROR", "message": "readable text", "details": [] } }
```

### Folders

```
chatterly
├── state.md
├── README.md
├── package.json                workspaces and shared commands
├── render.yaml                 API deployment
├── .github/workflows/ci.yml
├── backend
│   ├── src
│   │   ├── modules
│   │   │   ├── auth
│   │   │   │   ├── routes/auth.routes.js
│   │   │   │   ├── controllers/auth.controller.js
│   │   │   │   ├── services/auth.service.js
│   │   │   │   ├── models/session.model.js
│   │   │   │   └── auth.validation.js
│   │   │   ├── user            same layout, owns user.model.js
│   │   │   ├── conversation    same layout, owns conversation and member models
│   │   │   ├── message         same layout, owns message.model.js
│   │   │   ├── upload          same layout, no model
│   │   │   └── ai              added in v2
│   │   ├── sockets
│   │   │   ├── index.js
│   │   │   ├── socket.auth.js
│   │   │   └── handlers
│   │   ├── config              env.js, database.js, cloudinary.js
│   │   ├── middleware          auth, validate, rateLimit, error
│   │   ├── utils               response.js, AppError.js, logger.js
│   │   ├── app.js
│   │   └── server.js
│   ├── scripts/memory-server.js  API on a temporary database
│   ├── tests
│   ├── .env.example
│   └── package.json
├── frontend
│   ├── src
│   │   ├── app                 store, router, socket middleware
│   │   ├── features            auth, profile, people, conversations, messages, groups, ai
│   │   ├── components          shared UI: Button, Input, Avatar, Dialog, Menu
│   │   ├── pages
│   │   ├── lib                 api client, socket client, formatting
│   │   └── styles              tokens.css
│   ├── tests
│   ├── vercel.json             deployment and the /api rewrite
│   ├── .env.example
│   └── package.json
└── e2e                         Playwright tests
```

Rule for the backend: routes only wire things up, controllers only read the request and send the response, services hold the logic, and a module uses another module through its service, never its model.

## Design direction

A dense desktop tool: flat surfaces, 1px dividers, tight rows, small corner radius, no shadows except on menus and dialogs. Three columns on desktop (navigation, chat list, conversation), one at a time on phones.

### Colours

All text pairs below pass WCAG AA (4.5:1) and were calculated, not guessed.

| Token | Light | Dark |
|---|---|---|
| Background | `#FFFFFF` | `#14161A` |
| Panel | `#F3F4F6` | `#1C1F25` |
| Text | `#16181D` | `#E8EAEE` |
| Muted text | `#5A6070` | `#9AA1AF` |
| Accent fill, with white text | `#1F4FD8` | `#1F4FD8` |
| Accent as text or icon | `#1F4FD8` | `#8CA6FF` |
| Error | `#B42318` | `#FF8A7A` |
| Selected row | `#E3E9FB` | `#222C4A` |
| Divider | `#DDE0E6` | `#2C3038` |
| Field border, 3:1 | `#858C9B` | `#6A7180` |

Cobalt appears only on your own messages, unread counts, the main button, links and focus rings.

**Type:** one sans-serif family, self-hosted, with figures of equal width so times and counts line up. We use **Atkinson Hyperlegible Next**, chosen in F0-4 from four candidates in a sample chat list. It was designed for legibility: `1`, `l` and `I`, and `0` and `O`, are clearly different, which matters when people find each other by username.

### Anti-slop checklist

Checked at the end of every feature. The second column covers the places where a chat app easily falls into them.

| Banned | Our rule in Chatterly |
|---|---|
| Arrows on every button | Buttons are plain verbs. The only arrows are for navigation, such as Back on mobile. |
| Little dots between words | Separate with spacing, a comma or a new line |
| Overusing eyebrows | No small label above headings |
| Cream backgrounds | White or neutral grey |
| One italic word in the headline | One style per headline |
| Sparkle icons | AI features are labelled "AI" in text |
| Everything in a card | Lists use rows and dividers |
| The word quiet | |
| Numbered sections | |
| Pulsing green dots | Presence is written: "online" or "last seen 14:02" |
| Instrument Serif | |
| Blurry glows behind the hero | |
| Coloured left borders | Quoted replies use a tinted block with the sender's name |
| Three icon cards in a row | Landing page shows the product itself |
| Pills above the headline | |
| The word real | Say "live" or "instant", not "real-time", in interface and landing copy |
| Made-up stats | No numbers we cannot prove, no invented testimonials |
| Two-word sentences | |
| Sections fading on a scroll | Content is simply there |
| Dithering | |

## v1 tickets: the chat app

### F0 Project setup

- [x] **F0-1 OPS** Create the git repo inside `chatterly/`, add `.gitignore`, and make the outer `office-work` repo ignore this folder.
- [x] **F0-2 BE** Express app with `app.js` and `server.js` split, env variables validated at startup, database connection, response and error helpers, Helmet, CORS, logging, `GET /api/health`, clean shutdown.
- [x] **F0-3 FE** Vite, React, Router, Redux Toolkit and Tailwind, with the folder layout above, an API client and an error page.
- [x] **F0-4 FE** Colour, spacing and type tokens for both themes. Base components: Button, Input, Avatar, Dialog, Menu, Toast. A development-only page showing them all.
- [x] **F0-5 TEST** Vitest and Supertest against an in-memory MongoDB replica set, Playwright with one smoke test, ESLint and Prettier.
- [ ] **F0-6 OPS** GitHub Actions: lint, backend tests, frontend tests and E2E as parallel jobs. *Workflow written. Tick when it has passed on GitHub.*
- [ ] **F0-7 OPS** Deploy the empty app to Render and Vercel with the `/api` rewrite. Deployment problems surface now, not at the end. *`render.yaml` and `vercel.json` written and valid against their official schemas. Tick when the live link works.*

**Done when:** the public Vercel link shows a page that reads the health check from Render, and CI is green.

### F1 Accounts and sessions

- [ ] **F1-1 BE** User model with unique username and email, password hashing, and a safe public shape that never includes the hash.
- [ ] **F1-2 BE** `POST /api/auth/register`, `POST /api/auth/login`, `GET /api/auth/username-available`. Login gives the same error for an unknown email and a wrong password.
- [ ] **F1-3 BE** `POST /api/auth/refresh` with token rotation. Reusing an old token revokes that whole session family. `POST /api/auth/logout` and `/logout-all`.
- [ ] **F1-4 BE** Auth middleware and `GET /api/users/me`. Rate limits on login and register, using the visitor's own IP address. Requests pass through Vercel and Render, so check which forwarded header can be trusted.
- [ ] **F1-5 FE** Register and sign-in screens with inline validation, username check while typing, and clear server errors.
- [ ] **F1-6 FE** Access token kept in memory only. Session restored on page load, one shared refresh when several calls fail at once, protected routes.
- [ ] **F1-7 TEST** API tests including token reuse and rate limits. E2E: register, reload, still signed in, sign out.

**Done when:** a new user can register, close the tab, return signed in, and sign out everywhere.

### F2 App shell and profile

- [ ] **F2-1 BE** `PATCH /api/users/me` for name, username and about.
- [ ] **F2-2 BE** `POST /api/users/me/password`. Requires the current password and signs out other sessions.
- [ ] **F2-3 BE** Upload module: `POST /api/uploads/signature` returns a short-lived Cloudinary signature limited by folder, type and size. The old avatar is deleted when replaced.
- [ ] **F2-4 FE** App shell: navigation, chat list column, conversation column. Single column on phones with working browser Back.
- [ ] **F2-5 FE** Settings: edit profile, crop and upload avatar with progress, change password, theme (system, light, dark), sign out everywhere.
- [ ] **F2-6 TEST** API tests for profile, password and signature limits. E2E: change name and theme, reload, both persist.

**Done when:** profile and avatar changes persist, and the shell works at 375px and 1280px in both themes.

### F3 People search and chat requests

- [ ] **F3-1 BE** `GET /api/users/search?q=` by username prefix or exact email, rate limited.
- [ ] **F3-2 BE** Conversation and member models. A unique `directKey` prevents two chats between the same pair, even if both start one at the same moment.
- [ ] **F3-3 BE** `POST /api/conversations/direct` creates a request with its first message. `POST /api/conversations/:id/accept` and `/decline`. `GET /api/conversations` returns the paged chat list.
- [ ] **F3-4 BE** Socket server with token check on connect, user and conversation rooms, request events.
- [ ] **F3-5 FE** New chat dialog with search and keyboard selection. Compose the first message.
- [ ] **F3-6 FE** Requests screen with accept and decline. Pending state for the sender.
- [ ] **F3-7 TEST** API tests for duplicates, permissions and the one-message limit. E2E with two browsers: request sent, appears without reload, accepted.

**Done when:** two people can find each other and open a chat without refreshing.

### F4 One-to-one messaging

- [ ] **F4-1 BE** Message model. `POST /api/conversations/:id/messages` assigns `seq` in a transaction and ignores repeats of the same `clientId`.
- [ ] **F4-2 BE** `GET /api/conversations/:id/messages` with `before` for older pages, and `after` plus `changedSince` for catching up.
- [ ] **F4-3 BE** Push `message:new`, update the chat list order and preview.
- [ ] **F4-4 FE** Conversation view: message groups, day dividers, links, line breaks, virtualised list, older messages load without the view jumping.
- [ ] **F4-5 FE** Composer: Enter sends, Shift+Enter adds a line, grows with text, keeps a draft per chat.
- [ ] **F4-6 FE** Messages appear at once while sending. Failed ones stay with a Retry button.
- [ ] **F4-7 FE** Reconnect handling: offline and waking-server notices, then fetch everything missed, including edits.
- [ ] **F4-8 FE** Unread counts, "new messages" divider, jump to latest, unread count in the tab title.
- [ ] **F4-9 TEST** API tests for order under parallel sends, repeats and access by non-members. E2E: two browsers chat, one goes offline and catches up.

**Done when:** messages arrive instantly, in order, exactly once, even after a dropped connection.

### F5 Presence, typing and receipts

- [ ] **F5-1 BE** Online tracking across several tabs, with a short grace period so a refresh does not show as offline. Save `lastSeenAt`.
- [ ] **F5-2 BE** Delivered and read events that only ever move forward. Sent to the other members of the chat.
- [ ] **F5-3 BE** Typing events, throttled and expiring on their own.
- [ ] **F5-4 FE** "online", "last seen" and "Priya is typing" as text in the header and chat list.
- [ ] **F5-5 FE** Sent, delivered and read ticks with text for screen readers. Read is sent only when the message is on screen and the tab is focused.
- [ ] **F5-6 TEST** Socket tests for several tabs and late events. E2E: ticks change from sent to delivered to read.

**Done when:** ticks and presence stay correct with two tabs open and after a refresh.

### F6 Group chats

- [ ] **F6-1 BE** `POST /api/conversations/group`, then rename, photo and description. Admin only.
- [ ] **F6-2 BE** Add, remove, promote, demote, leave. If the last admin leaves, the longest-standing member becomes admin.
- [ ] **F6-3 BE** System messages for membership changes. Removed people lose access and their socket leaves the room at once.
- [ ] **F6-4 BE** `GET /api/messages/:id/receipts` lists who has received and read a message.
- [ ] **F6-5 FE** Create group flow: pick people, then name and photo.
- [ ] **F6-6 FE** Group info panel: members, roles, admin actions, leave group.
- [ ] **F6-7 FE** Sender names in groups, typing with several people, message info view. Ticks turn to read when everyone has read.
- [ ] **F6-8 TEST** API tests for every role and action. E2E with three browsers: create, chat, remove a member, access ends.

**Done when:** three people can run a group, and a removed member can no longer read or send.

### F7 Images and files

- [ ] **F7-1 BE** Attachments on messages. The API checks with Cloudinary that the file exists, belongs to the sender and is within the limits.
- [ ] **F7-2 BE** Allowed file types list. Scheduled removal of uploads that were never sent.
- [ ] **F7-3 FE** Attach by button, drag and drop, or paste. Preview with caption before sending.
- [ ] **F7-4 FE** Upload progress, cancel and retry per file.
- [ ] **F7-5 FE** Images keep their space while loading, so the list does not jump. Full-screen viewer with keyboard control. File rows with name, size and download.
- [ ] **F7-6 FE** Shared media and files in the chat info panel.
- [ ] **F7-7 TEST** API tests with a fake Cloudinary for type, size and ownership. E2E: send an image and a PDF, the other person opens both.

**Done when:** images and PDFs can be sent, previewed and downloaded on phone and desktop.

### F8 Message actions

- [ ] **F8-1 BE** Reply, with a short copy of the original that handles a deleted source.
- [ ] **F8-2 BE** `PATCH` to edit and `DELETE` for me or for everyone. Deleting for everyone also removes the files from Cloudinary, unless a forwarded copy still uses them.
- [ ] **F8-3 BE** Reactions: one per person per message, changeable. Forward to up to 5 chats.
- [ ] **F8-4 FE** Action menu on hover, right click, long press and keyboard.
- [ ] **F8-5 FE** Reply preview in the composer, click a quote to jump to the original, edited label, deleted placeholder.
- [ ] **F8-6 FE** Reaction picker and list of who reacted. Forward dialog with several chats.
- [ ] **F8-7 TEST** API tests for time windows and ownership. E2E: reply, react, edit, delete for everyone, seen live by the other person.

**Done when:** every action shows up for the other person without a refresh.

### F9 Landing page

- [ ] **F9-1 FE** Public page at `/` with an actual working piece of the interface, a plain description of what it does, and links to register and to the GitHub repo. Signed-in people go straight to their chats.
- [ ] **F9-2 FE** A short, honest section on privacy: what is encrypted, what is not, and how AI access will work.
- [ ] **F9-3 FE** Page title, description, social preview image and favicon.
- [ ] **F9-4 TEST** E2E: landing to registered account. Lighthouse accessibility and performance check.

**Done when:** someone who has never heard of Chatterly understands it and registers, on a phone.

### F10 v1 release

- [ ] **F10-1 BE** Security review: permissions on every route, rate limits, headers, dependency audit.
- [ ] **F10-2 FE** Accessibility review: keyboard, screen reader, contrast, touch targets.
- [ ] **F10-3 FE** Bundle size, route splitting, test with 10,000 messages in one chat.
- [ ] **F10-4 OPS** Seed script for local development with sample people and chats.
- [ ] **F10-5 OPS** README with screenshots, architecture diagram, setup steps and trade-offs.
- [ ] **F10-6 OPS** Production deploy, full pass on a phone and a laptop, tag `v1.0.0`.

**Done when:** the live link is good enough to put on the resume.

## v2 tickets: AI with Gemini

### A1 AI foundation

- [ ] **A1-1 BE** `ai` module with one Gemini service that everything else goes through: streaming, timeouts, retries, and a fake version for tests.
- [ ] **A1-2 BE** Daily limits per person and for the whole app, with token use logged. Running out gives a clear message, not a crash.
- [ ] **A1-3 BE** AI switch per chat with a system message naming who changed it. The server refuses AI requests when it is off.
- [ ] **A1-4 FE** Switch in chat info that says what is sent, to whom, and from which point. A visible "AI on" label for all members.
- [ ] **A1-5 TEST** Tests that AI never receives messages from before the switch or from chats where it is off.

### A2 Assistant chat

- [ ] **A2-1 BE** A personal `ai` conversation for each user. Replies stream over the socket and are stored when finished.
- [ ] **A2-2 BE** Conversation memory: recent messages plus a rolling summary of older ones, within a token budget.
- [ ] **A2-3 FE** Streaming reply with formatted text and code blocks, stop and regenerate.
- [ ] **A2-4 FE** Errors, limits reached and partial replies are all shown and recoverable.
- [ ] **A2-5 TEST** Stream, stop, failure half way through, reconnect during a reply.

### A3 @ai in groups

- [ ] **A3-1 BE** Detect `@ai`, build context from recent allowed messages with sender names, stream the reply to all members. One reply at a time per group.
- [ ] **A3-2 BE** Treat chat text as untrusted input. The AI has no tools and cannot act on instructions to reach other chats.
- [ ] **A3-3 FE** Mention list with people and AI. AI messages are labelled and show who asked.
- [ ] **A3-4 TEST** E2E: one person asks, all members see the same streamed answer. Tests with prompt injection attempts.

### A4 Catch-up summaries

- [ ] **A4-1 BE** `POST /api/conversations/:id/summary` for unread messages. Structured output, where each point lists the messages it came from. Long ranges are split and combined.
- [ ] **A4-2 BE** Check that every cited message exists and was in the input. Cache by message range.
- [ ] **A4-3 FE** "Summarise unread" appears at the new messages divider when there are 20 or more. Clicking a point jumps to its source message.
- [ ] **A4-4 TEST** Citation checks, very long chats, and permission tests.

### A5 v2 release

- [ ] **A5-1 TEST** A small fixed set of example chats to compare summary quality when the prompt or model changes.
- [ ] **A5-2 FE** Update the landing page and privacy section.
- [ ] **A5-3 OPS** README section on AI design, deploy, tag `v2.0.0`.

## v3 tickets: extras

Broken down in more detail when v2 is finished.

### C1 Voice and video calls

- [ ] **C1-1 BE** Signalling over Socket.IO: ring, accept, decline, busy, missed, timeout. Call history as messages.
- [ ] **C1-2 BE** STUN and TURN with short-lived credentials. Without TURN, calls fail on many mobile and office networks. Needs a provider choice.
- [ ] **C1-3 FE** Incoming call screen, call view with mute, camera and device choice, reconnect on network change.
- [ ] **C1-4 TEST** E2E with Chromium's fake camera and microphone.

One-to-one only. Group calls need a media server and are out of scope.

### C2 Voice messages

- [ ] **C2-1 FE** Record with timer, cancel and preview. Handle denied microphone access.
- [ ] **C2-2 BE** Audio attachments with duration and waveform data.
- [ ] **C2-3 FE** Player with waveform, seek and speed. Only one plays at a time.
- [ ] **C2-4 TEST** Recording formats across Chrome, Firefox and Safari.

### C3 Status updates

- [ ] **C3-1 BE** Photo and text posts visible to accepted contacts for 24 hours, removed with a TTL index. Media is cleaned from Cloudinary separately, because TTL only deletes the database record.
- [ ] **C3-2 BE** Viewer list, visible only to the author.
- [ ] **C3-3 FE** Create, view and move between statuses by tap and keyboard.
- [ ] **C3-4 TEST** Expiry, visibility and viewer list.

### C4 v3 release

- [ ] **C4-1 OPS** README, landing page, deploy, tag `v3.0.0`.

## Not scheduled

Considered and left out for now. Move one into a version to schedule it.

- Password reset by email. Until it exists, someone who forgets their password loses the account.
- Google sign-in, and a one-click demo account
- Message search
- Smart replies, rewrite and translate
- Ask your chats (RAG with vector search)
- Push notifications and installable app
- Pin, mute, archive and starred messages
- Block and report a person
- Group calls
- End-to-end encryption, see D8

## Change log

| Date | Change |
|---|---|
| 2026-12-26 | Plan created from the question and answer session |
| 2026-12-26 | F0 built: API and React skeletons, design tokens, six base components, tests, CI and deployment files |
