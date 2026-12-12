# Online play and the VPS

Online matches run on a small Node server (`server/`). The server runs the real game rules for every room, 20 times a second, and the browsers only send input and draw what the server sends back. Anyone with a room link can join. Empty seats are played by the AI, and a player who drops out is played by the AI until they come back.

## How a room works

1. A player opens the game and taps **Play online**, then **Create a room**.
2. They send the link (`https://your-domain/?room=ABCDE`) to friends. Opening it joins the room.
3. Each player picks a team (or watches), a hero, a lane and a spell. The host picks the mode, AI difficulty and map.
4. The host taps **Start match**. Up to 10 players fit in a room; extra people watch.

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

This pulls the newest `main` from GitHub and restarts the server. Matches being played end at the restart.

## Settings

The service file sets these. Change them there, then run `sudo systemctl restart ascent-arena`.

| Setting | Default | What it does |
| --- | --- | --- |
| `PORT` | 8080 | Port the game server listens on |
| `HOST` | 0.0.0.0 (127.0.0.1 in the service file) | Address it listens on |
| `MAX_ROOMS` | 30 | Rooms at once. Each match uses about 3 to 7 ms of CPU per step, so a 1-CPU VPS runs about 5 to 8 busy matches |

## The iPhone app later

The game page is already built to run full screen on a phone. To ship it in the App Store, wrap it with Capacitor (or a similar web view wrapper), and set the server address before the game scripts load:

```html
<script>window.AA_SERVER = 'https://your-domain'</script>
```

With that set, the app connects to your VPS even though its pages load from inside the app. Room links then open the web version unless you also set up universal links for the app. Apple asks for an Apple Developer account, privacy details and, for an online game, a way to report players.

## Limits for now

- No accounts: a player is remembered per room in the browser, so they can reload or come back to the same hero.
- Fog of war is drawn on each player's screen, so the server sends every unit's position. A determined cheater could read hidden positions.
- Chat is the set quick messages only, so nothing anyone types reaches other players.
- One server process holds every room in memory. A restart ends the matches being played.
