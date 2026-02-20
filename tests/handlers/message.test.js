const messageHandler = require('../../handlers/message');

// --- MOCKS ---

// Mock Config
jest.mock('../../config/config', () => ({
    ownerChatId: '999',
    ownerUsername: '@owner'
}));

// Mock Utils
jest.mock('../../lib/utils', () => ({
    isAdmin: jest.fn(),
    isOwner: jest.fn(),
    getCurrentTime: jest.fn(() => '12:00')
}));
const utils = require('../../lib/utils');

// Mock Logger
jest.mock('../../lib/logger', () => ({
    error: jest.fn(),
    debug: jest.fn()
}));

// Mock Database
jest.mock('../../lib/database', () => ({
    loadProducts: jest.fn(() => []),
    loadUsers: jest.fn(() => ({})),
    getUser: jest.fn(() => ({})),
    saveActiveOrders: jest.fn(),
    loadHistory: jest.fn(() => []),
    loadAdmins: jest.fn(() => []),
    saveAdmins: jest.fn(),
    saveProducts: jest.fn(),
    addAuditLog: jest.fn(),
    addProduct: jest.fn(),
    updateProduct: jest.fn(),
    saveUsers: jest.fn(),
    addStock: jest.fn(),
    deleteStock: jest.fn()
}));
const database = require('../../lib/database');

// Mock Bot Helper
jest.mock('../../lib/botHelper', () => ({
    sendAdminPanel: jest.fn(),
    sendProductCatalog: jest.fn(),
    getProductDetail: jest.fn(),
    updateQuantityMessage: jest.fn(),
    sendProductEditMenu: jest.fn()
}));
const botHelper = require('../../lib/botHelper');

describe('handlers/message.js', () => {
    let bot;
    let state;

    beforeEach(() => {
        jest.clearAllMocks();

        // Mock Bot Instance
        bot = {
            sendMessage: jest.fn().mockResolvedValue({ message_id: 123 }),
            deleteMessage: jest.fn().mockResolvedValue(true)
        };

        // Reset State
        state = {
            adminState: {},
            userOrderState: {}
        };
    });

    describe('General Commands', () => {
        test('sendWelcome should send welcome message', async () => {
            const chatId = 100;
            utils.isAdmin.mockReturnValue(false);

            await messageHandler.sendWelcome(bot, chatId);

            expect(bot.sendMessage).toHaveBeenCalledWith(chatId, expect.stringContaining('Halo! Selamat datang'), expect.anything());
            expect(botHelper.sendProductCatalog).toHaveBeenCalled();
        });

        test('/help should send help text', async () => {
            const msg = { chat: { id: 100 }, text: '/help', from: { first_name: 'User' } };
            utils.isAdmin.mockReturnValue(false);

            await messageHandler.handleMessage(bot, msg, state);

            expect(bot.sendMessage).toHaveBeenCalledWith(100, expect.stringContaining('BANTUAN BOT'), expect.anything());
        });
    });

    describe('Admin Panel Access', () => {
        test('/panel should deny access for non-admin', async () => {
            const msg = { chat: { id: 100 }, text: '/panel', from: { first_name: 'User' } };
            utils.isAdmin.mockReturnValue(false); // Not Admin

            await messageHandler.handleMessage(bot, msg, state);

            expect(bot.sendMessage).toHaveBeenCalledWith(100, expect.stringContaining('AKSES DITOLAK'), expect.anything());
            expect(botHelper.sendAdminPanel).not.toHaveBeenCalled();
        });

        test('/panel should open panel for admin', async () => {
            const msg = { chat: { id: 999 }, text: '/panel', from: { first_name: 'Owner' } };
            utils.isAdmin.mockReturnValue(true); // Is Admin

            await messageHandler.handleMessage(bot, msg, state);

            expect(botHelper.sendAdminPanel).toHaveBeenCalled();
            expect(bot.sendMessage).not.toHaveBeenCalledWith(999, expect.stringContaining('AKSES DITOLAK'), expect.anything());
        });
    });

    describe('Admin State Logic', () => {
        test('should handle "adding_admin" state', async () => {
            const chatId = 999;
            const msg = { chat: { id: chatId }, text: '123456', from: { first_name: 'Owner' } };

            // Set State
            state.adminState[chatId] = { action: 'adding_admin' };
            utils.isAdmin.mockReturnValue(true);

            // Execute
            await messageHandler.handleMessage(bot, msg, state);

            // Should save admin
            expect(database.saveAdmins).toHaveBeenCalled();
            // Should clear state
            expect(state.adminState[chatId]).toBeUndefined();
            // Should reply success
            expect(bot.sendMessage).toHaveBeenCalledWith(chatId, expect.stringContaining('Sukses menambahkan'), expect.anything());
        });

        test('should cancel state if /cancel is sent', async () => {
            const chatId = 999;
            const msg = { chat: { id: chatId }, text: '/cancel', from: { first_name: 'Owner' } };

            state.adminState[chatId] = { action: 'adding_product_name' };
            utils.isAdmin.mockReturnValue(true);

            await messageHandler.handleMessage(bot, msg, state);

            expect(state.adminState[chatId]).toBeUndefined();
            expect(bot.sendMessage).toHaveBeenCalledWith(chatId, expect.stringContaining('Input dibatalkan'));
        });
    });

    describe('User Order Logic', () => {
        test('should handle manual quantity input', async () => {
            const chatId = 100;
            const msg = { chat: { id: chatId }, text: '5', from: { first_name: 'Buyer' }, message_id: 99 };

            // Mock Product
            const mockProduct = { id: 'p1', name: 'Item', stock: 10 };
            database.loadProducts.mockReturnValue([mockProduct]);

            // Set State
            state.userOrderState[chatId] = {
                status: 'INPUTTING_QTY',
                productId: 'p1',
                qty: 1
            };

            await messageHandler.handleMessage(bot, msg, state);

            // Should update qty
            expect(state.userOrderState[chatId].qty).toBe(5);
            // Should reset status to SELECTING_QTY (as per logic)
            expect(state.userOrderState[chatId].status).toBe('SELECTING_QTY');
            // Should update message
            expect(botHelper.updateQuantityMessage).toHaveBeenCalled();
            // Should delete user input
            expect(bot.deleteMessage).toHaveBeenCalledWith(chatId, 99);
        });
    });
});
