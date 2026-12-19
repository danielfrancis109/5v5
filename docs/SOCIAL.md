# Friends, parties and chat

Signed-in players can add friends, see when they are online, team up in a party, queue together and chat. Everything is on the **Play online** screen, and it works the same on a computer and on an iPhone. The code is `server/social.js` (the server) and `js/social.js` (the screen).

## For players

- **Friends:** type a player's name under Friends and tap Add. They get a request to accept or decline. Your list shows each friend as Online, In a game (against the AI), In a lobby, Looking for a match, In a match, or Offline. Tap **More** on a friend to message, mute, block or remove them.
- **Parties:** tap **Invite** on an online friend. Up to 5 players can be in a party. The leader picks what to play: when the leader taps Quick match, creates a lobby or joins one, the rest of the party follows into the same lobby and onto the leader's team where there is room. The leader can hand the lead to someone else or remove a player. Invites last 2 minutes.
- **Ranked with a friend:** a party of 2 can look for a ranked match together (Ranked duo). Its rating for the search is the average of the two players, and they always land on the same team. Bigger parties play quick match and lobbies.
- **Chat:** the chat card has tabs for the lobby you are in, your party and each friend you message. In a ranked lobby you only talk to your own team. During a match, tap the chat button by the ping wheel (or press Enter on a keyboard) and pick **Team** or **All**. Players watching a match only talk to each other.
- **Safety:** messages are at most 200 characters, and you can send 5 in 5 seconds and 30 a minute. Saying the same line over and over is refused. **Mute** hides a player's messages from you. **Block** also stops their friend requests and invites, removes them from your friends, and hides your messages from them. Nothing anyone types is kept: chat lives only on the screens of the people in it.

Players without an account can still chat in a lobby and a match they are in. Friends, parties, messages to friends and mute or block need an account.

## Rules on the server

| Limit | Value |
| --- | --- |
| Friends | 200 |
| Friend requests waiting, each way | 100 |
| Blocked players | 500 |
| Party size | 5 (2 for ranked) |
| Party invite | lasts 2 minutes |
| Offline grace | a dropped connection shows Offline to friends after 5 s, so a quick reconnect is quiet |
| Party grace | offline for 60 s and you leave your party (`PARTY_GRACE_MS`) |
| Chat line | 200 characters, control and direction-changing characters and `<` `>` removed |
| Chat rate | 5 in 5 s and 30 a minute per player |

A request to someone who blocked you looks sent to you but waits silently. If they unblock you and you ask again, it reaches them.

When a party member drops while the party is looking for a match, the search stops for everyone and they are told why. When a match is cancelled before it starts, the party goes back into the search together.

## Settings

| Setting | Default | What it does |
| --- | --- | --- |
| `RANKED_PARTY_MAX` | 2 | The largest party that can look for a ranked match |
| `PARTY_GRACE_MS` | 60000 | How long a player can be offline before they leave their party |

## Messages on the game connection

Client to server (after `auth`):

```
{t:'fr', a:'list'|'add'|'accept'|'decline'|'cancel'|'remove'|'block'|'unblock'|'mute'|'unmute', id | name}
{t:'pt', a:'invite'|'accept'|'decline'|'leave'|'kick'|'lead', id | party}
{t:'say', to:'room'|'party'|'dm', m, id, all}     all: true for All chat in a match
{t:'st', busy}                                     the player is in a game against the AI
```

Server to client:

```
{t:'fr', friends, inc, out, blocked, muted}       the whole list, sent on sign-in and after changes
{t:'fr', ev:'status', id, status, code, ranked}   a friend's status changed (code: their lobby, when they are in one)
{t:'fr', note | err, ask}                          a message to show; ask is a new friend request
{t:'pt', party}                                    your party (null when you have none)
{t:'pt', ev:'invite', party, from, size}           someone invited you
{t:'pt', ev:'go', code, busy}                      your leader is in lobby code: join it
{t:'chat', ch, from:{id?, pid?, name, team?}, to?, m, at}   ch: room, team, all, watch, party or dm
{t:'chat', err}
```

Friend lists live on the account (`accounts.ext(id, 'social')`), so deleting an account deletes them and removes the player from everyone else's lists. Parties, who is online and chat live in memory only.

## Limits for now

- A server restart empties every party (friend lists are kept).
- Messages are not stored, so a friend who is offline can't get one, and chat history is gone when you leave the screen.
- Friends see you online only while the game is open in a browser tab or the Home Screen app.
- There is no word filter yet. Mute, block and the report button (built separately) are the tools for bad behaviour.
