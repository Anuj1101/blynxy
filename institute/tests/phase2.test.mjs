import {test,before,after} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {mkdtempSync,rmSync,mkdirSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import {openDb,passwordHash,verifyPassword,token,digest} from '../db.mjs';
import {createApp} from '../server.mjs';
import {createBackup,restoreBackup,verifyDatabase,resetAdmin} from '../operations.mjs';

let server, db, origin, admin, outsider, faculty, builder1, builder2, stranger, ids={}, clock=Date.now(), gate=null;
const pw=token();
const passing={functionality:'meets',security:'meets',usability:'meets',maintainability:'meets',documentation:'meets'};
const approval={decision:'approved',feedback:'All criteria have been checked.',scorecard:passing};
async function call(path,user,data,override={}){
 const r=await fetch(origin+'/api/'+path,{method:data===undefined?'GET':'POST',headers:{...(data===undefined?{}:{'Content-Type':'application/json',Origin:origin}),...(user?{Cookie:user.cookie,'X-CSRF-Token':user.csrf}:{}),...override},...(data===undefined?{}:{body:JSON.stringify(data)})});
 return {status:r.status,data:await r.json(),cookie:r.headers.get('set-cookie')?.split(';')[0]};
}
async function login(name,slug='alpha',password=pw){
 const r=await call('login',null,{email:name+'@example.test',institute:slug,password});
 assert.equal(r.status,200);return {...r.data,cookie:r.cookie};
}
before(async()=>{
 db=openDb(':memory:');const hash=await passwordHash(pw);
 for(const org of ['alpha','beta']){
  db.prepare('INSERT INTO institutes VALUES(?,?,?)').run(org,org,org);
  for(const [name,role] of [['admin','admin'],['faculty','faculty'],['builder1','student'],['builder2','student'],['stranger','student']]){
   const uid=randomUUID();ids[org+name]=uid;db.prepare('INSERT INTO members(id,org,email,name,role,password) VALUES(?,?,?,?,?,?)').run(uid,org,name+'@example.test',name,role,hash);
  }
 }
 const tmp=createApp({db,origin:'http://127.0.0.1:3000'});await new Promise(r=>tmp.listen(0,'127.0.0.1',r));origin='http://127.0.0.1:'+tmp.address().port;await new Promise(r=>tmp.close(r));
 server=createApp({db,origin,now:()=>clock,verifyLogin:async(...args)=>{const result=await verifyPassword(...args);if(gate){const pending=gate;gate=null;pending.enter();await pending.release;}return result;}});
 await new Promise(r=>server.listen(Number(new URL(origin).port),'127.0.0.1',r));
 admin=await login('admin');faculty=await login('faculty');builder1=await login('builder1');builder2=await login('builder2');stranger=await login('stranger');outsider=await login('admin','beta');
});
after(async()=>{await new Promise(r=>server.close(r));db.close();});
test('login rechecks credentials and auth version after asynchronous password verification',async()=>{
 for(const invalidate of [
   async()=>{assert.equal((await call('admin/members/'+builder1.id,admin,{active:false})).status,200);assert.equal((await call('admin/members/'+builder1.id,admin,{active:true})).status,200);},
   async()=>{db.prepare('UPDATE members SET password=?,auth_version=auth_version+1 WHERE id=?').run(await passwordHash(token()),builder1.id);}
 ]){
   let entered,release;const ready=new Promise(r=>entered=r),hold=new Promise(r=>release=r);gate={enter:entered,release:hold};
   const pending=call('login',null,{email:'builder1@example.test',institute:'alpha',password:pw});
   await ready;
   try{await invalidate();}finally{release();}
   const r=await pending;assert.equal(r.status,401);assert.equal(r.cookie,undefined);
   db.prepare('UPDATE members SET password=?,auth_version=auth_version+1 WHERE id=?').run(await passwordHash(pw),builder1.id);
 }
 builder1=await login('builder1');
});
test('recovery is tenant and role bound, expires, replaces prior token and revokes sessions on redemption',async()=>{
 const path='admin/members/'+builder2.id+'/recovery',newPassword=token();
 assert.equal((await call(path,builder1,{})).status,403);
 assert.equal((await call(path,outsider,{})).status,404);
 assert.equal((await call('admin/members/'+admin.id+'/recovery',admin,{})).status,404);
 const old=await call(path,admin,{}),second=await call(path,admin,{});
 assert.equal(old.status,201);assert.equal(second.status,201);
 assert.equal((await call('recover',null,{code:old.data.code,password:newPassword})).status,400);
 assert.equal(db.prepare('SELECT hash FROM recovery').get().hash,digest(second.data.code));
 assert.equal((await call('recover',null,{code:second.data.code,password:newPassword},{Origin:'https://bad.example'})).status,403);
 const result=await Promise.all([call('recover',null,{code:second.data.code,password:newPassword}),call('recover',null,{code:second.data.code,password:newPassword})]);
 assert.deepEqual(result.map(r=>r.status).sort(),[200,400]);assert.equal((await call('me',builder2)).status,401);
 assert.equal((await call('login',null,{email:builder2.email,institute:'alpha',password:pw})).status,401);
 builder2=await login('builder2','alpha',newPassword);
 const expired=await call(path,admin,{});clock+=31*60000;
 assert.equal((await call('recover',null,{code:expired.data.code,password:token()})).status,400);
 const suspended=await call(path,admin,{});
 await call('admin/members/'+builder2.id,admin,{active:false});
 await call('admin/members/'+builder2.id,admin,{active:true});
 assert.equal((await call('recover',null,{code:suspended.data.code,password:token()})).status,400);
 builder2=await login('builder2','alpha',newPassword);
});
test('developer profiles are owner-editable, validated and private to authorized application reviewers',async()=>{
 assert.equal((await call('profile',faculty,{bio:'test'})).status,403);
 assert.equal((await call('profile',builder1,{portfolio:'javascript:alert(1)'})).status,400);
 assert.equal((await call('profile',builder1,{bio:'Full stack student',skills:'Node, SQLite',portfolio:'https://example.test/',member:builder2.id,org:'beta'})).status,200);
 assert.equal((await call('profile',builder1)).data.skills,'Node, SQLite');
 assert.equal((await call('profile',builder2)).data.skills,'');
 assert.equal((await call('profile',outsider)).data.skills,'');
});
test('multi-builder workflow, milestone authorization, team capacity, review and reporting',async()=>{
 const payload={title:'Team campus project',description:'Build a private collaborative campus tool.',category:'Academics',teamSize:2};
 assert.equal((await call('problems',admin,{...payload,teamSize:7})).status,400);
 const created=await call('problems',admin,payload);assert.equal(created.status,201);const p='problems/'+created.data.id;
 const a=await call(p+'/apply',builder1,{note:'I can develop the backend.'}),b=await call(p+'/apply',builder2,{note:'I can develop the frontend.'});
 assert.equal(a.status,201);assert.equal(b.status,201);
 assert.equal((await call(p,admin)).data.applications.find(x=>x.member===builder1.id).skills,'Node, SQLite');
 assert.equal((await call(p,stranger)).data.applications.length,0);
 assert.equal((await call(p+'/applications/'+a.data.id,admin,{decision:'accepted'})).status,200);
 assert.equal((await call(p,admin)).data.accepting,true);
 const third=await call(p+'/apply',stranger,{note:'I can help test the app.'});assert.equal(third.status,201);
 const decisions=await Promise.all([call(p+'/applications/'+b.data.id,admin,{decision:'accepted'}),call(p+'/applications/'+third.data.id,admin,{decision:'accepted'})]);
 assert.deepEqual(decisions.map(r=>r.status).sort(),[200,409]);
 const teammate=decisions[0].status===200?builder2:stranger,unaccepted=teammate===builder2?stranger:builder2,replacementId=teammate===builder2?b.data.id:third.data.id;
 assert.equal((await call(p,admin)).data.team.length,2);
 assert.equal((await call(p+'/remove/'+replacementId,builder1,{})).status,403);
 assert.equal((await call(p+'/remove/'+replacementId,outsider,{})).status,404);
 assert.equal((await call(p+'/remove/'+replacementId,admin,{})).status,200);
 assert.equal((await call(p,admin)).data.accepting,true);
 const reapplied=await call(p+'/apply',teammate,{note:'Renewed application to collaborate.'});assert.equal(reapplied.status,201);
 assert.equal((await call(p+'/applications/'+reapplied.data.id,admin,{decision:'accepted'})).status,200);
 assert.equal((await call(p+'/milestones',unaccepted,{title:'Unauthorized'})).status,403);
 assert.equal((await call(p+'/milestones',outsider,{title:'Unauthorized'})).status,404);
 assert.equal((await call(p+'/milestones',builder1,{title:'Build API',dueOn:'2027-02-30'})).status,400);
 assert.equal((await call(p+'/milestones',builder1,{title:'Build API',description:'X'.repeat(1001)})).status,400);
 const ms=await call(p+'/milestones',builder1,{title:'Build API',description:'Implement and test campus endpoints.',dueOn:'2027-01-15',org:'beta',author:outsider.id});assert.equal(ms.status,201);
 const mp=p+'/milestones/'+ms.data.id;
 const saved=(await call(p,admin)).data.milestones[0];
 assert.equal(saved.description,'Implement and test campus endpoints.');assert.equal(saved.due_on,'2027-01-15');assert.equal(saved.author_name,'builder1');
 assert.equal((await call(mp,unaccepted,{done:false,blocker:'Cannot edit'})).status,403);
 assert.equal((await call(mp,outsider,{done:false,blocker:'Cannot edit'})).status,404);
 assert.equal((await call(mp,teammate,{done:false,blocker:'Waiting for test data.',dueOn:'2027-01-16'})).status,200);
 assert.equal((await call(p,admin)).data.milestones[0].blocker,'Waiting for test data.');
 assert.equal((await call(mp,teammate,{done:true,blocker:'Still blocked'})).status,400);
 assert.equal((await call(p,unaccepted)).data.milestones.length,0);
 assert.equal((await call(p,teammate)).data.milestones.length,1);
 assert.equal((await call(p+'/milestones/'+ms.data.id,teammate,{done:'true'})).status,400);
 const submission={title:'Campus project',description:'Useful tool for campus operations.',url:'https://example.test/'};
 assert.equal((await call(p+'/submit',builder1,submission)).status,409);
 assert.equal((await call(p+'/milestones/'+ms.data.id,teammate,{done:true})).status,400);
 assert.equal((await call(p+'/milestones/'+ms.data.id,teammate,{done:true,blocker:''})).status,200);
 assert.equal((await call('projects',teammate)).data.items[0].milestone_done,1);
 assert.equal((await call('projects',unaccepted)).data.items.length,0);
 const submitted=await call(p+'/submit',builder1,submission);assert.equal(submitted.status,201);
 assert.equal((await call(p,admin)).data.reviewCriteria.length,5);
 assert.equal((await call(p,admin)).data.milestones[0].blocker,'');
 assert.equal((await call(mp,teammate,{done:false})).status,409);
 assert.equal((await call(p,teammate)).data.solutions.length,1);
 assert.equal((await call(p,unaccepted)).data.solutions.length,0);
 assert.equal((await call('reports',builder1)).status,403);
 const reports=await call('reports',faculty);assert.equal(reports.status,200);assert.equal(reports.data.reviewTotal,1);assert.equal(reports.data.contributors,2);
 assert.equal((await call('reports',outsider)).data.reviewTotal,0);
 assert.equal((await call(p+'/review/'+submitted.data.id,teammate,approval)).status,403);
 const rp=p+'/review/'+submitted.data.id;
 assert.equal((await call(rp,faculty,{decision:'approved',feedback:'All criteria checked.'})).status,400);
 assert.equal((await call(rp,faculty,{...approval,scorecard:{...passing,security:'revise'}})).status,400);
 assert.equal((await call(rp,faculty,{...approval,scorecard:{...passing,evil:'meets'}})).status,400);
 assert.equal((await call(rp,faculty,{...approval,scorecard:{...passing,security:'unknown'}})).status,400);
 assert.equal((await call(rp,outsider,approval)).status,404);
 assert.equal((await call(rp,faculty,{decision:'changes_requested',feedback:'Add accessibility tests before approval.',scorecard:{...passing,usability:'revise'}})).status,200);
 const rev=(await call(p,teammate)).data.solutions.find(x=>x.id===submitted.data.id);
 assert.equal(rev.scorecard.usability,'revise');assert.equal(rev.status,'changes_requested');assert.equal(rev.reviewed_at,clock);
 assert.equal((await call('tools',teammate)).data.items.length,0);
 const resub=await call(p+'/submit',builder1,submission);assert.equal(resub.status,201);
 assert.equal((await call(p+'/review/'+resub.data.id,faculty,approval)).status,200);
 const reviewed=(await call(p,admin)).data.solutions.find(x=>x.id===resub.data.id);
 assert.deepEqual(reviewed.scorecard,passing);
 const publicListing=(await call(p,unaccepted)).data.solutions;
 assert.equal(publicListing.length,1);assert.equal(publicListing[0].assessmentVisible,false);assert.equal(publicListing[0].scorecard,null);assert.equal(publicListing[0].feedback,'');
 assert.equal((await call(rp,faculty,approval)).status,409);
 assert.equal((await call('tools',builder2)).data.items.length,1);
 assert.equal((await call(p+'/milestones/'+ms.data.id,teammate,{done:false})).status,409);
});
test('legacy migration, online WAL backup, isolated restore and operator recovery',async()=>{
 const dir=mkdtempSync(join(tmpdir(),'blynx-test-')),file=join(dir,'live.sqlite'),backups=join(dir,'backups');mkdirSync(backups);
 let live,restored;
 try{
  const legacy=new DatabaseSync(file);legacy.exec("CREATE TABLE institutes(id TEXT PRIMARY KEY,name TEXT NOT NULL,slug TEXT NOT NULL UNIQUE); CREATE TABLE members(id TEXT PRIMARY KEY,org TEXT NOT NULL REFERENCES institutes(id),email TEXT NOT NULL,name TEXT NOT NULL,role TEXT NOT NULL,password TEXT NOT NULL,active INTEGER NOT NULL DEFAULT 1,UNIQUE(org,email),UNIQUE(org,id)); CREATE TABLE problems(id TEXT PRIMARY KEY,org TEXT NOT NULL,owner TEXT NOT NULL,title TEXT NOT NULL,description TEXT NOT NULL,category TEXT NOT NULL,status TEXT NOT NULL DEFAULT 'open',created INTEGER NOT NULL,UNIQUE(org,id));");legacy.close();
  live=openDb(file);const id=randomUUID(),hash=await passwordHash(pw);
  live.prepare('INSERT INTO institutes VALUES(?,?,?)').run('legacy','Legacy institute','legacy');
  live.prepare('INSERT INTO members(id,org,email,name,role,password) VALUES(?,?,?,?,?,?)').run(id,'legacy','admin@example.test','Legacy Admin','admin',hash);
  live.prepare('INSERT INTO problems(id,org,owner,title,description,category,created) VALUES(?,?,?,?,?,?,?)').run(randomUUID(),'legacy',id,'Legacy problem','Old description','Other',Date.now());
  assert.equal(live.prepare('SELECT team_size FROM problems').get().team_size,1);
  live.prepare('INSERT INTO sessions VALUES(?,?,?,?,?)').run(digest(token()),'legacy',id,token(),Date.now()+100000);
  const path=await createBackup(file,backups);assert.ok(verifyDatabase(path));
  restored=openDb(path);assert.equal(restored.prepare('SELECT count(*) n FROM problems').get().n,1);
  assert.equal(restored.prepare('SELECT count(*) n FROM sessions').get().n,1);
  restored.close();restored=null;
  const next=token();await resetAdmin({database:path,slug:'legacy',email:'admin@example.test',password:next});
  restored=openDb(path);assert.equal(restored.prepare('SELECT count(*) n FROM sessions').get().n,0);assert.ok(await verifyPassword(next,restored.prepare('SELECT password FROM members').get().password));
  assert.equal(live.prepare('SELECT count(*) n FROM sessions').get().n,1);
  assert.ok(await verifyPassword(pw,live.prepare('SELECT password FROM members').get().password));
  const cleanPath=await restoreBackup(path,backups),clean=new DatabaseSync(cleanPath,{readOnly:true});
  try{assert.equal(clean.prepare('SELECT count(*) n FROM sessions').get().n,0);assert.equal(clean.prepare('SELECT count(*) n FROM problems').get().n,1);assert.ok(verifyDatabase(cleanPath));}finally{clean.close();}
  await assert.rejects(resetAdmin({database:path,slug:'wrong',email:'admin@example.test',password:next}),/No eligible/);
 }finally{restored?.close();live?.close();rmSync(dir,{recursive:true,force:true});}
});

test('v0.3 additive migration preserves legacy milestone and solution rows',async()=>{
 const dir=mkdtempSync(join(tmpdir(),'blynx-v03-')), file=join(dir,'legacy.sqlite');
 try{
  let legacy=openDb(file);
  const mid=randomUUID(),pid=randomUUID(),ms=randomUUID(),sid=randomUUID();
  legacy.prepare('INSERT INTO institutes VALUES(?,?,?)').run('old','Old demo','old');
  legacy.prepare('INSERT INTO members(id,org,email,name,role,password) VALUES(?,?,?,?,?,?)').run(mid,'old','student@example.test','Synthetic student','student',await passwordHash(pw));
  legacy.prepare('INSERT INTO problems(id,org,owner,title,description,category,created) VALUES(?,?,?,?,?,?,?)').run(pid,'old',mid,'Legacy problem','Legacy synthetic example.','Other',1);
  legacy.prepare('INSERT INTO milestones(id,org,problem,author,title,done,created) VALUES(?,?,?,?,?,?,?)').run(ms,'old',pid,mid,'Legacy milestone',1,1);
  legacy.prepare('INSERT INTO solutions(id,org,problem,author,title,description,url,status,feedback,created) VALUES(?,?,?,?,?,?,?,?,?,?)').run(sid,'old',pid,mid,'Legacy solution','Legacy synthetic example.','https://example.test','approved','Old feedback',1);
  for(const [table,cols] of [['milestones',['description','due_on','blocker']],['solutions',['scorecard','reviewed_at']]])for(const col of cols)legacy.exec('ALTER TABLE '+table+' DROP COLUMN '+col);
  legacy.close();legacy=openDb(file);
  try{
   const m=legacy.prepare('SELECT * FROM milestones WHERE id=?').get(ms),s=legacy.prepare('SELECT * FROM solutions WHERE id=?').get(sid);
   assert.equal(m.done,1);assert.equal(m.title,'Legacy milestone');assert.equal(m.description,'');assert.equal(m.due_on,'');assert.equal(m.blocker,'');
   assert.equal(s.feedback,'Old feedback');assert.equal(s.status,'approved');assert.equal(s.scorecard,'');assert.equal(s.reviewed_at,null);
   assert.deepEqual(legacy.prepare('PRAGMA foreign_key_check').all(),[]);
  }finally{legacy.close();}
 }finally{rmSync(dir,{recursive:true,force:true});}
});
