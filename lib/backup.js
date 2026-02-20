const fs = require('fs');
const path = require('path');
const CONFIG = require('../config/config');
const log = require('./logger');

// Define Backup Directory
const BACKUP_DIR = path.join(__dirname, '../backups');

// Data Files to Backup (Add more if needed)
const DATA_FILES = [
    'users.json',
    'products.json',
    'order_history.json',
    'active_orders.json',
    'admins.json',
    'settings.json',
    'audit_log.json',
    'unsold.json'
];

// Ensure backup dir exists
if (!fs.existsSync(BACKUP_DIR)) {
    fs.mkdirSync(BACKUP_DIR, { recursive: true });
}

const performBackup = () => {
    const now = new Date();
    const day = now.toLocaleDateString('id-ID', { timeZone: 'Asia/Jakarta', day: '2-digit' });
    const month = now.toLocaleDateString('id-ID', { timeZone: 'Asia/Jakarta', month: 'short' });
    const year = now.toLocaleDateString('id-ID', { timeZone: 'Asia/Jakarta', year: 'numeric' });
    const hour = now.toLocaleTimeString('id-ID', { timeZone: 'Asia/Jakarta', hour: '2-digit', minute: '2-digit', hour12: false }).replace(/[.:]/g, '-');
    const folderName = `Backup_${day}-${month}-${year}_${hour}-WIB`;
    const targetDir = path.join(BACKUP_DIR, folderName);

    try {
        if (!fs.existsSync(targetDir)) {
            fs.mkdirSync(targetDir, { recursive: true });
        }

        let successCount = 0;
        const dataDir = path.dirname(CONFIG.dbFile); // Assuming all data is in same folder as dbFile

        DATA_FILES.forEach(file => {
            const sourcePath = path.join(dataDir, file);
            const destPath = path.join(targetDir, file);

            if (fs.existsSync(sourcePath)) {
                fs.copyFileSync(sourcePath, destPath);
                successCount++;
            }
        });

        log.info('backup', `Success! Saved ${successCount} files to ${folderName}`);

        // Auto cleanup after backup
        cleanupOldBackups();

        return { success: true, count: successCount, folder: folderName, path: targetDir };

    } catch (err) {
        log.error('backup', 'Backup failed', err);
        return { success: false, error: err.message };
    }
};

const cleanupOldBackups = () => {
    try {
        const backups = fs.readdirSync(BACKUP_DIR)
            .filter(f => f.startsWith('Backup_')); // Filter only backup folders

        const now = Date.now();
        const MAX_AGE = 7 * 24 * 60 * 60 * 1000; // 7 Days
        const MAX_BACKUPS = 50; // Keep max 50 backups

        const validBackups = [];

        backups.forEach(folder => {
            const folderPath = path.join(BACKUP_DIR, folder);
            try {
                const stats = fs.statSync(folderPath);

                // 1. Check Age
                if (now - stats.mtimeMs > MAX_AGE) {
                    fs.rmSync(folderPath, { recursive: true, force: true });
                    log.info('backup', `Deleted old backup (Age): ${folder}`);
                } else {
                    validBackups.push({ folder, time: stats.mtimeMs, path: folderPath });
                }
            } catch (e) {
                // Ignore if file locked/missing
            }
        });

        // 2. Check Count (Sort by time descending, keep top N)
        if (validBackups.length > MAX_BACKUPS) {
            validBackups.sort((a, b) => b.time - a.time); // Newest first

            const toDelete = validBackups.slice(MAX_BACKUPS);
            toDelete.forEach(b => {
                try {
                    fs.rmSync(b.path, { recursive: true, force: true });
                    log.info('backup', `Deleted excess backup (Count): ${b.folder}`);
                } catch (e) {
                    log.error('backup', `Failed to delete ${b.folder}`, e);
                }
            });
        }

    } catch (err) {
        log.error('backup', 'Cleanup error', err);
    }
};

module.exports = { performBackup };
