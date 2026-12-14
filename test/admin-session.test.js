import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { expect, test, vi } from 'vitest';

const source = readFileSync('family-admin.js', 'utf8');
const settle = () => new Promise(resolve => setImmediate(resolve));

function boot(rpc, user = null) {
  const events = new EventTarget();
  const nodes = new Map();
  const query = key => {
    if (!nodes.has(key)) nodes.set(key, {
      dataset: {}, style: {}, classList: {toggle() {}}, setAttribute() {}, querySelector: query,
      querySelectorAll: () => [], appendChild() {}, addEventListener() {},
    });
    return nodes.get(key);
  };
  const document = {
    head: query('head'), createElement: tag => query(tag), getElementById: () => null,
    querySelector: key => key === '[data-family-admin-module]' ? null : query(key),
    querySelectorAll: () => [],
  };
  const session = id => id && ({ user: { id } });
  const state = {authReady: true, session:session(user), supabase:{ rpc: name => rpc(state.session.user.id, name) }};
  const window = Object.assign(events, {FAMILY_AUTH_API: {withRecovery: fn => fn()}});
  const scope = {document, window, state, ACTIVE_VIEW_KEY:'view', switchView() {}, localStorage:{setItem() {}},
    MutationObserver:class {observe(){}}, setTimeout};
  vm.runInNewContext(source, scope);
  return {
    tab:query('[data-view="admin"]'), view:query('div'), query,
    change(id) { state.session = session(id); events.dispatchEvent(new Event('family:auth-user-changed')); },
    reload() { events.dispatchEvent(new Event('familycontextchange')); },
    open() { scope.switchView('admin'); },
  };
}

test('a platform admin signing in after launch gets the tab and loses it on account change', async () => {
  const rpc = vi.fn(async (id, name) => ({data: name === 'is_platform_admin' ? id === 'admin' : {stats:{users:7}}}));
  const app = boot(rpc);
  await settle();
  expect(app.tab.hidden).toBe(true);
  app.change('admin');
  await settle();
  expect(app.tab.hidden).toBe(false);
  app.open();
  await settle();
  expect(app.view.hidden).toBe(false);
  expect(app.query('[data-stat="users"]').textContent).toBe('7');
  app.change('other');
  expect(app.tab.hidden).toBe(true);
  expect(app.view.hidden).toBe(true);
  expect(app.query('[data-stat="users"]').textContent).toBe('0');
  await settle();
  expect(app.tab.hidden).toBe(true);
  app.change('admin');
  await settle();
  expect(app.tab.hidden).toBe(false);
  app.change(null);
  expect(app.tab.hidden).toBe(true);
});

test('late approval from a previous account cannot grant access', async () => {
  let done;
  const app = boot(id => id === 'a' ? new Promise(resolve => {done = resolve;}) : {data:false}, 'a');
  await settle();
  app.change('b');
  await settle();
  done({data:true});
  await settle();
  expect(app.tab.hidden).toBe(true);
  app.open();
  expect(app.view.hidden).toBe(true);
});

test('authorization errors hide the tab and family refresh retries without restarting', async () => {
  const app = boot(vi.fn().mockResolvedValueOnce({error:{code:'42883'}}).mockResolvedValue({data:true}), 'admin');
  await settle();
  expect(app.tab.hidden).toBe(true);
  app.reload();
  await settle();
  expect(app.tab.hidden).toBe(false);
});
