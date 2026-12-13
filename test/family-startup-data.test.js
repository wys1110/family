import { afterEach, expect, test, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const app = readFileSync('app.js', 'utf8');
const section = (start, end) => app.slice(app.indexOf(start), app.indexOf(end, app.indexOf(start)));
const data = readFileSync('family-data.js', 'utf8');
const records = Array.from({ length: 2500 }, (_, id) => ({ id, baby_id: 'baby' }));

// Each server response takes 100 ms, independent of the number of rows.
function start({ limit = 1000, failPage, authFailure = false } = {}) {
  vi.useFakeTimers();
  const requests = [];
  const delay = value => new Promise(resolve => setTimeout(() => resolve(value), 100));
  const photo = 'home/wallpapers/calendar/a.jpg';
  const sign = vi.fn(() => delay({ data: [{ path: photo, signedUrl: 'signed' }] }));
  const supabase = {
    storage: { from: () => ({ createSignedUrls: sign }) },
    from(table) {
      return {
        select() { return this; },
        eq(key, id) {
          expect([key, id]).toEqual(['household_id', 'home']);
          if (table === 'household_wallpapers')
            return delay({ data: [{ household_id: id, surface: 'calendar', photo_path: photo }] });
          return this;
        },
        order() { return this; },
        range(from, to) {
          if (table !== 'growth_entries') return delay({ data: [] });
          requests.push(from);
          if (requests.length === failPage) return delay({ error: authFailure ? 'auth' : 'offline' });
          return delay({ data: records.slice(from, Math.min(to + 1, from + limit)) });
        },
      };
    },
  };
  const state = { supabase, household: { id: 'home' }, session: { user: { id: 'user' } }, wallpapers: {}, growthEntries: [] };
  const context = {
    state, window: { FAMILY_AUTH_API: { isAuthError: error => error === 'auth' } },
    isCurrentBootstrap: (request, user) => request === 1 && user === state.session.user.id,
    withAuthRecovery: async operation => operation(), DEFAULT_FAMILY_MEMBERS: [],
    WALLPAPER_SURFACES: new Set(['calendar','growth']), GROWTH_PHOTO_BUCKET: 'photos',
    fromBabyRemote: x => x, fromRemote: x => x, fromGrowthRemote: x => x,
    renderGrowth() {}, hydrateGrowthPhotoUrls: async () => {}, renderWallpapers: vi.fn(), toast: vi.fn(),
  };
  vm.createContext(context);
  vm.runInContext([
    data, section('async function loadRemoteData(', 'function canRefreshCalendarEvents('),
    section('function wallpaperPathIsOwned(', 'function applyWallpaperCrop('),
    section('async function hydrateWallpaperUrls(', 'async function photoDataUrl('),
  ].join('\n'), context);
  const started = Date.now();
  const done = context.loadRemoteData(1, 'user', 'home').then(ok => ({ ok, ms: Date.now() - started }));
  return { ...context, requests, sign, done };
}

afterEach(() => vi.useRealTimers());

test.each([[1000, 4], [120, 22]])('loads all 2500 rows with server cap %i while signing photos', async (limit, calls) => {
  const h = start({ limit });
  await vi.advanceTimersByTimeAsync(105);
  expect(h.sign).toHaveBeenCalledOnce();
  await vi.advanceTimersByTimeAsync(100);
  expect(h.renderWallpapers).not.toHaveBeenCalled();
  await vi.runAllTimersAsync();
  expect(await h.done).toEqual({ ok: true, ms: calls * 100 });
  expect(h.requests).toHaveLength(calls);
  expect(h.state.growthEntries).toEqual(records);
  expect(h.state.wallpapers.calendar.url).toBe('signed');
});

test.each([false, true])('discards partial growth data on a page error, auth=%s', async authFailure => {
  const h = start({ failPage: 3, authFailure });
  await vi.runAllTimersAsync();
  expect((await h.done).ok).toBe(false);
  expect(h.state.growthEntries).toEqual([]);
  expect(h.requests).toHaveLength(3);
  if (authFailure) expect(h.renderWallpapers).not.toHaveBeenCalled();
  else expect(h.toast).toHaveBeenCalledWith('성장일기를 불러오지 못했어요');
});

test('a family switch stops paging and discards both pending responses', async () => {
  const h = start();
  await vi.advanceTimersByTimeAsync(150);
  h.state.household = { id: 'other' };
  const other = h.state.wallpapers = { calendar: { url: 'other' } };
  await vi.runAllTimersAsync();
  expect((await h.done).ok).toBe(false);
  expect(h.requests).toEqual([0, 1000]);
  expect(h.state.growthEntries).toEqual([]);
  expect(h.state.wallpapers).toBe(other);
  expect(h.renderWallpapers).not.toHaveBeenCalled();
});

test('a failed photo signing request does not discard family records', async () => {
  const h = start();
  h.sign.mockRejectedValueOnce(new Error('offline'));
  await vi.runAllTimersAsync();
  expect((await h.done).ok).toBe(false);
  expect(h.state.growthEntries).toEqual(records);
  expect(h.toast).toHaveBeenCalledWith('월페이퍼를 불러오지 못했어요');
});

test('a newer wallpaper wins even after the old signature is ready', async () => {
  const h = start();
  await vi.advanceTimersByTimeAsync(250);
  const newer = h.state.wallpapers = { calendar: { url: 'newer' } };
  await vi.runAllTimersAsync();
  expect((await h.done).ok).toBe(true);
  expect(h.state.wallpapers).toBe(newer);
  expect(h.renderWallpapers).not.toHaveBeenCalled();
});
