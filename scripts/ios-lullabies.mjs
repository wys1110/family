// Capacitor runs this hook for both copy and sync. Never edit the shared web build.
import { copyFile, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const tracks = [
  { id: 'rain', label: '잔잔한 빗소리', src: 'assets/lullaby-rain.wav' },
  { id: 'waves', label: '파도 소리', src: 'assets/lullaby-waves.wav' },
];

// Generate mono PCM locally, using filtered noise, a slow swell and a circular crossfade.
function sound(waves) {
  const rate = 24000, count = rate * 24, fade = rate / 2;
  const data = Buffer.alloc(44 + count * 2);
  data.write('RIFF', 0);
  data.writeUInt32LE(data.length - 8, 4);
  data.write('WAVEfmt ', 8);
  data.writeUInt32LE(16, 16);
  data.writeUInt16LE(1, 20);
  data.writeUInt16LE(1, 22);
  data.writeUInt32LE(rate, 24);
  data.writeUInt32LE(rate * 2, 28);
  data.writeUInt16LE(2, 32);
  data.writeUInt16LE(16, 34);
  data.write('data', 36);
  data.writeUInt32LE(count * 2, 40);
  let seed = waves ? 2137 : 8941, low = 0, high = 0, rumble = 0;
  const samples = new Float32Array(count + fade);
  for (let i = 0; i < samples.length; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const white = seed / 2147483648 - 1;
    low += .065 * (white - low);
    high += .46 * (white - high);
    rumble += .012 * (low - rumble);
    const phase = 2 * Math.PI * i / count;
    const swell = .5 + .5 * Math.sin(3 * phase + .6 * Math.sin(phase));
    samples[i] = waves
      ? (low - rumble + .18 * swell * high) * (.2 + .43 * swell)
      : (.18 * high + .12 * low) * (.82 + .08 * Math.sin(phase * 5));
  }
  for (let i = 0; i < count; i++) {
    const a = Math.min(1, i / fade) * Math.PI / 2;
    const sample = i < fade ? samples[i + count] * Math.cos(a) + samples[i] * Math.sin(a) : samples[i];
    data.writeInt16LE(Math.round(16000 * sample), 44 + i * 2);
  }
  return data;
}

export async function prepareIosLullabies(root) {
  for (const file of ['buseureok-audio.bin', 'buseureok.m4a', 'lullaby-rain.m4a', 'lullaby-waves.m4a']) {
    await rm(join(root, 'assets', file), { force: true });
  }
  const path = join(root, 'lullaby.js');
  const source = await readFile(path, 'utf8');
  const player = source.replace(/const tracks = \[[\s\S]*?\];/, 'const tracks = ' + JSON.stringify(tracks) + ';');
  if (/rustle|buseureok|바스락선생/.test(player) || !player.includes(JSON.stringify(tracks))) {
    throw new Error('Cannot isolate the iOS lullaby playlist');
  }
  for (const track of tracks) await writeFile(join(root, track.src), sound(track.id === 'waves'));
  await writeFile(path, player);
}

if (process.env.CAPACITOR_PLATFORM_NAME === 'ios') {
  const root = fileURLToPath(new URL('../ios/App/App/public/', import.meta.url));
  const index = join(root, 'index.html');
  const original = await readFile(index, 'utf8');
  const js = ['ios-signin', 'ios-account', 'ios-operator'];
  for (const name of js) {
    for (const suffix of ['css', 'js']) {
      const file = name + '.' + suffix;
      await copyFile(new URL('../ios/store/' + file, import.meta.url), join(root, file));
    }
  }
  // Bundle the existing SDK so opening the login view never contacts a third-party CDN.
  const sdk = 'node_modules/@supabase/supabase-js/';
  await copyFile(sdk + 'dist/umd/supabase.js', join(root, 'supabase.js'));
  await copyFile(sdk + 'LICENSE', join(root, 'supabase-LICENSE.txt'));
  const html = original.replace('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2', 'supabase.js')
    .replace(/<section class="daily-verse-card"[^>]*>[\s\S]*?<\/section>/, '')
    .replace('</head>', js.map(name => '<link rel="stylesheet" href="' + name + '.css">').join('') + '</head>')
    .replace(/(<script src="native-bridge[^"]*"><\/script>)/, '$1' + js.map(name => '<script src="' + name + '.js"></script>').join(''));
  if (!html.includes('src="supabase.js"') || !html.includes('src="ios-account.js"') || !html.includes('href="ios-signin.css"')) throw new Error('Missing iOS sign-in gate');
  await writeFile(index, html);
  // Keep operator tools and audit history, without the cross-family export on iOS.
  const adminPath = join(root, 'admin-ops.js');
  const admin = (await readFile(adminPath, 'utf8'))
    .replace('감사 기록, 내보내기를', '감사 기록을')
    .replace(/<section [^>]*aria-labelledby="adminOpsExportTitle">[\s\S]*?<\/section>/, '')
    .replace(/  const download = \(filename, content, type\) => \{[\s\S]*?(?=  const verifyAdmin = )/, '')
    .replace(/^ +query\('\[data-ops-export-(?:json|csv)\]'\).*$/gm, '')
    .replace('|get_platform_admin_export|', '|');
  if (/data-ops-export|requestExport|get_platform_admin_export|adminOpsExportTitle/.test(admin)
    || !admin.includes('get_platform_admin_operations') || !admin.includes('is_platform_admin')) {
    throw new Error('Unexpected iOS operator capabilities');
  }
  await writeFile(adminPath, admin);
  // Omit the verse card, timer and both layout hooks from the iOS bundle only.
  if (html.includes('dailyVerse')) throw new Error('Unexpected iOS calendar markup');
  for (const name of ['app.js', 'daily-briefing.js', 'compact-family.js', 'simple-family.js']) {
    const path = join(root, name);
    let source = await readFile(path, 'utf8');
    if (name === 'app.js') source = source
      .replace(/const FAMILY_VERSES = \[[\s\S]*?\n\];/, '')
      .replace(/^  (?:renderDailyVerse\(\)|setInterval\(renderDailyVerse, .*?\));$/gm, '')
      .replace(/function renderDailyVerse\(\) \{[\s\S]*?\n\}/, '');
    if (name === 'compact-family.js') source = source.replace(/  const verse = \$\('\.daily-verse-card'\);[\s\S]*?\n  toggle\.addEventListener.*\n/, '');
    if (name === 'simple-family.js') source = source.replace(/^.*\.append\(\$\('\.daily-verse-card'\)\);$/m, '');
    if (/FAMILY_VERSES|dailyVerse|renderDailyVerse|daily-verse-card|오늘의 말씀/.test(source)) throw new Error('Unexpected iOS verse dependency in ' + name);
    if (name === 'app.js' || name === 'daily-briefing.js') source = source.replace(/테스트 (관리자|가족|모드|전용|종료)/g, '체험 $1');
    await writeFile(path, source);
  }
  await prepareIosLullabies(root);
  await removePrivateFallbacks(root);
} else if (process.env.CAPACITOR_PLATFORM_NAME === 'android') {
  const root = fileURLToPath(new URL('../android/app/src/main/assets/public/', import.meta.url));
  await prepareIosLullabies(root);
  // Without viewport-fit=cover, Capacitor reserves the actual system bars,
  // display cutout and keyboard insets around the entire Android WebView.
  const index = join(root, 'index.html');
  const html = await readFile(index, 'utf8');
  await writeFile(index, html.replace(', viewport-fit=cover', ''));
  await removePrivateFallbacks(root);
}

async function removePrivateFallbacks(root) {
  if (process.env.CAPACITOR_PLATFORM_NAME === 'ios') {
    // Do not ship analytics or AI senders, even for direct module loads.
    for (const file of ['activity-log.js', 'parenting-assistant.js', 'parenting-context.js', 'parenting-history.js', 'parenting-assistant.css']) {
      await rm(join(root, file), { force: true });
    }
  }
  for (const file of ['app.js', 'family-admin.js', 'platform-request-admin.js']) {
    const path = join(root, file);
    const original = await readFile(path, 'utf8');
    const sanitized = original
      .replace(/const ((?:PLATFORM_)?ADMIN_EMAIL) = '[^']+';/, 'const $1 = null;');
    if (/@gmail\.com|script\.google\.com\/macros\//.test(sanitized)) throw new Error('Private link in native build');
    await writeFile(path, sanitized);
  }
}
