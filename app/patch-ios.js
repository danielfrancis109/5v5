// Sets up the Xcode project after `npx cap add ios` / `npx cap sync ios`. Runs on a Mac only.
//   - landscape only, full screen, no status bar (iPhone and iPad)
//   - the app icon and launch screen from icons/icon-1024.png and app/splash.png
//   - declares that the app only uses standard encryption (HTTPS), so App Store Connect
//     doesn't ask the export-compliance question on every upload
const fs = require('fs'), path = require('path'), {execFileSync} = require('child_process');
const ROOT = path.join(__dirname, '..'), APP = path.join(ROOT, 'ios', 'App', 'App');
if (process.platform !== 'darwin') { console.error('patch-ios runs on a Mac (it uses plutil and sips).'); process.exit(1) }
if (!fs.existsSync(APP)) { console.error('No ios/ project yet. Run: npm run ios:init'); process.exit(1) }

const plist = path.join(APP, 'Info.plist');
const set = (key, type, value) => {
  try { execFileSync('plutil', ['-remove', key, plist], {stdio: 'ignore'}) } catch (e) {}
  execFileSync('plutil', ['-insert', key, '-' + type, value, plist]);
};
const LAND = JSON.stringify(['UIInterfaceOrientationLandscapeRight', 'UIInterfaceOrientationLandscapeLeft']);
set('UISupportedInterfaceOrientations', 'json', LAND);
set('UISupportedInterfaceOrientations~ipad', 'json', LAND);
set('UIRequiresFullScreen', 'bool', 'YES');
set('UIStatusBarHidden', 'bool', 'YES');
set('UIViewControllerBasedStatusBarAppearance', 'bool', 'NO');
set('ITSAppUsesNonExemptEncryption', 'bool', 'NO');
set('CFBundleDisplayName', 'string', 'Ascent Arena');
console.log('Info.plist: landscape, full screen, no status bar');

// App icon: one image per entry in the icon set, each resized from the 1024 px master.
const ICON = path.join(ROOT, 'icons', 'icon-1024.png'), SET = path.join(APP, 'Assets.xcassets', 'AppIcon.appiconset');
const contents = JSON.parse(fs.readFileSync(path.join(SET, 'Contents.json'), 'utf8'));
for (const img of contents.images) {
  if (!img.size) continue;
  const px = Math.round(parseFloat(img.size) * parseFloat(img.scale || '1x'));
  img.filename = img.filename || 'icon-' + px + '.png';
  execFileSync('sips', ['-s', 'format', 'png', '-z', String(px), String(px), ICON, '--out', path.join(SET, img.filename)], {stdio: 'ignore'});
}
fs.writeFileSync(path.join(SET, 'Contents.json'), JSON.stringify(contents, null, 2));
console.log('App icon:', contents.images.filter(i => i.filename).length, 'sizes');

// Launch screen: replace every image in the splash set with ours.
const SPLASH = path.join(APP, 'Assets.xcassets', 'Splash.imageset');
if (fs.existsSync(SPLASH)) {
  let n = 0;
  for (const f of fs.readdirSync(SPLASH)) if (f.endsWith('.png')) { fs.copyFileSync(path.join(__dirname, 'splash.png'), path.join(SPLASH, f)); n++ }
  console.log('Launch screen:', n, 'images');
}
