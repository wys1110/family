// Run only on Capacitor's Android copy. Abort if the shared web source changes shape.
import { copyFile, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

function replace(source, pattern, replacement) {
  const result = source.replace(pattern, replacement);
  if (source === result) throw new Error('Missing Android packaging marker: ' + pattern);
  return result;
}

export async function prepareAndroidWeb(root) {
  async function edit(file, ...changes) {
    const path = join(root, file);
    let body = await readFile(path, 'utf8');
    for (const [pattern, replacement] of changes) body = replace(body, pattern, replacement);
    await writeFile(path, body);
  }

  const sdk = 'node_modules/@supabase/supabase-js/';
  await copyFile(sdk + 'dist/umd/supabase.js', join(root, 'supabase.js'));
  await copyFile(sdk + 'LICENSE', join(root, 'supabase-LICENSE.txt'));
  for (const ext of ['css', 'js']) {
    await copyFile(new URL('../ios/store/ios-account.' + ext, import.meta.url), join(root, 'android-account.' + ext));
  }
  await edit('index.html',
    [', viewport-fit=cover', ''],
    ['</head>', '<link rel="stylesheet" href="android-account.css"></head>'],
    ['<script src="https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2"></script>',
      '<script src="supabase.js"></script><script src="android-account.js"></script>']);

  // Only a fresh status read can unlock care. A lost request response is reconciled by status.
  await edit('android-account.js',
    ['이 계정의 iOS 성장', '이 계정의 성장'],
    ['!s.household?.id)', '!s.household?.id || !s.membershipSince)'],
    ["+ ':' + s.household.id;", "+ ':' + s.household.id + ':' + s.membershipSince;"],
    [/<label><input type="checkbox" required>[\s\S]*?(?=<p>가족이 웹 알림)/,
      `<p>두 항목을 체크하면 확인 메일을 신청해요. 아이 정보나 신분증은 보내지 마세요.</p>' +
              '<label><input type="checkbox" required>아이의 법정대리인으로서 이름·생년월일·출생 시각·성별·사진을 저장하고 가족과 공유하는 데 동의합니다.</label>' +
              '<label><input type="checkbox" required>출생·성장 측정값·수유·이유식·수면·배변·체온·투약 등 건강정보를 돌봄 기록에 저장하고 가족과 공유하는 데 동의합니다.</label>' +
              '`],
    [/<\/p>' \+\s*'<button class="primary-button" type="submit">이메일로 동의 확인 신청<\/button>/, '</p>'],
    ["dialog.querySelector('form').onsubmit = event => { event.preventDefault(); send('request'); };",
      `const form = dialog.querySelector('form');
      form.onsubmit = event => event.preventDefault();
      form.onchange = () => {
        const boxes = form.querySelectorAll('input[type=checkbox]');
        if (boxes.length === 2 && boxes[0].checked && boxes[1].checked) send('request');
      };`],
    ["const controls = dialog.querySelectorAll('button');", "const controls = dialog.querySelectorAll('button, input');"],
    ['const value = await rpc(action, scope);',
      `if (action === 'request' && await rpc('status', scope) === 'none') {
          if (id !== checkId || !dialog.open) return;
          try { await rpc('request', scope); } catch { /* Re-read before retrying. */ }
        }
        const value = await rpc(action === 'request' ? 'status' : action, scope);
        if (action === 'request' && value === 'none') throw new Error('No receipt');`]);
  await edit('app.js',
    ['async function init() {', `async function init() {
  if (!DEMO_MODE && (!window.FAMILY_IOS_CARE || !window.supabase)) throw new Error('Missing Android account gate');`],
    ['async function bootstrapData(', `let androidFamily;
window.addEventListener('family:auth-user-changed', () => { androidFamily = null; });
${chooseAndroidFamily.toString()}
async function bootstrapData(`],
    ['data: memberships, error } = await withAuthRecovery(() => state.supabase.from("household_members")',
      'data: rows, error } = await withAuthRecovery(() => state.supabase.from("household_members")'],
    ['.order("created_at", { ascending: true }).limit(1), state.supabase, sessionKey);',
      '.order("created_at", { ascending: true }), state.supabase, sessionKey);'],
    [/state.householdRole = memberships\?\.\[0\]\?\.role[\s\S]*?state.household = memberships\?\.\[0\]\?\.households \|\| null;/, `const member = await chooseAndroidFamily(rows || []);
      if (!isCurrentBootstrap(requestId, sessionKey)) return false;
      state.householdRole = member?.role || null;
      state.membershipSince = member?.created_at || null;
      state.household = member?.households || null;`],
    ['window.FAMILY_IOS_CARE ? await window.FAMILY_IOS_CARE.ask() : true', 'await window.FAMILY_IOS_CARE?.ask() === true'],
    ['if (!isCurrentBootstrap(requestId, sessionKey) || state.household?.id !== householdId) return false;\n  if ([babiesResult',
      'if (!current() || (careAllowed && !window.FAMILY_IOS_CARE?.allowed())) return false;\n  if ([babiesResult']);
  await edit('care-widget.js',
    ['if (window.FAMILY_IOS_CARE && !window.FAMILY_IOS_CARE.allowed())', 'if (!state.membershipSince || !window.FAMILY_IOS_CARE?.allowed())'],
    ['return { userId: state.session.user.id,', 'return { memberSince: state.membershipSince, userId: state.session.user.id,'],
    ["if (kind !== 'breast' && time >= latestBottle && validMl) {\n          latestBottle = time;\n          feedingMl = ml;",
      `if (kind === 'formula' && entry.time && time >= latestBottle) {
          feedingMl = validMl && (time > latestBottle || feedingMl === ml) ? ml : 120;
          latestBottle = time;`],
    ['a.userId === b.userId', 'a.userId === b.userId && a.memberSince === b.memberSince'],
    ["'diaper', 'lullaby', 'feed'", "'diaper', 'feed'"],
    [/  window.addEventListener\('family:lullaby-start',[\s\S]*?\n  \}\);/, '']);

  for (const name of ['activity-log.js', 'parenting-assistant.js', 'parenting-context.js', 'parenting-history.js',
    'parenting-assistant.css', 'lullaby.js', 'assets/buseureok-audio.bin', 'assets/buseureok.m4a',
    'assets/lullaby-rain.m4a', 'assets/lullaby-waves.m4a', 'assets/lullaby-rain.wav', 'assets/lullaby-waves.wav']) {
    await rm(join(root, name), { force: true });
  }
  await edit('tab-emojis.js', [/^.*loadModule\('activity-log'.*$/m, '']);
  await edit('config.js', [/^ +\{ name: "(?:lullaby|parenting-context|parenting-history|parenting-assistant)",.*$/gm, ''],
    [/^ +assistant: \['parenting-context'.*$/m, '']);
  await edit('deferred-tabs.js', ["(view === 'assistant' && window.Capacitor?.getPlatform?.() === 'ios')", "view === 'assistant'"]);
  await edit('simple-family.js',
    [/    const lullaby = button\([\s\S]*?quick.append\(lullaby\);/, ''],
    ["english: '동화'", "diary: '육아일기'"],
    ["'growth', 'english', 'settings'", "'growth', 'diary', 'settings'"],
    ["english: 'book'", "diary: 'book'"],
    ['const target = originalTab(view);', `if (view === 'diary') {
        if (window.FAMILY_IOS_CARE && !window.FAMILY_IOS_CARE.allowed()) return window.FAMILY_IOS_CARE.change();
        const memories = $('[data-journal-memories]');
        if (memories && window.FAMILY_APP_STATE?.activeBabyId) return memories.click();
        return navigate('growth');
      }
      const target = originalTab(view);`],
    ['const original = originalTab(tab.dataset.simpleView);',
      "const original = originalTab(tab.dataset.simpleView === 'diary' ? 'growth' : tab.dataset.simpleView);"]);
  await edit('simple-family.css', ['.simple-quick { display: grid; grid-template-columns: repeat(4,',
    '.simple-quick { display: grid; grid-template-columns: repeat(3,']);
}

// Embedded in Android app.js. A remembered choice is only a selector for freshly fetched rows.
async function chooseAndroidFamily(rows) {
  document.getElementById('androidFamilyPicker')?.close();
  if (!rows.length) return null;
  const current = rows.find(row => row.household_id === androidFamily?.household_id
    && row.created_at === androidFamily?.created_at);
  if (current) return current;
  if (rows.length === 1 && !androidFamily) return androidFamily = rows[0];
  const dialog = document.createElement('dialog');
  dialog.id = 'androidFamilyPicker';
  dialog.className = 'sheet-dialog compact';
  dialog.innerHTML = '<div class="sheet-panel ios-permission"><h2>기록할 가족을 선택해 주세요</h2></div>';
  document.body.append(dialog);
  for (const row of rows) {
    if (!row.households || row.households.id !== row.household_id) continue;
    const button = document.createElement('button');
    button.className = 'secondary-button';
    button.textContent = row.households.name + ' · ' + row.created_at.slice(0, 10) + ' 가입';
    button.onclick = () => { androidFamily = row; dialog.close(); };
    dialog.firstChild.append(button);
  }
  const logout = document.createElement('button');
  logout.className = 'secondary-button';
  logout.textContent = '로그아웃';
  logout.onclick = () => signOutCurrentUser(logout);
  dialog.firstChild.append(logout);
  dialog.oncancel = event => event.preventDefault();
  const close = () => dialog.close();
  window.addEventListener('family:auth-user-changed', close);
  await new Promise(resolve => { dialog.onclose = resolve; dialog.showModal(); });
  window.removeEventListener('family:auth-user-changed', close);
  dialog.remove();
  return rows.includes(androidFamily) ? androidFamily : null;
}
