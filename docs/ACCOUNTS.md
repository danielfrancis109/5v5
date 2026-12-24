# Player accounts and ranked play

Players can make an account with a name and a password, then play ranked matches that move a skill rating, a rank and a place on the season ladder. Everything else works without an account: matches against AI, quick match, and lobbies from a link.

## For players

On **Play online**, the top card signs you in or makes an account. A name is 3 to 16 letters, numbers or `_`, and a password needs at least 8 characters. There is no email: nothing is sent anywhere, and a forgotten password can't be reset yet.

Signed in, the card shows your rank, your wins and losses this season, and **Find ranked match**. Stay on the screen while it looks. When a match is found, you land in a ranked lobby with fixed teams. Once everyone has arrived (they have 45 seconds), the usual hero pick begins: lock in your hero before the countdown runs out (anyone who hasn't picked gets a free hero), then the loading screen, then the match. See "Before the match" in docs/ONLINE.md.

- Ranked matches are only against other players, in teams of the same size. There are never AI heroes in a ranked match.
- A full 5v5 is made when ten players near your rank are looking. The longer the queue waits, the smaller a match it accepts: 4v4 after 45 seconds, 3v3 after 75, 2v2 after 105, 1v1 after 135.
- Leaving a ranked lobby, or its hero pick, before heroes lock calls it off for everyone. From the loading screen on, it counts as the match: the AI plays your hero until you come back. The others go back to the queue keeping their place, and you can't queue again for 5 minutes (and lose 5 rating points once your placements are done).
- If you drop out during a ranked match, AI plays your hero until you come back, and the result still counts for you.

**Delete account** on the same card removes the account, its rank and its history for good, after you type your password.

## Ranks and seasons

Every account has a hidden rating that starts at 1000. A win raises it and a loss lowers it, by more when the other team's average rating was higher (Elo on the two teams' averages: on even teams, the winners gain about what the losers lose). The rating moves by up to 40 in your first 10 ranked matches, 32 in your placement matches, and 24 after that.

| Tier | From rating | Divisions |
| --- | --- | --- |
| Iron | below 800 | IV to I (600 to 799; IV below 650) |
| Bronze | 800 | IV to I, 37.5 points each |
| Silver | 950 | IV to I |
| Gold | 1100 | IV to I |
| Platinum | 1250 | IV to I |
| Diamond | 1400 | IV to I |
| Master | 1550 | none; points over 1550 are shown |

A new player starts at Silver III, but shows as **Unranked** until their first 5 ranked matches of the season (placements) are played.

A season lasts 91 days from 1 December 2026, so season 2 starts on 2 March 2027. When a new season starts, your rank from the last one is kept in your profile, your rating moves halfway back to 1000, and you play 5 new placement matches. The leaderboard shows the current season's players who have finished placements.

## Settings

| Setting | Default | What it does |
| --- | --- | --- |
| `DATA_DIR` | `server/data` | Folder for `accounts.json` and `reports.json`. The service file sets `/var/lib/ascent-arena`. A container deploy should mount a writable host folder at `/data` and set `DATA_DIR=/data`. The release folder can stay read-only. Back this folder up: it holds every account |
| `TRUST_PROXY` | off | Set to `1` behind Caddy, so limits count the player's own address, not Caddy's |
| `SEASON_START` | `2026-12-01T00:00:00Z` | When season 1 starts |
| `SEASON_DAYS` | 91 | Length of a season |
| `RANKED_PICK_MS` | 45000 | How long a ranked lobby waits for every player to arrive before the hero pick |
| `RANKED_DODGE_MS` | 300000 | How long someone who leaves a ranked lobby waits before queueing again |
| `RANKED_WAIT_SCALE` | 1 | Stretches every queue wait (2 waits twice as long before making smaller matches) |
| `ACCOUNTS_MEMORY` | off | `1` keeps accounts (and reports) in memory only (tests) |
| `ADMIN_NAMES` | none | Account names, separated by commas, that can read player reports ([FAIRPLAY.md](FAIRPLAY.md)) |

The accounts file is written within a second of each change, by writing a new file and renaming it over the old one, and once more when the server stops. Only the server's user can read it. At startup the server logs whether `DATA_DIR` is writable. If a save fails, the server logs the error, keeps serving, and retries; it does not crash.

## How passwords and sign-ins are kept safe

- Passwords are hashed with scrypt (N=16384, r=8, p=1, 16-byte random salt) and never stored or logged.
- A sign-in gives a random 256-bit session token. The server keeps only its SHA-256 hash. A token lasts 30 days from its last use, an account keeps at most 10, and changing the password signs out every other device.
- A wrong name and a wrong password get the same answer and take the same time.
- Limits: 5 new accounts per address per hour, 20 sign-in tries per address and 10 failed tries per account name per 15 minutes, 300 API calls per address per minute.
- The token is sent in a header, not a cookie, so the API allows calls from any page (the iPhone app's pages load from the phone itself). Account data is never public: `accounts.json` is outside the folders the server shows.

## The HTTP API

JSON in and out, under `/api/`. Signed-in calls send `Authorization: Bearer <token>`. Errors come back as `{"error": "<code>", "message": "<text for the player>"}` with a matching status.

| Call | Body | Answer |
| --- | --- | --- |
| `POST /api/signup` | `{name, password}` | 201 `{token, profile}`; 400 `bad_name`/`bad_password`, 409 `name_taken`, 429 `slow_down` |
| `POST /api/signin` | `{name, password}` (any letter case) | 200 `{token, profile}`; 401 `bad_login`, 429 `slow_down` |
| `POST /api/signout` | (token) | 204; the token stops working |
| `GET /api/me` | (token) | 200 `{profile}` with your own view; 401 `signed_out` |
| `POST /api/me/password` | `{current, password}` (token) | 204; other devices are signed out |
| `DELETE /api/me` | `{password}` (token) | 204; the account is gone |
| `GET /api/players/<name>` | | 200 `{profile}` anyone may see; 404 `no_player` |
| `GET /api/ranked/season` | | `{season: {id, name, startsAt, endsAt}, placements, tiers: [{key, name, from}]}` |
| `GET /api/ranked/leaderboard?limit=50` | | `{season, players: [{place, id, name, rank, wins, losses}]}` |
| `GET /api/skins` | (token) | 200 `{skins: {coins, own, eq, mast}}` |
| `POST /api/skins/buy` | `{hero, line}` (token) | 200 `{skins}`; 400 `broke`/`owned`/`bad_skin`/`earned` |
| `POST /api/skins/equip` | `{hero, line}` (token) | 200 `{skins}`; 400 `not_owned`/`bad_skin` |
| `POST /api/skins/veteran` | `{hero}` (token) | 200 `{skins}` when that hero has Expert mastery on the account |
| `POST /api/skins/claim` | `{own, eq, mast, coins, games, story}` (token) | 200 `{skins}`. Once per account: copies browser skins and coins the reported games could have paid for |
| `POST /api/skins/local` | `{win, k, a, hero, story}` (token) | 200 `{skins, coins, storyCoins}`. Credits an offline or story match to the account wallet |

A profile is `{id, name, created, ranked}`. Your own view adds `seen`, and `ranked.rating`, `ranked.peak` and `ranked.recent` (your last 10 ranked matches). `ranked` is `{season, rank, wins, losses, games, past}`, where `rank` is `{tier, name, div, label, lp}` (`label` is what to show, such as `Gold II`; `lp` is the points into the division) and `past` holds your last seasons' ranks.

## On the game connection

The WebSocket at `/ws` takes these besides the room messages in [ONLINE.md](ONLINE.md):

| Send | Answer |
| --- | --- |
| `{t:'auth', token}` | `{t:'auth', ok, profile}`. Send it first on every connection; `{t:'auth'}` with no token signs the connection out |
| `{t:'rq', on:true}` | `{t:'rq', state:'queued', since, waiting}`, or `state:'off'` with a message `m` (not signed in, a match still running, or locked out after leaving a lobby) |
| `{t:'rq', on:false}` | `{t:'rq', state:'off'}` |

Then the server sends:

- `{t:'rq', state:'found', code}`, followed by the usual `joined` and `room` messages for the ranked lobby. `room` has `ranked: true`, and each player has `rank` (their rank label) and `acct: true`.
- `{t:'ranked', state:'cancelled', you}` if a player left the lobby or the hero pick, or never arrived. `you` is true for the one who left. The others get `{t:'rq', state:'queued'}` again.
- `{t:'ranked', state:'result', change}` when the match ends: `change` is `{id, win, before, after, delta, before_rank, rank}`.
- `{t:'ranked', state:'over'}` when the result screen ends. Ranked rooms are used for one match, so the room closes.

Signed-in players play under their account name in every room, and only their own account can take their seat back after a reload.

## Building on accounts (friends, parties, reports, honor)

Server code gets accounts from `server/accounts.js`. Keep a feature's data on the account with `ext`, so the account file holds everything and deleting an account deletes its data:

```js
const friends = accounts.ext(accountId, 'friends');   // this feature's own object, created on first use
friends.list = friends.list || []; friends.list.push(otherId);
accounts.save();                                       // or change it inside accounts.update(id, a => …)
```

| Call | What it does |
| --- | --- |
| `accounts.byToken(token)` | The account a session token belongs to, or `null` |
| `accounts.get(id)`, `accounts.byName(name)` | Look an account up (names in any letter case) |
| `accounts.update(id, fn)` | Run `fn(account)` and save |
| `accounts.ext(id, key)` | The account's object for one feature |
| `accounts.addProfile(fn)` | Add to profiles: `fn(account, own)` returns fields to merge in. `own` is true for the player's own view, so keep private parts behind it |
| `accounts.on('created' \| 'deleted', fn)` | Hear about new and deleted accounts (to clean up friend lists, for example) |
| `accounts.publicProfile(a)`, `accounts.ownProfile(a)` | Profiles as the API returns them |

On a game connection, `ws.account` is the signed-in account (or `null`), and in a room each player has `accountId`. Ranked play is built this way: `server/ranked.js` keeps its data in `ext.ranked` and adds `ranked` to profiles. So is fair play ([FAIRPLAY.md](FAIRPLAY.md)): `server/fairplay.js` keeps honor in `ext.fairplay` and adds `honor` to profiles. New HTTP calls go in `server/api.js`, or in a feature's own file passed to `makeApi({routes: [ctx => …]})` (a route gets `{req, res, url, p, M, ip, me, readBody, send}` and returns true when it answered). New connection messages go in `server/lobby.js`.

## Limits for now

- No email, so no password reset. A player who forgets their password needs a new account.
- Accounts live in one JSON file in one server process: fine for thousands of players, and a database can take over behind the same calls later.
- Parties of 2 can queue for ranked together; bigger parties play quick match and lobbies. [SOCIAL.md](SOCIAL.md) covers friends, parties and chat.
- The rating gives no extra weight to how well someone played, only to wins and losses.
