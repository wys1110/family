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
    storedActiveView: () => 'calendar', MAX_CALENDAR_EVENT_LANES: 4,
    escapeHtml: value => value, memberStyle: () => '', formatEventRange: () => '',
    document: { createElement: () => ({ style: {}, dataset: {}, classList: { add() {} },
      addEventListener() {}, setAttribute(key, value) { this[key] = value; } }) },
    storedGrowthSummaryPeriod: () => 'day', readLocalWallpapers: () => ({}),
    $: selector => nodes[selector],
  };
  vm.createContext(context);
  vm.runInContext(source.slice(source.indexOf('const PUBLIC_HOLIDAY_STYLE'), source.indexOf('const DEMO_MODE')), context);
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
  expect(f.nodes['#calendarMonthList'].innerHTML).toContain('성탄절');
  expect(f.nodes['#calendarMonthCount'].textContent).toBe('일정 0개 · 공휴일 1일');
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

test('Seollal and Chuseok appear under member filters without changing family records', () => {
  const { context, cells, nodes, click } = fixture();
  const { state } = context;
  state.viewDate = new Date(2027, 1, 1);
  state.events = [{ id: 'one', date: '2027-02-07', title: '가족 모임', member: 'A', time: '12:00' },
    { id: 'two', date: '2027-02-07', title: '다른 일정', member: 'B' }];
  state.calendarMember = 'A';
  context.renderCalendar();
  expect(cells.find(c => c.dataset.date === '2027-02-07')['aria-label']).toContain('설날, 일정 1개');
  expect(cells.find(c => c.dataset.date === '2027-02-09')['aria-label']).toContain('설날 대체공휴일');
  click('list');
  const html = nodes['#calendarMonthList'].innerHTML;
  expect(html.match(/<article /g)).toHaveLength(4);
  expect(html.match(/data-id=/g)).toHaveLength(1);
  expect(html).toContain('설날 대체공휴일');
  expect(html).not.toContain('다른 일정');
  expect(nodes['#calendarMonthCount'].textContent).toBe('일정 1개 · 공휴일 4일');
  state.viewDate = new Date(2027, 8, 1);
  expect(context.calendarMonthEvents().map(event => [event.date, event.title])).toEqual([
    ['2027-09-14', '추석 연휴'], ['2027-09-15', '추석'], ['2027-09-16', '추석 연휴'],
  ]);
  expect(state.events.map(event => event.id)).toEqual(['one', 'two']);
});

test('Korean holidays handle the year boundary, substitutes and overlapping holidays', () => {
  const { context, cells } = fixture();
  expect(cells.find(c => c.dataset.date === '2027-01-01')['aria-label']).toContain('신정');
  expect(context.calendarEventsInRange('2027-01-01', '2027-12-31')).toHaveLength(24);
  expect(context.publicHolidayEvent('2026-07-17').member).toBe('공휴일');
  expect(context.publicHolidayEvent('2027-07-19').title).toBe('제헌절 대체공휴일');
  expect(context.publicHolidayEvent('2027-06-07')).toBeNull();
  expect(context.publicHolidayEvent('2028-10-03').title).toBe('추석 · 개천절');
  expect(context.publicHolidayEvent('2028-10-05').member).toBe('공휴일(예정)');
});

test('month grid keeps every in-month week and expands only the busy week', () => {
  const { context, cells } = fixture();
  const days = () => cells.filter(cell => cell.dataset.date && cell.dataset.unusedWeek === undefined);
  expect(days()).toHaveLength(35);
  context.state.viewDate = new Date(2026, 7, 1);
  context.state.events = Array.from({length: 6}, (_, i) => ({date: '2026-08-31', title: String(i), member: 'A'}));
  context.renderCalendar();
  expect(days()).toHaveLength(42);
  expect(days().find(cell => cell.dataset.date === '2026-08-31').style.height).toBe('122px');
  expect(days().find(cell => cell.dataset.date === '2026-08-03').style.height).toBe('50px');
  context.state.viewDate = new Date(2026, 1, 1);
  context.renderCalendar();
  expect(days()).toHaveLength(28);
});
