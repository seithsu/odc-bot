const { handleCallbackQuery } = require('../handlers/callbackRouter');

// Mock Dependencies
const botMock = {
    answerCallbackQuery: jest.fn(),
    sendMessage: jest.fn(),
    editMessageText: jest.fn(),
    deleteMessage: jest.fn()
};

// Mock Database
jest.mock('../lib/database', () => ({
    loadProducts: () => [
        { id: 'prod_abc_123', name: 'Product with Underscore', stock: 10, price: 10000 },
        { id: '1', name: 'Legacy Product', stock: 5, price: 5000 }
    ],
    saveActiveOrders: jest.fn(),
    loadAdmins: () => [],
    loadSettings: () => ({}),
    loadUsers: () => ({}),
    isOwner: () => false,
    isAdmin: () => true // Assume admin for edit_field test
}));

// Mock Config
jest.mock('../config/config', () => ({ itemsPerPage: 10 }));

// Mock Utils
jest.mock('../lib/utils', () => ({
    isAdmin: () => true,
    isOwner: () => true,
    parsePrice: (p) => p,
    getCurrentTime: () => ''
}));

describe('Callback Query Parsing (Underscore IDs)', () => {

    test('buy_product should parse underscored ID correctly', async () => {
        const query = {
            id: 'cb_1',
            data: 'buy_product_prod_abc_123',
            from: { id: 123, username: 'tester' },
            message: { chat: { id: 123 }, message_id: 999 }
        };
        const state = { adminState: {}, userOrderState: {} };

        // We expect it to find the product and send Quantity Menu (which calls sendMessage)
        // If ID parsing fails, it won't find product and might send error or do nothing.

        await handleCallbackQuery(botMock, query, state);

        // Check if sendMessage called (Quantity Menu)
        expect(botMock.sendMessage).toHaveBeenCalled();
        const args = botMock.sendMessage.mock.calls[0];
        expect(args[1]).toContain('Product with Underscore'); // Should find the name
    });

    test('edit_field should parse underscored ID correctly', async () => {
        const query = {
            id: 'cb_2',
            data: 'edit_field_price_prod_abc_123',
            from: { id: 123, username: 'tester' },
            message: { chat: { id: 123 }, message_id: 999 }
        };
        const state = { adminState: {}, userOrderState: {} };

        await handleCallbackQuery(botMock, query, state);

        // Should set adminState with correct productId
        expect(state.adminState[123]).toBeDefined();
        expect(state.adminState[123].productId).toBe('prod_abc_123');
        expect(state.adminState[123].field).toBe('price');
    });
});
