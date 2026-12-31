// Dependency-free DOM-construction smoke tests. This is not a browser layout or
// accessibility audit. The browser QA checklist remains a separate release gate.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const code=readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
const AsyncFunction=Object.getPrototypeOf(async function(){}).constructor;
class Element {
 constructor(tag,text=''){this.tag=tag;this.text=text;this.attrs={};this.children=[];this.listeners={};this.value='';}
 setAttribute(k,v){this.attrs[k]=v;if(k==='value')this.value=v;}
 addEventListener(k,fn){this.listeners[k]=fn;}
 append(...items){this.children.push(...items);}
 replaceChildren(...items){this.children=[...items];}
 get textContent(){return this.text+this.children.map(x=>x.textContent).join(' ');}
 set textContent(v){this.text=String(v);this.children=[];}
}
const all=(el,predicate)=>[...(predicate(el)?[el]:[]),...el.children.flatMap(c=>all(c,predicate))];
const pid='fake-project';
const criteria=['functionality','security','usability','maintainability','documentation'].map(key=>({key,label:key,description:'Assess '+key}));
const project={id:pid,owner:'owner',owner_name:'Synthetic owner',category:'Academics',status:'building',title:'Synthetic campus tool',description:'A synthetic project for UI testing.',created:1,team_size:2};
const baseDetail={problem:project,team:[{id:'builder',name:'Student Builder',active:1}],accepting:false,applications:[],solutions:[],reviewCriteria:criteria,milestones:[{id:'ms',title:'Test integration',description:'Verify the workflow',due_on:'2000-01-01',blocker:'Waiting for test data',done:0,author_name:'Student Builder'}]};
const makeUser=(role,id)=>({id,name:'Demo '+role,role,institute:'Synthetic Institute',slug:'demo',csrf:'synthetic'});
async function run(user,detail,{items=[project],initial='detail:'+pid,counts={open:1,building:1,review:0,published:0}}={}){
 const app=new Element('div'),notice=new Element('div');
 const doc={querySelector:s=>s==='#app'?app:notice,createElement:tag=>new Element(tag),createTextNode:t=>new Element('#text',t),contains:el=>all(app,x=>x===el).length>0};
 const requests=[];
 const fetch=async(url,opts)=>{
  const path=url.slice(5);requests.push({path,opts});
  if(path==='me'&&!user)return {ok:false,status:401,json:async()=>({error:'Sign in required'})};
  const value=path==='me'?user:path==='overview'?counts:path==='problems'||path.startsWith('problems?')?{items,total:items.length,page:1}:path==='problems/'+pid?detail:path==='tools'||path==='projects'?{items:[]}:path==='profile'?{bio:'',skills:'',portfolio:''}:path==='reports'?{contributors:0,milestoneCounts:{done:0},reviewTotal:0,reviewQueue:[],categories:[]}:path==='admin/audit'?{items:[]}:path.startsWith('admin/members?')?{items:[],total:0,page:1}:opts?.method==='POST'?{ok:true}:null;
  assert.notEqual(value,null,'Unexpected API request '+path);return{ok:true,json:async()=>value};
 };
 const result=await new AsyncFunction('document','Node','fetch','setTimeout','clearTimeout',code+'\nreturn {navigate};')(doc,Element,fetch,()=>0,()=>{});
 if(initial!=='overview')await result.navigate(initial);
 return {app,requests,navigate:result.navigate,find:(tag,text)=>all(app,e=>e.tag===tag&&e.textContent.includes(text)),query:predicate=>all(app,predicate)};
}
test('builder UI renders milestone plan, blocker, overdue status, completion gate and edit form',async()=>{
 const r=await run(makeUser('student','builder'),{...baseDetail,application:{status:'accepted',note:'Build the tool'},canReview:false});
 assert.match(r.app.textContent,/Milestone plan/);
 assert.match(r.app.textContent,/Waiting for test data/);
 assert.match(r.app.textContent,/Overdue/);
 assert.match(r.app.textContent,/Complete 1 remaining milestone/);
 assert.equal(r.find('button','Submit for review').length,0);
 assert.equal(r.find('summary','Edit milestone').length,1);
 assert.equal(r.query(e=>e.tag==='input'&&e.attrs.type==='date').length,2);
 assert.equal(r.query(e=>e.tag==='progress'&&e.attrs['aria-label']==='Project milestone completion').length,1);
 assert.equal(r.find('button','Save review').length,0);
 const content=r.query(e=>e.className==='content')[0],classes=content.children.map(e=>e.className||'');
 assert.ok(classes.indexOf('panel project-plan')<classes.indexOf('panel application-panel'));
});
test('faculty review UI requires all five criteria, keeps blank decisions and provides feedback input',async()=>{
 const solution={id:'sol',title:'Synthetic solution',description:'Synthetic solution for review.',author:'builder',author_name:'Student Builder',status:'review',url:'https://example.test',created:1,scorecard:null};
 const r=await run(makeUser('faculty','reviewer'),{...baseDetail,problem:{...project,status:'review'},canReview:true,application:null,solutions:[solution]});
 assert.equal(r.find('button','Save review').length,1);
 for(const criterion of criteria){
  const select=r.query(e=>e.tag==='select'&&e.attrs.name===criterion.key)[0];
  assert.equal(select.attrs.required,'');assert.equal(select.value,'');
 }
 assert.equal(r.query(e=>e.tag==='select'&&e.attrs.name==='decision')[0].value,'');
 assert.equal(r.query(e=>e.tag==='textarea'&&e.attrs.name==='feedback')[0].attrs.required,'');
 assert.equal(r.find('summary','Edit milestone').length,0);
 assert.equal(r.find('button','Submit for review').length,0);
 const content=r.query(e=>e.className==='content')[0],classes=content.children.map(e=>e.className||'');
 assert.equal(classes[2],'panel submission-history');
});
test('revision feedback and previous assessment shown to accepted builder, without reviewer controls',async()=>{
 const solution={id:'sol',title:'Synthetic solution',description:'Synthetic solution for review.',author:'builder',author_name:'Student Builder',status:'changes_requested',url:'https://example.test',created:1,reviewed_at:2,feedback:'Improve keyboard support.',scorecard:Object.fromEntries(criteria.map(c=>[c.key,c.key==='usability'?'revise':'meets']))};
 const r=await run(makeUser('student','builder'),{...baseDetail,canReview:false,application:{status:'accepted',note:'Build this'},milestones:[{...baseDetail.milestones[0],done:1,blocker:''}],solutions:[solution]});
 assert.match(r.app.textContent,/Revision requested/);assert.match(r.app.textContent,/Improve keyboard support/);assert.match(r.app.textContent,/Needs improvement/);
 assert.equal(r.find('button','Submit for review').length,1);
 assert.equal(r.find('button','Save review').length,0);
 assert.equal(r.query(e=>e.tag==='input'&&e.attrs.name==='title'&&e.value==='Synthetic solution').length,1);
});

const openProblem={...project,id:'open-project',title:'Reserve shared lab equipment',status:'open'};
const reviewProblem={...project,id:'review-project',title:'Review campus study scheduler',status:'review'};
test('workbench prioritizes actual open challenge for students, with real counts and no duplicate feature',async()=>{
 const r=await run(makeUser('student','builder'),baseDetail,{initial:'overview',items:[reviewProblem,openProblem],counts:{open:7,building:2,review:1,published:3}});
 const feature=r.query(e=>e.className==='featured-problem')[0];
 assert.match(feature.textContent,/Reserve shared lab equipment/);
 assert.equal(r.find('h2','Reserve shared lab equipment').length,1);
 assert.equal(r.find('h3','Reserve shared lab equipment').length,0);
 assert.equal(r.query(e=>e.attrs['aria-label']==='Open problems: 7').length,1);
 assert.equal(r.query(e=>e.attrs['aria-label']==='Published tools: 3').length,1);
 assert.equal(r.find('button','Administration').length,0);
 assert.equal(r.find('button','Faculty & reports').length,0);
 assert.equal(r.query(e=>e.tag==='a'&&e.attrs.href==='#main-content').length,1);
 const step=r.query(e=>e.attrs['aria-label']==='Open problems: 7')[0];
 await step.listeners.click();
 assert.ok(r.requests.at(-1).path.startsWith('problems?'));
 assert.equal(new URLSearchParams(r.requests.at(-1).path.split('?')[1]).get('status'),'open');
 assert.equal(r.find('h1','Problem board').length,1);
 assert.equal(r.query(e=>e.attrs['aria-label']==='Filter by status')[0].value,'open');
 assert.equal(r.find('button','Previous')[0].attrs.disabled,'');assert.equal(r.find('button','Next')[0].attrs.disabled,'');
});
test('faculty homepage prioritizes pending review and lifecycle library is actionable',async()=>{
 const r=await run(makeUser('faculty','reviewer'),baseDetail,{initial:'overview',items:[openProblem,reviewProblem],counts:{open:1,building:0,review:1,published:2}});
 const feature=r.query(e=>e.className==='featured-problem')[0];
 assert.match(feature.textContent,/Review campus study scheduler/);
 assert.equal(r.find('button','Review submission').length,1);
 assert.equal(r.find('button','Faculty & reports').length,1);
 assert.equal(r.find('button','Administration').length,0);
 await r.query(e=>e.attrs['aria-label']==='Published tools: 2')[0].listeners.click();
 assert.equal(r.requests.at(-1).path,'tools');
 assert.equal(r.find('h1','Tool library').length,1);
});
test('empty institute has an actionable first-problem message and no invented hero content',async()=>{
 const r=await run(makeUser('admin','admin'),baseDetail,{initial:'overview',items:[],counts:{open:0,building:0,review:0,published:0}});
 assert.equal(r.find('button','Post the first problem').length,1);
 assert.equal(r.find('button','View problem').length,0);
 assert.equal(r.find('h2','Recent problems').length,0);
 assert.equal(r.find('button','Administration').length,1);
});
test('core CSS contrast and visible-focus declarations meet stated targets',()=>{
 const css=readFileSync(new URL('../public/style.css',import.meta.url),'utf8');
 const color=token=>css.match(new RegExp('--'+token+':\\s*(#[0-9A-Fa-f]{6})'))[1];
 function light(hex){return hex.slice(1).match(/../g).map(x=>parseInt(x,16)/255).map(x=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4).reduce((n,x,i)=>n+x*[.2126,.7152,.0722][i],0);}
 function ratio(a,b){const [l,h]=[light(a),light(b)].sort((a,b)=>a-b);return (h+.05)/(l+.05);}
 for(const [fg,bg] of [[color('ink'),color('paper')],[color('muted'),color('surface')],[color('blue'),color('surface')],[color('blue-dark'),'#DCE5FA'],[color('green'),color('green-wash')],['#804500',color('amber-wash')],[color('error'),color('error-wash')],['#FFFFFF',color('blue')]]) assert.ok(ratio(fg,bg)>=4.5,fg+' / '+bg);
 assert.ok(ratio(color('control'),color('surface'))>=3);
 assert.match(css,/:focus-visible\s*\{/);
 assert.match(css,/prefers-reduced-motion: reduce/);
 assert.match(css,/@media \(max-width: 380px\)/);
});

test('sign-in and join help describe registered credentials and private invitation, with recovery navigation',async()=>{
 const r=await run(null,null,{initial:'overview'});
 const help=r.find('summary','Need help signing in?')[0];
 assert.ok(help);
 assert.match(r.app.textContent,/code provided by your administrator/);
 assert.match(r.app.textContent,/email registered with that institute/);
 assert.match(r.app.textContent,/Keep passwords and access codes private/);
 r.find('button','Join workspace')[0].listeners.click();
 assert.equal(r.find('summary','How invitations work').length,1);
 assert.match(r.app.textContent,/Codes expire after 48 hours/);
 r.find('button','Sign in')[0].listeners.click();
 r.find('button','Recover account')[0].listeners.click();
 assert.match(r.app.textContent,/one-time recovery code/);
 assert.ok(r.requests.every(x=>x.opts.method==='GET'));
});

test('student tutorial is discoverable, navigates actual steps and resumes after following a guide action',async()=>{
 const r=await run(makeUser('student','builder'),baseDetail,{initial:'overview',items:[openProblem]});
 assert.equal(r.find('button','Help & tutorial').length,1);
 const before=r.requests.length;
 await r.find('button','Start tutorial')[0].listeners.click();
 assert.equal(r.requests.length,before,'Tutorial should have no API side effects');
 assert.equal(r.find('h2','Student builder guide').length,1);
 assert.equal(r.find('h2','Set up your developer profile').length,1);
 assert.equal(r.find('button','Previous step')[0].attrs.disabled,'');
 assert.equal(r.find('button','Open Administration').length,0);
 assert.equal(r.find('button','Open Faculty & reports').length,0);
 await r.find('button','Open Account')[0].listeners.click();
 assert.equal(r.find('h1','Your account').length,1);
 await r.find('button','Help & tutorial')[0].listeners.click();
 r.find('button','Next step')[0].listeners.click();
 assert.equal(r.find('h2','Find a problem and apply').length,1);
 assert.equal(r.query(e=>e.attrs['aria-current']==='step').length,1);
 await r.find('button','Find open problems')[0].listeners.click();
 assert.equal(r.query(e=>e.attrs['aria-label']==='Filter by status')[0].value,'open');
 await r.find('button','Help & tutorial')[0].listeners.click();
 assert.equal(r.find('h2','Find a problem and apply').length,1);
 r.find('button','Previous step')[0].listeners.click();
 assert.equal(r.find('h2','Set up your developer profile').length,1);
 r.find('button','Choose a builder team')[0].listeners.click();
 assert.equal(r.find('button','Restart tutorial').length,1);
 r.find('button','Restart tutorial')[0].listeners.click();
 assert.equal(r.find('h2','Set up your developer profile').length,1);
 assert.ok(r.requests.every(x=>x.opts.method==='GET'));
});

test('faculty help links to the real review queue and explains independent approval',async()=>{
 const r=await run(makeUser('faculty','reviewer'),baseDetail,{initial:'help'});
 assert.equal(r.find('h2','Faculty reviewer guide').length,1);
 assert.equal(r.find('button','Open Administration').length,0);
 r.find('button','Review a submitted tool')[0].listeners.click();
 assert.match(r.app.textContent,/Do not review your own team/);
 assert.match(r.app.textContent,/every criterion meets expectations/);
 await r.find('button','Open Faculty & reports')[0].listeners.click();
 assert.equal(r.requests.at(-1).path,'reports');
 assert.equal(r.find('h2','Review queue').length,1);
 assert.ok(r.requests.every(x=>x.opts.method==='GET'));
});

test('administrator guide explains invitation and verified account recovery without exposing a secret',async()=>{
 const r=await run(makeUser('admin','admin'),baseDetail,{initial:'help'});
 assert.equal(r.find('h2','Institute administrator guide').length,1);
 assert.match(r.app.textContent,/48 hours/);
 r.find('button','Manage member access')[0].listeners.click();
 assert.match(r.app.textContent,/30 minutes/);
 assert.match(r.app.textContent,/Verify identity through a trusted private channel/);
 await r.find('button','Open Administration')[0].listeners.click();
 assert.equal(r.find('h1','Administration').length,1);
 assert.ok(r.requests.every(x=>x.opts.method==='GET'));
});
