import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { randomBytes, createHash, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
const derive = promisify(scrypt);
export const token = () => randomBytes(32).toString('base64url');
export const digest = value => createHash('sha256').update(value).digest('hex');
export async function passwordHash(password) {
  const salt = randomBytes(16).toString('hex');
  const key = await derive(password, salt, 64, {N:32768,r:8,p:1,maxmem:64*1024*1024});
  return salt + ':' + key.toString('hex');
}
export async function verifyPassword(password, hash) {
  const [salt, hex] = hash.split(':');
  const key = await derive(password, salt, 64, {N:32768,r:8,p:1,maxmem:64*1024*1024});
  return timingSafeEqual(key, Buffer.from(hex,'hex'));
}
export function openDb(path='data/blynx.sqlite') {
  if(path!==':memory:') mkdirSync(dirname(path),{recursive:true,mode:0o700});
  const db=new DatabaseSync(path);
  db.exec(`
    PRAGMA foreign_keys=ON;
    PRAGMA busy_timeout=5000;
    PRAGMA journal_mode=WAL;
    CREATE TABLE IF NOT EXISTS institutes(id TEXT PRIMARY KEY,name TEXT NOT NULL,slug TEXT NOT NULL UNIQUE);
    CREATE TABLE IF NOT EXISTS members(id TEXT PRIMARY KEY,org TEXT NOT NULL REFERENCES institutes(id),email TEXT NOT NULL,name TEXT NOT NULL,role TEXT NOT NULL CHECK(role IN ('admin','faculty','student')),password TEXT NOT NULL,active INTEGER NOT NULL DEFAULT 1,UNIQUE(org,email),UNIQUE(org,id));
    CREATE TABLE IF NOT EXISTS invites(hash TEXT PRIMARY KEY,org TEXT NOT NULL REFERENCES institutes(id),email TEXT NOT NULL,role TEXT NOT NULL CHECK(role IN ('faculty','student')),expires INTEGER NOT NULL,used INTEGER NOT NULL DEFAULT 0);
    CREATE TABLE IF NOT EXISTS sessions(hash TEXT PRIMARY KEY,org TEXT NOT NULL,member TEXT NOT NULL,csrf TEXT NOT NULL,expires INTEGER NOT NULL,FOREIGN KEY(org,member) REFERENCES members(org,id));
    CREATE INDEX IF NOT EXISTS session_expiry ON sessions(expires);
    CREATE TABLE IF NOT EXISTS problems(id TEXT PRIMARY KEY,org TEXT NOT NULL,owner TEXT NOT NULL,title TEXT NOT NULL,description TEXT NOT NULL,category TEXT NOT NULL,status TEXT NOT NULL DEFAULT 'open' CHECK(status IN ('open','building','review','published')),created INTEGER NOT NULL,UNIQUE(org,id),FOREIGN KEY(org,owner) REFERENCES members(org,id));
    CREATE INDEX IF NOT EXISTS problem_listing ON problems(org,created DESC);
    CREATE TABLE IF NOT EXISTS applications(id TEXT PRIMARY KEY,org TEXT NOT NULL,problem TEXT NOT NULL,member TEXT NOT NULL,note TEXT NOT NULL,status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','accepted','declined')),created INTEGER NOT NULL,UNIQUE(org,problem,member),FOREIGN KEY(org,problem) REFERENCES problems(org,id),FOREIGN KEY(org,member) REFERENCES members(org,id));
    CREATE INDEX IF NOT EXISTS application_listing ON applications(org,problem);
    CREATE TABLE IF NOT EXISTS solutions(id TEXT PRIMARY KEY,org TEXT NOT NULL,problem TEXT NOT NULL,author TEXT NOT NULL,title TEXT NOT NULL,description TEXT NOT NULL,url TEXT NOT NULL,status TEXT NOT NULL DEFAULT 'review' CHECK(status IN ('review','approved','changes_requested')),feedback TEXT NOT NULL DEFAULT '',created INTEGER NOT NULL,FOREIGN KEY(org,problem) REFERENCES problems(org,id),FOREIGN KEY(org,author) REFERENCES members(org,id));
    CREATE INDEX IF NOT EXISTS solution_listing ON solutions(org,problem);
    CREATE TABLE IF NOT EXISTS audit(id INTEGER PRIMARY KEY,org TEXT NOT NULL REFERENCES institutes(id),actor TEXT NOT NULL,action TEXT NOT NULL,target TEXT NOT NULL,created INTEGER NOT NULL,FOREIGN KEY(org,actor) REFERENCES members(org,id));
    CREATE INDEX IF NOT EXISTS audit_listing ON audit(org,created DESC);
    CREATE TABLE IF NOT EXISTS recovery(hash TEXT PRIMARY KEY,org TEXT NOT NULL,member TEXT NOT NULL,expires INTEGER NOT NULL,FOREIGN KEY(org,member) REFERENCES members(org,id));
    CREATE INDEX IF NOT EXISTS recovery_member ON recovery(org,member);
    CREATE TABLE IF NOT EXISTS milestones(id TEXT PRIMARY KEY,org TEXT NOT NULL,problem TEXT NOT NULL,author TEXT NOT NULL,title TEXT NOT NULL,done INTEGER NOT NULL DEFAULT 0 CHECK(done IN (0,1)),created INTEGER NOT NULL,FOREIGN KEY(org,problem) REFERENCES problems(org,id),FOREIGN KEY(org,author) REFERENCES members(org,id));
    CREATE INDEX IF NOT EXISTS milestone_listing ON milestones(org,problem,created);
    CREATE TABLE IF NOT EXISTS developer_profiles(org TEXT NOT NULL,member TEXT NOT NULL,bio TEXT NOT NULL,skills TEXT NOT NULL,portfolio TEXT NOT NULL,PRIMARY KEY(org,member),FOREIGN KEY(org,member) REFERENCES members(org,id));
  `);
  // Idempotent migration for existing single-builder databases.
  transaction(db,()=>{
    if(!db.prepare('PRAGMA table_info(problems)').all().some(c=>c.name==='team_size')){
      db.exec('ALTER TABLE problems ADD COLUMN team_size INTEGER NOT NULL DEFAULT 1 CHECK(team_size BETWEEN 1 AND 6)');
    }
    if(!db.prepare('PRAGMA table_info(members)').all().some(c=>c.name==='auth_version'))db.exec('ALTER TABLE members ADD COLUMN auth_version INTEGER NOT NULL DEFAULT 0');
    // Additive v0.3 migration. Empty legacy fields remain valid and are not fabricated.
    const addColumn=(table,name,definition)=>{
      if(!db.prepare('PRAGMA table_info('+table+')').all().some(c=>c.name===name))db.exec('ALTER TABLE '+table+' ADD COLUMN '+name+' '+definition);
    };
    addColumn('milestones','description',"TEXT NOT NULL DEFAULT ''");
    addColumn('milestones','due_on',"TEXT NOT NULL DEFAULT ''");
    addColumn('milestones','blocker',"TEXT NOT NULL DEFAULT ''");
    addColumn('solutions','scorecard',"TEXT NOT NULL DEFAULT ''");
    addColumn('solutions','reviewed_at','INTEGER');
  });
  return db;
}
export function transaction(db, fn){
  db.exec('BEGIN IMMEDIATE');
  try{const result=fn();db.exec('COMMIT');return result;}catch(e){db.exec('ROLLBACK');throw e;}
}
