const orderService = require('../lib/services/orderService');
const database = require('../lib/database');
const utils = require('../lib/utils');

// Mock dependencies
jest.mock('../lib/database');
jest.mock('../lib/utils');

describe('Order Service', () => {
    let mockProducts;
    let mockUserOrderState;

    beforeEach(() => {
        // Reset Mocks
        jest.clearAllMocks();

        // Setup Mock Data
        mockProducts = [
            { id: 'p1', name: 'Product 1', stock: 5, accounts: ['acc1', 'acc2', 'acc3', 'acc4', 'acc5'], price: 10000, sold: 0 }
        ];

        mockUserOrderState = {
            '123': {
                productId: 'p1',
                qty: 2,
                amount: 20000,
                invoiceMessageId: 999
            }
        };

        // Default Mock Implementations
        database.loadProducts.mockReturnValue(mockProducts);
        database.saveProducts.mockImplementation(() => { });
        database.addOrderToHistory.mockImplementation(() => { });
        utils.generateOrderId.mockReturnValue('ORD-123');
    });

    test('should process a valid order successfully', () => {
        const result = orderService.processOrder('123', mockUserOrderState);

        expect(result.success).toBe(true);
        expect(result.accounts).toEqual(['acc1', 'acc2']);
        expect(mockProducts[0].stock).toBe(3); // 5 - 2
        expect(mockProducts[0].sold).toBe(2);
        expect(database.saveProducts).toHaveBeenCalled();
        expect(database.addOrderToHistory).toHaveBeenCalledWith(expect.objectContaining({
            id: 'ORD-123',
            userId: '123',
            qty: 2,
            totalPrice: 20000
        }));
    });

    test('should return error if no order state exists for user', () => {
        const result = orderService.processOrder('999', mockUserOrderState);
        expect(result.success).toBe(false);
        expect(result.error).toBe('NO_ORDER');
        expect(database.saveProducts).not.toHaveBeenCalled();
    });

    test('should return error if product does not exist', () => {
        mockUserOrderState['123'].productId = 'invalid_p';
        const result = orderService.processOrder('123', mockUserOrderState);

        expect(result.success).toBe(false);
        expect(result.error).toBe('OUT_OF_STOCK'); // Currently generic error, maybe could be clearer
        expect(database.saveProducts).not.toHaveBeenCalled();
    });

    test('should return error if stock is insufficient', () => {
        mockUserOrderState['123'].qty = 10; // Request 10, have 5
        const result = orderService.processOrder('123', mockUserOrderState);

        expect(result.success).toBe(false);
        expect(result.error).toBe('OUT_OF_STOCK');
        expect(database.saveProducts).not.toHaveBeenCalled();
    });
});
