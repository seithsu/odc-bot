const { isOwner, getCurrentTime } = require('../../lib/utils');
const log = require('../../lib/logger');
const { loadProducts, saveActiveOrders, loadHistory, saveProducts, loadActiveOrders } = require('../../lib/database');
const {
    getPaginationInlineKeyboard,
    getProductList
} = require('../../lib/ui');
const {
    sendQuantityMenu,
    sendPaymentPage,
    sendProductCatalog,
    updateQuantityMessage,
    sendOrderSuccessMessage,
    sendCartPage
} = require('../../lib/botActions');
const { addToCart, removeFromCart, clearCart, getCart, deleteOrderPreserveCart } = require('../../lib/cart');
const { processOrder } = require('../../lib/services/orderService');
const { CALLBACKS, MESSAGES, STATES, LABELS } = require('../../lib/constants');

const handleUserCallback = async (bot, query, state) => {
    // USE SHARED STATE FROM INDEX.JS TO MAINTAIN MEMORY CONSISTENCY
    const { userOrderState } = state;
    const chatId = query.message.chat.id;
    const messageId = query.message.message_id;
    const userId = query.from.id;
    const data = query.data;

    if (data === 'check_payment_status') {
        const order = userOrderState[chatId];
        if (!order || order.status !== 'WAITING_PAYMENT') {
            return bot.answerCallbackQuery(query.id, { text: 'Tidak ada status pembayaran yang menunggu.', show_alert: true });
        }
        // Force check? We don't have trigger to poll. Just say "Checking..."
        return bot.answerCallbackQuery(query.id, { text: '⏳ Sistem sedang mengecek pembayaran Anda secara otomatis...', show_alert: true });
    }

    const PRODUCTS = loadProducts();

    // 1. Open Products (from Welcome or Back buttons)
    if (data === CALLBACKS.OPEN_PRODUCTS) {
        // Delete the previous message (Cart, Success Msg, etc.) to prevent clutter
        bot.deleteMessage(chatId, messageId).catch(() => { });
        await sendProductCatalog(bot, chatId, PRODUCTS, 1);
        bot.answerCallbackQuery(query.id);
        return true;
    }

    // 2. Pagination (Product Catalog)
    if (data.startsWith(CALLBACKS.PAGE_PREFIX)) {
        const page = parseInt(data.split('_')[1]);
        const listText = getProductList(PRODUCTS, page);
        const message = `Berikut List Produk ODC STORE: \n\n${listText}${getCurrentTime()} `;

        bot.editMessageCaption(message, {
            chat_id: chatId,
            message_id: messageId,
            parse_mode: 'Markdown',
            ...getPaginationInlineKeyboard(PRODUCTS, page)
        }).catch(() => {
            bot.editMessageText(message, {
                chat_id: chatId,
                message_id: messageId,
                parse_mode: 'Markdown',
                ...getPaginationInlineKeyboard(PRODUCTS, page)
            });
        });
        return true;
    }

    // 3. History Pagination
    if (data.startsWith(CALLBACKS.HISTORY_PAGE_PREFIX)) {
        const page = parseInt(data.split('_')[2]);
        const history = loadHistory();
        const userHistory = history.filter(h => h.userId === chatId.toString());
        userHistory.sort((a, b) => b.date - a.date);

        const perPage = 5;
        const totalPages = Math.ceil(userHistory.length / perPage);
        const startIdx = (page - 1) * perPage;
        const pageOrders = userHistory.slice(startIdx, startIdx + perPage);

        let historyMsg = `📜 **RIWAYAT ORDER ANDA**\n(Hal ${page}/${totalPages} • Total: ${userHistory.length} transaksi)\n\n`;
        historyMsg += pageOrders.map((h, i) => {
            const dateObj = new Date(h.date);
            const date = dateObj.toLocaleDateString('id-ID', { day: '2-digit', month: 'short' });
            const time = dateObj.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
            const txId = h.id || '???';
            return `${startIdx + i + 1}. 📦 **${h.productName} (x${h.qty})**\n   💰 Rp ${parseInt(h.totalPrice).toLocaleString('id-ID')}  |  📅 ${date}, ${time}\n   🆔 \`${txId}\``;
        }).join('\n\n');

        const navButtons = [];
        if (page > 1) navButtons.push({ text: '⬅️ Hal Lalu', callback_data: `${CALLBACKS.HISTORY_PAGE_PREFIX}${page - 1}` });
        if (page < totalPages) navButtons.push({ text: 'Hal Berikut ➡️', callback_data: `${CALLBACKS.HISTORY_PAGE_PREFIX}${page + 1}` });

        bot.editMessageText(historyMsg, {
            chat_id: chatId,
            message_id: messageId,
            parse_mode: 'Markdown',
            reply_markup: navButtons.length > 0 ? { inline_keyboard: [navButtons] } : undefined
        }).catch(() => { });
        return true;
    }

    // 4. Buy Product (Start Order)
    if (data.startsWith(CALLBACKS.BUY_PRODUCT_PREFIX)) {
        const productId = data.substring(CALLBACKS.BUY_PRODUCT_PREFIX.length);
        const product = PRODUCTS.find(p => p.id === productId);

        if (product && product.stock > 0) {
            // Check for existing active order
            // HYBRID CHECK: Read from Disk/DB to ensure we see updates from other handlers (userHandler)
            const diskState = loadActiveOrders();
            const currentOrder = diskState[chatId] || userOrderState[chatId];

            if (currentOrder) {
                const existingStatus = currentOrder.status;
                const BLOCK_STATUSES = [
                    STATES.WAITING_PROOF, 'WAITING_PROOF',
                    STATES.WAITING_CONFIRM, 'WAITING_CONFIRM'
                ];

                log.debug('order', `New Order Check - User: ${chatId}, Current Status: ${existingStatus}`);

                if (BLOCK_STATUSES.includes(existingStatus)) {
                    const statusMsg = (existingStatus === STATES.WAITING_PROOF || existingStatus === 'WAITING_PROOF')
                        ? 'Kamu masih punya order yang belum selesai (Menunggu Pembayaran).\n\nSilakan cek /mystatus untuk detail.'
                        : 'Kamu masih punya order yang sedang diproses admin.\n\nSilakan cek /mystatus untuk detail.';

                    log.warn('order', `Blocked concurrent order for ${chatId}. Status: ${existingStatus}`);
                    return bot.answerCallbackQuery(query.id, { text: `❌ ${statusMsg}`, show_alert: true });
                }

                // If user is just browsing with cart (CARTING/SHOPPING/SELECTING_QTY), proceed silently
                const CART_STATUSES = ['CARTING', 'SHOPPING', 'SELECTING_QTY'];
                if (!CART_STATUSES.includes(existingStatus)) {
                    // Only warn for non-cart statuses (e.g. CHECKOUT_PROCESS)
                    if (currentOrder.items) delete currentOrder.items;
                    bot.sendMessage(chatId, `⚠️ Order sebelumnya dibatalkan/diganti.`, { parse_mode: 'Markdown' }).catch(() => { });
                }
            } else {
                log.debug('order', `New Order Check - User: ${chatId} has NO active order.`);
            }

            await sendQuantityMenu(bot, chatId, productId, PRODUCTS, userOrderState);
            saveActiveOrders(userOrderState);
        } else {
            bot.sendMessage(chatId, MESSAGES.STOCK_EMPTY);
        }
        return true;
    }

    // 5. Quantity Management
    if (data === CALLBACKS.QTY_INC || data === CALLBACKS.QTY_DEC) {
        if (userOrderState[chatId]) {
            const order = userOrderState[chatId];
            const product = PRODUCTS.find(p => p.id === order.productId);

            if (!product) {
                deleteOrderPreserveCart(userOrderState, chatId);
                saveActiveOrders(userOrderState);
                return bot.answerCallbackQuery(query.id, { text: MESSAGES.PRODUCT_NOT_FOUND, show_alert: true });
            }

            if (data === CALLBACKS.QTY_INC) {
                if (order.qty < product.stock) order.qty++;
                else bot.answerCallbackQuery(query.id, { text: MESSAGES.STOK_LIMIT, show_alert: true });
            } else {
                if (order.qty > 1) order.qty--;
            }

            updateQuantityMessage(bot, chatId, userOrderState, PRODUCTS);
            saveActiveOrders(userOrderState);
        }
        return true;
    }

    if (data === CALLBACKS.QTY_MANUAL) {
        const order = userOrderState[chatId];
        if (!order) return bot.answerCallbackQuery(query.id, { text: MESSAGES.ORDER_EXPIRED, show_alert: true });

        const product = PRODUCTS.find(p => p.id === order.productId);
        if (!product) return bot.answerCallbackQuery(query.id, { text: MESSAGES.PRODUCT_NOT_FOUND, show_alert: true });

        order.status = 'INPUTTING_QTY';
        saveActiveOrders(userOrderState);
        bot.sendMessage(chatId, `⌨️ **INPUT MANUAL**\n\nMasukkan jumlah pembelian untuk **${product.name}**:\n(Min: 1, Max: ${product.stock})`, { parse_mode: 'Markdown' });
        return true;
    }

    if (data === CALLBACKS.QTY_REFRESH) {
        if (userOrderState[chatId]) {
            updateQuantityMessage(bot, chatId, userOrderState, PRODUCTS);
            bot.answerCallbackQuery(query.id, { text: MESSAGES.ORDER_UPDATED });
        }
        return true;
    }

    if (data === CALLBACKS.QTY_CANCEL) {
        if (userOrderState[chatId]) {
            // PERBAIKAN: Jangan izinkan cancel jika status WAITING_CONFIRM
            if (userOrderState[chatId].status === STATES.WAITING_CONFIRM) {
                return bot.answerCallbackQuery(query.id, { text: '❌ Order sedang menunggu konfirmasi admin. Tidak bisa dibatalkan.', show_alert: true });
            }

            // Preserve cart when cancelling qty selection
            deleteOrderPreserveCart(userOrderState, chatId);
            saveActiveOrders(userOrderState);
        }
        bot.deleteMessage(chatId, messageId);
        bot.sendMessage(chatId, MESSAGES.ORDER_CANCELLED);
        return true;
    }

    if (data === CALLBACKS.QTY_CONFIRM) {
        const order = userOrderState[chatId];
        if (!order) return bot.answerCallbackQuery(query.id, { text: MESSAGES.ORDER_EXPIRED, show_alert: true });

        // Direct Buy Mode (Always)
        bot.deleteMessage(chatId, messageId);
        await sendPaymentPage(bot, chatId, PRODUCTS, userOrderState);
        saveActiveOrders(userOrderState);
        return true;
    }

    // 5c. Add to Cart from Qty Menu
    if (data === CALLBACKS.QTY_CONFIRM_CART) {
        const order = userOrderState[chatId];
        if (!order) return bot.answerCallbackQuery(query.id, { text: MESSAGES.ORDER_EXPIRED, show_alert: true });

        const product = PRODUCTS.find(p => p.id === order.productId);
        if (!product) return bot.answerCallbackQuery(query.id, { text: MESSAGES.PRODUCT_NOT_FOUND, show_alert: true });

        addToCart(chatId, product, order.qty);

        // SYNC MEMORY WITH DISK (Cart is saved in addToCart)
        const freshState = loadActiveOrders();
        userOrderState[chatId] = freshState[chatId];

        bot.deleteMessage(chatId, messageId);

        const successMsg = require('util').format(MESSAGES.CART_ADDED, product.name, order.qty);
        bot.sendMessage(chatId, successMsg, {
            parse_mode: 'Markdown',
            reply_markup: {
                inline_keyboard: [
                    [{ text: LABELS.CHECKOUT, callback_data: CALLBACKS.VIEW_CART }],
                    [{ text: LABELS.CONTINUE_SHOPPING, callback_data: CALLBACKS.OPEN_PRODUCTS }]
                ]
            }
        });
        return true;
    }

    // 5b. Cancel Order (Waiting Payment)
    if (data === CALLBACKS.CANCEL_ORDER) {
        if (userOrderState[chatId]) {
            deleteOrderPreserveCart(userOrderState, chatId);
            saveActiveOrders(userOrderState);

            // Try to delete the QRIS/Invoice message
            bot.deleteMessage(chatId, messageId).catch(() => { });

            bot.sendMessage(chatId, MESSAGES.ORDER_CANCELLED);
        } else {
            // Order might already be expired or deleted
            bot.answerCallbackQuery(query.id, { text: MESSAGES.ORDER_EXPIRED, show_alert: true });
            bot.deleteMessage(chatId, messageId).catch(() => { });
        }
        return true;
    }

    // 6. Buy Now (Owner Special)
    if (data === CALLBACKS.BUY_NOW_OWNER) {
        if (!isOwner(chatId)) return false;

        if (userOrderState[chatId]) {
            const userId = chatId;
            const result = processOrder(userId, userOrderState);
            if (result.success) {
                sendOrderSuccessMessage(bot, userId, chatId, result);
                bot.sendMessage(chatId, '⚡ **PEMBELIAN INSTANT (OWNER)**', { parse_mode: 'Markdown' });
                if (result.invoiceMessageId) bot.deleteMessage(userId, result.invoiceMessageId).catch(() => { });
                deleteOrderPreserveCart(userOrderState, userId);
                saveActiveOrders(userOrderState);
            } else {
                bot.sendMessage(chatId, `❌ Gagal: ${result.error}`);
            }
        }
        return true;
    }

    // --- MULTI-CART HANDLERS ---

    // 7. Add to Cart (Initiate Qty Selection)
    if (data.startsWith(CALLBACKS.ADD_TO_CART_PREFIX)) {
        const productId = data.substring(CALLBACKS.ADD_TO_CART_PREFIX.length);
        const product = PRODUCTS.find(p => p.id === productId);

        if (product && product.stock > 0) {
            // Mode: CART
            sendQuantityMenu(bot, chatId, productId, PRODUCTS, userOrderState, 'CART');
            saveActiveOrders(userOrderState);
        } else {
            bot.answerCallbackQuery(query.id, { text: MESSAGES.STOCK_EMPTY, show_alert: true });
        }
        return true;
    }

    // 8. View Cart
    if (data === CALLBACKS.VIEW_CART) {
        const cart = getCart(chatId);
        sendCartPage(bot, chatId, cart);
        bot.answerCallbackQuery(query.id);
        return true;
    }

    // 9. Clear Cart
    if (data === CALLBACKS.CLEAR_CART) {
        clearCart(chatId);
        // Sync Memory
        const freshState = loadActiveOrders();
        userOrderState[chatId] = freshState[chatId];

        bot.answerCallbackQuery(query.id, { text: MESSAGES.CART_CLEARED });
        // Refresh to show empty
        const cart = getCart(chatId);
        sendCartPage(bot, chatId, cart); // Or edit message
        return true;
    }

    // 10. Remove Item
    if (data.startsWith(CALLBACKS.REMOVE_CART_ITEM_PREFIX)) {
        const index = parseInt(data.substring(CALLBACKS.REMOVE_CART_ITEM_PREFIX.length));
        removeFromCart(chatId, index);

        // Sync Memory
        const freshState = loadActiveOrders();
        userOrderState[chatId] = freshState[chatId];

        bot.answerCallbackQuery(query.id, { text: 'Item dihapus.' });

        // Refresh Cart Page (Edit)
        const cart = getCart(chatId);
        const cartData = require('../../lib/ui').getCartMessageData(cart);
        bot.editMessageText(cartData.text, {
            chat_id: chatId,
            message_id: messageId,
            parse_mode: 'Markdown',
            reply_markup: cartData.reply_markup
        }).catch(() => { });
        return true;
    }

    // 11. Checkout Cart
    // TODO: Implement checkout logic in Phase 3
    if (data === CALLBACKS.CHECKOUT_CART) {
        const cart = getCart(chatId);
        if (!cart || cart.length === 0) {
            return bot.answerCallbackQuery(query.id, { text: MESSAGES.CART_EMPTY, show_alert: true });
        }

        // Create Order State for Multi-Item
        // Preserve existing props (like 'cart') but overwrite checkout fields
        userOrderState[chatId] = {
            ...userOrderState[chatId],
            items: cart, // Array of { productId, qty }
            status: 'CHECKOUT_PROCESS',
            createdAt: Date.now()
        };
        // Clear single-product fields if any
        delete userOrderState[chatId].productId;
        delete userOrderState[chatId].qty;

        saveActiveOrders(userOrderState);

        // Send Payment Page
        await sendPaymentPage(bot, chatId, PRODUCTS, userOrderState);
        bot.answerCallbackQuery(query.id);
        return true;
    }

    return false; // Not handled
};

module.exports = { handleUserCallback };
