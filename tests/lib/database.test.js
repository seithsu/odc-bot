const fs = require('fs');
const database = require('../../lib/database');

// Mock CONFIG
jest.mock('../../config/config', () => ({
    dbFile: 'products.json',
    userFile: 'users.json',
    activeOrderFile: 'active_orders.json',
    historyFile: 'order_history.json',
    adminFile: 'admins.json',
    auditLogFile: 'audit_log.json',
    unsoldFile: 'unsold.json',
    settingsFile: 'settings.json'
}));

// Mock Logger to suppress errors
jest.mock('../../lib/logger', () => ({
    error: jest.fn(),
    info: jest.fn()
}));

// Mock backup to avoid complex dependency
jest.mock('../../lib/backup', () => ({
    performBackup: jest.fn(() => ({ success: true, folder: 'Backup_Test' }))
}));

// Mock FS
// We will use Jest's manual mock capabilities or just spyOn for simple cases.
// Since database.js reads directly from fs, spyOn is easier to control per test.

describe('lib/database.js', () => {

    beforeEach(() => {
        jest.clearAllMocks();
        // Reset internal cache if possible? 
        // database.js doesn't export a reset function, so we might need to rely on 
        // modifying the file system mocks to force reloads or accept that caches might persist.
        // Actually, database.js checks cache first. 
        // To test "load" cleanly, we might need to rely on the fact that if we haven't loaded yet, it reads.
        // But since we are in the same process, cache persists across tests.
        // This is a limitation of the current database.js design (Singleton State).
        // For now, we will test the public API behaviors.
    });

    describe('Product Generic Operations', () => {
        test('addProduct should add item and save to file', () => {
            const writeSpy = jest.spyOn(fs, 'writeFileSync').mockImplementation(() => { });
            const renameSpy = jest.spyOn(fs, 'renameSync').mockImplementation(() => { });

            // Mock loadProducts flow
            // If cache is empty, it reads file. We can mock existsSync to false to start empty.
            jest.spyOn(fs, 'existsSync').mockReturnValue(false);

            const newProduct = {
                name: 'Test Product',
                price: 15000,
                detail: 'Desc',
                snk: 'TnC'
            };

            const result = database.addProduct(newProduct);

            expect(result).toBeDefined();
            expect(result.name).toBe('Test Product');
            expect(result.id).toBeDefined();

            // Should have called writeFileSync (via atomicWriteSync)
            expect(writeSpy).toHaveBeenCalled();
        });

        test('updateProduct should modify item', () => {
            const writeSpy = jest.spyOn(fs, 'writeFileSync').mockImplementation(() => { });

            // Assuming previous test populated the cache, we can try to update 'Test Product'
            // We need to find its ID first.
            const products = database.loadProducts();
            const target = products.find(p => p.name === 'Test Product');

            if (target) {
                const updateResult = database.updateProduct(target.id, { price: 20000 });
                expect(updateResult).toBe(true);

                const updated = database.loadProducts().find(p => p.id === target.id);
                expect(updated.price).toBe(20000);
            }
        });
    });

    describe('User Operations', () => {
        test('getUser should return new user if not exists', () => {
            const writeSpy = jest.spyOn(fs, 'writeFileSync').mockImplementation(() => { });
            jest.spyOn(fs, 'existsSync').mockReturnValue(false); // No user file

            const user = database.getUser('123456', 'testuser');

            expect(user).toBeDefined();
            expect(user.username).toBe('testuser');
            expect(user.balance).toBe(0);
            expect(writeSpy).toHaveBeenCalled();
        });

        test('getUser should update username if changed', () => {
            const writeSpy = jest.spyOn(fs, 'writeFileSync').mockImplementation(() => { });

            // user '123456' is now in cache from previous test
            const user = database.getUser('123456', 'newname');

            expect(user.username).toBe('newname');
            // Should save because username changed
            expect(writeSpy).toHaveBeenCalled();
        });
    });

    describe('Stock Management', () => {
        test('addStock should add unique accounts', () => {
            // Need a product first
            jest.spyOn(fs, 'writeFileSync').mockImplementation(() => { });
            const product = database.addProduct({ name: 'Stock Test', price: 1000 });

            const result = database.addStock(product.id, ['acc1', 'acc2']);

            expect(result.success).toBe(true);
            expect(result.added).toBe(2);
            expect(result.total).toBe(2);

            const p = database.loadProducts().find(x => x.id === product.id);
            expect(p.stock).toBe(2);
        });

        test('addStock should detect duplicates', () => {
            const products = database.loadProducts();
            const product = products.find(p => p.name === 'Stock Test');

            // 'acc1' already exists from previous test
            const result = database.addStock(product.id, ['acc1', 'acc3']);

            expect(result.success).toBe(true);
            expect(result.added).toBe(1); // Only acc3 added
            expect(result.duplicates.length).toBe(1);
            expect(result.duplicates[0].account).toBe('acc1');
        });
    });
});
