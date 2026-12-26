import { createBackup } from '../operations.mjs';
process.umask(0o077);
const {DATABASE_PATH,BACKUP_DIRECTORY}=process.env;
if(!DATABASE_PATH||!BACKUP_DIRECTORY)throw Error('Set DATABASE_PATH and an existing private BACKUP_DIRECTORY.');
console.log('Verified backup:',await createBackup(DATABASE_PATH,BACKUP_DIRECTORY));
