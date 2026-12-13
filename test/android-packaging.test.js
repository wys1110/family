import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';

const read = path => readFileSync(path, 'utf8');

test('Capacitor Android packaging keeps the app identity and generated assets isolated', () => {
  const config = read('capacitor.config.ts');
  const packageJson = JSON.parse(read('package.json'));
  const gitignore = read('.gitignore');
  const preparer = read('scripts/prepare-capacitor.mjs');

  expect(config).toContain("appId: 'com.wys1110.family'");
  expect(config).toContain("appName: '우리 가족'");
  expect(config).toContain("webDir: 'dist'");
  expect(packageJson.scripts['android:sync']).toContain('android:prepare');
  expect(packageJson.scripts['android:debug']).toContain('assembleDebug');
  expect(packageJson.scripts['android:bundle']).toContain('bundleRelease');
  expect(gitignore).toMatch(/^dist\/$/m);
  expect(preparer).toContain("entry === 'assets'");
  expect(preparer).toContain("entry.startsWith('.')");
});

test('native bridge is loaded by the app shell and only intercepts external links on native Android', () => {
  const html = read('index.html');
  const bridge = read('native-bridge.js');

  expect(html).toContain('<script src="native-bridge.js?v=20261213-native-auth-v3"></script>');
  expect(bridge).toContain("capacitor?.isNativePlatform?.()");
  expect(bridge).toContain("/^https?:$/i");
  expect(bridge).toContain("app.exitApp?.()");
});

test('the Android home screen provides an isolated clock and the four family shortcuts', () => {
  const root = 'android/app/src/main/';
  const manifest = read(root+'AndroidManifest.xml');
  expect(manifest).toMatch(/receiver android:name="\.CareWidget" android:exported="false"/);
  expect(manifest).toContain('android:allowBackup="false"');
  expect(manifest).toContain('android:host="login-callback"');
  const controls = read(root+'res/layout/care_widget.xml');
  const provider = read(root+'java/com/wys1110/family/CareWidget.java');
  expect(provider).toContain('PendingIntent.FLAG_IMMUTABLE');
  for (const kind of ['clock','sleep','feed','diaper','lullaby']) {
    expect(controls).toContain('@+id/'+kind+'"');
    expect(provider).toContain('setOnClickPendingIntent(R.id.'+kind+',');
  }
});
