import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { expect, test } from 'vitest';

const source = readFileSync('app.js', 'utf8');
function fixture() {
  const buttons = ['month', 'list'].map(layout => ({
    dataset: { calendarLayout: layout }, attrs: {},
    setAttribute(name, value) { this.attrs[name] = value; },
  }));
  let onClick;
  const cells = [];
  const nodes = {
    '#calendarViewControls': { addEventListener: (_, fn) => { onClick = fn; }, querySelectorAll: () => buttons },
    '#calendarMonthView': {}, '#calendarMonthListView': {},
    '#calendarGrid': { set innerHTML(_) { cells.length = 0; }, appendChild: node => cells.push(node) },
    '#monthLabel': {}, '#calendarMemberFilter': {}, '#calendarMonthCount': {},
    '#calendarMonthList': { querySelectorAll: () => [], replaceChildren() { this.innerHTML = ''; } },
  };
  const context = {
    Date, DEFAULT_FAMILY_MEMBERS: [], startOfMonth: date => date,
    storedActiveView: () => 'calendar', KOREAN_PUBLIC_HOLIDAYS_2026: { '2026-12-25': '성탄절' },
    KOREAN_NATIONAL_OBSERVANCES_2026: new Set(), MAX_CALENDAR_EVENT_LANES: 4,
    escapeHtml: value => value, memberStyle: () => '', formatEventRange: () => '',
    document: { createElement: () => ({ style: {}, dataset: {}, classList: { add() {} },
      addEventListener() {}, setAttribute(key, value) { this[key] = value; } }) },
    storedGrowthSummaryPeriod: () => 'day', readLocalWallpapers: () => ({}),
    $: selector => nodes[selector],
  };
  vm.createContext(context);
  vm.runInContext(source.slice(source.indexOf('function dateKey('), source.indexOf('function eventOccursOn(')), context);
  vm.runInContext(source.match(/^const state = .*;$/m)[0] + '\nthis.state = state;', context);
  context.state.viewDate = new Date(2026, 11, 1);
  vm.runInContext(source.slice(source.indexOf('function publicHolidayEvent('), source.indexOf('function renderAgenda(')), context);
  const bindingStart = source.indexOf('  $("#calendarViewControls").addEventListener("click"');
  vm.runInContext(source.slice(bindingStart, source.indexOf('\n  });', bindingStart) + 6), context);
  context.renderCalendar();
  return { context, nodes, buttons, cells, click: layout => onClick({ target: { closest: () => buttons.find(b => b.dataset.calendarLayout === layout) } }) };
}

test('calendar starts in month view with matching accessible controls', () => {
  const f = fixture();
  expect(f.context.state.calendarLayout).toBe('month');
  expect(f.nodes['#calendarMonthView'].hidden).toBe(false);
  expect(f.nodes['#calendarMonthListView'].hidden).toBe(true);
  expect(f.buttons[0].attrs['aria-pressed']).toBe('true');
  expect(f.buttons[1].attrs['aria-pressed']).toBe('false');
});

test('calendar keeps list/month switching available after the new default', () => {
  const f = fixture();
  expect(f.cells.filter(cell => cell.dataset.date)).toHaveLength(42);
  expect(f.nodes['#calendarMonthList'].innerHTML).toBe('');
  f.click('list');
  expect(f.cells).toHaveLength(0);
  expect(f.nodes['#calendarMonthList'].innerHTML).toContain('이 달에 표시할 일정이 없어요');
  expect(f.context.state.calendarLayout).toBe('list');
  expect(f.nodes['#calendarMonthView'].hidden).toBe(true);
  expect(f.nodes['#calendarMonthListView'].hidden).toBe(false);
  f.click('month');
  expect(f.nodes['#calendarMonthList'].innerHTML).toBe('');
  expect(f.context.state.calendarLayout).toBe('month');
  expect(f.nodes['#calendarMonthView'].hidden).toBe(false);
  expect(f.buttons[0].attrs['aria-pressed']).toBe('true');
});

test('month counts include overlapping and hidden family events across weeks and distinguish holidays', () => {
  const { context, cells } = fixture();
  context.state.events = [
    { date: '2026-11-01', endDate: '2027-01-31', title: 'Long event', member: 'A' },
    ...Array.from({ length: 4 }, (_, i) => ({ date: '2026-12-25', title: String(i), member: 'A' })),
    { date: '2026-12-25', title: 'Other member', member: 'B' },
  ];
  context.state.calendarMember = 'A';
  context.renderCalendar();
  const day = key => cells.find(cell => cell.dataset.date === key)['aria-label'];
  expect(day('2026-11-29')).toContain('일정 1개');
  expect(day('2026-12-25')).toContain('성탄절, 일정 5개');
  expect(day('2027-01-09')).toContain('일정 1개');
  expect(cells.filter(cell => cell.className === 'calendar-overflow-badge').map(cell => cell.textContent)).toEqual(['+2']);
});
