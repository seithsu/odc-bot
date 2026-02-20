const utils = require('../../lib/utils');
const CONFIG = require('../../config/config');

// Mock CONFIG to have a predictable ownerChatId
jest.mock('../../config/config', () => ({
    ownerChatId: '123456789'
}));

describe('lib/utils.js', () => {

    describe('parsePrice', () => {
        test('should parse "Rp 10.000" to 10000', () => {
            expect(utils.parsePrice('Rp 10.000')).toBe(10000);
        });

        test('should parse "20000" to 20000', () => {
            expect(utils.parsePrice('20000')).toBe(20000);
        });

        test('should return 0 for invalid input', () => {
            expect(utils.parsePrice('abc')).toBe(0);
            expect(utils.parsePrice(null)).toBe(0);
        });

        test('should parse complex string "Harga: Rp 50.000 / bulan"', () => {
            expect(utils.parsePrice('Harga: Rp 50.000 / bulan')).toBe(50000);
        });
    });

    describe('formatCurrency', () => {
        test('should format 10000 to "Rp 10.000"', () => {
            // Note: toLocaleString behavior depends on Node env, usually uses non-breaking space or normal space
            const result = utils.formatCurrency(10000);
            expect(result.replace(/\u00a0/g, ' ')).toBe('Rp 10.000');
        });

        test('should handle 0', () => {
            const result = utils.formatCurrency(0);
            expect(result.replace(/\u00a0/g, ' ')).toBe('Rp 0');
        });
    });

    describe('isOwner', () => {
        test('should return true if chatId matches CONFIG.ownerChatId', () => {
            expect(utils.isOwner('123456789')).toBe(true);
            expect(utils.isOwner(123456789)).toBe(true); // loose equality check in impl
        });

        test('should return false if chatId does not match', () => {
            expect(utils.isOwner('987654321')).toBe(false);
        });
    });

    describe('isAdmin', () => {
        test('should return true for owner', () => {
            expect(utils.isAdmin('123456789', [])).toBe(true);
        });

        test('should return true if in admin array', () => {
            const admins = ['111', '222'];
            expect(utils.isAdmin('111', admins)).toBe(true);
        });

        test('should return false if not in admin array', () => {
            const admins = ['111', '222'];
            expect(utils.isAdmin('333', admins)).toBe(false);
        });
    });

    describe('generateOrderId', () => {
        test('should generate a string starting with ORD-', () => {
            const id = utils.generateOrderId();
            expect(id).toMatch(/^ORD-/);
        });

        test('should be unique (call twice with time gap)', () => {
            jest.useFakeTimers();
            const id1 = utils.generateOrderId();
            jest.advanceTimersByTime(1); // Advance 1ms
            const id2 = utils.generateOrderId();
            expect(id1).not.toBe(id2);
            jest.useRealTimers();
        });
    });
});
