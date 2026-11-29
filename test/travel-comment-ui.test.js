import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { expect, test } from 'vitest';

const dataSource = readFileSync('travel-data.js', 'utf8');
const travelSource = readFileSync('travel.js', 'utf8');
const managementSource = readFileSync('travel-management.js', 'utf8');
const trip = { id:'trip', startDate:'2027-02-01', endDate:'2027-02-02', destinationLabel:'예시', title:'합성 여행', items:[
  { id:'untimed', type:'note', title:'미정', dayIndex:0, order:0 },
  { id:'late', type:'place', title:'오후 장소', dayIndex:0, time:'13:00', order:1 },
  { id:'early', type:'note', title:'아침 메모', dayIndex:0, time:'09:00:00', order:2 },
  { id:'day-two', type:'note', title:'다음 날 일정', dayIndex:1, time:'07:00', order:0 },
] };
const baseline = (id, creator, body, revision = 0) => ({ id, created_by:creator, body, revision, created_at:'2027-02-01T00:00:00Z' });

function device(api, { user = 'a', demo = false, now = '2027-01-30T00:00:00Z' } = {}) {
  let family = 'home-a';
  let uuid = 0;
  const listeners = {}, windowEvents = {};
  const button = () => ({ disabled:false, hidden:false, textContent:'', focus() {} });
  class HTMLFormElement {
    id = 'travelCommentForm';
    elements = {body:{value:'', readOnly:false, focus() {}}};
    controls = {'button[type="submit"]':button(), '[data-travel-comment-editor-label]':button(), '[data-travel-comment-cancel]':button()};
    querySelector(selector) { return this.controls[selector]; }
  }
  let form;
  const list = {innerHTML:''}, status = {textContent:''}, reload = button();
  const content = {
    markup:'',
    get innerHTML() { return this.markup; },
    set innerHTML(value) {
      this.markup = value;
      form = value.includes('id="travelCommentForm"') ? new HTMLFormElement() : null;
      if (form) form.elements.body.value = value.match(/<textarea[^>]*>(.*?)<\/textarea>/s)[1];
    },
    replaceChildren() { this.innerHTML=''; list.innerHTML=''; status.textContent=''; },
  };
  const title = {textContent:''};
  const modal = {
    open:false, hidden:true, dataset:{}, style:{removeProperty() {}},
    addEventListener() {}, setAttribute() { this.hidden=true; },
    showModal() { this.open=true; }, close() { this.open=false; },
    querySelector(selector) { return {'#travelModalTitle':title, '#travelModalContent':content}[selector]; },
  };
  const view = {
    dataset:{}, innerHTML:'',
    addEventListener(name, handler, capture) { if (!capture) (listeners[name] ??= []).push(handler); },
    querySelector(selector) { return {'#travelModal':modal,'#travelCommentForm':form,'[data-travel-comment-list]':list,'[data-travel-comment-status]':status,'[data-travel-comment-reload]':reload}[selector]; },
    querySelectorAll() { return []; },
  };
  const data = {
    getTrips:() => [trip], getTrip:id => id === trip.id ? trip : null,
    isLocal:() => true,
  };
  const window = {
    FAMILY_APP_STATE:{activeView:'travel'}, FAMILY_TRAVEL_DATA:data, FAMILY_DEMO_MODE:demo,
    FAMILY_TRAVEL_COMMENTS:{...api, scope:() => `${user}:${family}`, userId:() => user || null},
    addEventListener:(event,handler) => { windowEvents[event]=handler; },
    crypto:{randomUUID:() => `${user}-opinion-${++uuid}`},
    alert:message => { throw new Error(message); },
  };
  const document = {querySelector:selector => selector === '#travelView' ? view : null, addEventListener() {}};
  const context = vm.createContext({window,document,HTMLFormElement,FormData:class { entries() { return []; } }, Date:class extends Date { constructor(...args) { super(...(args.length ? args : [now])); } }});
  vm.runInContext(dataSource,context);
  window.FAMILY_TRAVEL_DATA = {...window.FAMILY_TRAVEL_DATA,...data};
  vm.runInContext(managementSource,context);
  vm.runInContext(travelSource,context);
  const click = async (attribute, key, value) => {
    const target = {dataset:{[key]:value},isConnected:true,focus() {},matches:s => s === `[${attribute}]`,closest:s => s === 'button,a' ? target : null};
    for (const handler of listeners.click) await handler({target});
  };
  return {
    view, modal, content, list, status, reload, form:() => form,
    openTrip:() => click('data-travel-open-itinerary','travelOpenItinerary','trip'),
    open:() => click('data-travel-comments','travelComments','early'),
    edit:id => click('data-travel-comment-edit','travelCommentEdit',id),
    close:() => click('data-travel-close'),
    submit:value => { form.elements.body.value=value; return listeners.submit[0]({target:form,preventDefault() {}}); },
    switchFamily:() => { family='home-b'; windowEvents.familycontextchange(); },
    setNow:value => { now=value; windowEvents['family:travel-change'](); },
  };
}

test('trip opens directly to dates, orders scheduled items and exposes opinions for notes and places', async () => {
  const ui = device({list:async () => [baseline('one','b','<em>물 챙기기</em>')]});
  expect(ui.view.innerHTML).toContain('data-travel-open-itinerary="trip"');
  expect(ui.view.innerHTML).toContain('data-travel-open="trip"');
  await ui.openTrip();
  expect([...ui.view.innerHTML.matchAll(/data-travel-item="([^\"]+)"/g)].map(match => match[1])).toEqual(['early','late','untimed','day-two']);
  expect(ui.view.innerHTML).toContain('data-travel-comments="late"');
  await ui.open();
  expect(ui.content.innerHTML).toContain('09:00');
  expect(ui.content.innerHTML).toContain('아침 메모');
  expect(ui.list.innerHTML).toContain('&lt;em&gt;물 챙기기&lt;/em&gt;');
  expect(ui.list.innerHTML).not.toContain('data-travel-comment-edit');
  expect(ui.form()).toBeTruthy();
});

test('an unconfirmed create retries with the original id and body across closing and reopening', async () => {
  let saved;
  let hideSavedOnce = false;
  const sent = [];
  const memberA = device({
    list:async () => {
      if (hideSavedOnce) { hideSavedOnce=false; return []; }
      return saved ? [saved] : [];
    },
    create:async (_trip,_item,body,id) => {
      sent.push({id,body});
      if (saved) return saved;
      saved=baseline(id,'a',body); hideSavedOnce=true;
      throw new Error('saved but response lost');
    },
  });
  await memberA.openTrip(); await memberA.open();
  await memberA.submit('이동 뒤에 쉬어요.');
  await memberA.close(); await memberA.open();
  expect(memberA.form().elements.body).toMatchObject({value:'이동 뒤에 쉬어요.',readOnly:true});
  await memberA.submit('이동 뒤에 쉬어요.');
  expect(sent).toEqual([{id:'a-opinion-1',body:'이동 뒤에 쉬어요.'},{id:'a-opinion-1',body:'이동 뒤에 쉬어요.'}]);
  expect(memberA.form().elements.body.value).toBe('');
  expect(memberA.list.innerHTML).toContain('이동 뒤에 쉬어요.');
});

test('two editors with the same login keep the newer revision and let the stale editor reuse its draft', async () => {
  let row = baseline('shared','a','첫 의견');
  const api = {
    list:async () => [structuredClone(row)],
    update:async (_trip,_item,id,body,revision) => {
      if (revision !== row.revision) throw Object.assign(new Error('stale edit'), {code:'CONFLICT'});
      row=baseline(id,'a',body,revision + 1);
      return structuredClone(row);
    },
  };
  const first=device(api), second=device(api);
  for (const ui of [first,second]) { await ui.openTrip(); await ui.open(); await ui.edit('shared'); }
  await second.submit('다른 기기에서 바꾼 의견');
  await first.submit('기존 창에서 쓴 초안');
  expect(row.body).toBe('다른 기기에서 바꾼 의견');
  expect(first.list.innerHTML).toContain(row.body);
  expect(first.form().elements.body.value).toBe('기존 창에서 쓴 초안');
  expect(first.form().controls['button[type="submit"]'].disabled).toBe(true);
  await first.edit('shared');
  expect(first.form().elements.body.value).toBe('기존 창에서 쓴 초안');
  await first.submit('최신 의견을 확인하고 다시 작성했어요.');
  expect(row.revision).toBe(2);
});

test('switching family clears the previous dialog, ignores its in-flight response, and removes its retry draft', async () => {
  let resolve;
  const ui = device({list:async () => [], create:() => new Promise(done => { resolve=done; })});
  await ui.openTrip(); await ui.open();
  const pending = ui.submit('이전 공간에만 저장');
  ui.switchFamily();
  expect(ui.modal.open).toBe(false);
  expect(ui.content.innerHTML).toBe('');
  await ui.openTrip(); await ui.open();
  resolve(baseline('a-opinion-1','a','이전 공간에만 저장'));
  await pending;
  expect(ui.content.innerHTML + ui.list.innerHTML).not.toContain('이전 공간에만 저장');
  expect(ui.form().elements.body.value).toBe('');
});

test('the demo can read its sample opinions and a signed-out regular session has no opinion controls', async () => {
  const api = {list:async () => [baseline('sample','b','합성 의견')]};
  const demo = device(api, {user:null,demo:true});
  await demo.openTrip(); await demo.open();
  expect(demo.list.innerHTML).toContain('합성 의견');
  expect(demo.form()).toBeNull();
  const publicUi = device(api, {user:null});
  await publicUi.openTrip();
  expect(publicUi.view.innerHTML).not.toContain('data-travel-comments=');
});

test('a reopened dialog refreshes after a delayed save instead of retaining an older read', async () => {
  let finishCreate, finishList;
  let listCalls = 0;
  const initial = baseline('a-opinion-1','a','처음 쓴 의견');
  const latest = baseline('a-opinion-1','a','다른 기기에서 고친 의견',1);
  const ui = device({
    list:async () => {
      listCalls++;
      if (listCalls === 1) return [];
      if (listCalls === 2) return new Promise(done => { finishList=done; });
      return [latest];
    },
    create:() => new Promise(done => { finishCreate=done; }),
  });
  await ui.openTrip(); await ui.open();
  const pending = ui.submit(initial.body);
  await ui.close();
  const reopened = ui.open();
  finishCreate(initial);
  await pending;
  finishList([initial]);
  await reopened;
  expect(listCalls).toBe(3);
  expect(ui.list.innerHTML).toContain(latest.body);
  expect(ui.list.innerHTML).not.toContain(initial.body);
  expect(ui.form().elements.body.value).toBe('');
});

test('when the trip date moves forward, the expired item and open opinion disappear while the stored opinion is preserved', async () => {
  const row = baseline('existing','b','이 의견은 보존돼요.');
  const calls = [];
  const ui = device({
    list:async (_trip,id) => { calls.push(id); return [row]; },
  }, {now:'2027-02-01T14:59:00Z'});
  await ui.openTrip(); await ui.open();
  expect(ui.list.innerHTML).toContain(row.body);

  ui.setNow('2027-02-01T15:00:00Z');
  expect(ui.modal.open).toBe(false);
  expect(ui.list.innerHTML).not.toContain(row.body);
  expect(ui.view.innerHTML).not.toContain('data-travel-comments="early"');
  expect(ui.view.innerHTML).toContain('data-travel-comments="day-two"');
  await ui.open();
  expect(calls).toEqual(['early']);
  expect(row).toEqual(baseline('existing','b','이 의견은 보존돼요.'));
});
