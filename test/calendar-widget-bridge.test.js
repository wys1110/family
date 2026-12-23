import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { expect, test, vi } from 'vitest';

const source = readFileSync(new URL('../calendar-widget.js', import.meta.url), 'utf8');
const flush = () => new Promise(resolve => setImmediate(resolve));
const load = (platform = 'ios') => {
  const events = new Map();
  const calls = [];
  const state = { authReady: false, supabase: {}, authTransitionPending: false,
    session: { user: { id: 'test-user' } }, household: { id: 'test-family' },
    events: [{ title: '가상 일정', date: '2026-12-24', endDate: '2026-12-25', time: '10:00', note: 'private' }] };
  const render = vi.fn();
  const plugin = { publishCalendar: async ({ snapshot }) => calls.push(JSON.parse(snapshot)), clearCalendar: async () => calls.push('clear') };
  const app = { addListener: (name, fn) => events.set(name, fn), getLaunchUrl: async () => ({}) };
  const window = { FAMILY_APP_STATE: state, Capacitor: { getPlatform: () => platform, Plugins: { CareWidget: plugin, App: app } },
    addEventListener: (name, fn) => events.set(name, fn) };
  class TestDate extends Date {
    constructor(...args) { if (args.length) super(...args); else super(2026, 11, 24, 9); }
  }
  vm.runInNewContext(source, { window, Date: TestDate, queueMicrotask, render,
    dateKey: date => [date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'), String(date.getDate()).padStart(2, '0')].join('-'),
    eventOccursOn: (event, key) => event.date <= key && key <= (event.endDate || event.date) });
  return { window, state, events, calls, render,
    ready: (loaded = true, calendarLoaded = true) => events.get('familycontextchange')({ detail: { loaded, calendarLoaded } }) };
};

test('publishes a capped, credential-free agenda only after a successful signed-in load', async () => {
  const f = load();
  f.events.get('family:core-ready')();
  f.ready(true, false);
  await flush();
  expect(f.calls.every(call => call === 'clear')).toBe(true);
  f.ready();
  await flush();
  const days = f.calls.at(-1);
  expect(days).toHaveLength(7);
  expect(days[0]).toEqual({ key: '2026-12-24', count: 1, items: [{ title: '가상 일정', time: '10:00' }] });
  expect(days[1].count).toBe(1);
  expect(days[2].count).toBe(0);
  expect(JSON.stringify(days)).not.toMatch(/private|test-user|test-family/);
  f.window.FAMILY_CALENDAR_WIDGET.refresh();
  await flush();
  expect(f.calls.filter(Array.isArray)).toHaveLength(1);
});

test('clears after account change and blocks saves while the identity is moving', async () => {
  const f = load();
  f.ready();
  await flush();
  f.window.FAMILY_CALENDAR_WIDGET.refresh();
  f.state.authTransitionPending = true;
  f.events.get('family:auth-user-changed')();
  await flush();
  expect(f.calls.filter(Array.isArray)).toHaveLength(1);
  expect(f.calls.at(-1)).toBe('clear');
});

test('a calendar widget tap opens today after startup, without opening an untrusted URL', async () => {
  const f = load();
  const tap = f.events.get('appUrlOpen');
  tap({ url: 'com.wys1110.family://calendar-widget/today?extra=1' });
  expect(f.render).not.toHaveBeenCalled();
  tap({ url: 'com.wys1110.family://calendar-widget/today' });
  expect(f.render).not.toHaveBeenCalled();
  f.ready();
  await flush();
  expect(f.state.activeView).toBe('calendar');
  expect(f.state.selectedDate).toBe('2026-12-24');
  expect(f.render).toHaveBeenCalledTimes(1);
});

test('does not register a calendar widget on Android or web', () => {
  for (const platform of ['android', 'web']) {
    expect(load(platform).window.FAMILY_CALENDAR_WIDGET).toBeUndefined();
  }
});
