# Ascent Arena on iPhone and iPad

There are two ways to get the game onto an iPhone. The first takes a minute and needs nothing. The second is a real App Store app, and needs a Mac.

## 1. Add to Home Screen (no Mac, no App Store)

Once the game is on a web address (the VPS in [ONLINE.md](ONLINE.md), or any https host):

1. Open the address in **Safari** on the iPhone.
2. Tap **Share**, then **Add to Home Screen**, then **Add**.

It gets the Ascent Arena icon, opens full screen with no browser bars, and plays offline after the first visit (matches against AI, practice, mini games; Play online still needs a connection).

How it works: `manifest.webmanifest` names the app and its icons, the `apple-*` tags in `index.html` make Safari open it full screen, and `sw.js` saves the game files on the phone. `precache.json` lists the files to save; run `npm run precache` (or `node tools/precache.js`) after adding game files.

## 2. The App Store app (Capacitor)

The game is wrapped in a native iOS app with [Capacitor](https://capacitorjs.com). The game code doesn't change: `npm run web` copies it into `www/`, and Capacitor puts that folder inside an Xcode project.

### What you need

- A Mac with **Xcode** (from the Mac App Store) and **Node 22** or newer.
- An **Apple Developer Program** membership (99 USD a year) to put the app on your own phone for more than a week, on TestFlight or on the App Store. A free Apple ID can run it on your phone for 7 days.

### First time, on the Mac

```bash
git clone https://github.com/danielfrancis109/5v5.git
cd 5v5
npm install
npm run ios:init      # makes the ios/ Xcode project, landscape-only, with the icon and launch screen
npm run ios           # copies the game in and opens Xcode
```

In Xcode:

1. Click **App** at the top of the file list, then **Signing & Capabilities**, and choose your **Team**.
2. If Xcode says the bundle ID is taken, change `com.danielfrancis.ascentarena` there and in `capacitor.config.json` to something of your own.
3. Plug in the iPhone (or pick a simulator) and press **Run** (▶).

Commit the new `ios/` folder so you only do this once.

### After changing the game

```bash
git pull
npm run ios           # copies the new game files in and opens Xcode; press Run
```

### Online play in the app

In a browser the game finds its server at the address it was opened from. The app loads the game from inside the phone, so it has to be told:

1. Put the server's address in `app/config.json`:

   ```json
   { "server": "https://your-domain" }
   ```

   It must be `https://` (Apple blocks plain `http`). The VPS setup in [ONLINE.md](ONLINE.md) already gives you https through Caddy.
2. Run `npm run ios` again.

With no server set, everything else works and Play online says it needs the server. Room links shared from the app point at the server's address, so friends can open them in a browser.

### TestFlight and the App Store

1. In [App Store Connect](https://appstoreconnect.apple.com), **Apps → +** → New App, with the same bundle ID.
2. In Xcode, set the device to **Any iOS Device**, then **Product → Archive**, then **Distribute App → App Store Connect → Upload**.
3. The build appears under **TestFlight** after processing. Add yourself (and friends) as testers and install it with the TestFlight app.
4. To publish, fill in the App Store page (screenshots, description, age rating, privacy: the game collects no data) and **Submit for Review**.

Raise the version in Xcode (**General → Version / Build**) before each new upload.

### What `npm run ios:init` sets up

`app/patch-ios.js` runs after Capacitor and sets:

- Landscape only, full screen, no status bar, on iPhone and iPad.
- The app icon from `icons/icon-1024.png` (every size Xcode asks for) and the launch screen from `app/splash.png`.
- "Uses only standard encryption" (HTTPS), so App Store Connect doesn't ask about export rules on each upload.

### Checking the build without a Mac

**Actions → iOS build → Run workflow** on GitHub builds the app for the iPhone simulator on a Mac in the cloud, to check that the project still compiles. It's manual because Mac minutes cost more on private repositories.

### Notes

- The fonts (Cinzel, Barlow Condensed) load from Google Fonts. With no connection the first time the app opens, the game falls back to the system font until it is online once.
- Progress (gold, heroes, settings) is stored on the phone. Deleting the app deletes it.
- Apple reviews games for completeness. Ascent Arena works fully offline against AI, which matters: apps that only show a website are rejected.
