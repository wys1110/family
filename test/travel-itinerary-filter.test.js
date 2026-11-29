import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {expect,test} from 'vitest';

const source=readFileSync('travel.js','utf8');
const dataSource=readFileSync('travel-data.js','utf8');
const managementSource=readFileSync('travel-management.js','utf8');
const sample={id:'trip-a',title:'제주',destinationLabel:'제주',timezone:'Asia/Seoul',startDate:'2026-10-01',endDate:'2026-10-03',items:[
 {id:'first',type:'place',title:'해변',note:'산책',dayIndex:0,order:0,visited:false,place:{address:'북쪽 해변',lat:33,lng:126}},
 {id:'middle',type:'place',title:'Cafe',note:'아기 의자',dayIndex:0,order:1,visited:true,place:{address:'중앙로',lat:33.1,lng:126.1}},
 {id:'last',type:'place',title:'수목원',note:'산책',dayIndex:0,order:2,visited:false,place:{address:'남쪽',lat:33.2,lng:126.2}},
 {id:'note',type:'note',title:'낮잠',note:'아기 의자 확인',dayIndex:1,order:0},
 {id:'inbox',type:'place',title:'호텔',dayIndex:null,order:0,visited:true,place:{address:'공항로',lat:33.3,lng:126.3}},
]};
function load({save=async()=>{},now='2026-09-30T08:00:00Z'}={}){
 const trip=structuredClone(sample);
 const listeners={},events={},calls={saves:[],reorders:[]};
 const control=()=>({value:'',disabled:false,selectionStart:0,selectionEnd:0,focus(){document.activeElement=this;},setSelectionRange(start,end){this.selectionStart=start;this.selectionEnd=end;},matches:s=>s==='[data-travel-itinerary-query]',closest:()=>null});
 let filters=null;
 const view={dataset:{},hidden:false,_html:'',addEventListener(type,fn,capture){if(!capture)(listeners[type]??=[]).push(fn);},
  set innerHTML(value){document.activeElement=null;this._html=value;filters=value.includes('travel-itinerary-filters')?{query:control()}:null;},get innerHTML(){return this._html;},
  querySelector(selector){
   if(selector==='.travel-itinerary-filters'){const block=filters;return block?{...block,contains:node=>node===block.query,replaceWith:node=>{filters=node;}}:null;}
   if(selector==='[data-travel-bulk]')return {classList:{toggle(){}},set innerHTML(value){view._html=view._html.replace(/(<section[^>]+data-travel-bulk[^>]*>)[\s\S]*?<\/section>/,(_,opening)=>opening+value+'</section>');}};
   if(selector==='[data-travel-itinerary-query]')return filters?.query??null;
   if(selector==='.travel-workspace')return {querySelectorAll:()=>filters?[filters.query]:[]};
   return null;
  },querySelectorAll:()=>[],setAttribute(){},
 };
 const document={activeElement:null,querySelector:s=>s==='#travelView'?view:null,querySelectorAll:()=>[],addEventListener(){}};
 const window={FAMILY_APP_STATE:{activeView:'travel'},addEventListener:(name,fn)=>{events[name]=fn;},switchView(){},matchMedia:()=>({matches:false}),scrollTo(){},alert(message){throw new Error(message);}};
 const context=vm.createContext({window,document,Date:class extends Date {constructor(...args){super(...(args.length?args:[now]));}},HTMLFormElement:class{},FormData:class{constructor(form){this.form=form;}entries(){return Object.entries(this.form.values);}}});
 vm.runInContext(dataSource,context);
 window.FAMILY_TRAVEL_DATA = {
  ...window.FAMILY_TRAVEL_DATA,
  getTrip:id=>id===trip.id?trip:null,getTrips:()=>[trip],isLocal:()=>true,
  setPlacesVisited:async(_trip,ids,visited)=>{calls.saves.push(ids);await save();trip.items.filter(item=>ids.includes(item.id)).forEach(item=>item.visited=visited);},
  reorderItem:async(...args)=>calls.reorders.push(args),
 };
 vm.runInContext(managementSource,context);
 vm.runInContext(source,context);
 const emit=async(type,target,options={})=>{for(const fn of listeners[type]??[])await fn({target,preventDefault(){},...options});};
 const click=async(attr,value,extra={})=>{const target={dataset:{...extra,[attr.replace(/^data-/,'').replace(/-([a-z])/g,(_,char)=>char.toUpperCase())]:value},matches:s=>s===`[${attr}]`,closest:s=>s.split(',').includes('button')?target:null};await emit('click',target);};
 const openReport=async()=>{await click('data-travel-page','manage');await click('data-travel-open',trip.id);};
 const openItinerary=async()=>{await openReport();await click('data-travel-open-itinerary',trip.id);};
 const query=async(value)=>{const input=filters?.query??control();input.value=value;input.selectionStart=input.selectionEnd=value.length;input.focus();await emit('input',input);return input;};
 const bulkSave=action=>emit('submit',Object.assign(new context.HTMLFormElement(),{id:'travelBulkForm',values:{}}),{submitter:{dataset:{travelBulkAction:action}}});
 const ids=()=>[...view.innerHTML.matchAll(/data-travel-item="([^"]+)"/g)].map(match=>match[1]);
 return {trip,view,document,calls,events,window,click,openReport,openItinerary,query,ids,emit,bulkSave,filters:()=>filters,setNow:value=>{now=value;}};
}

test('travel opens at the list, offers direct access to dates and the preparation report, and resets on family change',async()=>{
 const app=load();
 expect(app.view.innerHTML).toContain('data-travel-page="manage" aria-pressed="true"');
 expect(app.view.innerHTML).toContain('준비 보고서');
 expect(app.view.innerHTML).toContain('data-travel-open-itinerary="trip-a"');
 expect(app.view.innerHTML).not.toContain('data-travel-page="summary"');
 await app.openReport();
 expect(app.view.innerHTML).toContain('data-travel-open-itinerary="trip-a"');
 expect(app.ids()).toHaveLength(0);
 await app.click('data-travel-open-itinerary','trip-a');
 expect(app.ids()).toHaveLength(3);
 expect(app.view.innerHTML).not.toMatch(/travel-map-card|map\.kakao\.com|travel-layout-toggle/);
 app.events.familycontextchange();
 expect(app.view.innerHTML).toContain('data-travel-page="manage" aria-pressed="true"');
 expect(app.ids()).toHaveLength(0);
});

test('itinerary search and bulk selection both exclude visited places',async()=>{
 const app=load();await app.openItinerary();
 await app.query('  CAFE  ');
 expect(app.ids()).toEqual([]);
 await app.query('아기 의자');expect(app.ids()).toEqual(['note']);
 expect(app.view.innerHTML).not.toMatch(/방문 상태|data-travel-itinerary-status|data-travel-bulk-action="unvisited"/);
 await app.query('산책');expect(app.ids()).toEqual(['first','last']);
 await app.click('data-travel-bulk-start');await app.click('data-travel-bulk-visible');
 expect(app.view.innerHTML).toContain('2곳 선택');
 await app.click('data-travel-tab','day-1');expect(app.ids()).toEqual([]);
 expect(app.view.innerHTML).toContain('2곳 선택');expect(app.view.innerHTML).toContain('data-travel-itinerary-clear');
 await app.click('data-travel-tab','all');await app.click('data-travel-itinerary-clear');
 expect(app.ids()).toEqual(['first','last','note']);
 expect(app.view.innerHTML).toContain('data-travel-select-place="first" aria-label="해변 선택" checked');
 expect(app.calls.saves).toEqual([]);
});

test('filters preserve focus and reordering identifies the next visible record without selecting a hidden neighbor',async()=>{
 const app=load();await app.openItinerary();
 const input=await app.query('아기 의자');
 expect(app.document.activeElement).toBe(input);expect(app.filters().query).toBe(input);expect(input.selectionStart).toBe(5);
 expect(app.view.innerHTML.match(/class="travel-day-group/g)).toHaveLength(1);
 await app.query('해변');
 expect(app.view.innerHTML).toMatch(/data-travel-reorder="up"[^>]*disabled/);
 expect(app.view.innerHTML).not.toMatch(/data-travel-reorder="down"[^>]*disabled/);
 await app.click('data-travel-reorder','down',{travelReorderId:'first'});
 expect(app.calls.reorders).toEqual([['trip-a','first','down',{sameTime:true,neighborId:'last'}]]);
 await app.click('data-travel-reorder','down',{travelReorderId:'middle'});
 expect(app.calls.reorders).toHaveLength(1);
 await app.query('no matching item');expect(app.ids()).toEqual([]);
 expect(app.view.innerHTML).toContain('검색 조건에 맞는 예정 일정이 없어요');
 await app.click('data-travel-itinerary-clear');expect(input.value).toBe('');expect(app.document.activeElement).toBe(input);
});

test('search persists across selection mode and resets on trip, new-trip and family navigation',async()=>{
 const app=load();await app.openItinerary();await app.query('해변');
 await app.click('data-travel-bulk-start');expect(app.ids()).toEqual(['first']);
 await app.click('data-travel-bulk-end');expect(app.ids()).toEqual(['first']);
 await app.click('data-travel-show-plan');await app.click('data-travel-open-itinerary','trip-a');expect(app.ids()).toHaveLength(3);
 await app.query('해변');await app.openItinerary();expect(app.ids()).toHaveLength(3);
 await app.query('해변');await app.click('data-travel-new');expect(app.ids()).toHaveLength(3);
 await app.query('해변');app.events.familycontextchange();await app.openItinerary();expect(app.ids()).toHaveLength(3);
});

test('composition input stays in place until the completed search event',async()=>{
 const app=load();await app.openItinerary();
 const input=app.filters().query;input.value='해';input.focus();
 await app.emit('input',input,{isComposing:true});
 expect(app.ids()).toHaveLength(3);expect(app.document.activeElement).toBe(input);
 input.value='해변';await app.emit('input',input,{isComposing:false});
 expect(app.ids()).toEqual(['first']);expect(app.document.activeElement).toBe(input);
});

test('bulk success and failure restore reusable filter controls and update filtered records',async()=>{
 for(const fails of [false,true]){
  let finish;
  const app=load({save:()=>new Promise((resolve,reject)=>{finish=()=>fails?reject(new Error('저장 실패')):resolve();})});
  await app.openItinerary();await app.query('해변');
  await app.click('data-travel-bulk-start');await app.click('data-travel-bulk-visible');
  const controls=app.filters(),pending=app.bulkSave('visited');
  expect(controls.query.disabled).toBe(true);
  finish();await pending;
  expect(app.filters().query).toBe(controls.query);
  expect(controls.query.disabled).toBe(false);
  expect(app.ids()).toEqual(fails?['first']:[]);
  expect(app.trip.items.find(item=>item.id==='first').visited).toBe(!fails);
  await app.query('수목원');expect(app.ids()).toEqual(['last']);
 }
});

test('a local date change removes prior day tabs and rejects a selected place that just expired',async()=>{
 const app=load({now:'2026-10-01T14:59:00Z'});
 await app.openItinerary();
 await app.click('data-travel-tab','day-0');
 await app.click('data-travel-bulk-start');await app.click('data-travel-bulk-visible');
 app.setNow('2026-10-01T15:00:00Z');
 await app.bulkSave('visited');
 expect(app.calls.saves).toEqual([]);
 expect(app.trip.items).toEqual(sample.items);
 app.events['family:travel-change']();
 expect(app.view.innerHTML).not.toContain('data-travel-tab="day-0"');
 expect(app.view.innerHTML).toContain('data-travel-tab="day-1"');
 expect(app.ids()).toEqual(['note']);
});
