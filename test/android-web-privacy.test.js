import { afterAll, beforeAll, expect, test } from 'vitest';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import vm from 'node:vm';
import { prepareAndroidWeb } from '../scripts/android-web-privacy.mjs';

const root = mkdtempSync(join(tmpdir(), 'android-web-privacy-'));
const files = ['index.html', 'app.js', 'care-widget.js', 'config.js', 'deferred-tabs.js', 'tab-emojis.js',
  'simple-family.js', 'simple-family.css', 'activity-log.js', 'parenting-assistant.js', 'lullaby.js'];
const read = name => readFileSync(join(root, name), 'utf8');
afterAll(() => rmSync(root, { recursive: true, force: true }));
beforeAll(async () => {
  for (const file of files) copyFileSync(file, join(root, file));
  mkdirSync(join(root, 'assets'));
  writeFileSync(join(root, 'assets/lullaby-waves.m4a'), '');
  await prepareAndroidWeb(root);
});

test('Android bundles a local SDK and care gate before app initialization', () => {
  const html = read('index.html');
  expect(html).toMatch(/src="supabase.js"[\s\S]*src="android-account.js"[\s\S]*src="app.js/);
  expect(html).not.toMatch(/cdn.jsdelivr.net\/npm\/@supabase|ios-signin|viewport-fit=cover/);
  for (const file of ['activity-log.js', 'parenting-assistant.js', 'lullaby.js', 'assets/lullaby-waves.m4a'])
    expect(existsSync(join(root, file))).toBe(false);
  expect(read('simple-family.js')).not.toContain('자장가');
  expect(read('simple-family.js')).toContain("'growth', 'diary', 'settings'");
  expect(read('simple-family.js')).toContain("diary: '육아일기'");
  expect(read('simple-family.js')).toContain('[data-journal-memories]');
  expect(read('config.js')).not.toMatch(/name: "lullaby"|parenting-assistant/);
  for (const file of files.concat('android-account.js').filter(file => file.endsWith('.js') && existsSync(join(root,file))))
    expect(() => new vm.Script(read(file))).not.toThrow();
});

test('both choices submit once, only a scoped server confirmation permits care', async () => {
  const boxes = [{ checked: true }, { checked: false }];
  const form = { querySelectorAll: () => boxes };
  const dialog = { setAttribute() {}, showModal() { this.open = true; }, close() { this.open = false; this.onclose(); },
    remove() {}, querySelector: s => s === 'form' ? form : {}, querySelectorAll: () => [] };
  const document = { getElementById: () => ({after(){}}), createElement: () => dialog, body: {append(){}}, addEventListener(){} };
  const calls = [];
  let status = 'none';
  const state = { session:{user:{id:'u'}}, household:{id:'h'}, membershipSince:'first', supabase:{
    async rpc(name) {
      calls.push(name);
      if (name.endsWith('_request')) { status = 'pending'; throw new Error('lost response'); }
      return {data:status};
    },
  }};
  const window = { FAMILY_APP_STATE:state, addEventListener(){}, dispatchEvent(){} };
  vm.runInNewContext(read('android-account.js'), { window, document, CustomEvent, MutationObserver:class { observe(){} } });
  const gate = window.FAMILY_IOS_CARE;
  const ready = gate.ask();
  const flush = () => new Promise(resolve => setImmediate(resolve));
  await flush();
  expect(dialog.innerHTML.match(/type="checkbox"/g)).toHaveLength(2);
  form.onchange();
  expect(calls).toEqual(['family_ios_consent_status']);
  boxes[1].checked = true;
  form.onchange(); form.onchange();
  await flush();
  expect(calls.filter(name => name.endsWith('_request'))).toEqual(['family_ios_consent_request']);
  expect(gate.allowed()).toBe(false);
  dialog.close();
  expect(await ready).toBe(false);
  status = 'approved';
  expect(await gate.ask()).toBe(true);
  state.membershipSince = 'rejoined';
  expect(gate.allowed()).toBe(false);
});

test('widget volume uses only the current child’s latest unambiguous timed formula', () => {
  const source = read('care-widget.js');
  const summary = source.slice(source.indexOf('function summary('), source.indexOf('// The growth card'));
  const state = {growthEntries:[]};
  const value = () => vm.runInNewContext(summary + 'summary("a").feedingMl', {state, dateKey: () => '', growthCareType:e => e.type});
  const milk = (time, feedingMl, type='formula', babyId='a', date='2020-01-01') =>
    ({date, time, feedingMl, type, babyId, category:'수유·이유식'});
  state.growthEntries = [milk('08:00', 150), milk('09:00', 60, 'pumped'), milk('', 190, 'formula', 'a', '2020-01-02'),
    milk('10:00', 100, 'formula', 'b'), milk('10:00', 200, 'formula', 'a', '2099-01-01')];
  expect(value()).toBe(150);
  state.growthEntries.push(milk('08:00', 110));
  expect(value()).toBe(120);
  expect(source).toContain('memberSince: state.membershipSince');
  expect(source).toContain('a.memberSince === b.memberSince');
});

test('multiple memberships require a choice, including after removal or rejoining', async () => {
  const source = read('app.js');
  const buttons = [];
  const dialog = { firstChild: { append: button => buttons.push(button) }, showModal() {}, remove() {}, close() { this.onclose(); } };
  const document = {getElementById: () => null, createElement: tag => tag === 'dialog' ? dialog : {}, body:{append(){}}};
  const window = new EventTarget();
  const select = vm.runInNewContext(source.slice(source.indexOf('let androidFamily;'), source.indexOf('async function bootstrapData('))
    + 'chooseAndroidFamily', {window, document});
  const row = id => ({household_id:id, households:{id,name:id}, created_at:'2026-01-01'});
  const choice = select([row('a'),row('b')]);
  expect(buttons).toHaveLength(3);
  buttons[1].onclick();
  expect((await choice).household_id).toBe('b');
  const fresh = {...row('b'), role:'member'};
  expect(await select([fresh,row('a')])).toBe(fresh);
  buttons.length = 0;
  const rejoin = select([{...row('b'),created_at:'2026-02-02'}]);
  expect(buttons).toHaveLength(2);
  window.dispatchEvent(new Event('family:auth-user-changed'));
  expect(await rejoin).toBeNull();
});
