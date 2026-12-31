import http from 'node:http';
import { readFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { openDb, token, digest, passwordHash, verifyPassword, transaction } from './db.mjs';

const categories=['Campus operations','Academics','Student life','Accessibility','Developer tools','Other'];
const states=['open','building','review','published'];
// Versioned review criteria. A decision records each criterion plus feedback, not a certification.
const reviewCriteria=[
  {key:'functionality',label:'Functionality',description:'Solves the posted problem and core workflows work.'},
  {key:'security',label:'Security & privacy',description:'Access controls and data handling have been checked.'},
  {key:'usability',label:'Usability & accessibility',description:'Clear, keyboard-friendly interface on relevant devices.'},
  {key:'maintainability',label:'Maintainability',description:'Code, ownership and handover are understandable.'},
  {key:'documentation',label:'Documentation',description:'Setup, usage, limitations and testing evidence are provided.'}
];
const TEN_HOURS=10*60*60*1000;
const dummyHash='00000000000000000000000000000000:'+ '00'.repeat(64);
const assets = new Map([['/',['index.html','text/html; charset=utf-8']],['/app.js',['app.js','text/javascript; charset=utf-8']],['/style.css',['style.css','text/css; charset=utf-8']],['/fonts/barlow-condensed-bold.ttf',['fonts/barlow-condensed-bold.ttf','font/ttf']],['/fonts/ibm-plex-sans-regular.ttf',['fonts/ibm-plex-sans-regular.ttf','font/ttf']],['/fonts/ibm-plex-sans-bold.ttf',['fonts/ibm-plex-sans-bold.ttf','font/ttf']]].map(([k,[f,t]])=>[k,[readFileSync(new URL('./public/'+f,import.meta.url)),t]]));
class ApiError extends Error {constructor(status,message){super(message);this.status=status;}}
const fail=(code,msg)=>{throw new ApiError(code,msg)};
const str=(v,label,min,max)=>{if(typeof v!=='string'||v.trim().length<min||v.trim().length>max||/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(v))fail(400,'Invalid '+label);return v.trim()};
const email=v=>{const x=str(v,'email',5,254).toLowerCase();if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(x))fail(400,'Invalid email');return x};
const password=v=>{if(typeof v!=='string'||v.length<12||v.length>128)fail(400,'Password must contain 12–128 characters');return v};
const choice=(v,options,label)=>{if(!options.includes(v))fail(400,'Invalid '+label);return v};
const link=v=>{let u;try{u=new URL(str(v,'tool URL',8,2048));}catch{fail(400,'Invalid tool URL')};if(u.protocol!=='https:'||u.username||u.password||!u.hostname.includes('.'))fail(400,'Use a public HTTPS URL without credentials');return u.href};
const id=()=>randomUUID();
const integer=(v,label,min,max)=>{if(!Number.isInteger(v)||v<min||v>max)fail(400,'Invalid '+label);return v};
const dueDate=v=>{
  if(v==='')return '';
  if(typeof v!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(v))fail(400,'Use a valid due date.');
  const d=new Date(v+'T00:00:00.000Z');
  if(!Number.isFinite(d.getTime())||d.toISOString().slice(0,10)!==v||v<'2000-01-01'||v>'2100-12-31')fail(400,'Use a valid due date from 2000 to 2100.');
  return v;
};
const scorecard=v=>{
  if(!v||typeof v!=='object'||Array.isArray(v)||Object.keys(v).length!==reviewCriteria.length)fail(400,'Assess every review criterion.');
  return Object.fromEntries(reviewCriteria.map(c=>[c.key,choice(v[c.key],['meets','revise','not_assessed'],c.label)]));
};
const getCookie=req=>{const raw=req.headers.cookie||'';const match=raw.match(/(?:^|;\s*)bx_session=([A-Za-z0-9_-]{43})(?:;|$)/);return match?.[1]};
async function body(req){
  if(!/^application\/json(?:\s*;|$)/i.test(req.headers['content-type']||''))fail(415,'Expected application/json');
  const chunks=[];let size=0;
  for await(const chunk of req){size+=chunk.length;if(size>16384)fail(413,'Request too large');chunks.push(chunk);}
  let data;try{data=JSON.parse(Buffer.concat(chunks).toString('utf8'))}catch{fail(400,'Invalid JSON')};if(!data||Array.isArray(data)||typeof data!=='object')fail(400,'Expected an object');return data;
}
export function createApp({db,origin,secureCookie=false,now=Date.now,verifyLogin=verifyPassword}){
  if(!origin||new URL(origin).origin!==origin)throw Error('APP_ORIGIN must be an exact origin, without trailing slash.');
  if(secureCookie&&!origin.startsWith('https://'))throw Error('Production requires HTTPS APP_ORIGIN.');
  const q=(sql,...args)=>db.prepare(sql).get(...args);
  const list=(sql,...args)=>db.prepare(sql).all(...args);
  const run=(sql,...args)=>db.prepare(sql).run(...args);
  const limits=new Map();
  let passwordWork=0;
  async function passwordJob(fn){if(passwordWork>=4)fail(429,'Authentication busy. Try again shortly.');passwordWork++;try{return await fn()}finally{passwordWork--}}
  function limit(key,max,period){
    const t=now();if(limits.size>=10000){for(const [k,v] of limits)if(v.until<=t)limits.delete(k);if(limits.size>=10000&&!limits.has(key))fail(429,'Too many requests');}
    let entry=limits.get(key);if(!entry||entry.until<=t){entry={count:0,until:t+period};limits.set(key,entry);}
    if(++entry.count>max)fail(429,'Too many requests. Try again later.');
  }
  function auth(req){const raw=getCookie(req);if(!raw)return null;return q('SELECT m.id,m.org,m.name,m.email,m.role,i.name institute,i.slug,s.csrf,s.hash session FROM sessions s JOIN members m ON s.org=m.org AND s.member=m.id JOIN institutes i ON m.org=i.id WHERE s.hash=? AND s.expires>? AND m.active=1',digest(raw),now());}
  function profile(m){return {id:m.id,name:m.name,email:m.email,role:m.role,institute:m.institute,slug:m.slug,csrf:m.csrf}}
  function cookie(res,value,age){res.setHeader('Set-Cookie','bx_session='+value+'; Path=/; HttpOnly; SameSite=Strict; Max-Age='+age+(secureCookie?'; Secure':''));}
  function session(res,m,req){const old=getCookie(req);const raw=token();const csrf=token();transaction(db,()=>{const fresh=q('SELECT password,active,auth_version FROM members WHERE org=? AND id=?',m.org,m.id);if(!fresh?.active||fresh.password!==m.password||fresh.auth_version!==m.auth_version)fail(401,'Incorrect institute, email or password.');run('DELETE FROM sessions WHERE expires<=?',now());if(old)run('DELETE FROM sessions WHERE hash=?',digest(old));run('INSERT INTO sessions VALUES(?,?,?,?,?)',digest(raw),m.org,m.id,csrf,now()+TEN_HOURS);});cookie(res,raw,TEN_HOURS/1000);return {...profile(m),csrf}}
  function audit(m,action,target){run('INSERT INTO audit(org,actor,action,target,created) VALUES(?,?,?,?,?)',m.org,m.id,action,target,now())}
  function problem(m,pid){const p=q('SELECT p.*,m.name owner_name FROM problems p JOIN members m ON m.org=p.org AND m.id=p.owner WHERE p.org=? AND p.id=?',m.org,pid);if(!p)fail(404,'Problem not found');return p;}
  function reviewer(m,p){return p.owner===m.id||m.role==='admin'||m.role==='faculty'}
  function json(res,status,data){res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});res.end(JSON.stringify(data));}
  const server=http.createServer(async(req,res)=>{
    res.setHeader('Content-Security-Policy',"default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; img-src 'self' data:; font-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'");
    res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('X-Frame-Options','DENY');res.setHeader('Referrer-Policy','no-referrer');res.setHeader('Permissions-Policy','camera=(), microphone=(), geolocation=()');
    if(secureCookie)res.setHeader('Strict-Transport-Security','max-age=31536000');
    try{
      const url=new URL(req.url,origin),path=url.pathname,method=req.method;
      if(method==='GET'&&path==='/healthz'){q('SELECT 1');return json(res,200,{ok:true});}
      if(method==='GET'&&assets.has(path)){const [data,type]=assets.get(path);res.writeHead(200,{'Content-Type':type,'Cache-Control':type==='font/ttf'?'public, max-age=86400':'no-cache'});return res.end(data);}
      if(!path.startsWith('/api/'))fail(404,'Not found');
      if(!['GET','POST'].includes(method))fail(405,'Method not allowed');
      if(method==='POST'&&req.headers.origin!==origin)fail(403,'Origin not allowed');
      let m=auth(req);
      async function authenticatedBody(){const data=await body(req);const fresh=auth(req);if(!fresh||fresh.session!==m.session||fresh.org!==m.org||fresh.id!==m.id||fresh.role!==m.role||fresh.csrf!==m.csrf)fail(401,'Sign in required.');m=fresh;return data;}
      if(method==='POST'&&path==='/api/login'){
        limit('login-ip:'+req.socket.remoteAddress,100,600000);
        const b=await body(req),e=email(b.email),pw=password(b.password),slug=str(b.institute,'institute code',2,80).toLowerCase();
        limit('login-account:'+slug+':'+digest(e),8,600000);
        const member=q('SELECT m.*,i.name institute,i.slug FROM members m JOIN institutes i ON m.org=i.id WHERE m.email=? AND i.slug=? AND m.active=1',e,slug);
        const match=await passwordJob(()=>verifyLogin(pw,member?.password||dummyHash));
        if(!member||!match)fail(401,'Incorrect institute, email or password.');
        return json(res,200,session(res,member,req));
      }
      if(method==='POST'&&path==='/api/join'){
        limit('join:'+req.socket.remoteAddress,60,600000);
        const b=await body(req),raw=str(b.code,'invite code',43,43),name=str(b.name,'name',2,80),pw=password(b.password);
        const inv=q('SELECT * FROM invites WHERE hash=? AND used=0 AND expires>?',digest(raw),now());if(!inv)fail(400,'Invite is invalid or expired.');
        if(q('SELECT 1 FROM members WHERE org=? AND email=?',inv.org,inv.email))fail(409,'Account already exists.');
        const pass=await passwordJob(()=>passwordHash(pw)),mid=id();
        transaction(db,()=>{const changed=run('UPDATE invites SET used=1 WHERE hash=? AND used=0 AND expires>?',digest(raw),now());if(changed.changes!==1)fail(400,'Invite is invalid or expired.');if(q('SELECT 1 FROM members WHERE org=? AND email=?',inv.org,inv.email))fail(409,'Account already exists.');run('INSERT INTO members(id,org,email,name,role,password) VALUES(?,?,?,?,?,?)',mid,inv.org,inv.email,name,inv.role,pass);});
        const member=q('SELECT m.*,i.name institute,i.slug FROM members m JOIN institutes i ON m.org=i.id WHERE m.id=?',mid);
        return json(res,201,session(res,member,req));
      }
      if(method==='POST'&&path==='/api/recover'){
        limit('recover-ip:'+req.socket.remoteAddress,40,600000);
        const b=await body(req),raw=str(b.code,'recovery code',43,43),next=password(b.password),hash=digest(raw);
        limit('recover-code:'+hash,5,600000);
        const rec=q('SELECT r.*,m.password FROM recovery r JOIN members m ON m.org=r.org AND m.id=r.member WHERE r.hash=? AND r.expires>? AND m.active=1 AND m.role!=\'admin\'',hash,now());
        if(!rec)fail(400,'Recovery code is invalid or expired.');
        const ph=await passwordJob(()=>passwordHash(next));
        transaction(db,()=>{
          const current=q('SELECT r.*,m.password FROM recovery r JOIN members m ON m.org=r.org AND m.id=r.member WHERE r.hash=? AND r.expires>? AND m.active=1 AND m.role!=\'admin\'',hash,now());
          if(!current||current.password!==rec.password)fail(400,'Recovery code is invalid or expired.');
          run('UPDATE members SET password=?,auth_version=auth_version+1 WHERE org=? AND id=?',ph,rec.org,rec.member);
          run('DELETE FROM recovery WHERE org=? AND member=?',rec.org,rec.member);
          run('DELETE FROM sessions WHERE org=? AND member=?',rec.org,rec.member);
          audit({org:rec.org,id:rec.member},'password.recovered',rec.member);
        });
        cookie(res,'',0);return json(res,200,{ok:true});
      }
      if(!m)fail(401,'Sign in required.');
      if(method==='POST'){
        if(req.headers['x-csrf-token']!==m.csrf)fail(403,'CSRF validation failed');
        limit('write:'+m.id,120,60000);
      }
      if(method==='GET'&&path==='/api/me')return json(res,200,profile(m));
      if(method==='POST'&&path==='/api/logout'){run('DELETE FROM sessions WHERE hash=?',m.session);cookie(res,'',0);return json(res,200,{ok:true});}
      if(method==='POST'&&path==='/api/password'){
        const b=await authenticatedBody(),current=password(b.current),next=password(b.next);
        limit('password:'+m.id,5,600000);
        const stored=q('SELECT password FROM members WHERE org=? AND id=? AND active=1',m.org,m.id);
        if(!stored||!await passwordJob(()=>verifyPassword(current,stored.password)))fail(403,'Current password is incorrect.');
        if(current===next)fail(400,'Choose a different password.');
        const ph=await passwordJob(()=>passwordHash(next));
        transaction(db,()=>{if(!auth(req))fail(401,'Sign in required.');const result=run('UPDATE members SET password=?,auth_version=auth_version+1 WHERE org=? AND id=? AND password=? AND active=1',ph,m.org,m.id,stored.password);if(result.changes!==1)fail(409,'Account changed. Please sign in again.');run('DELETE FROM sessions WHERE org=? AND member=?',m.org,m.id);run('DELETE FROM recovery WHERE org=? AND member=?',m.org,m.id);audit(m,'password.changed',m.id);});
        cookie(res,'',0);return json(res,200,{ok:true});
      }
      if(method==='GET'&&path==='/api/admin/members'){
        if(m.role!=='admin')fail(403,'Admin permission required.');
        const page=Number(url.searchParams.get('page')||1);if(!Number.isInteger(page)||page<1||page>10000)fail(400,'Invalid page');
        return json(res,200,{items:list('SELECT id,name,email,role,active FROM members WHERE org=? ORDER BY name,id LIMIT 50 OFFSET ?',m.org,(page-1)*50),total:q('SELECT count(*) total FROM members WHERE org=?',m.org).total,page});
      }
      const memberMatch=path.match(/^\/api\/admin\/members\/([a-f0-9-]{36})$/);
      if(method==='POST'&&memberMatch){
        if(m.role!=='admin')fail(403,'Admin permission required.');
        const b=await authenticatedBody();if(typeof b.active!=='boolean')fail(400,'Invalid member state');
        const target=q('SELECT id,role FROM members WHERE org=? AND id=?',m.org,memberMatch[1]);if(!target)fail(404,'Member not found');
        if(target.role==='admin')fail(403,'Administrator accounts require operator management.');
        transaction(db,()=>{run('UPDATE members SET active=?,auth_version=auth_version+1 WHERE org=? AND id=?',Number(b.active),m.org,target.id);if(!b.active){run('DELETE FROM sessions WHERE org=? AND member=?',m.org,target.id);run('DELETE FROM recovery WHERE org=? AND member=?',m.org,target.id);}audit(m,b.active?'member.reactivated':'member.suspended',target.id)});
        return json(res,200,{ok:true});
      }
      const recoveryMatch=path.match(/^\/api\/admin\/members\/([a-f0-9-]{36})\/recovery$/);
      if(method==='POST'&&recoveryMatch){
        if(m.role!=='admin')fail(403,'Admin permission required.');
        await authenticatedBody();
        const target=q("SELECT id FROM members WHERE org=? AND id=? AND active=1 AND role!='admin'",m.org,recoveryMatch[1]);
        if(!target)fail(404,'Eligible member not found');
        limit('recovery-issue:'+m.id,15,600000);
        const raw=token(),expires=now()+30*60000;
        transaction(db,()=>{run('DELETE FROM recovery WHERE org=? AND member=?',m.org,target.id);run('DELETE FROM recovery WHERE expires<=?',now());run('INSERT INTO recovery VALUES(?,?,?,?)',digest(raw),m.org,target.id,expires);audit(m,'recovery.issued',target.id)});
        return json(res,201,{code:raw,expires});
      }
      if(method==='GET'&&path==='/api/profile'){
        return json(res,200,q('SELECT bio,skills,portfolio FROM developer_profiles WHERE org=? AND member=?',m.org,m.id)||{bio:'',skills:'',portfolio:''});
      }
      if(method==='POST'&&path==='/api/profile'){
        const b=await authenticatedBody();
        if(m.role!=='student')fail(403,'Student permission required.');
        const bio=str(b.bio??'','bio',0,500),skills=str(b.skills??'','skills',0,200),portfolio=b.portfolio?link(b.portfolio):'';
        transaction(db,()=>{run('INSERT INTO developer_profiles VALUES(?,?,?,?,?) ON CONFLICT(org,member) DO UPDATE SET bio=excluded.bio,skills=excluded.skills,portfolio=excluded.portfolio',m.org,m.id,bio,skills,portfolio);audit(m,'profile.updated',m.id)});
        return json(res,200,{ok:true});
      }
      if(method==='GET'&&path==='/api/projects'){
        return json(res,200,{items:list("SELECT p.*,m.name owner_name,(SELECT count(*) FROM milestones ms WHERE ms.org=p.org AND ms.problem=p.id) milestone_total,(SELECT count(*) FROM milestones ms WHERE ms.org=p.org AND ms.problem=p.id AND ms.done=1) milestone_done FROM problems p JOIN members m ON m.org=p.org AND m.id=p.owner WHERE p.org=? AND (p.owner=? OR EXISTS(SELECT 1 FROM applications a WHERE a.org=p.org AND a.problem=p.id AND a.member=? AND a.status='accepted')) ORDER BY p.created DESC LIMIT 100",m.org,m.id,m.id)});
      }
      if(method==='GET'&&path==='/api/reports'){
        if(!['admin','faculty'].includes(m.role))fail(403,'Faculty or admin permission required.');
        return json(res,200,{
          categories:list("SELECT category,count(*) total,count(CASE WHEN status='published' THEN 1 END) published FROM problems WHERE org=? GROUP BY category ORDER BY category",m.org),
          reviewTotal:q("SELECT count(*) total FROM problems WHERE org=? AND status='review'",m.org).total,
          reviewQueue:list("SELECT p.id,p.title,p.category,p.status,p.created,m.name owner_name FROM problems p JOIN members m ON m.org=p.org AND m.id=p.owner WHERE p.org=? AND p.status='review' ORDER BY p.created LIMIT 100",m.org),
          contributors:q("SELECT count(DISTINCT a.member) total FROM applications a JOIN members m ON m.org=a.org AND m.id=a.member WHERE a.org=? AND a.status='accepted' AND m.active=1",m.org).total,
          milestoneCounts:q("SELECT count(*) total,count(CASE WHEN done=1 THEN 1 END) done FROM milestones WHERE org=?",m.org)
        });
      }
      if(method==='GET'&&path==='/api/overview'){
        const counts=q("SELECT count(*) total,count(CASE WHEN status='open' THEN 1 END) open,count(CASE WHEN status='building' THEN 1 END) building,count(CASE WHEN status='review' THEN 1 END) review,count(CASE WHEN status='published' THEN 1 END) published FROM problems WHERE org=?",m.org);
        return json(res,200,{...counts,members:q('SELECT count(*) total FROM members WHERE org=? AND active=1',m.org).total});
      }
      if(method==='GET'&&path==='/api/problems'){
        const search=str(url.searchParams.get('q')||'','search',0,100),status=url.searchParams.get('status')||'',page=Number(url.searchParams.get('page')||1);
        if(status&&!states.includes(status)||!Number.isInteger(page)||page<1||page>10000)fail(400,'Invalid filter');
        const args=[m.org,'%'+search+'%','%'+search+'%',status,status];
        const where="p.org=? AND (p.title LIKE ? OR p.description LIKE ?) AND (?='' OR p.status=?)";
        const rows=list('SELECT p.*,m.name owner_name,(SELECT count(*) FROM applications a WHERE a.org=p.org AND a.problem=p.id) applicants FROM problems p JOIN members m ON m.org=p.org AND m.id=p.owner WHERE '+where+' ORDER BY p.created DESC,p.id LIMIT 20 OFFSET ?',...args,(page-1)*20);
        return json(res,200,{items:rows,total:q('SELECT count(*) total FROM problems p WHERE '+where,...args).total,page});
      }
      if(method==='POST'&&path==='/api/problems'){
        const b=await authenticatedBody(),pid=id();
        const values=[pid,m.org,m.id,str(b.title,'title',5,120),str(b.description,'description',20,4000),choice(b.category,categories,'category'),now(),integer(b.teamSize??1,'team size',1,6)];
        transaction(db,()=>{run('INSERT INTO problems(id,org,owner,title,description,category,created,team_size) VALUES(?,?,?,?,?,?,?,?)',...values);audit(m,'problem.created',pid)});
        return json(res,201,{id:pid});
      }
      const match=path.match(/^\/api\/problems\/([a-f0-9-]{36})(?:\/(apply|applications|submit|review|milestones|remove)(?:\/([a-f0-9-]{36}))?)?$/);
      if(match){
        const payload=method==='POST'?await authenticatedBody():null;
        const [,pid,action,child]=match,p=problem(m,pid),canReview=reviewer(m,p);
        const my=q('SELECT * FROM applications WHERE org=? AND problem=? AND member=?',m.org,pid,m.id);
        const isBuilder=my?.status==='accepted';
        const team=list("SELECT a.member id, m.name,m.active FROM applications a JOIN members m ON m.org=a.org AND m.id=a.member WHERE a.org=? AND a.problem=? AND a.status='accepted' ORDER BY a.created,a.id",m.org,pid);
        const accepting=['open','building'].includes(p.status)&&team.length<p.team_size;
        const milestones=(isBuilder||canReview)?list("SELECT ms.id,ms.title,ms.description,ms.due_on,ms.blocker,ms.done,ms.created,m.name author_name FROM milestones ms JOIN members m ON m.org=ms.org AND m.id=ms.author WHERE ms.org=? AND ms.problem=? ORDER BY CASE WHEN ms.done=1 THEN 1 ELSE 0 END,CASE WHEN ms.due_on='' THEN 1 ELSE 0 END,ms.due_on,ms.created,ms.id",m.org,pid):[];
        if(method==='GET'&&!action){
          const apps=canReview?list('SELECT a.id,a.member,a.note,a.status,a.created,m.name member_name,m.active,dp.bio,dp.skills,dp.portfolio FROM applications a JOIN members m ON m.org=a.org AND m.id=a.member LEFT JOIN developer_profiles dp ON dp.org=a.org AND dp.member=a.member WHERE a.org=? AND a.problem=? ORDER BY a.created',m.org,pid):[];
          const solutions=list("SELECT s.*,m.name author_name FROM solutions s JOIN members m ON m.org=s.org AND m.id=s.author WHERE s.org=? AND s.problem=? AND (s.status='approved' OR s.author=? OR ?=1) ORDER BY s.created DESC",m.org,pid,m.id,Number(canReview||isBuilder));
          return json(res,200,{problem:p,application:my||null,applications:apps,solutions:solutions.map(s=>{const assessmentVisible=canReview||isBuilder||s.author===m.id;return {...s,assessmentVisible,feedback:assessmentVisible?s.feedback:'',scorecard:assessmentVisible&&s.scorecard?JSON.parse(s.scorecard):null}}),canReview,team,accepting,milestones,reviewCriteria});
        }
        if(method==='POST'&&action==='apply'&&!child){const b=payload;if(m.role!=='student'||p.owner===m.id)fail(403,'Only other students can apply.');if(!accepting)fail(409,'Applications are closed.');if(my&&my.status!=='declined')fail(409,'Already applied.');const aid=my?.id||id(),note=str(b.note,'proposal',10,1000);transaction(db,()=>{if(my)run("UPDATE applications SET status='pending',note=?,created=? WHERE org=? AND id=?",note,now(),m.org,aid);else run('INSERT INTO applications(id,org,problem,member,note,created) VALUES(?,?,?,?,?,?)',aid,m.org,pid,m.id,note,now());audit(m,'application.created',aid)});return json(res,201,{id:aid});}
        if(method==='POST'&&action==='applications'&&child){
          if(!canReview)fail(403,'Review permission required.');const b=payload,decision=choice(b.decision,['accepted','declined'],'decision');
          if(!accepting)fail(409,'Applications are closed.');
          const a=q('SELECT * FROM applications WHERE org=? AND problem=? AND id=?',m.org,pid,child);if(!a)fail(404,'Application not found');if(a.status!=='pending'||a.member===m.id||!q('SELECT 1 FROM members WHERE org=? AND id=? AND active=1',m.org,a.member))fail(409,'Application cannot be reviewed.');
          transaction(db,()=>{run('UPDATE applications SET status=? WHERE org=? AND id=?',decision,m.org,child);if(decision==='accepted'){run("UPDATE problems SET status='building' WHERE org=? AND id=?",m.org,pid);if(team.length+1>=p.team_size)run("UPDATE applications SET status='declined' WHERE org=? AND problem=? AND status='pending'",m.org,pid);}audit(m,'application.'+decision,child)});return json(res,200,{ok:true});
        }
        if(method==='POST'&&action==='remove'&&child){
          if(!canReview)fail(403,'Review permission required.');
          if(p.status!=='building')fail(409,'Team changes require a project in development.');
          const a=q("SELECT id,member FROM applications WHERE org=? AND problem=? AND id=? AND status='accepted'",m.org,pid,child);
          if(!a)fail(404,'Team application not found');
          transaction(db,()=>{run("UPDATE applications SET status='declined' WHERE org=? AND problem=? AND id=?",m.org,pid,child);if(team.length===1)run("UPDATE problems SET status='open' WHERE org=? AND id=?",m.org,pid);audit(m,'team.member_removed',child)});
          return json(res,200,{ok:true});
        }
        if(method==='POST'&&action==='milestones'){
          if(!isBuilder)fail(403,'Accepted builder required.');
          if(p.status!=='building')fail(409,'Project is not in development.');
          if(!child){
            if(milestones.length>=30)fail(409,'Maximum 30 milestones.');
            const mid=id(),title=str(payload.title,'milestone',3,120),description=str(payload.description??'','deliverable',0,1000),due=dueDate(payload.dueOn??'');
            transaction(db,()=>{run('INSERT INTO milestones(id,org,problem,author,title,created,description,due_on) VALUES(?,?,?,?,?,?,?,?)',mid,m.org,pid,m.id,title,now(),description,due);audit(m,'milestone.created',mid)});
            return json(res,201,{id:mid});
          }
          const existing=milestones.find(x=>x.id===child);if(!existing)fail(404,'Milestone not found');
          if(typeof payload.done!=='boolean')fail(400,'Invalid milestone state');
          const title=str(payload.title??existing.title,'milestone',3,120),description=str(payload.description??existing.description,'deliverable',0,1000),due=dueDate(payload.dueOn??existing.due_on);
          const blocker=str(payload.blocker??existing.blocker,'blocker',0,500);
          if(payload.done&&blocker)fail(400,'Resolve the blocker before marking a milestone complete.');
          transaction(db,()=>{run('UPDATE milestones SET title=?,description=?,due_on=?,blocker=?,done=? WHERE org=? AND problem=? AND id=?',title,description,due,blocker,Number(payload.done),m.org,pid,child);audit(m,payload.done?'milestone.completed':blocker?'milestone.blocked':'milestone.updated',child)});
          return json(res,200,{ok:true});
        }
        if(method==='POST'&&action==='submit'&&!child){
          if(my?.status!=='accepted')fail(403,'Accepted builder required.');const b=payload;
          if(p.status!=='building')fail(409,'Problem is not accepting submissions.');if(milestones.some(x=>!x.done))fail(409,'Complete all milestones before submission.');const sid=id();
          const values=[sid,m.org,pid,m.id,str(b.title,'tool title',5,120),str(b.description,'tool description',20,3000),link(b.url),now()];
          transaction(db,()=>{run('INSERT INTO solutions(id,org,problem,author,title,description,url,created) VALUES(?,?,?,?,?,?,?,?)',...values);run("UPDATE problems SET status='review' WHERE org=? AND id=?",m.org,pid);audit(m,'solution.submitted',sid)});return json(res,201,{id:sid});
        }
        if(method==='POST'&&action==='review'&&child){
          if(!canReview)fail(403,'Review permission required.');const b=payload,decision=choice(b.decision,['approved','changes_requested'],'decision');
          const s=q('SELECT * FROM solutions WHERE org=? AND problem=? AND id=?',m.org,pid,child);if(!s)fail(404,'Solution not found');if(s.author===m.id||isBuilder)fail(403,'Self-review is not allowed.');if(s.status!=='review'||p.status!=='review')fail(409,'Solution is not awaiting review.');
          const feedback=str(b.feedback??'','feedback',10,1000),scores=scorecard(b.scorecard);
          if(decision==='approved'&&Object.values(scores).some(value=>value!=='meets'))fail(400,'All criteria must meet expectations before approval.');
          transaction(db,()=>{run('UPDATE solutions SET status=?,feedback=?,scorecard=?,reviewed_at=? WHERE org=? AND id=?',decision,feedback,JSON.stringify(scores),now(),m.org,child);run('UPDATE problems SET status=? WHERE org=? AND id=?',decision==='approved'?'published':'building',m.org,pid);audit(m,'solution.'+decision,child)});return json(res,200,{ok:true});
        }
      }
      if(method==='GET'&&path==='/api/tools')return json(res,200,{items:list("SELECT s.id,s.problem,s.title,s.description,s.url,s.created,m.name author_name FROM solutions s JOIN members m ON m.org=s.org AND m.id=s.author WHERE s.org=? AND s.status='approved' ORDER BY s.created DESC LIMIT 100",m.org)});
      if(method==='POST'&&path==='/api/invites'){
        if(m.role!=='admin')fail(403,'Admin permission required.');const b=await authenticatedBody(),e=email(b.email),role=choice(b.role,['student','faculty'],'role'),raw=token(),expires=now()+48*60*60*1000;
        if(q('SELECT 1 FROM members WHERE org=? AND email=?',m.org,e))fail(409,'Member already exists.');
        transaction(db,()=>{run('DELETE FROM invites WHERE org=? AND email=? AND used=0',m.org,e);run('INSERT INTO invites(hash,org,email,role,expires) VALUES(?,?,?,?,?)',digest(raw),m.org,e,role,expires);audit(m,'invite.created',digest(raw))});return json(res,201,{code:raw,expires});
      }
      if(method==='GET'&&path==='/api/admin/audit'){
        if(m.role!=='admin')fail(403,'Admin permission required.');
        return json(res,200,{items:list('SELECT a.action,a.target,a.created,m.name actor_name FROM audit a JOIN members m ON m.org=a.org AND m.id=a.actor WHERE a.org=? ORDER BY a.id DESC LIMIT 100',m.org)});
      }
      fail(404,'Not found');
    }catch(e){if(e instanceof ApiError){if(!res.headersSent)json(res,e.status,{error:e.message});else res.end();}else{console.error('Internal request failure',e.code||e.name);if(!res.headersSent)json(res,500,{error:'Something went wrong. Try again later.'});else res.end();}}
  });
  server.requestTimeout=15000;server.headersTimeout=10000;server.keepAliveTimeout=4000;server.maxHeadersCount=60;
  return server;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
  process.umask(0o077);
  const prod=process.env.NODE_ENV==='production',port=Number(process.env.PORT||3000);
  if(prod&&(!process.env.APP_ORIGIN||!process.env.DATABASE_PATH||process.env.DATABASE_PATH===':memory:'||!process.env.DATABASE_PATH.startsWith('/')))throw Error('Production requires APP_ORIGIN and absolute persistent DATABASE_PATH.');
  const origin=process.env.APP_ORIGIN||'http://127.0.0.1:'+port;
  const db=openDb(process.env.DATABASE_PATH||'data/blynx.sqlite');
  const server=createApp({db,origin,secureCookie:prod||origin.startsWith('https://')});
  server.listen(port,prod?'0.0.0.0':'127.0.0.1',()=>console.log('Blynx listening on port '+port));
  for(const signal of ['SIGINT','SIGTERM'])process.once(signal,()=>server.close(()=>{db.close();process.exit(0)}));
}
