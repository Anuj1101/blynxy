import { backup, DatabaseSync } from 'node:sqlite';
import { chmodSync, existsSync, mkdtempSync, realpathSync, rmSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { openDb, passwordHash, transaction } from './db.mjs';

export function verifyDatabase(file){
  const db=new DatabaseSync(file,{readOnly:true});
  try{
    const integrity=db.prepare('PRAGMA integrity_check').all();
    if(integrity.length!==1||integrity[0].integrity_check!=='ok'||db.prepare('PRAGMA foreign_key_check').all().length)throw Error('Database verification failed.');
    return true;
  }finally{db.close();}
}

// SQLite online backup API captures committed WAL data, not a raw file copy.
export async function createBackup(source,directory){
  if(!existsSync(source)||!statSync(source).isFile()||!statSync(directory).isDirectory())throw Error('Existing database file and backup directory required.');
  const folder=mkdtempSync(join(realpathSync(directory),'blynx-backup-'));
  chmodSync(folder,0o700);
  const destination=join(folder,'blynx.sqlite');
  const db=new DatabaseSync(realpathSync(source),{readOnly:true});
  try{
    await backup(db,destination);
    chmodSync(destination,0o600);
    verifyDatabase(destination);
    return destination;
  }catch(e){rmSync(folder,{force:true,recursive:true});throw e;}finally{db.close();}
}

// Restore to a fresh private directory; never overwrite the live database.
export async function restoreBackup(source,directory){
  const path=await createBackup(source,directory);
  let db;
  try{
    db=openDb(path);
    transaction(db,()=>{
      db.exec('DELETE FROM sessions; DELETE FROM invites; DELETE FROM recovery; UPDATE members SET auth_version=auth_version+1');
    });
    db.close();db=null;
    verifyDatabase(path);
    return path;
  }catch(e){db?.close();rmSync(join(path,'..'),{force:true,recursive:true});throw e;}
}

// Operator-only recovery. This is not an HTTP endpoint. Stop the app first.
export async function resetAdmin({database,slug,email,password}){
  if(!database||!existsSync(database)||!statSync(database).isFile()||!/^[-a-z0-9]{2,80}$/.test(slug||'')||!email||email.length>254||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||typeof password!=='string'||password.length<12||password.length>128)throw Error('Existing database, exact institute slug/admin email and new 12–128 character password required.');
  const db=openDb(resolve(database));
  try{
    const hash=await passwordHash(password);
    transaction(db,()=>{
      const m=db.prepare("SELECT m.id,m.org FROM members m JOIN institutes i ON i.id=m.org WHERE i.slug=? AND m.email=? AND m.role='admin' AND m.active=1").get(slug,email.toLowerCase());
      if(!m)throw Error('No eligible administrator found.');
      db.prepare('UPDATE members SET password=?,auth_version=auth_version+1 WHERE org=? AND id=?').run(hash,m.org,m.id);
      db.prepare('DELETE FROM sessions WHERE org=? AND member=?').run(m.org,m.id);
      db.prepare('DELETE FROM recovery WHERE org=? AND member=?').run(m.org,m.id);
      db.prepare("INSERT INTO audit(org,actor,action,target,created) VALUES(?,?,'operator.admin_recovered',?,?)").run(m.org,m.id,m.id,Date.now());
    });
  }finally{db.close();}
}
