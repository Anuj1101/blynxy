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
async function run(user,detail){
 const app=new Element('div'),notice=new Element('div');
 const doc={querySelector:s=>s==='#app'?app:notice,createElement:tag=>new Element(tag),createTextNode:t=>new Element('#text',t),contains:el=>all(app,x=>x===el).length>0};
 const requests=[];
 const fetch=async(url,opts)=>{
  const path=url.slice(5);requests.push({path,opts});
  const value=path==='me'?user:path==='overview'?{open:1,building:1,review:0,published:0}:path==='problems'?{items:[project]}:path==='problems/'+pid?detail:opts?.method==='POST'?{ok:true}:null;
  assert.notEqual(value,null,'Unexpected API request '+path);return{ok:true,json:async()=>value};
 };
 const result=await new AsyncFunction('document','Node','fetch','setTimeout','clearTimeout',code+'\nreturn {navigate};')(doc,Element,fetch,()=>0,()=>{});
 await result.navigate('detail:'+pid);
 return {app,requests,find:(tag,text)=>all(app,e=>e.tag===tag&&e.textContent.includes(text)),query:predicate=>all(app,predicate)};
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
});
test('revision feedback and previous assessment shown to accepted builder, without reviewer controls',async()=>{
 const solution={id:'sol',title:'Synthetic solution',description:'Synthetic solution for review.',author:'builder',author_name:'Student Builder',status:'changes_requested',url:'https://example.test',created:1,reviewed_at:2,feedback:'Improve keyboard support.',scorecard:Object.fromEntries(criteria.map(c=>[c.key,c.key==='usability'?'revise':'meets']))};
 const r=await run(makeUser('student','builder'),{...baseDetail,canReview:false,application:{status:'accepted',note:'Build this'},milestones:[{...baseDetail.milestones[0],done:1,blocker:''}],solutions:[solution]});
 assert.match(r.app.textContent,/Revision requested/);assert.match(r.app.textContent,/Improve keyboard support/);assert.match(r.app.textContent,/Needs improvement/);
 assert.equal(r.find('button','Submit for review').length,1);
 assert.equal(r.find('button','Save review').length,0);
 assert.equal(r.query(e=>e.tag==='input'&&e.attrs.name==='title'&&e.value==='Synthetic solution').length,1);
});
