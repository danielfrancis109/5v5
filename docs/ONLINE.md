# Online play and the VPS

Online matches run on a small Node server (`server/`). The server runs the real game rules for every room, 20 times a second, and the browsers only send input and draw what the server sends back. Anyone with a room link can join. Empty seats are played by the AI, and a player who drops out is played by the AI until they come back.

## How a room works

A player taps **Play online** and chooses one of two ways in:

- **Quick match** puts them in an open lobby where other players are waiting, the one with the most players first, on the team with fewer people. If no open lobby has a free seat, it starts a new one.
- **Create a lobby** makes a lobby of their own. The host chooses whether quick match players can join (**Yes**, the default, or **No, friends only**).

Every lobby has a link (`https://your-domain/?room=ABCDE`) and a code to send to friends, open or not.

In a lobby each player picks a team (or watches), a hero, a lane, two different battle spells and a rune page. The host picks the mode, AI difficulty and map.

### Before the match: lock in, then load together

Starting a lobby (the host's **Start match**, or an open lobby's countdown running out) doesn't drop everyone into the match. Two steps come first, for every player at the same time:

1. **Lock in.** Teams are set, and a countdown shows: **Heroes lock in 0:25**. Players can still change their hero, lane and spells, then tap **Lock in**. A locked hero can't change, though its lane and spells still can. Once everyone connected has locked in, the countdown drops to 3 seconds. When it runs out, everyone's pick locks, and anyone without a hero gets a free one.
2. **Loading screen.** Every player sees both teams, with each player's hero and whether they're ready, and AI heroes in the empty seats. Each device loads the heroes' art, then tells the server it's ready. The match starts for everyone once all connected players are ready, after a short moment so the screen can be read.

Nobody can hold the others back:

- Someone who never becomes ready (a slow phone, a frozen tab) is waited for 20 seconds at most. Then the match starts, and they join it as soon as their page catches up.
- Someone who drops out during the pick or the loading screen keeps their seat and hero. The AI plays it from the start of the match until they come back with the same link.
- If every player leaves during the pick, the room goes back to the lobby.
- Someone who joins after heroes have locked watches the match.

Matches against AI do the same on the draft screen: the **Lock in** button and a 30 second countdown, then a short loading screen where every AI hero is ready at once.

Messages: `{t:'lock'}` locks the player's hero during the pick, and `{t:'ready'}` says the loading screen is done. The room's state goes `lobby`, `select`, `loading`, `match`, and room updates carry `lockIn` and `loadIn` (milliseconds left) and each player's `locked` and `ready`.

A pick sends `spells: [slot1, slot2]`. Older clients that send only `spell` still work: that value is spell 1, and spell 2 stays as it was when the two still differ. During a match the spell button sends `{a:'spell', slot, dir}`. `slot` 0 is spell 1 (F) and `slot` 1 is spell 2 (C). A message with no `slot` casts spell 1.

A team, hero or rune pick also sends `runes`: the rune page picked on that device as `{k, s}`, or `null` for the hero's recommended page. Rune pages are built on the Classic 5v5 hero screen and saved in the browser; the server checks the page and falls back to the recommended one.

An open lobby starts by itself, like other 5v5 games:

- The countdown starts at 45 seconds when the first player arrives, and drops to 5 seconds once every seat is taken.
- Someone who joins near the end still gets 15 seconds to pick.
- When it runs out, the lock-in countdown above begins. Anyone who hasn't picked by its end gets a free hero, and AI heroes play every empty seat.
- The host can tap **Start now**, or **More time** for 30 seconds more.

A friends-only lobby waits for the host to tap **Start match**. Players don't need a hero before that, since the lock-in step gives everyone time to pick.

Up to 10 players fit in a room. Extra people watch, and a player who drops out is played by the AI until they come back.

## Accounts and ranked

Players can sign in with a name and a password on the Play online screen and look for a ranked match: only players near their rank, equal teams, no AI. [ACCOUNTS.md](ACCOUNTS.md) has the rules, the settings and the API. Accounts are kept in `accounts.json` in `DATA_DIR` (`/var/lib/ascent-arena` on the VPS), and player reports in `reports.json` beside it: back both files up.

## Surrender, honor and reports

A team can vote to surrender from 15:00, and after a match players can honor a teammate or report a player. [FAIRPLAY.md](FAIRPLAY.md) has the rules, how an admin reads reports (`ADMIN_NAMES` and `/admin.html`) and the API.

Signed-in players can also add friends, form parties of up to 5 that queue together (2 for ranked) and chat in lobbies, parties and matches. [SOCIAL.md](SOCIAL.md) explains it.

## Run it on your own computer

You need Node 22.8 or newer.

```bash
cd server
npm install
npm start            # then open http://localhost:8080
npm test             # matches with several simulated players
```

Open the link in two browser windows to play against yourself.

## Put it on the IONOS VPS

These steps assume Ubuntu 22.04 or 24.04 (the usual IONOS VPS image), a domain or subdomain you control, and an SSH login with `sudo`. If the VPS runs another system, the steps are the same with that system's package manager.

### 1. Point the domain at the VPS

In the IONOS DNS settings for your domain, add an **A record** for the name you want (for example `play`) with the VPS's public IPv4 address. HTTPS needs this, and the game's room links use it.

### 2. Open the ports

In the IONOS Cloud Panel, under the VPS's **Network > Firewall policies**, allow TCP 22 (SSH), 80 and 443. On the VPS itself:

```bash
sudo ufw allow OpenSSH
sudo ufw allow 80/tcp
sudo ufw allow 443/tcp
sudo ufw enable
```

Port 8080 stays closed to the internet: only Caddy talks to the game server.

### 3. Install Node, git and Caddy

```bash
sudo apt update && sudo apt install -y git curl debian-keyring debian-archive-keyring apt-transport-https
# Node 22 from NodeSource
curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
sudo apt install -y nodejs
node -v          # must say v22.8 or newer
# Caddy, which handles HTTPS by itself
curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/gpg.key' | sudo gpg --dearmor -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg
curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt' | sudo tee /etc/apt/sources.list.d/caddy-stable.list
sudo apt update && sudo apt install -y caddy
```

### 4. Get the game

```bash
sudo useradd --system --create-home --home-dir /var/lib/arena --shell /usr/sbin/nologin arena
sudo mkdir /opt/ascent-arena && sudo chown arena:arena /opt/ascent-arena
sudo -u arena git clone https://github.com/danielfrancis109/5v5.git /opt/ascent-arena
cd /opt/ascent-arena/server && sudo -u arena npm ci --omit=dev
```

The repository is public, so the clone needs no login. If you make it private later, add a deploy key to the repository (Settings > Deploy keys) for the VPS.

### 5. Run it as a service

```bash
sudo cp /opt/ascent-arena/server/deploy/ascent-arena.service /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable --now ascent-arena
curl http://127.0.0.1:8080/health      # prints "ok 0 rooms"
```

It starts again by itself after a crash or a reboot. Logs: `journalctl -u ascent-arena -f`.

### 6. Turn on HTTPS

```bash
sudo cp /opt/ascent-arena/server/deploy/Caddyfile /etc/caddy/Caddyfile
sudo nano /etc/caddy/Caddyfile        # replace play.example.com with your domain
sudo systemctl reload caddy
```

Open `https://your-domain` and tap **Play online**.

### 7. Update after a change

```bash
sudo /opt/ascent-arena/server/deploy/update.sh
```

If an update changes `deploy/ascent-arena.service` (the accounts update did: it adds the accounts folder), copy it again first: `sudo cp /opt/ascent-arena/server/deploy/ascent-arena.service /etc/systemd/system/ && sudo systemctl daemon-reload`.

This pulls the newest `main` from GitHub and restarts the server. Matches being played end at the restart.

## Settings

The service file sets these. Change them there, then run `sudo systemctl restart ascent-arena`.

| Setting | Default | What it does |
| --- | --- | --- |
| `PORT` | 8080 | Port the game server listens on |
| `HOST` | 0.0.0.0 (127.0.0.1 in the service file) | Address it listens on |
| `QUICK_WAIT_MS` | 45000 | How long an open lobby waits for players before it starts, in milliseconds |
| `SELECT_MS` | 25000 | How long players have to pick and lock in their heroes |
| `LOCKED_MS` | 3000 | How long the pick still runs once everyone has locked in |
| `LOAD_MS` | 20000 | The most the loading screen waits for a slow player |
| `READY_HOLD_MS` | 1200 | The moment between everyone being ready and the match starting |
| `DATA_DIR` | server/data (/var/lib/ascent-arena in the service file; `/data` in a container) | Where accounts and reports are kept. Mount a writable folder here; the app folder can stay read-only |
| `TRUST_PROXY` | off (1 in the service file) | Read the player's address from Caddy, for the sign-in limits |
| `RANKED_PARTY_MAX` | 2 | The largest party that can look for a ranked match |
| `PARTY_GRACE_MS` | 60000 | How long a player can be offline before they leave their party |
| `ADMIN_NAMES` | none | Accounts that can read player reports at `/admin.html` ([FAIRPLAY.md](FAIRPLAY.md)) |
| `MAX_ROOMS` | 30 | Rooms at once, ranked rooms included. Each match uses about 3 to 7 ms of CPU per step, so a 1-CPU VPS runs about 5 to 8 busy matches |

## The iPhone app later

The game page is already built to run full screen on a phone. To ship it in the App Store, wrap it with Capacitor (or a similar web view wrapper), and set the server address before the game scripts load:

```html
<script>window.AA_SERVER = 'https://your-domain'</script>
```

With that set, the app connects to your VPS even though its pages load from inside the app. Room links then open the web version unless you also set up universal links for the app. Apple asks for an Apple Developer account, privacy details and, for an online game, a way to report players: the result screen has one, and admins read the reports at `/admin.html` ([FAIRPLAY.md](FAIRPLAY.md)).

## Limits for now

- Quick match and lobbies place players by who is waiting, not by skill; only ranked matches by skill. A player without an account is remembered per room in the browser, so they can reload or come back to the same hero.
- Fog of war is drawn on each player's screen, so the server sends every unit's position. A determined cheater could read hidden positions.
- Chat is not stored and has no word filter yet; players rely on mute, block and reports. [SOCIAL.md](SOCIAL.md) has the rules.
- One server process holds every room in memory. A restart ends the matches being played.
