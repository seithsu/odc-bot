const { handleMessage } = require('./handlers/message');
const { sendPaymentPage } = require('./lib/botHelper');

// Mock Dependencies
const botMock = {
    sendMessage: jest.fn().then(() => Promise.resolve({ message_id: 123 })),
    deleteMessage: jest.fn().catch(() => { }),
    sendPhoto: jest.fn()
};

// Mock Database
const mockProducts = [{ id: 'prod_1', name: 'Test Product', stock: 10, price: 5000 }];
jest.mock('./lib/database', () => ({
    loadProducts: () => mockProducts,
    loadUsers: () => ({}),
    getUser: () => ({ username: 'tester' }),
    saveActiveOrders: jest.fn(),
    loadAdmins: () => [],
    loadHistory: () => [], // Add loadHistory mock
    isOwner: () => false,
    isAdmin: () => false
}));

// Mock Utils
jest.mock('./lib/utils', () => ({
    isAdmin: () => false,
    isOwner: () => false,
    getCurrentTime: () => '',
    parsePrice: (p) => p
}));

// Mock Logger
jest.mock('./lib/logger', () => ({
    debug: console.log, // Enable debug log to see flow
    error: console.error
}));

// Mock QRIS (Simulate Failure)
jest.mock('./lib/qris', () => ({
    generate: () => { throw new Error('Simulated QRIS Network Error'); }
}));


describe('Verification: Low Severity Fixes', () => {

    test('1. Manual Input Validation: Non-numeric input should warn user', async () => {
        const state = {
            adminState: {},
            userOrderState: {
                '123': { productId: 'prod_1', status: 'INPUTTING_QTY', qty: 1 }
            }
        };
        const msg = {
            chat: { id: '123' },
            text: 'tiga',
            from: { id: 123, username: 'tester' },
            message_id: 999
        };

        await handleMessage(botMock, msg, state);

        // Expect warning message about "ANGKA SAJA"
        expect(botMock.sendMessage).toHaveBeenCalled();
        const lastCall = botMock.sendMessage.mock.calls[0];
        // console.log('Bot Reply:', lastCall[1]); 
        expect(lastCall[1]).toContain('ANGKA SAJA');
        expect(lastCall[1]).toContain('Contoh: 1, 2, 5');

        // Ensure state is NOT deleted or changed to searching
        expect(state.userOrderState['123']).toBeDefined();
        expect(state.userOrderState['123'].status).toBe('INPUTTING_QTY');
    });

    test('2. QRIS Failure: Should reset order state', async () => {
        const userOrderState = {
            '456': { productId: 'prod_1', qty: 2, status: 'SELECTING_QTY' }
        };
        const chatId = '456';

        // Call sendPaymentPage (which uses the mocked broken QRIS)
        await sendPaymentPage(botMock, chatId, mockProducts, userOrderState);

        // Expect error message
        expect(botMock.sendMessage).toHaveBeenCalled();
        const calls = botMock.sendMessage.mock.calls;
        const errorMsg = calls.find(c => c[1].includes('Gagal membuat invoice'));
        expect(errorMsg).toBeDefined();

        // Crucial: Expect state to be deleted
        expect(userOrderState['456']).toBeUndefined();
    });

});
