import { openDb,passwordHash,transaction } from '../db.mjs';
import { randomUUID } from 'node:crypto';
process.umask(0o077);
const {INSTITUTE_NAME:name,INSTITUTE_SLUG:slug,ADMIN_NAME:admin,ADMIN_EMAIL:email,ADMIN_PASSWORD:password}=process.env;
if(!name||name.length>120||!slug||!/^[-a-z0-9]{2,80}$/.test(slug)||!admin||admin.length>80||!email||email.length>254||!/^\S+@\S+\.\S+$/.test(email)||!password||password.length<12||password.length>128)throw Error('Set INSTITUTE_NAME, INSTITUTE_SLUG, ADMIN_NAME, ADMIN_EMAIL, ADMIN_PASSWORD (12–128 chars) using secure environment injection.');
const db=openDb(process.env.DATABASE_PATH||'data/blynx.sqlite');
const org=randomUUID(),member=randomUUID(),hash=await passwordHash(password);
transaction(db,()=>{db.prepare('INSERT INTO institutes VALUES(?,?,?)').run(org,name,slug);db.prepare("INSERT INTO members(id,org,email,name,role,password) VALUES(?,?,?,?,'admin',?)").run(member,org,email.toLowerCase(),admin,hash);});
console.log('Institute created: '+slug);db.close();
