const { saveActiveOrders, loadActiveOrders } = require('./database');

/**
 * Cart Item Structure:
 * {
 *   productId: 'p1',
 *   productName: 'Netflix',
 *   price: 35000, 
 *   qty: 1,
 *   detail: '...',
 *   addedAt: timestamp
 * }
 * 
 * Active Order Structure (Modified):
 * {
 *   [chatId]: {
 *      cart: [item1, item2],
 *      status: 'SHOPPING', // or 'CHECKOUT', 'WAITING_PAYMENT'
 *      ...otherPaymentDetails
 *   }
 * }
 */

const getCart = (chatId) => {
    const activeOrders = loadActiveOrders();
    const userOrder = activeOrders[chatId];
    if (!userOrder || !userOrder.cart) return [];
    return userOrder.cart;
};

const getOrderSession = (chatId) => {
    const activeOrders = loadActiveOrders();
    return activeOrders[chatId] || null;
};

const initSession = (chatId) => {
    const activeOrders = loadActiveOrders();
    if (!activeOrders[chatId]) {
        activeOrders[chatId] = {
            cart: [],
            status: 'SHOPPING',
            createdAt: Date.now()
        };
        saveActiveOrders(activeOrders);
    }
    return activeOrders[chatId];
};

const addToCart = (chatId, product, qty) => {
    const activeOrders = loadActiveOrders();
    if (qty <= 0) return activeOrders[chatId]?.cart || [];

    // Ensure session exists
    if (!activeOrders[chatId]) {
        activeOrders[chatId] = { cart: [], status: 'SHOPPING', createdAt: Date.now() };
    }
    const session = activeOrders[chatId];
    if (!session.cart) session.cart = [];

    // Check if product already in cart (merge qty)
    const existingItemIndex = session.cart.findIndex(item => item.productId === product.id);

    if (existingItemIndex > -1) {
        session.cart[existingItemIndex].qty += qty;
    } else {
        session.cart.push({
            productId: product.id,
            productName: product.name,
            price: typeof product.price === 'number' ? product.price : parseInt(product.price),
            qty: qty,
            addedAt: Date.now()
        });
    }

    session.status = 'SHOPPING'; // Reset status to shopping if they add more items
    saveActiveOrders(activeOrders);
    return session.cart;
};

const removeFromCart = (chatId, index) => {
    const activeOrders = loadActiveOrders();
    const session = activeOrders[chatId];
    if (!session || !session.cart) return false;

    if (index >= 0 && index < session.cart.length) {
        session.cart.splice(index, 1);
        saveActiveOrders(activeOrders);
        return true;
    }
    return false;
};

const clearCart = (chatId) => {
    const activeOrders = loadActiveOrders();
    if (activeOrders[chatId]) {
        activeOrders[chatId].cart = [];
        activeOrders[chatId].status = 'SHOPPING';
        saveActiveOrders(activeOrders);
    }
};

const calculateTotal = (cart) => {
    return cart.reduce((sum, item) => sum + (item.price * item.qty), 0);
};

/**
 * Safely delete a user's order state while preserving their cart.
 * Logic:
 * - If order has `items` (Checkout Cart), do NOT preserve cart (it's being processed/cleared).
 * - If order has NO `items` (Single Item Buy), PRESERVE background cart if exists.
 * 
 * @param {Object} userOrderState - The shared state object
 * @param {string|number} chatId - User chat ID
 * @returns {Array} The preserved cart (or empty array if none)
 */
const deleteOrderPreserveCart = (userOrderState, chatId) => {
    const order = userOrderState[chatId];
    if (!order) return [];

    // IF order has .items, it is a CART CHECKOUT. We should NOT preserve the cart (it's spent).
    // IF order has NO .items, it is a SINGLE ITEM BUY. We SHOULD preserve the cart.
    const isCartCheckout = order.items && order.items.length > 0;

    // However, if we are mid-checkout and cancel/error, we might want to preserve?
    // But for "Finish Order" (Success), this logic holds:
    // - Success Single -> Preserve Cart
    // - Success Cart -> Wipe Cart

    // For FAILURES (Cancel/Error), we usually want to preserve EVERYTHING (revert).
    // But this function is "deleteOrder".

    // Let's stick to the safe heuristic:
    // If we are deleting the order state, we assume the "Order" is done (or cancelled).
    // If it was a Single Buy, the Cart was unrelated -> Keep it.
    // If it was a Cart Buy, the Cart is done -> Wipe it (or if cancelled, maybe restore? But userCallback handles restore).

    const existingCart = order.cart;
    delete userOrderState[chatId];

    if (!isCartCheckout && existingCart && existingCart.length > 0) {
        userOrderState[chatId] = { cart: existingCart, status: 'CARTING' };
    }
    return existingCart || [];
};

module.exports = {
    getCart,
    getOrderSession,
    initSession,
    addToCart,
    removeFromCart,
    clearCart,
    calculateTotal,
    deleteOrderPreserveCart
};
