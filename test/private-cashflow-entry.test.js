import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { expect, test } from 'vitest';

const source = readFileSync('app.js', 'utf8');
const section = source.slice(source.indexOf('function renderAccount('), source.indexOf('\nfunction authRedirectUrl('));
const owner = readFileSync('family-admin.js', 'utf8').match(/const ADMIN_EMAIL = '([^']+)'/)[1];
function account(email, { demo = false, household = true } = {}) {
  const root = { innerHTML: '', querySelector: () => null };
  const context = {
    DEMO_MODE: demo, document: { querySelector: () => root }, membership: () => null, pendingInvite: () => '', SHARE_BUTTON_HTML: '초대 링크 공유',
    state: { supabase: {}, session: email ? { user: { email } } : null, household: household ? { name: '합성 가족', invite_code: 'SYNTHETIC' } : null },
    $: selector => selector === '#accountContent' ? root : { addEventListener() {} },
    currentNotificationRole: () => '', escapeHtml: value => value,
    resetDemoMode() {}, exitDemoMode() {}, signInWithGoogle() {}, sendMagicLink() {},
    createHousehold() {}, joinHousehold() {}, saveNotificationRole() {}, signOutCurrentUser() {},
  };
  vm.createContext(context); vm.runInContext(section, context);
  const invite = readFileSync('invite-link.js', 'utf8');
  vm.runInContext(invite.slice(invite.indexOf('  const bindAccountActions ='), invite.indexOf('  const originalAuthRedirectUrl =')), context);
  context.renderAccount();
  return root.innerHTML;
}

test('no account view links to a private dashboard', () => {
  for (const household of [true, false]) {
    for (const email of [owner, owner.toUpperCase(), 'other@example.invalid', null]) {
      expect(account(email, { household })).not.toMatch(/내 자산|script\.google\.com/);
    }
  }
  expect(account(owner, { demo: true })).not.toContain('script.google.com');
});

test('client code has no embedded dashboard destination', () => {
  expect(source + readFileSync('invite-link.js', 'utf8')).not.toMatch(/script\.google\.com\/macros|privateCashflowEntry/);
});
