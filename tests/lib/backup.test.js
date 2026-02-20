const fs = require('fs');
const path = require('path');
const backup = require('../../lib/backup');

// Mock CONFIG
jest.mock('../../config/config', () => ({
    dbFile: 'c:/mock/data/products.json'
}));

// Mock Logger
jest.mock('../../lib/logger', () => ({
    info: jest.fn(),
    error: jest.fn()
}));

describe('lib/backup.js', () => {
    afterEach(() => {
        jest.clearAllMocks();
    });

    describe('performBackup', () => {
        test('should create backup folder and copy files', () => {
            // Setup Mocks
            const mkdirSpy = jest.spyOn(fs, 'mkdirSync').mockImplementation(() => { });
            const copySpy = jest.spyOn(fs, 'copyFileSync').mockImplementation(() => { });
            const existsSpy = jest.spyOn(fs, 'existsSync').mockImplementation((p) => {
                // Return FALSE for backup dirs (so they get created)
                if (p.includes('backups') || p.includes('Backup_')) return false;
                // Return TRUE for source files (so they get copied)
                return true;
            });

            // Execute
            const result = backup.performBackup();

            expect(result.success).toBe(true);
            expect(result.folder).toMatch(/Backup_\d{2}-\w{3}-\d{4}_\d{2}-\d{2}-WIB/);

            // Expect mkdir to be called for backup dir and timestamped dir
            expect(mkdirSpy).toHaveBeenCalled();

            // Expect copy to be called (DATA_FILES length is 8 in original file)
            // But strict check depends on how many source files exist. 
            // We mocked existsSync=true, so all 8 should be copied.
            expect(copySpy).toHaveBeenCalledTimes(8);
        });

        test('should return error if copy fails', () => {
            jest.spyOn(fs, 'mkdirSync').mockImplementation(() => { });
            jest.spyOn(fs, 'existsSync').mockReturnValue(true);
            jest.spyOn(fs, 'copyFileSync').mockImplementation(() => {
                throw new Error('Disk full');
            });

            const result = backup.performBackup();

            expect(result.success).toBe(false);
            expect(result.error).toBe('Disk full');
        });
    });

    describe('cleanupOldBackups (invoked by performBackup)', () => {
        test('should delete old backups > 7 days', () => {
            // Need to mock fs.readdirSync and fs.statSync
            const now = Date.now();
            const EIGHT_DAYS_AGO = now - (8 * 24 * 60 * 60 * 1000);
            const ONE_DAY_AGO = now - (1 * 24 * 60 * 60 * 1000);

            jest.spyOn(fs, 'readdirSync').mockReturnValue(['Backup_Old', 'Backup_New']);

            jest.spyOn(fs, 'statSync').mockImplementation((p) => {
                if (p.includes('Backup_Old')) return { mtimeMs: EIGHT_DAYS_AGO };
                if (p.includes('Backup_New')) return { mtimeMs: ONE_DAY_AGO };
                return { mtimeMs: now };
            });

            const rmSpy = jest.spyOn(fs, 'rmSync').mockImplementation(() => { });

            // We can't call cleanupOldBackups directly because it's not exported.
            // But performBackup calls it at the end.
            // We'll call performBackup to trigger it.
            jest.spyOn(fs, 'mkdirSync').mockImplementation(() => { });
            jest.spyOn(fs, 'copyFileSync').mockImplementation(() => { });
            jest.spyOn(fs, 'existsSync').mockReturnValue(true);

            backup.performBackup();

            // Expect Backup_Old to be removed
            expect(rmSpy).toHaveBeenCalledWith(expect.stringContaining('Backup_Old'), expect.anything());
            // Backup_New should NOT be removed
            expect(rmSpy).not.toHaveBeenCalledWith(expect.stringContaining('Backup_New'), expect.anything());
        });

        test('should delete excess backups if > 50', () => {
            // Create 55 fake backups
            const backups = [];
            for (let i = 0; i < 55; i++) {
                backups.push(`Backup_${i}`);
            }

            jest.spyOn(fs, 'readdirSync').mockReturnValue(backups);

            // Mock statSync to just return now (age doesn't matter for count check)
            jest.spyOn(fs, 'statSync').mockReturnValue({ mtimeMs: Date.now() });

            const rmSpy = jest.spyOn(fs, 'rmSync').mockImplementation(() => { });

            backup.performBackup();

            // Should delete 5 oldest (excess)
            // Logic sorts by time descending (newest first). 
            // Since we returned same time for all, sort might be unstable or keep order.
            // But validBackups.slice(50) will take the last 5 elements if sorted.
            // Actually backup.js sorts `validBackups.sort((a, b) => b.time - a.time);`
            // If times are equal, it might depend on implementation.
            // Let's make stats distinct to be sure.

            let timeCounter = 1000;
            jest.spyOn(fs, 'statSync').mockImplementation(() => ({ mtimeMs: timeCounter++ }));
            // Start (oldest) will have small time, End (newest) will have large time.
            // Sort Descending -> Newest (Large) at top. 
            // Slice(50) -> Takes the tail (Oldest/Smallest).
            // So the first ones in our loop (timestamps 1000, 1001...) should be deleted.

            // We just check if rmSync was called 5 times.
            expect(rmSpy).toHaveBeenCalledTimes(5);
        });
    });
});
