const fs = require('fs');
const path = require('path');
const database = require('../lib/database');

// Mock CONFIG to use temp files
jest.mock('../config/config', () => ({
    dbFile: 'verify_products.json',
    userFile: 'verify_users.json',
    activeOrderFile: 'verify_active_orders.json',
    historyFile: 'verify_order_history.json',
    adminFile: 'verify_admins.json',
    auditLogFile: 'verify_audit_log.json',
    unsoldFile: 'verify_unsold.json',
    settingsFile: 'verify_settings.json'
}));

// Mock Logger
jest.mock('../lib/logger', () => ({
    error: console.error,
    info: console.log
}));

describe('Product ID Persistence', () => {
    const dbFile = 'verify_products.json';

    afterEach(() => {
        if (fs.existsSync(dbFile)) fs.unlinkSync(dbFile);
    });

    test('IDs should persist after adding new product', () => {
        // 1. Add Product A
        const productA = database.addProduct({ name: 'Alpha Product', price: 10000 });
        const idA = productA.id;
        console.log(`Product A ID: ${idA}`);

        // 2. Add Product C (Should be after A)
        const productC = database.addProduct({ name: 'Charlie Product', price: 20000 });
        const idC = productC.id;
        console.log(`Product C ID: ${idC}`);

        // 3. Add Product B (Should be BETWEEN A and C)
        const productB = database.addProduct({ name: 'Beta Product', price: 15000 });
        const idB = productB.id;
        console.log(`Product B ID: ${idB}`);

        // 4. Reload and Verify Order
        const products = database.loadProducts();

        // Check Sort Order
        expect(products[0].name).toBe('Alpha Product');
        expect(products[1].name).toBe('Beta Product');
        expect(products[2].name).toBe('Charlie Product');

        // CHECK IDs (Crucial Step: IDs must NOT change)
        expect(products[0].id).toBe(idA);
        expect(products[1].id).toBe(idB); // If re-indexed, this would be confusing
        expect(products[2].id).toBe(idC);

        console.log('Sort order verified. IDs persisted.');
    });

    test('IDs should persist after deletion', () => {
        const p1 = database.addProduct({ name: 'Item 1', price: 100 });
        const p2 = database.addProduct({ name: 'Item 2', price: 200 });
        const p3 = database.addProduct({ name: 'Item 3', price: 300 });

        const originalId2 = p2.id;
        const originalId3 = p3.id;

        // Delete Item 1
        database.deleteProduct(p1.id);

        const products = database.loadProducts();
        expect(products.length).toBe(2);

        // Item 2 and 3 should keep their IDs
        expect(products.find(p => p.name === 'Item 2').id).toBe(originalId2);
        expect(products.find(p => p.name === 'Item 3').id).toBe(originalId3);
    });
});
