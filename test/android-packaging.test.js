import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';

const read = path => readFileSync(path, 'utf8');

test('Native Android packaging keeps the app identity and generated assets isolated', () => {
  const config = read('capacitor.config.ts');
  const packageJson = JSON.parse(read('package.json'));
  const gitignore = read('.gitignore');
  const preparer = read('scripts/prepare-capacitor.mjs');

  expect(config).toContain("appId: 'com.wys1110.family'");
  expect(config).toContain("appName: '우리 가족'");
  expect(config).toContain("webDir: 'dist'");
  expect(packageJson.scripts['android:sync']).toBe('npm run android:prepare');
  expect(packageJson.scripts['android:prepare']).toBe('node scripts/check-android-native.mjs');
  expect(packageJson.scripts['ios:prepare']).toContain('prepare-capacitor.mjs --native');
  expect(read('android/app/src/main/java/com/wys1110/family/MainActivity.java')).toContain('extends AppCompatActivity');
  expect(read('android/settings.gradle')).not.toMatch(/capacitor/);
  expect(read('android/app/build.gradle')).toContain("sourceSets.main.assets.srcDirs = ['src/native/assets']");
  expect(packageJson.scripts['android:debug']).toContain('assembleDebug');
  expect(packageJson.scripts['android:bundle']).toContain('bundleRelease');
  expect(gitignore).toMatch(/^dist\/$/m);
  expect(preparer).toContain("entry === 'assets'");
  expect(preparer).toContain("entry.startsWith('.')");
});

test('native bridge is loaded by the app shell and only intercepts external links on native Android', () => {
  const html = read('index.html');
  const bridge = read('native-bridge.js');

  expect(html).toContain('<script src="native-bridge.js?v=20261213-native-update-v5"></script>');
  expect(bridge).toContain("capacitor?.isNativePlatform?.()");
  expect(bridge).toContain("/^https?:$/i");
  expect(bridge).toContain("app.exitApp?.()");
});

test('the Android home screen provides a scoped care summary and the three native care shortcuts', () => {
  const root = 'android/app/src/main/';
  const manifest = read(root+'AndroidManifest.xml');
  expect(manifest).toMatch(/receiver android:name="\.CareWidget" android:exported="false"/);
  expect(manifest).toContain('android:allowBackup="false"');
  expect(manifest).toContain('android:host="login-callback"');
  const controls = read(root+'res/layout/care_widget.xml');
  const provider = read(root+'java/com/wys1110/family/CareWidget.java');
  expect(provider).toContain('PendingIntent.FLAG_IMMUTABLE');
  expect(provider).toContain('PendingIntent.getBroadcast(');
  expect(provider).toContain('CareActions.save(');
  expect(provider.match(/PendingIntent\.getActivity\(/g)).toHaveLength(1);
  expect(provider).toContain('setOnClickPendingIntent(R.id.summary, clock)');
  expect(provider).toContain('appendPath("clock").appendQueryParameter("scope", scope)');
  expect(provider).not.toContain('startActivity(');
  expect(provider).toContain('setChronometer(R.id.elapsed');
  expect(controls).not.toMatch(/@\+id\/(lullaby|rain|waves|music_stop|music_close)"/);
  expect(provider).toContain('onAppWidgetOptionsChanged');
  for (const kind of ['sleep','feed','diaper','pick_breast','pick_pumped','pick_formula','pick_solid','pick_medicine','ml80','ml100','ml120','formula','wet','stool','both','cancel','retry']) {
    expect(controls).toContain('@+id/'+kind+'"');
    expect(provider).toContain('setOnClickPendingIntent(R.id.'+kind+',');
  }
});

test('Android requests widget pinning only from a supported foreground activity and reports the request', () => {
  const settings = read('android/app/src/main/java/com/wys1110/family/NativeSettings.java');
  const method = settings.split('private void widget()')[1].split('\n    }')[0];
  const request = 'manager.requestPinAppWidget(';
  expect(method).toContain(request);
  const guards = method.slice(0, method.indexOf(request));
  expect(guards).toContain('Build.VERSION.SDK_INT>=26');
  expect(guards).toContain('a.hasWindowFocus()');
  expect(guards).toContain('manager.isRequestPinAppWidgetSupported()');
  expect(method).toContain('catch (RuntimeException');
  expect(method).toContain('홈 화면의 빈 곳');
  expect(method).not.toMatch(/"(installed|pinned)"/);
});

test('Android care writes keep the original selection and request through offline retries', () => {
  const java = name => read('android/app/src/main/java/com/wys1110/family/'+name+'.java');
  const api = java('CareApi');
  const actions = java('CareActions');
  const vault = java('CareVault');
  expect(api).toContain('setInstanceFollowRedirects(false)');
  expect(api).toContain('resolution=ignore-duplicates,return=representation');
  expect(api).toContain('rpc/change_family_sleep');
  expect(api).toContain(read('config.js').match(/supabaseUrl: "([^"]+)"/)[1]);
  expect(vault).toContain('AndroidKeyStore');
  expect(vault).toContain('AES/GCM/NoPadding');
  expect(actions).toContain('!scope.equals(prefs.getString("scope", null))');
  expect(actions).toContain('!revision.equals(prefs.getString("revision", null))');
  expect(actions).toContain('retry ? CareVault.open(outbox,');
  expect(actions.indexOf('putString(outbox, CareVault.seal')).toBeLessThan(actions.indexOf('CareApi.post('));
  expect(api + actions + vault + java('CareWidget')).not.toMatch(/refreshToken|refresh_token|\bLog\.|System\.out/);
});
