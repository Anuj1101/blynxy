/**
 * Disposable review deployment. Deliberately separate from server.mjs's
 * production entry point. No real institutes or persistent data.
 */
import { randomUUID } from 'node:crypto';
import { openDb, passwordHash, transaction } from '../db.mjs';
import { createApp } from '../server.mjs';

if (process.env.BLYNX_PREVIEW !== '1') throw new Error('Explicit BLYNX_PREVIEW=1 required');
if (process.env.DATABASE_PATH) throw new Error('Preview never accepts a persistent database');
const password = process.env.DEMO_ACCESS_PASSWORD;
if (typeof password !== 'string' || password.length < 16 || password.length > 128) throw new Error('Set a strong DEMO_ACCESS_PASSWORD');
const origin = process.env.APP_ORIGIN || process.env.RENDER_EXTERNAL_URL;
if (!origin || !/^https:\/\//.test(origin)) throw new Error('Preview requires an HTTPS origin');
const db = openDb(':memory:');
const hash = await passwordHash(password);
const org = randomUUID(), admin = randomUUID(), student = randomUUID(), student2 = randomUUID(), faculty = randomUUID();
const t = Date.now();
transaction(db, () => {
  db.prepare('INSERT INTO institutes VALUES(?,?,?)').run(org,'Northfield Demo Institute','campus-demo');
  const add = db.prepare('INSERT INTO members(id,org,email,name,role,password) VALUES(?,?,?,?,?,?)');
  add.run(admin,org,'admin@example.test','Demo Admin','admin',hash);
  add.run(student,org,'builder@example.test','Demo Builder','student',hash);
  add.run(student2,org,'builder2@example.test','Demo Builder Two','student',hash);
  add.run(faculty,org,'faculty@example.test','Demo Faculty','faculty',hash);
  const addProblem = db.prepare('INSERT INTO problems(id,org,owner,title,description,category,status,created) VALUES(?,?,?,?,?,?,?,?)');
  const p1=randomUUID(),p2=randomUUID(),p3=randomUUID(),p4=randomUUID();
  addProblem.run(p1,org,admin,'Reserve shared lab equipment','Sample challenge: create an equipment reservation system with availability and booking confirmation.','Campus operations','open',t-1000);
  addProblem.run(p2,org,faculty,'Find accessible campus rooms','Sample challenge: build a directory showing step-free access and useful campus navigation information.','Accessibility','building',t-2000);
  addProblem.run(p3,org,faculty,'Coordinate peer study sessions','Sample challenge: help students organise study groups around exams with a campus-only schedule.','Academics','review',t-3000);
  addProblem.run(p4,org,admin,'Campus events directory','Sample challenge: list campus events and society meetings in a single place.','Student life','published',t-4000);
  const addApp=db.prepare('INSERT INTO applications(id,org,problem,member,note,status,created) VALUES(?,?,?,?,?,?,?)');
  for(const p of [p2,p3,p4]) addApp.run(randomUUID(),org,p,student,'Synthetic demo proposal for the sample challenge.','accepted',t-5000);
  db.prepare('UPDATE problems SET team_size=3 WHERE org=? AND id=?').run(org,p2);
  addApp.run(randomUUID(),org,p2,student2,'Synthetic demo second builder proposal.','accepted',t-4000);
  const milestone=db.prepare('INSERT INTO milestones(id,org,problem,author,title,done,created) VALUES(?,?,?,?,?,?,?)');
  milestone.run(randomUUID(),org,p2,student,'Define accessible-room fields',1,t-3000);
  milestone.run(randomUUID(),org,p2,student2,'Build searchable directory',0,t-2000);
  db.prepare('INSERT INTO developer_profiles VALUES(?,?,?,?,?)').run(org,student,'Synthetic demo profile','JavaScript, SQLite','');
  const solution=db.prepare('INSERT INTO solutions(id,org,problem,author,title,description,url,status,feedback,created) VALUES(?,?,?,?,?,?,?,?,?,?)');
  solution.run(randomUUID(),org,p3,student,'Study Circle (sample)','Synthetic submission for practising the reviewer workflow. The external link is a placeholder.','https://example.com/','review','',t-4000);
  solution.run(randomUUID(),org,p4,student,'Campus Events (sample)','Synthetic approved listing. The external link is a placeholder, not a working campus product.','https://example.com/','approved','Sample approval for review testing.',t-3000);
});
const server = createApp({db,origin,secureCookie:true});
server.listen(Number(process.env.PORT||3000),'0.0.0.0',()=>console.log('Blynx disposable preview started. No real data.'));
for(const signal of ['SIGINT','SIGTERM'])process.once(signal,()=>server.close(()=>{db.close();process.exit(0)}));
