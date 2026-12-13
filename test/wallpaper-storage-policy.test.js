import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import { beforeAll, beforeEach, afterAll, describe, expect, test } from 'vitest';

const home='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const owner='11111111-1111-4111-8111-111111111111', member='22222222-2222-4222-8222-222222222222', outsider='33333333-3333-4333-8333-333333333333';
const other='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const growth=`${home}/wallpapers/growth`;
const wallpaper=`${home}/wallpapers/calendar/photo.jpg`, photo=`${home}/baby/photo.jpg`;
const read=path=>readFileSync(path,'utf8');
describe.each(['migration','fresh schema'])('Storage authorization: %s',source=>{
 let db;
 async function asUser(user,sql,params=[]){
  await db.exec(user?'set role authenticated':'set role anon');
  try{await db.query("select set_config('request.jwt.claim.sub',$1,false)",[user]);return await db.query(sql,params);}
  finally{await db.exec('reset role');}
 }
 beforeAll(async()=>{
  db=new PGlite();
  await db.exec(`create role authenticated; create role anon; create schema auth;
   create table auth.users(id uuid primary key);
   insert into auth.users values('${owner}'),('${member}'),('${outsider}'); create schema storage;
   create function auth.uid() returns uuid language sql as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
   grant usage on schema auth,storage to authenticated;
   create table public.households(id uuid primary key,owner_id uuid);
   create table public.household_members(household_id uuid,user_id uuid);
   insert into public.households values('${home}','${owner}'),('${other}','${outsider}');
   insert into public.household_members values('${home}','${owner}'),('${home}','${member}'),('${other}','${outsider}');
   create function public.is_household_member(target_household uuid) returns boolean language sql stable security definer set search_path=public as $$select exists(select 1 from public.household_members where household_id=target_household and user_id=auth.uid())$$;
   create function public.is_household_owner(target_household uuid) returns boolean language sql stable security definer set search_path=public as $$select exists(select 1 from public.households where id=target_household and owner_id=auth.uid())$$;
   create function storage.foldername(name text) returns text[] language plpgsql immutable as $$declare parts text[]; begin parts:=string_to_array(name,'/'); return parts[1:array_length(parts,1)-1]; end$$;
   create table storage.objects(bucket_id text,name text,metadata jsonb default '{}',unique(bucket_id,name));
   alter table storage.objects enable row level security;
   grant select,insert,update,delete on storage.objects to authenticated;`);
  // Execute actual policy SQL; object metadata stands in for a file replacement.
  const sql=read(source==='migration'?'supabase/migrations/20260715_growth_records_and_photos.sql':'supabase/schema.sql');
  for(const policy of sql.matchAll(/create policy "family can [^"]+ growth photos" on storage\.objects[\s\S]*?;/g)) await db.exec(policy[0]);
  const identity=source==='migration'?read('supabase/migrations/20261025085332_preserve_family_record_identity.sql'):sql;
  await db.exec(identity.match(/create function public\.preserve_family_record_identity\(\)[\s\S]*?end \$\$;/)[0]);
  if(source==='migration'){
   for(const migration of ['20260810005856_household_wallpapers','20260815024221_family_wallpaper_crop',
    '20261025090311_protect_wallpaper_objects','20261213134322_allow_family_growth_wallpaper_uploads'])
    await db.exec(read(`supabase/migrations/${migration}.sql`));
  }else{
   await db.exec(sql.match(/create table public\.household_wallpapers [\s\S]*?;/)[0]);
   for(const statement of sql.matchAll(/(?:alter table public\.household_wallpapers|grant [^;]+ on table public\.household_wallpapers|create policy "[^"]+" on public\.household_wallpapers|create trigger wallpapers_preserve_household)[^;]*;/g))
    await db.exec(statement[0]);
  }
  // Exercise anonymous RLS even if table grants are broader than production.
  await db.exec('grant usage on schema auth,storage to anon; grant select,insert,update,delete on storage.objects,public.household_wallpapers to anon;');
 },30000);
 beforeEach(async()=>{
  await db.exec('truncate storage.objects,public.household_wallpapers');
  await db.query("insert into storage.objects(bucket_id,name) values('growth-photos',$1),('growth-photos',$2),('other-bucket',$1)",[wallpaper,photo]);
 });
 afterAll(async()=>{await db?.close();});
 test('family can read wallpaper and growth photo, outsiders cannot',async()=>{
  expect((await asUser(member,'select name from storage.objects')).rows).toHaveLength(2);
  expect((await asUser(outsider,'select name from storage.objects')).rows).toHaveLength(0);
 });
 const upload=(user,path)=>asUser(user,"insert into storage.objects(bucket_id,name) values('growth-photos',$1) returning name",[path]);
 const save=(user,path,surface='growth',creator=user)=>asUser(user,`insert into public.household_wallpapers
  (household_id,surface,photo_path,created_by) values($1,$2,$3,$4)
  on conflict(household_id,surface) do update set household_id=excluded.household_id,surface=excluded.surface,
   photo_path=excluded.photo_path,created_by=excluded.created_by returning photo_path,created_by`,[home,surface,path,creator]);
 const current=user=>asUser(user,"select photo_path,created_by,position_x,zoom from public.household_wallpapers where household_id=$1 and surface='growth'",[home]);
 test('owner and member replace each other’s growth image and reread the latest crop',async()=>{
  for(const [user,viewer,file] of [[owner,member,'first.jpg'],[member,owner,'second.jpg'],[owner,member,'third.jpg']]){
   const path=`${growth}/${file}`;
   await upload(user,path);
   expect((await save(user,path)).rows).toEqual([{photo_path:path,created_by:user}]);
   expect((await current(viewer)).rows[0]).toMatchObject({photo_path:path,created_by:user});
   expect((await asUser(viewer,'select name from storage.objects where name=$1',[path])).rows).toHaveLength(1);
   // Preserve the previous editor until the other member has actually replaced their row.
   if(file!=='third.jpg') continue;
   expect((await asUser(viewer,`update public.household_wallpapers set created_by=$1,position_x=27,zoom=1.5
    where household_id=$2 and surface='growth' and photo_path=$3 returning household_id`,[viewer,home,path])).rows).toHaveLength(1);
   expect((await current(user)).rows).toEqual([{photo_path:path,created_by:viewer,position_x:27,zoom:1.5}]);
  }
  expect((await asUser(member,"update public.household_wallpapers set position_x=10,created_by=$1 where photo_path=$2 returning photo_path",[member,`${growth}/first.jpg`])).rows).toHaveLength(0);
  expect((await current(owner)).rows[0]).toMatchObject({photo_path:`${growth}/third.jpg`,position_x:27});
 });
 test('member can create growth metadata but never overwrite a file, spoof identity or delete',async()=>{
  const path=`${growth}/new.jpg`;
  await upload(member,path);
  await save(member,path);
  await expect(save(member,path,'growth',owner)).rejects.toThrow('row-level security');
  await expect(asUser(member,"insert into storage.objects(bucket_id,name) values('growth-photos',$1) on conflict(bucket_id,name) do update set metadata='{}'",[path])).rejects.toThrow('row-level security');
  expect((await asUser(member,"update storage.objects set metadata='{}' where name=$1 returning name",[path])).rows).toHaveLength(0);
  expect((await asUser(member,'delete from storage.objects where name=$1 returning name',[path])).rows).toHaveLength(0);
  expect((await asUser(member,'delete from public.household_wallpapers returning photo_path')).rows).toHaveLength(0);
  expect((await asUser(owner,'delete from public.household_wallpapers returning photo_path')).rows).toHaveLength(1);
 });
 test('calendar, nested names and other household paths remain blocked',async()=>{
  await save(owner,wallpaper,'calendar');
  await expect(save(member,wallpaper,'calendar')).rejects.toThrow('row-level security');
  expect((await asUser(member,"update public.household_wallpapers set created_by=$1,position_x=9 where surface='calendar' returning photo_path",[member])).rows).toHaveLength(0);
  for(const path of [`${home}/wallpapers/calendar/new.jpg`,`${growth}/nested/new.jpg`,`${growth}/`,`${growth}/..`,`${other}/wallpapers/growth/new.jpg`]){
   await expect(upload(member,path)).rejects.toThrow('row-level security');
   await expect(save(member,path)).rejects.toThrow('row-level security');
  }
 });
 test('outsider and anonymous requests cannot read, create or change growth wallpapers',async()=>{
  const path=`${growth}/hidden.jpg`;
  await upload(owner,path);
  await save(owner,path);
  for(const user of [outsider,'']){
   expect((await current(user)).rows).toHaveLength(0);
   expect((await asUser(user,'select name from storage.objects')).rows).toHaveLength(0);
   await expect(upload(user,`${growth}/new.jpg`)).rejects.toThrow('row-level security');
   await expect(save(user,path,'growth',outsider)).rejects.toThrow('row-level security');
   expect((await asUser(user,'update public.household_wallpapers set position_x=0 returning photo_path')).rows).toHaveLength(0);
   expect((await asUser(user,'delete from public.household_wallpapers returning photo_path')).rows).toHaveLength(0);
  }
 });
 test('membership in both homes cannot turn an update into a deletion',async()=>{
  await save(owner,`${growth}/first.jpg`);
  await db.query('insert into public.household_members values($1,$2)',[other,member]);
  try{
   await expect(asUser(member,'update public.household_wallpapers set household_id=$1,photo_path=$2,created_by=$3',
    [other,`${other}/wallpapers/growth/moved.jpg`,member])).rejects.toThrow('family record household cannot change');
   expect((await current(owner)).rows[0].photo_path).toBe(`${growth}/first.jpg`);
  }finally{await db.query('delete from public.household_members where household_id=$1 and user_id=$2',[other,member]);}
 });
 test('members cannot replace, delete, or move wallpaper out of its folder',async()=>{
  expect((await asUser(member,"update storage.objects set metadata='{\"changed\":true}' where name=$1 returning name",[wallpaper])).rows).toHaveLength(0);
  expect((await asUser(member,'update storage.objects set name=$1 where name=$2 returning name',[`${home}/baby/stolen.jpg`,wallpaper])).rows).toHaveLength(0);
  expect((await asUser(member,'delete from storage.objects where name=$1 returning name',[wallpaper])).rows).toHaveLength(0);
 });
 test('members cannot move a growth photo into the wallpaper folder',async()=>{
  await expect(asUser(member,'update storage.objects set name=$1 where name=$2',[`${home}/wallpapers/growth/moved.jpg`,photo])).rejects.toThrow('row-level security');
 });
 test('owner can upload, overwrite, replace and delete wallpaper',async()=>{
  const name=`${home}/wallpapers/growth/new.jpg`;
  for(let i=0;i<2;i++) expect((await asUser(owner,"insert into storage.objects(bucket_id,name) values('growth-photos',$1) on conflict(bucket_id,name) do update set metadata='{}' returning name",[name])).rows).toHaveLength(1);
  expect((await asUser(owner,"update storage.objects set metadata='{\"changed\":true}' where name=$1 returning name",[name])).rows).toHaveLength(1);
  expect((await asUser(owner,'delete from storage.objects where name=$1 returning name',[name])).rows).toHaveLength(1);
 });
 test('members retain shared growth and backup photo management',async()=>{
  for(const name of [`${home}/baby/new.jpg`,`${home}/backup/new.jpg`]){
   expect((await asUser(member,"insert into storage.objects(bucket_id,name) values('growth-photos',$1) returning name",[name])).rows).toHaveLength(1);
   expect((await asUser(member,"update storage.objects set metadata='{}' where name=$1 returning name",[name])).rows).toHaveLength(1);
   expect((await asUser(member,'delete from storage.objects where name=$1 returning name',[name])).rows).toHaveLength(1);
  }
 });
 test('outsiders and other buckets still cannot be modified',async()=>{
  await expect(asUser(outsider,"insert into storage.objects(bucket_id,name) values('growth-photos',$1)",[`${home}/baby/attack.jpg`])).rejects.toThrow('row-level security');
  expect((await asUser(outsider,"update storage.objects set metadata='{}' returning name")).rows).toHaveLength(0);
  expect((await asUser(outsider,'delete from storage.objects returning name')).rows).toHaveLength(0);
  await expect(asUser(owner,"insert into storage.objects(bucket_id,name) values('other-bucket',$1)",[`${home}/wallpapers/growth/attack.jpg`])).rejects.toThrow('row-level security');
  expect((await asUser(owner,"delete from storage.objects where bucket_id='other-bucket' returning name")).rows).toHaveLength(0);
 });
});
