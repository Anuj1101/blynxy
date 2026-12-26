import { restoreBackup } from '../operations.mjs';
process.umask(0o077);
const {BACKUP_PATH,RESTORE_DIRECTORY}=process.env;
if(!BACKUP_PATH||!RESTORE_DIRECTORY)throw Error('Set BACKUP_PATH and an existing private RESTORE_DIRECTORY.');
console.log('Verified isolated restore (all sessions and access codes invalidated):',await restoreBackup(BACKUP_PATH,RESTORE_DIRECTORY));
