# Fair play: surrender, honor and reports

Three tools, as in League of Legends: a team can vote to surrender a match that is lost, and after an online match players can honor a teammate or report a player who spoiled it. Reports go to a list an admin reads. Nothing happens to a reported player by itself.

## Surrender

Open the scoreboard (tap the score at the top) and tap **Surrender**.

- **From 15:00** on the match clock. In a match where you are the only player (everyone else is AI), from **5:00**.
- **Before 20:00 every player on your team has to say yes. From 20:00, 70% is enough:** 4 of 5, 3 of 4, 3 of 3, 2 of 2.
- Only connected players vote. AI heroes don't, and neither does a player who dropped out (the AI plays their hero, and the vote counts the players still there).
- Starting a vote is a yes. The others see a card with **Surrender** and **Keep playing**, the votes so far, and the seconds left.
- A vote lasts 60 seconds, and not voting counts as no. When enough players say no for it to fail, it ends at once.
- After a vote fails, the team waits 3 minutes before the next one.
- When a vote passes, the other team wins at once. The result screen says who surrendered.
- In a ranked match a surrender is a normal loss for the team that gave up, and a win for the other team.
- **Against AI** (not online) you are the whole team: tap **Surrender**, then confirm. It is a defeat, with the usual rewards for a loss. The tutorial, Jungle Clear, Egg Hunt and Guardian Raid have no surrender.

The rules live in `js/fairplay.js`, which both the browser and the server load, so the numbers are the same on both.

## Honor and reports

After an online match, the result screen lists everyone else who played, by team.

- **Honor** a teammate for **Great teamwork**, **Good calls** or **Good sport**. One honor per match, to a teammate with an account.
- **Report** any player, on either team, guests too: tick one or more reasons (left the match or stood still, died on purpose, ruined the match on purpose, offensive name, cheating, something else) and add a note of up to 300 characters if you like. One report per player per match, and at most 20 reports a day from one account.
- You have to be signed in during the match to honor or report, so a guest can't send them.
- Honor and reports can be sent for an hour after the match ends.
- Honor counts show on profiles (`honor` in the API, and a line on the Play online card). Reports never show on a profile.

## Reading reports (admins)

An admin is an account whose name is in `ADMIN_NAMES` on the server. On the VPS:

```bash
sudo systemctl edit ascent-arena
# add these two lines in the space it opens, with your account name, then save:
#   [Service]
#   Environment=ADMIN_NAMES=YourName
sudo systemctl restart ascent-arena
```

Several admins are separated by commas (`ADMIN_NAMES=Daniel,Sam`). Then open `https://your-domain/admin.html`, sign in with that account, and you see the reports, newest first:

- who was reported, their hero, whether they have an account, how often they have been honored, and how many open reports there are against them in all
- who reported them, whether from their team or the other one, the match (mode, ranked or not, room), the reasons and the note
- **Mark reviewed**, **Dismiss** and **Reopen**, to keep track of what you have looked at. These change nothing for the player.

There are no automatic bans or penalties, and no ban button yet.

Reports are kept in `reports.json` next to `accounts.json` in `DATA_DIR` (`/var/lib/ascent-arena` on the VPS). Back it up with the accounts file. Open reports are kept for good; the newest 5,000 reviewed or dismissed ones are kept. When an account is deleted, reports by it and about it stay, with the name only.

## The API

Signed-in calls send `Authorization: Bearer <token>`, as in [ACCOUNTS.md](ACCOUNTS.md). Errors are `{error, message}`.

| Call | Body | Answer |
| --- | --- | --- |
| `POST /api/fairplay/honor` | `{match, pid, kind}` (`kind`: `team`, `calls` or `gg`) | 200 `{name, kind}`; 400 `not_teammate`, `no_account`, `self`, `bad_kind`; 403 `not_in_match`; 404 `no_match`, `no_player`; 409 `already` |
| `POST /api/fairplay/report` | `{match, pid, reasons: [...], note}` (`reasons` from `afk`, `feeding`, `griefing`, `name`, `cheating`, `other`) | 201 `{id}`; 400 `bad_reason`, `self`; 403 `not_in_match`; 404 `no_match`, `no_player`; 409 `already`; 429 `slow_down` |
| `GET /api/admin/reports?status=open` | (admin) `status`: `open`, `reviewed`, `dismissed` or `all` | `{status, open, reports}`, newest first, at most 500 |
| `POST /api/admin/reports/<id>` | (admin) `{status, note}` | `{report}`; 403 `not_admin` for anyone else |

A profile gets `honor: {total, team, calls, gg}`, and your own view gets `admin: true` if you are one.

## On the game connection

| Send | Answer |
| --- | --- |
| `{t:'ff', yes: true}` | Starts a vote (or votes yes in the open one). `{t:'err', m}` when it can't start yet |
| `{t:'ff', yes: false}` | Votes no in the open vote |

The server sends:

- `{t:'ff', team, state:'open', by, yes, no, need, voters, endsIn, mine}` to the team whenever the vote changes. `mine` is `'yes'`, `'no'`, `null` (not voted yet) or `'none'` (not in this vote).
- `{t:'ff', team, state:'pass'|'fail', ...}` when it ends. The other team and watchers get only `{t:'ff', team, state:'pass'}`.
- A match event `{e:'ff', t: team}` just before the usual `{e:'end'}` event.
- `{t:'fp', match, you, players: [{pid, name, team, hero, acct}], ranked}` to everyone in the room when a match ends. `match` is the id honor and reports go with.

## How it is built

- `js/fairplay.js`: the vote rules, reasons and honor kinds (no DOM; `window.FAIRPLAY` in the browser, `require` on the server).
- `js/fairplayui.js`: the Surrender button, the vote card, the confirm card against AI, and the Fair play part of the result screen.
- `server/fairplay.js`: runs votes in a room (`surrenderMsg`, `surrenderTick`, `surrenderJoin`), remembers who played each match for an hour, keeps honor on the account (`accounts.ext(id, 'fairplay')`) and reports in `reports.json`, and answers the API calls above.
- `server/hooks.js`: `SV.surrender(team)` ends the match for the other team; `SV.time()` is the match clock.
- `admin.html`: the report list for admins.
- Tests: `server/test/fairplay.test.js`.
