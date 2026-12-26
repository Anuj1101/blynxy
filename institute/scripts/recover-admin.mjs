import { resetAdmin } from '../operations.mjs';
process.umask(0o077);
const {DATABASE_PATH,INSTITUTE_SLUG,ADMIN_EMAIL,ADMIN_PASSWORD}=process.env;
await resetAdmin({database:DATABASE_PATH,slug:INSTITUTE_SLUG,email:ADMIN_EMAIL,password:ADMIN_PASSWORD});
console.log('Administrator password reset; prior sessions revoked.');
