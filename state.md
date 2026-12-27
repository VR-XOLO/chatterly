# Chatterly: project state

This file is the source of truth. If code and this file disagree, one of them is a bug: fix it in the same commit.

**What it is:** a WhatsApp-style chat app on the MERN stack with Gemini features, built as a resume project.

| | |
|---|---|
| Version in progress | v3 |
| Current feature | C2 Voice messages |
| Status | v2.0.0 is online at https://chatterly-chat.vercel.app. The redesign and v3 are on the branch `redesign`, not online yet. |
| Last updated | 2026-12-27 |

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
| v1 | F0 Project setup | Done |
| v1 | F1 Accounts and sessions | Done |
| v1 | F2 App shell and profile | Done |
| v1 | F3 People search and chat requests | Done |
| v1 | F4 One-to-one messaging | Done |
| v1 | F5 Presence, typing and receipts | Done |
| v1 | F6 Group chats | Done |
| v1 | F7 Images and files | Done |
| v1 | F8 Message actions | Done |
| v1 | F9 Landing page | Done |
| v1 | F10 v1 release | Done |
| v2 | A1 AI foundation | Done |
| v2 | A2 Assistant chat | Done |
| v2 | A3 @ai in groups | Done |
| v2 | A4 Catch-up summaries | Done |
| v2 | A5 v2 release | Done |
| v3 | C5 Emoji and profile photos | Done |
| v3 | C6 GIFs | Done |
| v3 | C3 Status updates | Not started |
| v3 | C1 Voice and video calls | Not started |
| v3 | C2 Voice messages | Done |
| v3 | C4 v3 release | Not started |

## Needed from you

Values go in `.env` files that are never committed. Do not paste them in chat.

| Item | Needed by | Notes |
|---|---|---|
| `MONGODB_URI` and `CLIENT_ORIGIN` entered in Render | F0-7 | Done |
| Render and Vercel accounts linked to that repo | F0-7 | Done, free plans |
| Cloudinary account | F2-3 | Done. PDF and ZIP delivery works on the live site, tested by the owner on 2026-12-26 |
| Gemini API key | A1 | Done, on Render since v2, free tier |
| KLIPY API key | C6 | Free, from the KLIPY Partner Panel. Goes into `backend/.env` as `KLIPY_API_KEY`, and into Render before C6 goes online. The test key allows 100 requests an hour, the production key needs a review by them. |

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
| D18 | A replaced refresh token still works for 10 seconds (F1) | Two tabs can refresh at once, or a reload can lose the reply. Without this, normal use would look like token theft. |
| D19 | After "sign out on all devices", an access token already issued works for up to 15 minutes (F1) | Checking the database on every request would remove the point of short-lived tokens. |
| D20 | localStorage holds the user id, never a token (F1) | It saves signed-out visitors a request and signs out other tabs. |
| D21 | Upload size is checked after the file reaches Cloudinary (F2) | A Cloudinary signature can fix the name and formats but not the size. A file that is too large is deleted and never used. |
| D22 | Photos are cropped in the browser to 512 by 512 (F2) | Uploads stay small, and location data in the original photo never leaves the device. |
| D23 | A declined request looks pending to its sender (F3) | Nothing in the API or the socket events gives it away. If the person who declined writes later, that accepts it. |
| D24 | The socket skips long polling and uses WebSocket only (F3) | One connection per browser, and no sticky sessions needed on the server. |
| D25 | Ending a session closes its socket (F3) | Signing out everywhere reaches open browsers at once instead of within 15 minutes. |
| D26 | Reading is stored with `POST /api/conversations/:id/read` (F4) | It is a stored change, so it follows the REST rule. F5 only has to show it to the other person. |
| D27 | After a lost connection the browser asks for everything after the last message without a gap (F4) | Live messages can arrive before the missed ones. If more than 200 were missed, it loads the newest page instead. |
| D28 | Unsent messages wait in order, and go out by themselves when the connection returns (F4) | A later message cannot overtake a failed one. They live in memory only, so the browser asks before a reload discards them. Drafts are in memory too. |
| D29 | Enter adds a line on touch devices (F4) | Touch keyboards have no Shift+Enter. The Send button sends. |
| D30 | Presence, receipts and typing are shared only once a request is accepted (F5) | Otherwise anyone could send a request to find out when a stranger is online. |
| D31 | The receiving browser confirms delivery (F5) | "Delivered" then means the message arrived, not that the server tried to send it. |
| D32 | Every presence state carries the time it began (F5) | Updates can arrive in the wrong order. The one that began later wins. |
| D33 | Someone counts as offline 5 seconds after their last tab closed (F5) | A refresh also disconnects. "Last seen" still shows the moment of leaving. |
| D34 | Leaving a group sets `leftAt`, the member record stays (F6) | Old messages keep the name of who wrote them. Every access check looks for members without `leftAt`. |
| D35 | System messages store facts, not sentences (F6) | Each reader gets their own wording, such as "You added Omar" or "Priya added you". |
| D36 | Every group change also writes a message, in the same transaction (F6) | Both raise `lastSeq` on the same record, so MongoDB runs them one after the other. Two admins cannot both step down, and nobody can write while being removed. |
| D37 | Live updates of one chat are sent one at a time (F6) | A slow update cannot reach someone who was removed while it was being prepared. |
| D38 | Groups do not show who is online, and only the sender sees who read a message (F6) | Members may be strangers to each other. |
| D39 | A signed upload gets a record, and using the file deletes it in the same transaction as the message (F7) | Each file is used once, and whatever still has a record after a day was abandoned and is deleted. |
| D40 | Files upload as soon as they are added, before Send (F7) | Sending is then instant, and problems show up while the message can still be changed. |
| D41 | Cloudinary shrinks photos to 2560 pixels before storing them (F7) | This also removes the location that phones write into photos. Checked with a tagged photo. |
| D42 | Files have long random addresses, but anyone who has the address can open them (F7) | Cloudinary serves them without knowing our accounts. Someone removed from a group keeps access to addresses they already had. Expiring links would need our server for every photo. |
| D43 | The first message to a stranger cannot include files (F7) | Nobody should receive pictures from people they have not accepted. |
| D44 | A reply stores the first 200 characters of the original, and editing or deleting the original updates those copies (F8) | Drawing a reply needs no second lookup, and a deleted text does not live on in quotes. |
| D45 | A deleted message keeps its record and number, without content (F8) | Browsers find missed messages by gaps in the numbers, so a number must never disappear. |
| D46 | Changes to a message go to each person who may see it, not to the whole chat (F8) | Otherwise a reaction to an old message would send its text to people who joined the group later. |
| D47 | A forwarded message points to the same file as the original (F8) | Nothing is uploaded again. The file is deleted with the last message that uses it. |
| D48 | Forwarded messages cannot be edited (F8) | Otherwise someone could change the words of another person under the "Forwarded" label. |
| D49 | The landing page shows both sides of one conversation, drawn with the components of the app (F9) | Visitors use the product instead of looking at pictures of it. It keeps its state in the page and makes no requests, so it works while the server sleeps. |
| D50 | The first download holds the landing page. The forms and the app load when needed (F9) | Lighthouse needed no more than this. F10-3 looks at the rest of the bundle. |
| D51 | The page says what is missing: end-to-end encryption, password reset, account deletion (F9) | People can decide with the facts before they register. Update it whenever one of these changes. |
| D52 | A live connection needs a session that has not ended, not only a valid token (F10) | D19 lets a token work for up to 15 minutes after signing out. A connection opened in that time would have stayed open for good. |
| D53 | Limits for signed-in people count per account, for visitors per address (F10) | Changing networks does not start a new count. |
| D54 | The API refuses to start in production without `TRUST_PROXY_HOPS` (F10) | Otherwise all visitors look like one and share the limits for signing in and registering. |
| D55 | A quote shows the start of an older message to people who joined later (F10) | Whoever replies chooses to show it, as with forwarding. The landing page says so. |
| D56 | Browser tests run with the security headers of the live site (F10) | A content security policy that blocks something fails a test, not a visitor. |
| D57 | Known sample accounts exist only in the temporary database (F10) | Nobody can sign in to the live site with a password from this repo. |
| D58 | The API trusts 4 proxies, and signing in and registering have a second, generous limit for the address before the visitor's (F10) | Visitors come through Vercel, but anyone can also call Render directly, with one proxy less. Such a request can make up a visitor address, but not the one before it. |
| D59 | One function hands chat text to AI, and one service talks to the model (A1) | The switch, the starting point and the limits are then checked in one place each, and no feature can forget them. |
| D60 | Turning AI on again starts from that moment (A1) | What was written while it was off was written in the belief that no AI reads it. Quotes of older messages are left out for the same reason. |
| D61 | `gemini-3.5-flash-lite` as the model (A1) | In one short test on the free tier its first word came after 1.6 seconds. `gemini-helium` took 80. The model is a setting. |
| D62 | Requests are sent with `store: false`, and logs hold numbers but no text (A1) | Google otherwise keeps requests for days. Our logs should not become a second copy of the chats. |
| D63 | The app says whether Google's free or paid tier is in use (A1) | On the free tier Google may use what is sent, and its terms ask not to send personal information. For chats of other people, the paid tier is the right one. |
| D64 | Daily limits are counted in the database, and failures are given back (A1) | Render's free server restarts often, which would reset a count in memory. |
| D65 | The assistant is its own module, not a third type of conversation (A2) | It has no members, receipts, reactions or forwarding, and every one of those would have needed an exception. |
| D66 | A question and its answer are one document (A2) | A question without an answer is easy to find and ask again, and a new answer replaces one field. A failed try never replaces a whole answer. |
| D67 | Answers are written on the server apart from the request, and sent over the socket (A2) | They go on when the browser loses its connection. Every piece says where it belongs, so a browser notices a missing one and loads the text so far. |
| D68 | The assistant remembers the newest 12,000 to 24,000 characters word for word, and a summary of the rest (A2) | Sending everything would cost more with every question. The summary is written after an answer, so nobody waits for it. It counts for the limit of the app, not of the person. |
| D69 | Answers are drawn with react-markdown, without HTML and pictures (A2) | What a model writes is not trusted. A picture address could tell someone else what was asked. |
| D70 | An AI answer is a message of its own type, stored under the person who asked (A3) | Unread counts, replies, reactions and catching up work without new code. That person can delete it for everyone. The API sends the sender as `ai`, so it never looks like their words. It cannot be edited or forwarded. |
| D71 | An answer in a chat uses only what every member may read (A3) | Everyone sees the answer, so it starts where the newest member joined. If someone joins while it is written, it is dropped. |
| D72 | The model sees the writer's name at the start of every line (A3) | With JSON, Gemini believed a message that contained a made-up line of someone else. This way a made-up line still carries the name of who typed it. |
| D73 | The AI in chats has no tools, and the server never acts on what it writes (A3) | The most a hidden instruction can do is make one answer wrong. Links in answers show where they lead. |
| D74 | One answer at a time per chat, up to three more wait. Kept in memory (A3) | Enough for one server, like the assistant. A shared queue would be needed for several servers. |
| D75 | A summary numbers the messages it sends, and accepts only those numbers back (A4) | Models make up sources. A point without a source that was sent is dropped, so every point leads to a message. This proves that the message exists, not that the point is right, so the dialog says to check. |
| D76 | Long ranges are split into up to five parts, and the parts are merged (A4) | The merge step cites points, not messages, and the server follows them back. So the merge cannot make up a message either. |
| D77 | Finished summaries stay in memory for an hour, found by a hash of all the text that was sent (A4) | An edit or a deletion changes the hash, so nothing outdated is shown. No private text is stored a second time. A restart only costs one more request. |
| D78 | "Summarise unread" is above the chat while the first new message is not loaded (A4) | The "New messages" line cannot be shown then, and that is when a summary helps most. |
| D79 | Summary quality is scored by rules on ten made-up chats, not by a second model (A5) | The same summary always gets the same score, so a change to the prompt or model can be compared. It needs a key and varies a little, so it is not part of `npm run check`. |
| D80 | The server finds lines that pose as another member, and adds who typed them (A5) | The quality set showed that Gemini reported such a line as that member's words, although the prompt forbids it. |
| D81 | Frimousse for the emoji picker (C5) | It has no styles of its own, so it takes ours, and draws only the rows on screen. emoji-mart was last released in 2024. |
| D82 | The names of the emoji come from our own site (C5) | The library's default is a public server. Our content security policy blocks it, and it would see who opens the picker. 96 kB, loaded when the picker opens for the first time. |
| D83 | The large profile photo is worked out from the address of the small one (C5) | Photos were always stored at 512 pixels, so older ones work too, without changing the database. |
| D84 | KLIPY for GIFs (C6), chosen by the owner | Google closed Tenor's API on 2026-06-30. GIPHY charges for a production key, KLIPY says it does not. |
| D85 | The browser searches KLIPY directly, so its key is visible to signed-in people (C6) | KLIPY's integration requirements forbid sending requests through a server, and caching, without written approval. The key can only read GIFs. The worst misuse is using up its requests, and it can be replaced in their Partner Panel. |
| D86 | A GIF is stored as an address, which must be on static.klipy.com, static1 or static2 (C6) | Everyone in a chat loads it, so any other address would let a sender learn the readers' IP addresses. KLIPY also forbids keeping copies. If KLIPY removes a GIF, it disappears from old messages. |
| D87 | Voice messages are recorded as AAC where the browser can, otherwise as WebM or Ogg with Opus (C2) | Every browser plays AAC. Firefox cannot record it. AAC files are about three times larger here, at most a few MB for 5 minutes. |
| D88 | Voice messages are stored as raw files, without converting them (C2) | Cloudinary counts conversions against the free limit. Playing, jumping and speed work without. |
| D89 | The browser measures the length and the waveform (C2) | WebM recordings do not contain their length, and measuring on the server needs ffmpeg. A sender could lie, which only makes their own message look odd. The API checks the limits. |
| D90 | One player for the whole app, outside of React (C2) | The message list removes rows that scroll away, and the sound must not stop with them. It also makes sure only one plays. |

### Defaults I chose

You were not asked about these. Change any of them before the feature that uses it.

| Topic | Default | Used in |
|---|---|---|
| Username | 3 to 20 characters: a-z, 0-9, underscore. Can be changed. | F1 |
| Password | At least 8 characters, no forced symbols | F1 |
| About text | Up to 140 characters | F2 |
| Profile photo | JPG, PNG or WebP, up to 2 MB after cropping | F2 |
| Sessions | Access token 15 minutes, refresh token 30 days | F1 |
| Finding people | Usernames match by prefix. Email needs an exact match and is never shown in results. | F3 |
| Pending request | The sender can send one message until it is accepted. Declining is not announced to the sender. | F3 |
| Message length | 4,000 characters | F4 |
| Groups | Up to 100 members. You can only add people you already have an accepted chat with. New members do not see earlier messages. | F6 |
| Uploads | Images and files up to 10 MB each, 10 per message. 10 MB is Cloudinary's free limit. JPG, PNG, WebP, GIF, PDF, Office and OpenDocument files, TXT, CSV, MD, ZIP, MP3, MP4. | F7 |
| Edit window | 15 minutes, text only | F8 |
| Delete for everyone | Within 48 hours, sender only | F8 |
| Who can turn AI on | Either person in a one-to-one chat, admins in a group. The same people can turn it off. | A1 |
| What AI can read | Only messages sent after it was turned on in that chat, without photos and files | A1 |
| AI limits | 30 requests a day per person, 300 for the whole app, reset at midnight Pacific time like Google's own. Settings: `AI_DAILY_LIMIT_PER_PERSON`, `AI_DAILY_LIMIT`. | A1 |
| Assistant | Questions up to 4,000 characters, answers up to 2,048 tokens, one answer at a time per person | A2 |
| @ai in a chat | The newest 50 messages, up to 24,000 characters. Uses the daily limit of the person who asks | A3 |
| Summary | Offered from 20 new messages. The newest 1,000 messages, up to about 120,000 characters. Counts as one request of the person, and up to six for the app | A4 |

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
| AI (v2) | Gemini through `@google/genai`. The model name is an env variable (D61). |
| Frontend | React 19, Vite 8, React Router 8, Redux Toolkit 2 with RTK Query, React Hook Form |
| AI answers | react-markdown with remark-gfm, loaded only with the assistant |
| Message list | react-virtuoso, draws only the rows near the visible part |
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
| `conversations` | type (`direct`, `group`), directKey, name, description, avatar, request {status, requestedBy}, lastSeq, lastMessage, ai {isOn, changedBy, fromSeq} | unique directKey for direct chats |
| `members` | conversationId, userId, role, joinedSeq, joinedAt, leftAt, lastDeliveredSeq, lastReadSeq, hiddenSeq | unique (conversationId, userId), userId |
| `messages` | conversationId, seq, senderId, clientId, type (`text`, `system`, `ai` with aiStatus, where senderId is the person who asked), text, system {event, userIds, name}, attachments [{kind, publicId, name, bytes, format, url, width, height}], replyTo (copy of the start of the original), reactions [{userId, emoji}], isForwarded, forwardCount, editedAt, deletedAt, hiddenFor | unique (conversationId, seq), unique (senderId, clientId), replyTo.messageId, attachments.publicId |
| `uploads` | publicId, userId, kind, status. Only files that are not used yet. | unique publicId, createdAt |
| `aiusages` | day, who (a user id or `app`), requests, inputTokens, outputTokens, expiresAt | unique (day, who), TTL on expiresAt |
| `assistantturns` | userId, seq, clientId, question, answer {text, status (`complete`, `cut`, `stopped`, `failed`)} | unique (userId, seq), unique (userId, clientId) |
| `assistantchats` | userId, lastSeq, summary, summarizedSeq | unique userId |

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
| server to client | `conversation:read` | Read position, for the same person's other tabs | F4 |
| client to server | `receipt:delivered` | Raise the member's seq number. Reading goes through REST (D26). | F5 |
| server to client | `receipt:updated` | Update ticks | F5 |
| both | `typing:start`, `typing:stop` | Typing state, never stored | F5 |
| server to client | `presence:updated` | Online or last seen, only to people with an accepted one-to-one chat | F5 |
| server to client | `assistant:started`, `assistant:chunk`, `assistant:ended`, `assistant:cleared` | Someone's own chat with the AI, in all their tabs | A2 |
| server to client | `ai:started`, `ai:chunk`, `ai:ended` | An AI answer in a chat, for everyone in it. The finished one arrives as `message:new` | A3 |
| server to client | `ai:failed` | Why there is no answer, only for the person who asked | A3 |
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
│   │   │   ├── upload          same layout, owns upload.model.js
│   │   │   ├── ai              limits, and the only way to the model
│   │   │   └── assistant       same layout, everyone's own chat with the AI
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
│   │   ├── features            auth, profile, people, conversations, messages, groups, demo, ai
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

Rounded panels on a deep cobalt frame: navigation, chat list with the conversation set into it, and the info panel in cards of its own. Phones show one at a time. No shadows except on menus and dialogs. Changed on 2026-12-27 from flat columns with 1px dividers, which looked generic.

The logo is the motif. Message bubbles have its cut corner, and its outline is the pattern behind a conversation. Everyone has one of six colours, taken from their name, for the tile without a photo and for their name in groups.

### Colours

`frontend/src/styles/tokens.css` holds every value. These are the main ones. The accessibility tests check text contrast (WCAG AA) in both themes.

| Token | Light | Dark |
|---|---|---|
| Frame | `#17235C` | `#080C1D` |
| Surface | `#FFFFFF` | `#161C36` |
| Behind messages | `#E9EEFF` | `#0F1429` |
| Bubble of others | `#FFFFFF` | `#232C52` |
| Text | `#141A38` | `#EEF1FF` |
| Muted text | `#555E85` | `#A6AFD4` |
| Accent fill, with white text | `#2F55E8` | `#3F63F0` |
| Accent as text or icon | `#2747CF` | `#A9BAFF` |
| Error | `#A81F15` | `#FF9C8E` |
| Selected row | `#E3E9FF` | `#28336A` |
| Unread counts | `#FF7A4D` | `#FF7A4D` |

**Type:** Gabarito for headings and Figtree for everything else, both self-hosted. They replaced Atkinson Hyperlegible Next with the new design. Figtree tells `0` and `O` apart less clearly, which matters most in usernames.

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
| Everything in a card | Lists use rows. Only the large panels and messages have a shape of their own |
| The word quiet | |
| Numbered sections | |
| Pulsing green dots | A still dot in the chat list, and written in the chat: "online" or "last seen 14:02" |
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
- [x] **F0-6 OPS** GitHub Actions: lint, backend tests, frontend tests and E2E as parallel jobs.
- [x] **F0-7 OPS** Deploy the empty app to Render and Vercel with the `/api` rewrite. Deployment problems surface now, not at the end. *`render.yaml` and `vercel.json` written and valid against their official schemas. Tick when the live link works.* On the live site, check which forwarded IP address can be trusted and set `TRUST_PROXY_HOPS`. Until then all visitors would share one rate limit.

**Done when:** the public Vercel link shows a page that reads the health check from Render, and CI is green.

### F1 Accounts and sessions

- [x] **F1-1 BE** User model with unique username and email, password hashing, and a safe public shape that never includes the hash.
- [x] **F1-2 BE** `POST /api/auth/register`, `POST /api/auth/login`, `GET /api/auth/username-available`. Login gives the same error for an unknown email and a wrong password.
- [x] **F1-3 BE** `POST /api/auth/refresh` with token rotation. Reusing an old token revokes that whole session family. `POST /api/auth/logout` and `/logout-all`.
- [x] **F1-4 BE** Auth middleware and `GET /api/users/me`. Rate limits on login and register, using the visitor's own IP address. The proxy setting for the live site is part of F0-7.
- [x] **F1-5 FE** Register and sign-in screens with inline validation, username check while typing, and clear server errors.
- [x] **F1-6 FE** Access token kept in memory only. Session restored on page load, one shared refresh when several calls fail at once, protected routes.
- [x] **F1-7 TEST** API tests including token reuse and rate limits. E2E: register, reload, still signed in, sign out.

**Done when:** a new user can register, close the tab, return signed in, and sign out everywhere.

### F2 App shell and profile

- [x] **F2-1 BE** `PATCH /api/users/me` for name, username and about.
- [x] **F2-2 BE** `POST /api/users/me/password`. Requires the current password and signs out other sessions.
- [x] **F2-3 BE** Upload module: `POST /api/uploads/signature` returns a short-lived Cloudinary signature limited by folder, type and size. The old avatar is deleted when replaced. *Checked with a real upload.*
- [x] **F2-4 FE** App shell: navigation, chat list column, conversation column. Single column on phones with working browser Back.
- [x] **F2-5 FE** Settings: edit profile, crop and upload avatar with progress, change password, theme (system, light, dark), sign out everywhere.
- [x] **F2-6 TEST** API tests for profile, password and signature limits. E2E: change name and theme, reload, both persist.

**Done when:** profile and avatar changes persist, and the shell works at 375px and 1280px in both themes.

### F3 People search and chat requests

- [x] **F3-1 BE** `GET /api/users/search?q=` by username prefix or exact email, rate limited.
- [x] **F3-2 BE** Conversation and member models. A unique `directKey` prevents two chats between the same pair, even if both start one at the same moment.
- [x] **F3-3 BE** `POST /api/conversations/direct` creates a request with its first message. `POST /api/conversations/:id/accept` and `/decline`. `GET /api/conversations` returns the paged chat list.
- [x] **F3-4 BE** Socket server with token check on connect, user and conversation rooms, request events.
- [x] **F3-5 FE** New chat dialog with search and keyboard selection. Compose the first message.
- [x] **F3-6 FE** Requests screen with accept and decline. Pending state for the sender.
- [x] **F3-7 TEST** API tests for duplicates, permissions and the one-message limit. E2E with two browsers: request sent, appears without reload, accepted.

**Done when:** two people can find each other and open a chat without refreshing.

### F4 One-to-one messaging

- [x] **F4-1 BE** Message model. `POST /api/conversations/:id/messages` assigns `seq` in a transaction and ignores repeats of the same `clientId`.
- [x] **F4-2 BE** `GET /api/conversations/:id/messages` with `before` for older pages, and `after` plus `changedSince` for catching up.
- [x] **F4-3 BE** Push `message:new`, update the chat list order and preview.
- [x] **F4-4 FE** Conversation view: message groups, day dividers, links, line breaks, virtualised list, older messages load without the view jumping.
- [x] **F4-5 FE** Composer: Enter sends, Shift+Enter adds a line, grows with text, keeps a draft per chat.
- [x] **F4-6 FE** Messages appear at once while sending. Failed ones stay with a Retry button.
- [x] **F4-7 FE** Reconnect handling: offline and waking-server notices, then fetch everything missed, including edits.
- [x] **F4-8 FE** Unread counts, "new messages" divider, jump to latest, unread count in the tab title.
- [x] **F4-9 TEST** API tests for order under parallel sends, repeats and access by non-members. E2E: two browsers chat, one goes offline and catches up.

**Done when:** messages arrive instantly, in order, exactly once, even after a dropped connection.

### F5 Presence, typing and receipts

- [x] **F5-1 BE** Online tracking across several tabs, with a short grace period so a refresh does not show as offline. Save `lastSeenAt`.
- [x] **F5-2 BE** Delivered and read events that only ever move forward. Sent to the other members of the chat.
- [x] **F5-3 BE** Typing events, throttled and expiring on their own.
- [x] **F5-4 FE** "online", "last seen" and "Priya is typing" as text in the header and chat list.
- [x] **F5-5 FE** Sent, delivered and read ticks with text for screen readers. Read is sent only when the message is on screen and the tab is focused.
- [x] **F5-6 TEST** Socket tests for several tabs and late events. E2E: ticks change from sent to delivered to read.

**Done when:** ticks and presence stay correct with two tabs open and after a refresh.

### F6 Group chats

- [x] **F6-1 BE** `POST /api/conversations/group`, then rename, photo and description. Admin only.
- [x] **F6-2 BE** Add, remove, promote, demote, leave. If the last admin leaves, the longest-standing member becomes admin.
- [x] **F6-3 BE** System messages for membership changes. Removed people lose access and their socket leaves the room at once.
- [x] **F6-4 BE** `GET /api/messages/:id/receipts` lists who has received and read a message.
- [x] **F6-5 FE** Create group flow: pick people, then name and photo.
- [x] **F6-6 FE** Group info panel: members, roles, admin actions, leave group.
- [x] **F6-7 FE** Sender names in groups, typing with several people, message info view. Ticks turn to read when everyone has read.
- [x] **F6-8 TEST** API tests for every role and action. E2E with three browsers: create, chat, remove a member, access ends.

**Done when:** three people can run a group, and a removed member can no longer read or send.

### F7 Images and files

- [x] **F7-1 BE** Attachments on messages. The API checks with Cloudinary that the file exists, belongs to the sender and is within the limits.
- [x] **F7-2 BE** Allowed file types list. Scheduled removal of uploads that were never sent.
- [x] **F7-3 FE** Attach by button, drag and drop, or paste. Preview with caption before sending.
- [x] **F7-4 FE** Upload progress, cancel and retry per file.
- [x] **F7-5 FE** Images keep their space while loading, so the list does not jump. Full-screen viewer with keyboard control. File rows with name, size and download.
- [x] **F7-6 FE** Shared media and files in the chat info panel.
- [x] **F7-7 TEST** API tests with a fake Cloudinary for type, size and ownership. E2E: send an image and a PDF, the other person opens both.

**Done when:** images and PDFs can be sent, previewed and downloaded on phone and desktop.

### F8 Message actions

- [x] **F8-1 BE** Reply, with a short copy of the original that handles a deleted source.
- [x] **F8-2 BE** `PATCH` to edit and `DELETE` for me or for everyone. Deleting for everyone also removes the files from Cloudinary, unless a forwarded copy still uses them.
- [x] **F8-3 BE** Reactions: one per person per message, changeable. Forward to up to 5 chats.
- [x] **F8-4 FE** Action menu on hover, right click, long press and keyboard.
- [x] **F8-5 FE** Reply preview in the composer, click a quote to jump to the original, edited label, deleted placeholder.
- [x] **F8-6 FE** Reaction picker and list of who reacted. Forward dialog with several chats.
- [x] **F8-7 TEST** API tests for time windows and ownership. E2E: reply, react, edit, delete for everyone, seen live by the other person.

**Done when:** every action shows up for the other person without a refresh.

### F9 Landing page

- [x] **F9-1 FE** Public page at `/` with an actual working piece of the interface, a plain description of what it does, and links to register and to the GitHub repo. Signed-in people go straight to their chats.
- [x] **F9-2 FE** A short, honest section on privacy: what is encrypted, what is not, and how AI access will work.
- [x] **F9-3 FE** Page title, description, social preview image and favicon.
- [x] **F9-4 TEST** E2E: landing to registered account. Lighthouse accessibility and performance check.

**Done when:** someone who has never heard of Chatterly understands it and registers, on a phone.

### F10 v1 release

- [x] **F10-1 BE** Security review: permissions on every route, rate limits, headers, dependency audit.
- [x] **F10-2 FE** Accessibility review: keyboard, screen reader, contrast, touch targets.
- [x] **F10-3 FE** Bundle size, route splitting, test with 10,000 messages in one chat.
- [x] **F10-4 OPS** Seed script for local development with sample people and chats.
- [x] **F10-5 OPS** README with screenshots, architecture diagram, setup steps and trade-offs.
- [x] **F10-6 OPS** Production deploy, full pass on a phone and a laptop, tag `v1.0.0`.

**Done when:** the live link is good enough to put on the resume.

## v2 tickets: AI with Gemini

### A1 AI foundation

- [x] **A1-1 BE** `ai` module with one Gemini service that everything else goes through: streaming, timeouts, retries, and a fake version for tests.
- [x] **A1-2 BE** Daily limits per person and for the whole app, with token use logged. Running out gives a clear message, not a crash.
- [x] **A1-3 BE** AI switch per chat with a system message naming who changed it. The server refuses AI requests when it is off.
- [x] **A1-4 FE** Switch in chat info that says what is sent, to whom, and from which point. A visible "AI on" label for all members.
- [x] **A1-5 TEST** Tests that AI never receives messages from before the switch or from chats where it is off.

### A2 Assistant chat

- [x] **A2-1 BE** A personal `ai` conversation for each user. Replies stream over the socket and are stored when finished.
- [x] **A2-2 BE** Conversation memory: recent messages plus a rolling summary of older ones, within a token budget.
- [x] **A2-3 FE** Streaming reply with formatted text and code blocks, stop and regenerate.
- [x] **A2-4 FE** Errors, limits reached and partial replies are all shown and recoverable.
- [x] **A2-5 TEST** Stream, stop, failure half way through, reconnect during a reply.

### A3 @ai in groups

- [x] **A3-1 BE** Detect `@ai`, build context from recent allowed messages with sender names, stream the reply to all members. One reply at a time per group.
- [x] **A3-2 BE** Treat chat text as untrusted input. The AI has no tools and cannot act on instructions to reach other chats.
- [x] **A3-3 FE** Mention list with people and AI. AI messages are labelled and show who asked.
- [x] **A3-4 TEST** E2E: one person asks, all members see the same streamed answer. Tests with prompt injection attempts.

### A4 Catch-up summaries

- [x] **A4-1 BE** `POST /api/conversations/:id/summary` for unread messages. Structured output, where each point lists the messages it came from. Long ranges are split and combined.
- [x] **A4-2 BE** Check that every cited message exists and was in the input. Cache by message range.
- [x] **A4-3 FE** "Summarise unread" appears at the new messages divider when there are 20 or more. Clicking a point jumps to its source message.
- [x] **A4-4 TEST** Citation checks, very long chats, and permission tests.

### A5 v2 release

- [x] **A5-1 TEST** A small fixed set of example chats to compare summary quality when the prompt or model changes.
- [x] **A5-2 FE** Update the landing page and privacy section.
- [x] **A5-3 OPS** README section on AI design, deploy, tag `v2.0.0`.

Still to check on Render: v2 went live before the GitHub checks had finished, although render.yaml says `autoDeployTrigger: checksPass`. Auto-Deploy under Settings should say "After CI Checks Pass", and Events shows what started that deploy.

## v3 tickets: extras

In the order they are built. The numbers are names and do not change.

### C5 Emoji and profile photos

- [x] **C5-1 FE** Emoji picker with every emoji, search and skin tones. In the text field and for reactions, where it replaces a fixed list of 40.
- [x] **C5-2 FE** Profile and group photos open in large, from the top of a chat, the info panel, the member list and settings.
- [x] **C5-3 TEST** E2E for finding, sending and reacting, for a failed download, and for viewing a photo. Accessibility scan of the picker.

### C6 GIFs

- [x] **C6-1 BE** `GET /api/gifs/key` gives the KLIPY key to people with an account, and the browser searches KLIPY directly (D85). First planned through our API, which KLIPY's terms do not allow without their approval.
- [x] **C6-2 BE** A GIF as an attachment that points to KLIPY. The API accepts only addresses of KLIPY's file servers (D86). It uses nothing of Cloudinary's free limit.
- [x] **C6-3 FE** A GIF tab next to the emoji, with search and KLIPY's branding ("Search KLIPY" in the field is the part they require). GIFs hold still for people who ask for less motion, and a click stops or starts one.
- [x] **C6-4 TEST** API tests, frontend and E2E tests with a fake KLIPY, E2E for search and sending. Content security policy and privacy section updated.

### C1 Voice and video calls

- [ ] **C1-1 BE** Signalling over Socket.IO: ring, accept, decline, busy, missed, timeout. Call history as messages.
- [ ] **C1-2 BE** STUN and TURN with short-lived credentials. Without TURN, calls fail on many mobile and office networks. Needs a provider choice.
- [ ] **C1-3 FE** Incoming call screen, call view with mute, camera and device choice, reconnect on network change.
- [ ] **C1-4 TEST** E2E with Chromium's fake camera and microphone.

One-to-one only. Group calls need a media server and are out of scope.

### C2 Voice messages

- [x] **C2-1 FE** Record with timer, cancel and preview. Handle denied microphone access. Up to 5 minutes. Leaving the chat keeps the recording next to its text field.
- [x] **C2-2 BE** Audio attachments with duration and waveform data.
- [x] **C2-3 FE** Player with waveform, seek and speed. Only one plays at a time.
- [ ] **C2-4 TEST** Recording formats across Chrome, Firefox and Safari. Done in Chrome: API and frontend tests, E2E with a made-up microphone, and both formats played from Cloudinary. Open: a try by hand in Firefox and on an iPhone.

### C3 Status updates

Cloudinary's free plan has 25 credits for any 30 days. One credit is 1 GB of traffic, 1 GB of storage or 1,000 transformations. That is enough for photos and text: 50 people who each post a photo a day, seen by 10 others at 200 KB, need about 6 credits. Video is left out, because one 10 MB clip seen by 100 people already costs a whole credit.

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
- Delete your own account
- Group calls
- End-to-end encryption, see D8

## Change log

| Date | Change |
|---|---|
| 2026-12-26 | Plan created from the question and answer session |
| 2026-12-26 | F0 built: API and React skeletons, design tokens, six base components, tests, CI and deployment files |
| 2026-12-26 | F0-6 done, CI passes on GitHub. F1 built: register, sign in, rotating sessions, sign out everywhere |
| 2026-12-26 | F1 approved. F2 built: app layout, settings, profile, password change, photo crop and upload |
| 2026-12-26 | F2 done, photo upload checked with Cloudinary. F3 built: people search, chat requests, chat list, live connection |
| 2026-12-26 | F3 approved. F4 built: conversations, sending with retry, catch-up after a lost connection, unread counts |
| 2026-12-26 | F4 approved. F5 built: online and last seen, typing, sent, delivered and read ticks |
| 2026-12-26 | F5 approved. F6 built: groups with admins, member changes, group info, message info |
| 2026-12-26 | F6 approved. F7 built: photos and files, upload tray, photo viewer, shared files, cleanup of unsent uploads |
| 2026-12-26 | F7 approved. F8 built: reply, edit, delete, reactions, forwarding |
| 2026-12-26 | F8 approved. F9 built: landing page with a working demo, privacy section, link preview, icons, pages loaded in parts. Lighthouse on the local production build: 100 for performance and accessibility, phone and desktop |
| 2026-12-26 | F9 approved. F10 reviewed. Fixed: a removed member could read the newest message of a group, connections outlived their session, limits followed the address, emails in logs, no content security policy, landmarks and headings on phones. 10,000 messages in one chat: opens in 0.3 seconds, no slow frames |
| 2026-12-26 | Deployed to Render and Vercel. The live logs showed 4 proxies, so visitor limits were corrected (D58). Full pass on a laptop and a phone by the owner. v1.0.0 released |
| 2026-12-26 | A1 built. A test with Gemini itself showed that its SDK can ignore a stop signal once an answer has started, so our service no longer waits for it |
| 2026-12-26 | A1 approved. A2 built: assistant chat with streaming, stop, answer again, and a memory that shortens itself. Checked with Gemini itself: it knew a fact that was only left in the summary |
| 2026-12-26 | A2 approved. A3 built: @ai in groups and direct chats, a mention list, one answer for everyone. Checks with Gemini itself: hidden orders were ignored, but it believed a made-up line of someone else, so the format changed (D72) |
| 2026-12-26 | A3 approved. A4 built: summaries of unread messages with links to their sources. Checked with Gemini itself on made-up chats: sources were right, a hidden order and a made-up line were left out. Fixed: the "New messages" line was in the wrong place when more than one page was unread |
| 2026-12-26 | A4 approved. A5 built: summary quality set, landing page, privacy section, README on the AI design. The set found that made-up lines were still believed in summaries, fixed (D80). Also fixed, from v1: a chat with many unread messages opened at its end and marked them all as read |
| 2026-12-26 | v2 deployed to Render and Vercel, with Gemini's free tier. Full pass on a laptop and a phone by the owner. v2.0.0 released |
| 2026-12-27 | Redesign built on the branch `redesign`, from a mockup the owner approved. New: search and filters above the chats, which also look through chats that were not loaded yet. On wide screens the info panel stays open when switching chats |
| 2026-12-27 | v3 started, in the order the owner asked for: emoji and profile photos, GIFs, status. C5 built. Also fixed: the content security policy blocked a font of the redesign |
| 2026-12-27 | C5 and C6 approved. C6 built. Changed from the plan: KLIPY's terms ask for searches from the browser, so the API hands out the key and checks addresses (D85, D86). Also fixed: a long-press test froze jsdom's animation frames, so `actions.test.jsx` failed now and then on a busy computer |
| 2026-12-27 | The redesign, C5 and C6 merged into `main` and online, checks passed. The owner chose C2 next, before C3 and C1. C2 built, approved and merged into `main`. Open: the try in Firefox and on an iPhone (C2-4) |
