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
  expect(packageJson.scripts['android:sync']).toMatch(/android:prepare.*cap sync android/);
  expect(packageJson.scripts['android:prepare']).toContain('prepare-capacitor.mjs --native');
  const activity = read('android/app/src/main/java/com/wys1110/family/MainActivity.java');
  expect(activity).toContain('extends BridgeActivity');
  expect(activity).toContain('registerPlugin(CareWidgetPlugin.class)');
  expect(activity).toContain('checkAppUpdate()');
  expect(activity).toContain('setHostname("family.localhost")');
  expect(read('android/settings.gradle')).toContain('capacitor.settings.gradle');
  expect(read('android/app/build.gradle')).toContain('applicationId "com.wys1110.family"');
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
  expect(manifest).not.toContain('NativeDiaryFilm');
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
  const plugin = read('android/app/src/main/java/com/wys1110/family/CareWidgetPlugin.java');
  const method = plugin.split('@PluginMethod public void requestPin(PluginCall call)')[1]?.split('@PluginMethod')[0];
  expect(method).toContain('executeOnMainThread');
  expect(method).toContain('boolean requested = false');
  const request = 'requested = manager.requestPinAppWidget(new ComponentName(activity, CareWidget.class), null, null)';
  expect(method).toContain(request);
  const guards = method.slice(0, method.indexOf(request));
  expect(guards).toContain('Build.VERSION.SDK_INT >= Build.VERSION_CODES.O');
  expect(guards).toContain('activity.hasWindowFocus()');
  expect(guards).toContain('manager.isRequestPinAppWidgetSupported()');
  expect(method).toContain('catch (RuntimeException');
  expect(method).toContain('result.put("requested", requested)');
  expect(method).toContain('call.resolve(result)');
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
  expect(actions).toMatch(/verifyWidget\s*\(auth\)[\s\S]*CareApi\.post\(/);
  const access = java('NativeApi');
  for (const check of ['/auth/v1/user', 'family_ios_consent_status', 'household_members', 'memberSince']) {
    expect(access).toContain(check);
  }
  expect(api + actions + vault + java('CareWidget')).not.toMatch(/refreshToken|refresh_token|\bLog\.|System\.out/);
});
