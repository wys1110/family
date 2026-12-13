import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { expect, test, vi } from 'vitest';

const source = readFileSync('invite-link.js', 'utf8');

function client(server = { joined: 'stamp' }, role = 'member') {
  const handlers = {}, nodes = new Map();
  const root = {
    set innerHTML(html) { this.html = html; nodes.clear(); },
    querySelector(selector) {
      if (!this.html.includes('id="' + selector.slice(1) + '"')) return null;
      if (!nodes.has(selector)) nodes.set(selector, {
        hidden: selector === '#leaveFamilyConfirm', focus() {},
        addEventListener(event, fn) { this[event] = () => fn({ currentTarget: this }); },
      });
      return nodes.get(selector);
    },
  };
  const rpc = vi.fn(async () => {
    if (server.offline) throw Error('offline');
    server.joined = null;
    if (server.lost) throw Error('reply lost');
    return { data: true };
  });
  const supabase = { rpc, from: () => ({
    select() { return this; }, eq(key, value) { this[key] = value; return this; },
    limit() {
      if (server.offline) throw Error('offline');
      return { data: this.created_at === server.joined ? [{ household_id: 'home' }] : [] };
    },
  }) };
  const state = { session: { user: { id: 'actor' } }, supabase, household: { id: 'home', name: '합성 가족' },
    householdRole: role, membershipSince: server.joined, authGeneration: 1, onboardingPrompted: true };
  const bootstrapData = vi.fn(() => {
    state.household = server.joined ? { id: 'home', name: '합성 가족' } : null;
    state.membershipSince = server.joined;
  });
  const listen = (name, fn) => { handlers[name] = fn; };
  const ctx = {
    state, bootstrapData, URL, location: { href: 'https://example.invalid/' }, localStorage: new Map(),
    window: { addEventListener: listen, FAMILY_AUTH_API: { withRecovery: op => op() } },
    document: { querySelector: id => id === '#accountContent' ? root : null, querySelectorAll: () => [], addEventListener: listen },
    renderAccount() {}, authRedirectUrl() {}, switchView: vi.fn(), escapeHtml: v => v, toast: vi.fn(),
    signOutCurrentUser() {}, createHousehold() {},
  };
  vm.runInNewContext(source, ctx);
  ctx.renderAccount();
  return { ...ctx, rpc, root, handlers, node: id => root.querySelector('#' + id) };
}

test('cancel, confirm only once, and clear a second client on return', async () => {
  const server = { joined: 'stamp' };
  const a = client(server), b = client(server);
  expect(a.root.html).toContain('‘합성 가족’에서 나갈까요?');
  a.node('leaveFamily').click();
  expect(a.node('leaveFamilyConfirm').hidden).toBe(false);
  a.node('cancelLeaveFamily').click();
  expect(a.node('leaveFamilyConfirm').hidden).toBe(true);
  expect(a.rpc).not.toHaveBeenCalled();
  a.node('leaveFamily').click();
  const button = a.node('confirmLeaveFamily');
  const first = button.click();
  expect(button.disabled).toBe(true);
  await Promise.all([first, button.click()]);
  expect(a.rpc).toHaveBeenCalledTimes(1);
  expect(a.rpc).toHaveBeenCalledWith('leave_household', { expected_household: 'home', expected_user: 'actor', expected_joined_at: 'stamp' });
  expect(a.state.household).toBeNull();
  expect(a.node('createHouseholdForm')).toBeTruthy();
  expect(a.switchView).toHaveBeenCalledWith('calendar');
  expect(b.state.household).toBeTruthy();
  await b.handlers.focus();
  expect(b.state.household).toBeNull();
  expect(b.bootstrapData).toHaveBeenCalledTimes(1);
  expect(b.state.session.user.id).toBe('actor');
});

test('no owner exit or stale confirmation after a membership or session change', async () => {
  expect(client(undefined, 'owner').node('leaveFamily')).toBeNull();
  for (const change of [{ membershipSince: 'new' }, { authGeneration: 2 }, { authTransitionPending: true },
    { household: { id: 'elsewhere' } }, { session: { user: { id: 'other' } } }]) {
    const c = client();
    c.node('leaveFamily').click();
    Object.assign(c.state, change);
    await c.node('confirmLeaveFamily').click();
    expect(c.rpc).not.toHaveBeenCalled();
  }
});

test('distinguish a lost success response from offline and never remove a later membership', async () => {
  const server = { joined: 'stamp', offline: true, lost: true };
  const c = client(server);
  c.node('leaveFamily').click();
  await c.node('confirmLeaveFamily').click();
  expect(c.bootstrapData).not.toHaveBeenCalled();
  expect(c.node('confirmLeaveFamily').disabled).toBe(false);
  server.offline = false;
  await c.node('confirmLeaveFamily').click();
  expect(c.state.household).toBeNull();
  const other = { joined: 'old' };
  const d = client(other);
  other.joined = 'new';
  await d.handlers.storage({ key: 'family-membership-changed' });
  expect(d.state.membershipSince).toBe('new');
  expect(d.rpc).not.toHaveBeenCalled();
});
