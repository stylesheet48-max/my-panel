import fs from 'node:fs';
import path from 'node:path';

const androidRoot = path.resolve('android');
if (!fs.existsSync(androidRoot)) {
  throw new Error('android/ directory does not exist. Run pnpm exec cap add android first.');
}

const appMain = path.join(androidRoot, 'app', 'src', 'main');
const javaDest = path.join(appMain, 'java', 'com', 'mypanel', 'app');
const xmlDest = path.join(appMain, 'res', 'xml');
const valuesDest = path.join(appMain, 'res', 'values');
fs.mkdirSync(javaDest, { recursive: true });
fs.mkdirSync(xmlDest, { recursive: true });
fs.mkdirSync(valuesDest, { recursive: true });

// 1. Copy all native Java sources
const srcJavaDir = path.resolve('native-android', 'java', 'com', 'mypanel', 'app');
for (const file of fs.readdirSync(srcJavaDir)) {
  if (file.endsWith('.java')) {
    fs.copyFileSync(path.join(srcJavaDir, file), path.join(javaDest, file));
  }
}

// 2. Copy network_security_config.xml
fs.copyFileSync(
  path.resolve('native-android', 'network_security_config.xml'),
  path.join(xmlDest, 'network_security_config.xml')
);

// 3. Patch AndroidManifest.xml with Foreground Service, Notifications, Storage & Battery permissions
const manifestPath = path.join(appMain, 'AndroidManifest.xml');
let manifest = fs.readFileSync(manifestPath, 'utf8');

const requiredPermissions = [
  '<uses-permission android:name="android.permission.INTERNET" />',
  '<uses-permission android:name="android.permission.FOREGROUND_SERVICE" />',
  '<uses-permission android:name="android.permission.FOREGROUND_SERVICE_DATA_SYNC" />',
  '<uses-permission android:name="android.permission.POST_NOTIFICATIONS" />',
  '<uses-permission android:name="android.permission.WAKE_LOCK" />',
  '<uses-permission android:name="android.permission.REQUEST_IGNORE_BATTERY_OPTIMIZATIONS" />',
  '<uses-permission android:name="android.permission.READ_MEDIA_VIDEO" />',
  '<uses-permission android:name="android.permission.READ_EXTERNAL_STORAGE" android:maxSdkVersion="32" />',
  '<uses-permission android:name="android.permission.WRITE_EXTERNAL_STORAGE" android:maxSdkVersion="28" />',
];

for (const perm of requiredPermissions) {
  const permName = perm.match(/android:name="([^"]+)"/)?.[1];
  if (permName && !manifest.includes(permName)) {
    manifest = manifest.replace('</manifest>', `    ${perm}\n</manifest>`);
  }
}

if (!manifest.includes('android:networkSecurityConfig')) {
  manifest = manifest.replace(
    '<application',
    '<application\n        android:usesCleartextTraffic="true"\n        android:networkSecurityConfig="@xml/network_security_config"'
  );
}

if (!manifest.includes('PanelBackendService')) {
  const serviceDecl = `        <service\n            android:name=".PanelBackendService"\n            android:enabled="true"\n            android:exported="false"\n            android:foregroundServiceType="dataSync" />\n`;
  manifest = manifest.replace('</application>', `${serviceDecl}    </application>`);
}

fs.writeFileSync(manifestPath, manifest, 'utf8');

// 4. Opt out of forced Android 15 edge-to-edge overlap cleanly in styles.xml
const stylesPath = path.join(valuesDest, 'styles.xml');
if (fs.existsSync(stylesPath)) {
  let styles = fs.readFileSync(stylesPath, 'utf8');
  if (!styles.includes('windowOptOutEdgeToEdgeEnforcement')) {
    styles = styles.replace(
      '<style name="AppTheme.NoActionBar" parent="Theme.AppCompat.DayNight.NoActionBar">',
      '<style name="AppTheme.NoActionBar" parent="Theme.AppCompat.Light.NoActionBar">\n        <item name="android:windowOptOutEdgeToEdgeEnforcement">true</item>\n        <item name="android:statusBarColor">#ffd6ec</item>\n        <item name="android:navigationBarColor">#f3d5ff</item>'
    );
    fs.writeFileSync(stylesPath, styles, 'utf8');
  }
}

// 5. Replace default green Capacitor launcher icons with Rose-Pink MY PANEL PNG icon where available
const icon192 = path.resolve('dist', 'public', 'icons', 'icon-192.png');
const icon512 = path.resolve('dist', 'public', 'icons', 'icon-512.png');
if (fs.existsSync(icon192) && fs.existsSync(icon512)) {
  const resDir = path.join(appMain, 'res');
  for (const entry of fs.readdirSync(resDir)) {
    if (entry.startsWith('mipmap-')) {
      const targetDir = path.join(resDir, entry);
      const srcIcon = entry.includes('xxxhdpi') || entry.includes('xxhdpi') ? icon512 : icon192;
      for (const name of ['ic_launcher.png', 'ic_launcher_round.png', 'ic_launcher_foreground.png']) {
        const destFile = path.join(targetDir, name);
        if (fs.existsSync(destFile)) {
          fs.copyFileSync(srcIcon, destFile);
        }
      }
    }
  }
}

console.log('Applied native Android backend service, permissions, safe-area styles, and icons cleanly.');
