import { execFileSync } from 'node:child_process';
import { cpSync, mkdtempSync, mkdirSync, writeFileSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test } from 'vitest';

test('public packaging includes demo mode and excludes standalone design previews and development files', () => {
  const root = mkdtempSync(join(tmpdir(), 'family-public-'));
  const files = ['index.html', 'demo-mode.js', 'app.js', 'config.js', 'styles.css', 'service-worker.js', 'manifest.webmanifest', 'assets/icons/chat.svg'];
  const excludedFiles = [
    'assets/story-motion/milo/narration.m4a', '.env', '.local.js', 'queue.json', 'README.md', 'vitest.config.js', 'docs/report.html',
    'test/example.js', 'scripts/server.mjs', 'supabase/schema.sql', 'node_modules/example/index.js',
    'android/config.json', 'dist/stale.js',
    'design-preview.html', 'design-preview.js', 'design-preview.css', 'design-preview-palette.css',
  ];
  try {
    for (const file of [...files, ...excludedFiles]) {
      const path = join(root, file);
      mkdirSync(join(path, '..'), { recursive: true });
      writeFileSync(path, `fixture: ${file}`);
    }
    writeFileSync(join(root, 'index.html'), '<script src="config.js"></script>');
    writeFileSync(join(root, 'scripts/prepare-capacitor.mjs'), readFileSync('scripts/prepare-capacitor.mjs'));
    execFileSync(process.execPath, [join(root, 'scripts/prepare-capacitor.mjs')]);
    const walk = (dir, prefix = '') => readdirSync(dir, { withFileTypes: true }).flatMap(entry =>
      entry.isDirectory() ? walk(join(dir, entry.name), `${prefix}${entry.name}/`) : `${prefix}${entry.name}`);
    expect(walk(join(root, 'dist')).sort()).toEqual(files.sort());
    for (const file of files.filter(file => file !== 'index.html')) {
      expect(readFileSync(join(root, 'dist', file), 'utf8')).toBe(`fixture: ${file}`);
    }
    const entry = () => readFileSync(join(root, 'dist/index.html'), 'utf8');
    const firstBuild = entry();
    expect(firstBuild).toMatch(/^<script src="config\.js\?v=[a-f0-9]{16}"><\/script>$/);
    writeFileSync(join(root, 'config.js'), 'updated manifest');
    execFileSync(process.execPath, [join(root, 'scripts/prepare-capacitor.mjs')]);
    expect(entry()).toMatch(/^<script src="config\.js\?v=[a-f0-9]{16}"><\/script>$/);
    expect(entry()).not.toBe(firstBuild);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('the install page has one signed APK matching the published hash and no fake iOS build link', async () => {
  const {createHash} = await import('node:crypto');
  const html = readFileSync('install/index.html','utf8');
  const file = html.match(/href="(Family-[\d.-]+\.apk)" download/)[1];
  const release = JSON.parse(readFileSync('install/android.json','utf8'));
  const gradle = readFileSync('android/app/build.gradle','utf8');
  expect(release.file).toBe(file);
  expect(html).toContain(`download="${file}"`);
  expect(html).toContain(`버전 ${release.versionName} ·`);
  expect(release.versionCode).toBe(Number(gradle.match(/versionCode (\d+)/)[1]));
  expect(release.versionName).toBe(gradle.match(/versionName "([\d.]+)"/)[1]);
  expect(release.sha256).toBe(createHash('sha256').update(readFileSync('install/'+file)).digest('hex'));
  expect(html).toContain(release.sha256);
  expect(html).toContain('아이폰');
  expect(html).toContain('TestFlight · 내부 테스트');
  expect(html).toContain('View in TestFlight');
  expect(html).toContain('https://apps.apple.com/kr/app/testflight/id899247664');
  expect(html).toContain('공유 → 홈 화면에 추가');
  expect(html).not.toMatch(/testflight\.apple\.com\/|itms-beta:|appstoreconnect\.apple\.com/i);
  expect(html).not.toContain('.ipa');
  expect(readFileSync('index.html','utf8')).not.toMatch(/family-download|앱 다운로드/);
  expect(readFileSync('settings.js','utf8')).not.toContain('settings-download');
  const shell = readFileSync('simple-family.js','utf8');
  expect(shell).toMatch(/id="appDownloadButton" aria-label="앱 다운로드".*href="https:\/\/wys1110.github.io\/family\/install\/"[\s\S]*?tools.append\(notifications\)/);
  expect(shell).not.toContain('familySearchButton');
});

test('the shipped Android shell keeps native status bar space after startup', () => {
  const { file } = JSON.parse(readFileSync('install/android.json', 'utf8'));
  if (JSON.parse(readFileSync('install/android.json','utf8')).versionCode >= 15) {
    const apk = join('install', file);
    const entries = execFileSync('unzip', ['-Z1', apk], { encoding: 'utf8' }).split('\n');
    expect(entries).toContain('classes.dex');
    expect(entries.some(path => /^assets\/(public\/|capacitor\.)/.test(path))).toBe(false);
    const code = Buffer.concat(entries.filter(path => /^classes\d*\.dex$/.test(path))
      .map(path => execFileSync('unzip', ['-p', apk, path], { maxBuffer: 32 * 1024 * 1024 })));
    expect(code.includes('Lcom/getcapacitor/')).toBe(false);
    for (const name of ['NativeEventForm', 'CareWidget', 'NativeDemo', 'AppUpdate']) {
      expect(code.includes('Lcom/wys1110/family/' + name + ';')).toBe(true);
    }
    expect(code.includes('android.json')).toBe(true);
    for (const asset of ['labels-en.json', 'care-en.json']) {
      expect(entries).toContain('assets/' + asset);
      const labels = JSON.parse(execFileSync('unzip', ['-p', apk, 'assets/' + asset], { encoding: 'utf8' }));
      expect(Object.keys(labels).length).toBeGreaterThan(0);
    }
    return;
  }
  const asset = name => execFileSync('unzip', ['-p', 'install/' + file, 'assets/public/' + name], { encoding: 'utf8' });
  const viewport = html => html.match(/<meta name="viewport" content="([^"]+)"/)[1];
  const original = viewport(readFileSync('index.html', 'utf8'));
  expect(original).toContain('viewport-fit=cover');
  const html = asset('index.html');
  expect(viewport(html)).toBe(original.replace(', viewport-fit=cover', ''));
  // Reapplying cover in the boot script cancels Capacitor's native padding on WebView 140+.
  expect(asset('config.js')).not.toContain('viewport-fit=cover');
  expect(html).toContain('native-bridge.js');
  expect(html).toContain('src="supabase.js"');
  expect(html).not.toContain('cdn.jsdelivr.net/npm/@supabase');
  const files = execFileSync('unzip', ['-Z1', 'install/' + file], { encoding: 'utf8' }).split('\n');
  expect(files).toContain('assets/public/supabase.js');
  expect(files).toContain('assets/public/android-account.js');
  expect(files).not.toContain('assets/public/activity-log.js');
  expect(files).not.toContain('assets/public/parenting-assistant.js');
  expect(files).not.toContain('assets/public/lullaby.js');
  expect(asset('native-bridge.js')).toContain('isNativePlatform');
});

test('iPhone release metadata is independent of the APK and the native header respects safe areas', () => {
  const release = JSON.parse(readFileSync('install/ios.json','utf8'));
  expect(release).toMatchObject({ channel: 'testflight', available: expect.any(Boolean), build: expect.any(Number) });
  expect(release.version).toMatch(/^\d+\.\d+(?:\.\d+)?$/);
  expect(release.build).toBeGreaterThan(0);
  expect(readFileSync('scripts/prepare-capacitor.mjs','utf8')).toContain("'ios.json'");
  expect(readFileSync('simple-family.css','utf8')).toMatch(/data-family-native="ios"[^{}]*\{ padding-top: env\(safe-area-inset-top/);
});

test.each(['ios', 'android'])('%s bundles the login SDK locally and omits activity and AI senders', platform => {
  const root = mkdtempSync(join(tmpdir(), 'family-native-privacy-'));
  try {
    const dir = join(root, platform === 'ios' ? 'ios/App/App/public' : 'android/app/src/main/assets/public');
    mkdirSync(join(dir, 'assets'), { recursive: true });
    mkdirSync(join(root, 'scripts'));
    cpSync('ios/store', join(root, 'ios/store'), { recursive: true });
    const hook = join(root, 'scripts/ios-lullabies.mjs');
    writeFileSync(hook, readFileSync('scripts/ios-lullabies.mjs'));
    cpSync('scripts/android-web-privacy.mjs', join(root, 'scripts/android-web-privacy.mjs'));
    for (const file of readdirSync('.').filter(name => name.endsWith('.js') || name === 'index.html' || name === 'simple-family.css')) {
      writeFileSync(join(dir, file), readFileSync(file));
    }
    execFileSync(process.execPath, [hook], { env: { ...process.env, CAPACITOR_PLATFORM_NAME: platform } });
    const html = readFileSync(join(dir, 'index.html'), 'utf8');
    expect(html.includes('src="ios-account.js"')).toBe(platform === 'ios');
    expect(html.includes('src="ios-signin.js"')).toBe(platform === 'ios');
    expect(html.includes('android-account.js')).toBe(platform === 'android');
    expect(html).not.toContain('cdn.jsdelivr.net/npm/@supabase');
    expect(html).toContain('src="supabase.js"');
    expect(readFileSync(join(dir, 'supabase.js'))).toEqual(readFileSync('node_modules/@supabase/supabase-js/dist/umd/supabase.js'));
    expect(readFileSync(join(dir, 'supabase-LICENSE.txt'), 'utf8')).toMatch(/Copyright/i);
    if (platform === 'ios') {
      expect(html.indexOf('src="ios-signin.js"')).toBeLessThan(html.indexOf('src="app.js'));
    }
    const shipped = readdirSync(dir).filter(file => file.endsWith('.js')).map(file => readFileSync(join(dir, file), 'utf8')).join('\n');
    const admin = readFileSync(join(dir, 'admin-ops.js'), 'utf8');
    expect(html.includes('daily-verse-card')).toBe(platform === 'android');
    for (const key of ['FAMILY_VERSES', 'renderDailyVerse', 'daily-verse-card', '오늘의 말씀', '여호수아 24:15']) {
      expect(shipped.includes(key), key).toBe(platform === 'android');
    }
    for (const file of ['app.js', 'compact-family.js', 'simple-family.js']) {
      expect(() => new Function(readFileSync(join(dir, file), 'utf8'))).not.toThrow();
    }
    expect(() => new Function(admin)).not.toThrow();
    expect(admin).toContain('get_platform_admin_operations');
    expect(admin).toContain('list_platform_admin_audit_logs');
    expect(shipped.includes('family_ios_admin_review')).toBe(platform === 'ios');
    for (const item of ['get_platform_admin_export', 'data-ops-export-json', 'data-ops-export-csv', 'requestExport']) {
      expect(admin.includes(item), item).toBe(platform === 'android');
    }
    for (const call of ['log_app_activity', 'enqueue_parenting_question', 'parenting_questions', 'parenting_worker_status', 'cancel_parenting_question', '/api/parenting/chat', '/api/parenting/status']) {
      expect(shipped.includes(call), call).toBe(false);
    }
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
