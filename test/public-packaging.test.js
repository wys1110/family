import { execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, readdirSync, rmSync } from 'node:fs';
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
  const asset = name => execFileSync('unzip', ['-p', 'install/' + file, 'assets/public/' + name], { encoding: 'utf8' });
  const viewport = html => html.match(/<meta name="viewport" content="([^"]+)"/)[1];
  const original = viewport(readFileSync('index.html', 'utf8'));
  expect(original).toContain('viewport-fit=cover');
  expect(viewport(asset('index.html'))).toBe(original.replace(', viewport-fit=cover', ''));
  // Reapplying cover in the boot script cancels Capacitor's native padding on WebView 140+.
  expect(asset('config.js')).not.toContain('viewport-fit=cover');
});

test('iPhone release metadata is independent of the APK and the native header respects safe areas', () => {
  const release = JSON.parse(readFileSync('install/ios.json','utf8'));
  expect(release).toMatchObject({ channel: 'testflight', available: expect.any(Boolean), build: expect.any(Number) });
  expect(release.version).toMatch(/^\d+\.\d+(?:\.\d+)?$/);
  expect(release.build).toBeGreaterThan(0);
  expect(readFileSync('scripts/prepare-capacitor.mjs','utf8')).toContain("'ios.json'");
  expect(readFileSync('simple-family.css','utf8')).toMatch(/data-family-native="ios"[^{}]*\{ padding-top: env\(safe-area-inset-top/);
});
