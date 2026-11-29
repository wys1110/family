import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { expect, test } from 'vitest';

const window={addEventListener:()=>{},FAMILY_APP_STATE:{},localStorage:{getItem:()=>null}};
vm.runInNewContext(readFileSync('travel-data.js','utf8'),{window,localStorage:window.localStorage});
vm.runInNewContext(readFileSync('travel-management.js','utf8'),{window});
const now=new Date('2026-10-03T12:00:00Z');
const trips=[
  {id:'past',title:'제주 여름',destinationLabel:'제주',startDate:'2026-08-01',endDate:'2026-08-03',items:[]},
  {id:'late',title:'Tokyo winter',destinationLabel:'도쿄',startDate:'2026-12-01',endDate:'2026-12-03',items:[]},
  {id:'ongoing',title:'부산 바다',destinationLabel:'부산',startDate:'2026-10-01',endDate:'2026-10-04',items:[]},
  {id:'early',title:'제주 가을',destinationLabel:'제주',startDate:'2026-11-01',endDate:'2026-11-03',items:[]},
  {id:'archived',title:'보관된 제주',destinationLabel:'제주',startDate:'2026-11-01',endDate:'2026-11-03',archivedAt:'2026-08-01',items:[]},
];
const api = window.FAMILY_TRAVEL_MANAGEMENT;

test('management searches live trips by name or destination and prioritizes current/next trips',()=>{
  expect(api.selectTrips(trips,{now}).map(trip=>trip.id)).toEqual(['ongoing','early','late']);
  expect(api.selectTrips(trips,{now,filter:'ongoing'}).map(trip=>trip.id)).toEqual(['ongoing']);
  expect(api.selectTrips(trips,{now,query:' 제주 ',filter:'upcoming'}).map(trip=>trip.id)).toEqual(['early']);
  expect(api.selectTrips(trips,{now,query:'tokYO'}).map(trip=>trip.id)).toEqual(['late']);
  expect(api.selectTrips(trips,{now,query:'제주 여름'})).toEqual([]);
  expect(api.selectTrips(trips,{now,query:'보관된 제주'})).toEqual([]);
  expect(api.selectTrips(trips,{now,filter:'archived'})).toEqual([]);
  expect(api.selectTrips(trips,{now,filter:'past'})).toEqual([]);
  expect(api.selectTrips(trips,{now,query:'없는 여행'})).toEqual([]);
});

test('management renders only visible trips and remaining item counts, with escaped titles',()=>{
  const planned = [
    {dayIndex:0,title:'지난 날짜'},
    {dayIndex:2,time:'08:00',title:'오늘 아침'},
    {dayIndex:2,visited:true,title:'오늘 방문'},
    {dayIndex:3,title:'내일'},
    {dayIndex:null,title:'날짜 미정'},
    {dayIndex:4,title:'기간 밖'},
  ];
  const live = {...trips[2],title:'<합성 일정>',items:planned};
  const invalid = [
    {...trips[1],startDate:'2026-02-30'},
    {...trips[1],endDate:'2026-01-01'},
    {...trips[1],endDate:''},
    {...trips[1],timezone:'invalid/timezone'},
  ];
  expect(api.selectTrips(invalid,{now})).toEqual([]);
  const markup=api.render([trips[0],trips[4],live,...invalid],{now});
  expect(markup).toContain('&lt;합성 일정&gt;');
  expect(markup).toContain('1개 여행');
  expect(markup).toContain('3개 일정');
  expect(markup).not.toMatch(/지난 여행|data-travel-filter="(?:archived|past)"|data-travel-restore|보관된 제주|제주 여름|Tokyo winter/);
  expect(live.items).toEqual(planned);
});

test('a trip and its items remain available through the last local day',()=>{
  const oneDay = {id:'same-day',startDate:'2026-10-03',endDate:'2026-10-03',timezone:'America/Los_Angeles'};
  const lastMoment = new Date('2026-10-04T06:59:59.999Z');
  const midnight = new Date('2026-10-04T07:00:00.000Z');
  const item = {dayIndex:0,time:'08:00'};
  expect(api.localToday(oneDay,lastMoment)).toBe('2026-10-03');
  expect(api.isPlanTrip(oneDay,lastMoment)).toBe(true);
  expect(api.isPlanItem(oneDay,item,lastMoment)).toBe(true);
  expect(api.isPlanItem(oneDay,{...item,visited:true},lastMoment)).toBe(false);
  expect(api.isPlanItem({...oneDay,timezone:'Asia/Seoul'},item,lastMoment)).toBe(false);
  expect(api.isPlanTrip(oneDay,midnight)).toBe(false);
  expect(api.isPlanItem(oneDay,{dayIndex:null},midnight)).toBe(false);
  expect(api.isPlanTrip({...oneDay,archivedAt:'2026-09-03'},lastMoment)).toBe(false);
  const extendedTrip = {...oneDay,endDate:'2026-10-04'};
  expect(api.isPlanTrip(extendedTrip,midnight)).toBe(true);
  expect(api.isPlanItem(extendedTrip,item,midnight)).toBe(false);
  expect(api.isPlanItem(extendedTrip,{dayIndex:1},midnight)).toBe(true);
  expect(api.isPlanItem(extendedTrip,{dayIndex:null},midnight)).toBe(true);
});

test('next local date change accounts for short and long daylight saving days',()=>{
  const trip = {timezone:'America/Los_Angeles',startDate:'2026-01-01',endDate:'2026-12-01'};
  const spring = Date.parse('2026-03-08T08:00:00.000Z');
  const fall = Date.parse('2026-11-01T07:00:00.000Z');
  const hour = 60 * 60 * 1000;
  expect(api.nextDayChange(trip,spring)).toBe(spring+23*hour);
  expect(api.nextDayChange(trip,fall)).toBe(fall+25*hour);
  expect(api.nextDayChange(trip,fall+25*hour-1)).toBe(fall+25*hour);
  expect(api.nextDayChange(trip,new Date('invalid'))).toBeNull();
  expect(api.nextDayChange({...trip,timezone:'invalid/timezone'},fall)).toBeNull();
});

test('hiding an archived trip and a past trip preserves their stored records across reloads', async()=>{
 const store=new Map();
 const load=()=>{
  const localStorage={getItem:key=>store.get(key)??null,setItem:(key,value)=>store.set(key,value)};
  const isolated={FAMILY_APP_STATE:{household:{id:'test-family'},session:{user:{id:'test-user'}}},localStorage,addEventListener:()=>{},dispatchEvent:()=>{}};
  vm.runInNewContext(readFileSync('travel-data.js','utf8'),{window:isolated,localStorage,CustomEvent:class{},crypto:{randomUUID:()=> 'test-id'}});
  vm.runInNewContext(readFileSync('travel-management.js','utf8'),{window:isolated});
  return {data:isolated.FAMILY_TRAVEL_DATA,management:isolated.FAMILY_TRAVEL_MANAGEMENT};
 };
 let {data,management}=load();
 const saved=await data.createTrip({title:'합성 기록',destinationLabel:'합성 장소',startDate:'2026-09-01',endDate:'2026-09-03'});
 await data.addNote(saved.id,{title:'첫 바다',dayIndex:0,note:'함께 걸었어요'});
 await data.archiveTrip(saved.id);
 ({data,management}=load());
 expect(management.selectTrips(data.getTrips({includeArchived:true}),{now})).toEqual([]);
 expect(data.getTrips({includeArchived:true})[0].items[0]).toMatchObject({title:'첫 바다',note:'함께 걸었어요',dayIndex:0});
 expect(data.summarizeTrips(data.getTrips({includeArchived:true}),now).pastTrips).toBe(1);
 await data.restoreTrip(saved.id);
 ({data,management}=load());
 expect(management.selectTrips(data.getTrips(),{now})).toEqual([]);
 expect(data.getTrips()[0].items[0]).toMatchObject({title:'첫 바다',note:'함께 걸었어요',dayIndex:0});
 expect(data.summarizeTrips(data.getTrips({includeArchived:true}),now).pastTrips).toBe(1);
});
