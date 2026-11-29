import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { afterEach, expect, test, vi } from 'vitest';

afterEach(() => vi.useRealTimers());

test('the open catalog follows each destination midnight and catches up after suspension', () => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2027-03-11T14:59:59.990Z'));

  const windowEvents = new Map(), documentEvents = new Map();
  const view = {
    dataset:{}, addEventListener() {}, setAttribute() {},
    querySelector:() => null, querySelectorAll:() => [],
  };
  const document = {
    visibilityState:'visible', querySelector:s => s === '#travelView' ? view : null,
    addEventListener:(name,handler) => documentEvents.set(name,handler),
  };
  const window = {
    FAMILY_APP_STATE:{activeView:'travel'}, setTimeout, clearTimeout,
    addEventListener:(name,handler) => windowEvents.set(name,handler),
  };
  const context = vm.createContext({window,document,Date});
  const loadScript = path => vm.runInContext(readFileSync(path,'utf8'),context);
  loadScript('travel-data.js');
  const trips = ['Asia/Seoul','Pacific/Honolulu'].map(timezone => ({
    id:timezone, title:timezone, timezone, startDate:'2027-03-11', endDate:'2027-03-11', items:[],
  }));
  window.FAMILY_TRAVEL_DATA = {...window.FAMILY_TRAVEL_DATA, getTrips:() => trips};
  loadScript('travel-management.js');
  loadScript('travel.js');

  expect(view.innerHTML).toContain('2개 여행');
  vi.advanceTimersByTime(10);
  expect(view.innerHTML).toContain('1개 여행');
  expect(view.innerHTML).toContain('Pacific/Honolulu');
  expect(view.innerHTML).not.toContain('Asia/Seoul');

  document.visibilityState = 'hidden';
  documentEvents.get('visibilitychange')();
  expect(vi.getTimerCount()).toBe(0);
  vi.setSystemTime(new Date('2027-03-12T10:00:00Z'));
  document.visibilityState = 'visible';
  windowEvents.get('pageshow')();
  expect(view.innerHTML).toContain('0개 여행');
  expect(view.innerHTML).not.toContain('Pacific/Honolulu');
  expect(vi.getTimerCount()).toBe(0);
});
