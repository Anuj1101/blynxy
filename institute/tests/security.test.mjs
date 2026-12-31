import {test,before,after} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {openDb,passwordHash,token,digest} from '../db.mjs';
import {createApp} from '../server.mjs';
let server,db,origin,admin,other,student,student2,faculty,pid,appId,solutionId;
let clock=Date.now();
const pw=token();
const passing={functionality:'meets',security:'meets',usability:'meets',maintainability:'meets',documentation:'meets'};
const approval={decision:'approved',feedback:'All criteria have been checked.',scorecard:passing};
async function request(path,session=null,data=undefined,opts={}){
 const headers={...(data!==undefined?{'Content-Type':'application/json',Origin:origin}:{}),...(session?{Cookie:session.cookie,'X-CSRF-Token':session.csrf}:{}),...opts.headers};
 const r=await fetch(origin+'/api/'+path,{method:opts.method||(data!==undefined?'POST':'GET'),headers,...(data!==undefined?{body:JSON.stringify(data)}:{})});
 return {status:r.status,data:await r.json(),headers:r.headers};
}
async function login(e,slug='alpha',pass=pw){const r=await request('login',null,{email:e,institute:slug,password:pass});assert.equal(r.status,200);const cookie=r.headers.get('set-cookie');return {...r.data,cookie:cookie.split(';')[0],setCookie:cookie};}
before(async()=>{
 db=openDb(':memory:');const pass=await passwordHash(pw);const insert=db.prepare('INSERT INTO members(id,org,email,name,role,password) VALUES(?,?,?,?,?,?)');
 for(const org of ['alpha','beta']){db.prepare('INSERT INTO institutes VALUES(?,?,?)').run(org,org+' institute',org);for(const [email,name,role] of [['admin@example.test','Admin','admin'],['student@example.test','Student','student'],['student2@example.test','Student Two','student'],['faculty@example.test','Faculty','faculty']])insert.run(randomUUID(),org,email,name,role,pass);}
 const temp=await new Promise(resolve=>{const s=createApp({db,origin:'http://127.0.0.1:3000',now:()=>clock});s.listen(0,'127.0.0.1',()=>resolve(s));});
 const port=temp.address().port;await new Promise(r=>temp.close(r));origin='http://127.0.0.1:'+port;server=createApp({db,origin,now:()=>clock});await new Promise(r=>server.listen(port,'127.0.0.1',r));
 admin=await login('admin@example.test');other=await login('admin@example.test','beta');student=await login('student@example.test');student2=await login('student2@example.test');faculty=await login('faculty@example.test');
});
after(async()=>{await new Promise(r=>server.close(r));db.close()});
test('anonymous routes denied, safe response headers, session cookie',async()=>{
 assert.equal((await request('problems')).status,401);assert.match(admin.setCookie,/HttpOnly/);assert.match(admin.setCookie,/SameSite=Strict/);
 const r=await fetch(origin+'/');assert.equal(r.status,200);assert.match(r.headers.get('content-security-policy'),/frame-ancestors 'none'/);assert.equal(r.headers.get('x-content-type-options'),'nosniff');
 assert.equal((await fetch(origin+'/db.mjs')).status,404);
});
test('locally hosted fonts are allowlisted static assets, with no public filesystem access',async()=>{
 for(const name of ['barlow-condensed-bold.ttf','ibm-plex-sans-regular.ttf','ibm-plex-sans-bold.ttf']){
  const r=await fetch(origin+'/fonts/'+name);assert.equal(r.status,200);assert.equal(r.headers.get('content-type'),'font/ttf');
  const b=Buffer.from(await r.arrayBuffer());assert.equal(b.readUInt32BE(0),0x00010000);assert.ok(b.length>10000);
  assert.match(r.headers.get('cache-control'),/public, max-age=/);
 }
 assert.equal((await fetch(origin+'/fonts/does-not-exist.ttf')).status,404);
 assert.equal((await fetch(origin+'/fonts/barlow-OFL.txt')).status,404);
});
test('production cookie mode rejects HTTP origin',()=>assert.throws(()=>createApp({db,origin,secureCookie:true}),/HTTPS/));
test('invalid credentials and malformed requests fail securely',async()=>{
 assert.equal((await request('login',null,{email:'unknown@example.test',institute:'alpha',password:pw})).status,401);
 assert.equal((await request('login',null,{email:'admin@example.test',institute:'alpha',password:'wrongpassword123'})).status,401);
 assert.equal((await request('login',null,{email:'admin@example.test',institute:'alpha',password:pw},{headers:{Origin:'https://evil.example'}})).status,403);
 assert.equal((await request('problems',admin,{title:'x'})).status,400);
 const r=await fetch(origin+'/api/problems',{method:'POST',headers:{Origin:origin,Cookie:admin.cookie,'X-CSRF-Token':admin.csrf,'Content-Type':'text/plain'},body:'x'});assert.equal(r.status,415);
});
test('CSRF rejected and immutable institute ownership',async()=>{
 const payload={title:'Campus tool challenge',description:'Build a useful campus tool for students.',category:'Academics',org:'beta',owner:other.id,status:'published'};
 assert.equal((await request('problems',admin,payload,{headers:{'X-CSRF-Token':'bad'}})).status,403);
 assert.equal((await request('problems',admin,payload,{headers:{Origin:'https://evil.example'}})).status,403);
 const r=await request('problems',admin,payload);assert.equal(r.status,201);pid=r.data.id;
 const p=(await request('problems/'+pid,admin)).data.problem;assert.equal(p.org,'alpha');assert.equal(p.owner,admin.id);assert.equal(p.status,'open');
});
test('tenant separation on listings, objects and mutation',async()=>{
 assert.equal((await request('problems',other)).data.total,0);assert.equal((await request('overview',other)).data.total,0);
 assert.equal((await request('problems/'+pid,other)).status,404);
 assert.equal((await request('problems/'+pid+'/apply',other,{note:'I want to build the tool'})).status,404);
 assert.equal((await request('problems?q='+encodeURIComponent("' OR 1=1 --"),other)).data.total,0);
 assert.equal((await request('admin/audit',other)).data.items.length,0);
});
test('invite role restrictions, hashing, single use, expiry and role assignment',async()=>{
 assert.equal((await request('invites',student,{email:'join@example.test',role:'student'})).status,403);
 assert.equal((await request('invites',admin,{email:'join@example.test',role:'admin'})).status,400);
 const r=await request('invites',admin,{email:'join@example.test',role:'student'});assert.equal(r.status,201);assert.ok(!db.prepare('SELECT hash FROM invites').all().some(x=>x.hash===r.data.code));
 const b={code:r.data.code,name:'New member',password:pw,email:'fake@example.test',role:'admin',org:'beta'};
 const joined=await request('join',null,b);assert.equal(joined.status,201);assert.equal(joined.data.role,'student');assert.equal(joined.data.email,'join@example.test');assert.equal(joined.data.slug,'alpha');
 assert.equal((await request('join',null,b)).status,400);
 const exp=await request('invites',admin,{email:'expired@example.test',role:'faculty'});db.prepare('UPDATE invites SET expires=? WHERE hash=?').run(clock-1,digest(exp.data.code));
 assert.equal((await request('join',null,{...b,code:exp.data.code})).status,400);
});
test('applications restricted, private proposals and reviewer decisions',async()=>{
 const b={note:'I can implement this project with tests.'};
 assert.equal((await request('problems/'+pid+'/apply',faculty,b)).status,403);
 const r=await request('problems/'+pid+'/apply',student,b);assert.equal(r.status,201);appId=r.data.id;
 assert.equal((await request('problems/'+pid+'/apply',student,b)).status,409);
 assert.equal((await request('problems/'+pid,student2)).data.applications.length,0);
 assert.equal((await request('problems/'+pid,admin)).data.applications.length,1);
 assert.equal((await request('problems/'+pid+'/applications/'+appId,student2,{decision:'accepted'})).status,403);
 const a2=await request('problems/'+pid+'/apply',student2,b);assert.equal(a2.status,201);
 const results=await Promise.all([request('problems/'+pid+'/applications/'+appId,admin,{decision:'accepted'}),request('problems/'+pid+'/applications/'+a2.data.id,admin,{decision:'accepted'})]);
 assert.deepEqual(results.map(x=>x.status).sort(),[200,409]);
 const accepted=db.prepare("SELECT member FROM applications WHERE org='alpha' AND problem=? AND status='accepted'").all(pid);assert.equal(accepted.length,1);
 if(accepted[0].member===student2.id){[student,student2]=[student2,student];}
 assert.equal((await request('problems/'+pid,admin)).data.problem.status,'building');
});
test('solution submissions, URL validation, review and published library',async()=>{
 const b={title:'Campus Connect',description:'A complete tool supporting student collaboration.',url:'https://example.test/tool'};
 assert.equal((await request('problems/'+pid+'/submit',student2,b)).status,403);
 assert.equal((await request('problems/'+pid+'/submit',student,{...b,url:'javascript:alert(1)'})).status,400);
 assert.equal((await request('problems/'+pid+'/submit',student,{...b,url:'https://user:pass@example.test'})).status,400);
 const r=await request('problems/'+pid+'/submit',student,b);assert.equal(r.status,201);solutionId=r.data.id;
 assert.equal((await request('tools',student)).data.items.length,0);assert.equal((await request('problems/'+pid,student2)).data.solutions.length,0);
 assert.equal((await request('problems/'+pid+'/review/'+solutionId,other,approval)).status,404);
 assert.equal((await request('problems/'+pid+'/review/'+solutionId,student,approval)).status,403);
 assert.equal((await request('problems/'+pid+'/review/'+solutionId,admin,{decision:'changes_requested'})).status,400);
 assert.equal((await request('problems/'+pid+'/review/'+solutionId,faculty,{decision:'changes_requested',feedback:'Please add documentation.',scorecard:{...passing,documentation:'revise'}})).status,200);
 const again=await request('problems/'+pid+'/submit',student,b);assert.equal(again.status,201);
 assert.equal((await request('problems/'+pid+'/review/'+again.data.id,admin,approval)).status,200);
 assert.equal((await request('tools',student2)).data.items.length,1);assert.equal((await request('tools',other)).data.items.length,0);
 assert.equal((await request('problems/'+pid,admin)).data.problem.status,'published');
});
test('member lifecycle is tenant-scoped and revokes live sessions',async()=>{
 assert.equal((await request('admin/members',student)).status,403);
 assert.equal((await request('admin/members',admin)).data.items.every(x=>!('password' in x)),true);
 assert.equal((await request('admin/members/'+student2.id,other,{active:false})).status,404);
 assert.equal((await request('admin/members/'+admin.id,admin,{active:false})).status,403);
 assert.equal((await request('admin/members/'+student2.id,admin,{active:false})).status,200);
 assert.equal((await request('me',student2)).status,401);
 assert.equal((await request('admin/members/'+student2.id,admin,{active:true})).status,200);
 assert.equal((await request('me',student2)).status,401);
});
test('password change verifies old password and revokes all sessions',async()=>{
 const old=await login('faculty@example.test'),next=token();
 assert.equal((await request('password',faculty,{current:'wrong-password',next})).status,403);
 assert.equal((await request('password',faculty,{current:pw,next})).status,200);
 assert.equal((await request('me',faculty)).status,401);assert.equal((await request('me',old)).status,401);
 assert.equal((await request('login',null,{email:'faculty@example.test',institute:'alpha',password:pw})).status,401);
 const newLogin=await login('faculty@example.test','alpha',next);assert.equal((await request('me',newLogin)).status,200);
});
test('audit access, logout revocation, session expiry and disabled member',async()=>{
 assert.equal((await request('admin/audit',student)).status,403);assert.ok((await request('admin/audit',admin)).data.items.length>=5);
 assert.equal((await request('logout',student,{})).status,200);assert.equal((await request('me',student)).status,401);
 db.prepare('UPDATE members SET active=0 WHERE id=?').run(student2.id);assert.equal((await request('me',student2)).status,401);
 clock+=11*60*60*1000;assert.equal((await request('me',admin)).status,401);
});
test('schema rejects cross-tenant foreign keys',()=>assert.throws(()=>db.prepare('INSERT INTO problems(id,org,owner,title,description,category,created) VALUES(?,?,?,?,?,?,?)').run(randomUUID(),'beta',admin.id,'x','x','Other',clock),/FOREIGN KEY/));
