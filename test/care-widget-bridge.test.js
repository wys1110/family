import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { expect, test, vi } from 'vitest';

const source = readFileSync(new URL('../care-widget.js', import.meta.url), 'utf8');
const scopeA = '11111111-1111-4111-8111-111111111111';
const scopeB = '22222222-2222-4222-8222-222222222222';
const link = scope => 'com.wys1110.family://care-widget/feed?scope=' + scope;
const frame = () => new Promise(resolve => setImmediate(resolve));
function boot({ records = [], launch, demo = false, cold = false, platform = 'ios' } = {}) {
  const events = new Map(), controls = new Map();
  const control = id => {
    if (!controls.has(id)) {
      const node = Object.assign(new EventTarget(), { open: false, value: '', options: [{ value: '분유' }], click: vi.fn(), focus: vi.fn(), select: vi.fn(),
        close() { this.open = false; this.dispatchEvent(new Event('close')); } });
      controls.set(id, node);
    }
    return controls.get(id);
  };
  const app = { addListener: (n, fn) => events.set(n, fn), getLaunchUrl: vi.fn(async () => launch ? { url: launch } : {}) };
  let profile = { userId: 'u', householdId: 'h', babyId: 'b', scope: scopeA };
  const plugin = { publish: vi.fn(async ({userId, householdId, babyId}) => {
    if (profile?.userId !== userId || profile?.householdId !== householdId || profile?.babyId !== babyId) {
      profile = { userId, householdId, babyId, scope: scopeB };
    }
    return { scope: profile.scope };
  }), restrictUser: vi.fn(async ({userId}) => { if (userId !== profile?.userId) profile = null; }),
    clear: vi.fn(async () => { profile = null; }), sync: vi.fn(async () => ({ changed: false })) };
  const session = { user: { id: 'u' }, access_token: 'sample-access', refresh_token: 'never-bridge' };
  const state = { authReady: !cold, session: cold ? null : session,
    supabase: {}, household: { id: 'h' }, activeBabyId: 'b', babies: [{ id: 'b', name: '한별' }, { id: 'b2', name: '하늘' }], growthEntries: records };
  const window = { FAMILY_APP_STATE: state, FAMILY_DEMO_MODE: demo, FAMILY_CONFIG: { supabaseUrl: 'https://example.test', supabaseAnonKey: 'anon' },
    Capacitor: { getPlatform: () => platform, registerPlugin: () => plugin, Plugins: { App: app } }, addEventListener: (n, f) => events.set(n, f),
    FAMILY_DATA: { readAll: vi.fn(async () => ({ data: [] })) } };
  const document = { querySelector: id => id === 'dialog[open]' ? (control('#growthDialog').open ? control('#growthDialog') : null) : control(id) };
  const js = { window, document, URL, Date, withAuthRecovery: op => op(), fromGrowthRemote: row => ({ ...row, photoPaths: [] }),
    dateKey: d => [d.getFullYear(), String(d.getMonth()+1).padStart(2,'0'), String(d.getDate()).padStart(2,'0')].join('-'),
    growthCareType: entry => entry.feedingType || 'formula', switchView: vi.fn(),
    openGrowthDialog: vi.fn(() => { control('#growthDialog').open = true; }), renderGrowth: vi.fn(), hydrateGrowthPhotoUrls: vi.fn(), toast: vi.fn() };
  vm.runInNewContext(source, js);
  return { state, window, plugin, events, js, control, session,
    loaded: () => events.get('familycontextchange')({ detail: { loaded: true } }), tap: url => events.get('appUrlOpen')({ url }) };
}
const feed = (day, time, ml, extra) => ({ babyId: 'b', category: '수유·이유식', date: '2026-01-' + day, time, feedingMl: ml, ...extra });

test('latest feeding, stool and bottle volume are scoped to the selected baby, including mixed diapers', async () => {
  const r = boot({ records: [feed('01','09:00',140), feed('02','11:00',null,{ feedingType:'breast' }),
    feed('03','11:00',180,{ feedingType:'solid' }), feed('04','11:00',200,{ babyId:'b2' }),
    { babyId:'b', category:'기저귀', diaperKind:'소변·대변', date:'2026-01-01', time:'12:00' },
    { babyId:'b', category:'기저귀', diaperKind:'소변', date:'2026-01-02', time:'12:00' }] });
  await frame();
  expect(r.plugin.publish).not.toHaveBeenCalled();
  r.loaded(); await frame();
  const payload = r.plugin.publish.mock.calls[0][0];
  expect(payload).toMatchObject({ userId:'u', householdId:'h', babyId:'b', feedingMl:140, lastFeedAt:Date.parse('2026-01-02T11:00'), lastStoolAt:Date.parse('2026-01-01T12:00') });
  expect(JSON.stringify(payload)).not.toContain('never-bridge');
  r.state.session.access_token = 'rotation';
  await r.window.FAMILY_CARE_WIDGET.sessionRefreshed();
  expect(r.plugin.publish.mock.lastCall[0].accessToken).toBe('rotation');
});

test('a matching cold and warm widget link opens the existing editable bottle form only once and never saves automatically', async () => {
  const r = boot({ cold:true, launch: link(scopeA), records:[feed('01','12:30',175)] });
  await frame(); r.tap(link(scopeA)); await frame();
  expect(r.js.openGrowthDialog).not.toHaveBeenCalled();
  expect(r.plugin.restrictUser).not.toHaveBeenCalled();
  r.state.session = r.session;
  r.state.authReady = true;
  r.events.get('family:core-ready')();
  r.loaded(); await frame();
  expect(r.plugin.restrictUser).toHaveBeenCalledExactlyOnceWith({userId:'u'});
  expect(r.js.openGrowthDialog).toHaveBeenCalledTimes(1);
  expect(r.js.openGrowthDialog).toHaveBeenCalledWith(null, '수유·이유식');
  expect(r.control('#growthFeedingMl').value).toBe(175);
  expect(r.control('#growthFeedingType').value).toBe('분유');
  expect(r.control('#growthFeedingMl').focus).toHaveBeenCalledOnce();
  expect(r.control('#growthFeedingMinutes').value).toBe('');
  r.tap(link(scopeA));
  expect(r.js.openGrowthDialog).toHaveBeenCalledTimes(1);
  r.state.activeBabyId = 'b2'; r.events.get('familybabychange')(); await frame();
  expect(r.control('#growthDialog').open).toBe(false);
  r.tap(link(scopeA));
  expect(r.js.openGrowthDialog).toHaveBeenCalledTimes(1);
  expect(r.js.toast).toHaveBeenCalled();
});

test('a cold URL for the last user cannot open after a different or signed-out session is restored', async () => {
  for (const session of [null, {user:{id:'different'},access_token:'test'}]) {
    const r = boot({ cold:true, launch:link(scopeA) }); await frame();
    r.state.session = session;
    r.state.authReady = true;
    r.events.get('family:core-ready')();
    r.loaded(); await frame();
    expect(r.plugin.restrictUser).toHaveBeenCalledExactlyOnceWith({userId:session?.user.id || null});
    expect(r.js.openGrowthDialog).not.toHaveBeenCalled();
  }
});

test('other route shapes, cross-scope links and demo sessions cannot open the widget form', async () => {
  const r = boot(); r.loaded(); await frame();
  for (const bad of [link(scopeA) + '&scope=' + scopeA, link(scopeA) + '#extra', link(scopeA).replace('//care-widget','//user@care-widget'),
    link(scopeA).replace('/feed?', '/feed/other?'), link(scopeA).replace('com.wys1110.family:', 'https:'), link(scopeB)]) r.tap(bad);
  expect(r.js.openGrowthDialog).not.toHaveBeenCalled();
  const demo = boot({ demo:true, launch:link(scopeA) }); demo.loaded(); await frame();
  expect(demo.plugin.publish).not.toHaveBeenCalled();
  expect(demo.plugin.clear).toHaveBeenCalledOnce();
  expect(demo.js.openGrowthDialog).not.toHaveBeenCalled();
});

test('a session change during publication invalidates the old form and native credential', async () => {
  let finish;
  const r = boot();
  r.plugin.publish.mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
  r.loaded(); await frame(); r.tap(link(scopeA));
  r.state.session = null;
  r.events.get('family:auth-user-changed')();
  finish({scope:scopeA}); await frame();
  expect(r.plugin.restrictUser).toHaveBeenLastCalledWith({ userId:null });
  expect(r.js.openGrowthDialog).not.toHaveBeenCalled();
  expect(r.plugin.sync).not.toHaveBeenCalled();
});

test('a widget mutation refreshes growth without resurrecting a concurrently deleted entry or replacing a local edit', async () => {
  const base = (id, ml) => feed('01','09:00',ml,{id,photoPaths:[]});
  const r = boot({ records:[base('edit',100),base('delete',80),base('remoteUndo',90)] });
  r.plugin.sync.mockResolvedValueOnce({ changed:true });
  let resolveRead;
  r.window.FAMILY_DATA.readAll.mockImplementationOnce(() => new Promise(resolve => { resolveRead = resolve; }));
  r.loaded(); await frame();
  r.state.growthEntries = [base('edit',150), r.state.growthEntries[2]];
  resolveRead({data:[base('edit',100),base('delete',80),base('widget',180)]}); await frame();
  expect(r.state.growthEntries.map(e=>[e.id,e.feedingMl])).toEqual([['edit',150],['widget',180]]);
  expect(r.js.renderGrowth).toHaveBeenCalled();
});

test('foreground reads co-parent records for this household and baby even without a local widget action', async () => {
  const r = boot();
  const query = {};
  for (const method of ['select','eq','in','order','setHeader']) query[method] = vi.fn(() => query);
  r.state.supabase.from = vi.fn(() => query);
  r.window.FAMILY_DATA.readAll.mockImplementation(async build => {
    build();
    return { data:[feed('02','12:30',190,{id:'family-1'})] };
  });
  r.loaded(); await frame();
  expect(r.state.supabase.from).not.toHaveBeenCalled();
  r.events.get('appStateChange')({isActive:true}); await frame();
  expect(r.state.supabase.from).toHaveBeenCalledWith('growth_entries');
  expect(query.eq.mock.calls).toEqual([['household_id','h'],['baby_id','b']]);
  expect(query.in).toHaveBeenCalledWith('category',['수유·이유식','기저귀','수면','건강·병원']);
  expect(query.setHeader).toHaveBeenCalledWith('Authorization','Bearer sample-access');
  expect(r.plugin.publish.mock.lastCall[0].feedingMl).toBe(190);
});

for (const platform of ['android', 'ios']) {
  test(platform + ' opens matching shortcuts without auto-saving and rejects stale family shortcuts', async () => {
    const r = boot({ platform });
    r.loaded(); await frame();
    for (const kind of ['quick-feed','diaper','lullaby']) {
      const control = r.control('.simple-quick [data-quick="' + kind.replace('quick-', '') + '"]');
      const url = link(scopeA).replace('/feed?', '/' + kind + '?');
      r.tap(url.replace(scopeA,scopeB));
      expect(control.click).not.toHaveBeenCalled();
      r.tap(url);
      expect(control.click).toHaveBeenCalledOnce();
    }
    expect(r.js.openGrowthDialog).not.toHaveBeenCalled();
    if (platform === 'android') {
      const payload = r.plugin.publish.mock.calls[0][0];
      expect(payload).toMatchObject({ accessToken:'sample-access', apiKey:'anon', feedingMl:120, sleepSessionId:'', sleepStartedAt:0 });
      for (const field of ['refreshToken','refresh_token','clock','lastStoolAt','lastFeedAt']) expect(payload).not.toHaveProperty(field);
      expect(JSON.stringify(payload)).not.toContain('never-bridge');
    }
  });

  test(platform + ' sleep starts and stops once, rejecting replay and co-parent changes', async () => {
    const r = boot({ platform });
    let i = 0;
    const storage = new Map();
    r.js.localStorage = { getItem: k => storage.get(k), setItem: (k,v) => storage.set(k,v), removeItem: k => storage.delete(k) };
    r.js.crypto = { randomUUID: () => '00000000-1111-4111-8111-' + String(++i).padStart(12,'0') };
    const sleep = r.window.FAMILY_SLEEP = {
      isReady: () => true, hasPending: () => false, enabled: () => true,
      refresh: vi.fn(async () => true),
      start: vi.fn(async () => { r.js.careTimer = {sharedId:'session'}; }),
      stop: vi.fn(async () => { r.js.careTimer = null; }),
    };
    r.loaded(); await frame();
    const url = () => link(scopeA).replace('/feed?', '/sleep?') + '&ticket=' + r.plugin.publish.mock.lastCall[0].sleepTicket;
    const initial = url();
    r.tap(initial); r.tap(initial); await frame();
    expect(sleep.start).toHaveBeenCalledOnce();
    r.tap(initial); await frame();
    expect(sleep.stop).not.toHaveBeenCalled();
    const stop = url();
    r.tap(stop); await frame();
    expect(sleep.stop).toHaveBeenCalledOnce();
    r.tap(stop); await frame();
    expect(sleep.start).toHaveBeenCalledOnce();
    sleep.refresh.mockImplementation(async () => { r.js.careTimer = {sharedId:'another'}; return true; });
    r.tap(url()); await frame();
    expect(sleep.start).toHaveBeenCalledOnce();
    expect(sleep.stop).toHaveBeenCalledOnce();
  });
}

test('Android requests a pin only on demand and shares sleep state only for the current baby', async () => {
  const r = boot({ platform:'android' });
  r.plugin.requestPin = vi.fn(async () => ({requested:true}));
  r.js.careTimer = {type:'sleep', babyId:'b', sharedId:'timer', startedAt:1780000000000};
  r.loaded(); await frame();
  expect(r.plugin.requestPin).not.toHaveBeenCalled();
  expect(await r.window.FAMILY_CARE_WIDGET.requestPin()).toBe(true);
  expect(r.plugin.publish.mock.lastCall[0]).toMatchObject({sleepSessionId:'timer', sleepStartedAt:1780000000000, sleeping:true});
  r.state.activeBabyId='b2';
  r.events.get('familybabychange')();
  await frame();
  expect(r.plugin.publish.mock.lastCall[0]).toMatchObject({sleepSessionId:'',sleepStartedAt:0,sleeping:false});
});

test.each(['ios','android'])('%s clock opens today’s growth clock only for the active family and writes nothing', async platform => {
  const r = boot({ platform });
  const clock = scope => link(scope).replace('/feed?', '/clock?');
  const renderCarePattern = vi.fn(), scrollIntoView = vi.fn();
  Object.assign(r.js, { carePatternDate: '', carePatternView: 'list', dateKey: () => '2026-01-01',
    activeBabyEntries: () => [], renderCarePattern });
  r.control('#carePatternContent').scrollIntoView = scrollIntoView;
  r.loaded(); await frame();
  r.tap(clock(scopeB)); await frame();
  expect(r.js.switchView).not.toHaveBeenCalled();
  r.tap(clock(scopeA)); await frame();
  expect(r.js.switchView).toHaveBeenCalledExactlyOnceWith('growth');
  expect(r.js.carePatternView).toBe('day');
  expect(r.js.carePatternDate).toBe('2026-01-01');
  expect(renderCarePattern).toHaveBeenCalledOnce();
  expect(scrollIntoView).toHaveBeenCalledOnce();
  expect(r.js.openGrowthDialog).not.toHaveBeenCalled();
  expect(r.state.growthEntries).toEqual([]);
});

test.each(['android','ios'])('%s publishes only this child’s formula total and independent last-care times', async platform => {
  const r = boot({platform});
  const date = r.js.dateKey(new Date());
  r.js.daysFromBirth = () => 158;
  r.state.babies[0].birthDate = '2026-01-01';
  r.state.growthEntries = [feed('01','00:00',90,{date}),feed('02','00:00',110,{date}),
    feed('01','00:00',120,{date,babyId:'b2'}), feed('01','00:00',100,{date,feedingType:'pumped'}),
    feed('01','00:00',40,{date,feedingType:'solid'}),feed('01','00:00',300,{date:'2099-01-01'}),
    {babyId:'b',category:'기저귀',date,time:'00:00',diaperKind:'소변'},
    {babyId:'b',category:'수면',date,time:'00:00'}];
  const midnight=Date.parse(date+'T00:00');
  r.loaded(); await frame();
  expect(r.plugin.publish.mock.lastCall[0]).toMatchObject({babyName:'한별', babyAgeDays:158, babyPhoto:'', summaryDay:date,
    formulaTodayMl:200,lastFormulaAt:midnight,lastDiaperAt:midnight,lastSleepAt:midnight});
  r.state.growthEntries=[feed('01','23:30',90,{date:'2020-01-01'}),feed('02','11:45',120,{feedingType:'pumped'}),
    feed('02','12:00',0,{feedingType:'breast'})];
  await r.window.FAMILY_CARE_WIDGET.recordsChanged();
  expect(r.plugin.publish.mock.lastCall[0]).toMatchObject({formulaTodayMl:0,lastFormulaAt:Date.parse('2020-01-01T23:30'),lastDiaperAt:null,lastSleepAt:null});
});

test.each(['android','ios'])('%s keeps direct minutes and expressed milk separate across edits and child changes', async platform => {
  const r = boot({ platform });
  const adaptive = readFileSync(new URL('../adaptive-feeding.js', import.meta.url), 'utf8');
  const classifier = adaptive.slice(adaptive.indexOf('  function typeOf(entry)'), adaptive.indexOf('  function entries()'));
  vm.runInNewContext(classifier + '\ngrowthCareType = typeOf;', r.js);
  const date = '2026-02-02';
  r.js.Date = class extends Date { static now() { return Date.parse(date + 'T12:00'); } };
  const milk = (feedingType, time, feedingMl, feedingMinutes, extra) =>
    feed('01', time, feedingMl, { date, feedingType, feedingMinutes, ...extra });
  r.state.growthEntries = [
    milk('젖병', '08:00', 90, 5, { title: '분유 수유' }),
    milk('모유', '09:00', 500, 12), milk('모유', '', null, 8),
    milk('유축모유', '10:00', 70, 4), milk('젖병', null, 30, null, { title: '유축모유 수유' }),
    milk('이유식', '10:30', 150, 7),
    milk('모유', '12:01', null, 30), milk('유축모유', '12:01', 55),
    milk('모유', '23:59', null, 15, { date: '2026-02-01' }),
    milk('유축모유', '23:59', 150, null, { date: '2026-02-01' }),
    milk('모유', '', null, 0), milk('유축모유', '', 0),
    milk('모유', '', null, 1.5), milk('유축모유', '', 42.5),
    milk('모유', '', null, 241), milk('유축모유', '', 3001),
    milk('모유', '', null, 7, { babyId: 'b2' }), milk('유축모유', '', 45, null, { babyId: 'b2' }),
  ];
  const latest = () => r.plugin.publish.mock.lastCall[0];
  r.loaded(); await frame();
  expect(latest()).toMatchObject({ summaryDay: date, formulaTodayMl: 90, breastTodayMinutes: 20,
    pumpedTodayMl: 100, feedingMl: 70, lastMealAt: Date.parse(date + 'T10:30'), lastFormulaAt: Date.parse(date + 'T08:00') });
  if (platform === 'ios') expect(latest().lastFeedAt).toBe(Date.parse(date + 'T10:00'));
  else expect(latest()).not.toHaveProperty('lastFeedAt');

  // Only the totals change when these untimed entries are removed.
  r.state.growthEntries.splice(4, 1);
  await r.events.get('family:growth-entry-deleted')();
  expect(latest()).toMatchObject({ pumpedTodayMl: 70, breastTodayMinutes: 20 });
  r.state.growthEntries.splice(2, 1);
  await r.events.get('family:growth-entry-deleted')();
  expect(latest()).toMatchObject({ pumpedTodayMl: 70, breastTodayMinutes: 12 });

  r.state.activeBabyId = 'b2';
  r.events.get('familybabychange')(); await frame();
  expect(latest()).toMatchObject({ babyId: 'b2', formulaTodayMl: 0, breastTodayMinutes: 7,
    pumpedTodayMl: 45, lastMealAt: null, lastFormulaAt: null });
  r.state.growthEntries = [];
  await r.events.get('family:growth-entry-deleted')();
  expect(latest()).toMatchObject({ formulaTodayMl: 0, breastTodayMinutes: 0, pumpedTodayMl: 0 });
});

test.each(['android','ios'])('%s shows the most recent meal across food types, edits and midnight', async platform => {
  const r = boot({ platform });
  const date = '2026-02-02';
  r.js.Date = class extends Date { static now() { return Date.parse(date + 'T12:00'); } };
  const meal = (feedingType, time, extra) => feed('02', time, 90, { date, feedingType, ...extra });
  const direct = meal('breast', '11:42', { feedingMinutes: 15, feedingMl: null });
  r.state.growthEntries = [
    meal('formula', '23:45', { date: '2026-02-01' }), direct, meal('solid', '09:15'),
    meal('pumped', '10:45'), meal('formula', '12:01'), meal('breast', '11:55', { babyId: 'b2' }),
    meal('formula', '11:46', { category: '건강', title: '약' }), meal('breast', ''),
  ];
  const latest = () => r.plugin.publish.mock.lastCall[0].lastMealAt;
  r.loaded(); await frame();
  expect(latest()).toBe(Date.parse(date + 'T11:42'));
  direct.time = '08:55';
  await r.window.FAMILY_CARE_WIDGET.recordsChanged();
  expect(latest()).toBe(Date.parse(date + 'T10:45'));
  r.state.growthEntries.splice(3, 1);
  await r.events.get('family:growth-entry-deleted')();
  expect(latest()).toBe(Date.parse(date + 'T09:15'));
  r.state.growthEntries.splice(1, 2);
  await r.events.get('family:growth-entry-deleted')();
  expect(latest()).toBe(Date.parse('2026-02-01T23:45'));
  r.state.growthEntries.shift();
  await r.events.get('family:growth-entry-deleted')();
  expect(latest()).toBeNull();
});

test('thumbnail is scoped, asynchronous, removed with the photo and never publishes a signed URL', async () => {
  const r=boot({platform:'android'}), images=[];
  r.js.Image=class {constructor(){images.push(this);this.naturalWidth=200;this.naturalHeight=100;}};
  r.js.wallpaperPathIsOwned=(path,home,surface)=>path.startsWith(home+'/wallpapers/'+surface+'/');
  r.js.normalizeWallpaperCrop=()=>({positionX:50,positionY:50,zoom:1});
  const drawImage=vi.fn();
  r.js.document.createElement=()=>({getContext:()=>({drawImage}),toDataURL:()=>'data:image/jpeg;base64,synthetic'});
  const photo={url:'signed.jpg',path:'h/wallpapers/growth/123.jpg'};
  r.state.wallpapers={growth:photo}; r.loaded();await frame();
  expect(r.plugin.publish.mock.lastCall[0].babyPhoto).toBe('');
  images[0].onerror();
  await r.window.FAMILY_CARE_WIDGET.recordsChanged();
  images[1].onload();await frame();
  expect(drawImage).toHaveBeenCalledWith(images[1],50,0,100,100,0,0,96,96);
  expect(r.plugin.publish.mock.lastCall[0].babyPhoto).toBe('synthetic');
  expect(JSON.stringify(r.plugin.publish.mock.calls)).not.toContain('signed.jpg');
  r.state.wallpapers.growth=null;await r.window.FAMILY_CARE_WIDGET.recordsChanged();
  expect(r.plugin.publish.mock.lastCall[0].babyPhoto).toBe('');
  r.state.wallpapers.growth=photo;await r.window.FAMILY_CARE_WIDGET.recordsChanged();
  r.state.household.id='other'; r.loaded();await frame(); images[2].onload();await frame();
  expect(images).toHaveLength(3);
  expect(r.plugin.publish.mock.lastCall[0].babyPhoto).toBe('');
});
