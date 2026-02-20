const CONFIG = require('../config/config');
const { parsePrice, getCurrentTime, isOwner } = require('./utils');
const { saveActiveOrders, loadActiveOrders, loadHistory, loadProducts, resetHistory, resetStock, saveProducts, deleteProduct, loadUsers } = require('./database');

// const qris = require('./qris'); // Removed, handled by PaymentService
const log = require('./logger');
const { CALLBACKS, MESSAGES, LABELS, TEXTS, STATES } = require('./constants');
const util = require('util');
const ui = require('./ui');
const { processOrder } = require('./services/orderService');
const { deleteOrderPreserveCart } = require('./cart');

// --- ACTION HELPERS ---

const sendProductCatalog = (bot, chatId, PRODUCTS, page = 1) => {
    const caption = TEXTS.CATALOG_HEADER +
        `${ui.getProductList(PRODUCTS, page)}` +
        getCurrentTime();

    bot.sendPhoto(chatId, CONFIG.storeImage, {
        caption: caption,
        ...ui.getPaginationInlineKeyboard(PRODUCTS, page)
    }).catch(err => {
        log.error('catalog', `Gagal kirim gambar: ${err.message}`);
        bot.sendMessage(chatId, caption, ui.getPaginationInlineKeyboard(PRODUCTS, page));
    });
};

const sendQuantityMenu = async (bot, chatId, productId, PRODUCTS, userOrderState, mode = 'DIRECT') => {
    const product = PRODUCTS.find(p => p.id === productId);
    if (!product) return;

    // ALWAYS sync cart from disk first (addToCart writes directly to disk)
    const diskState = loadActiveOrders();
    const diskCart = diskState[chatId]?.cart;

    // Build new state, preserving cart from disk (most authoritative source)
    userOrderState[chatId] = {
        productId,
        qty: 1,
        status: 'SELECTING_QTY',
        mode: mode,
        createdAt: Date.now()
    };

    // Restore cart from disk if present
    if (diskCart && diskCart.length > 0) {
        userOrderState[chatId].cart = diskCart;
    }

    const order = userOrderState[chatId];
    const data = ui.getQuantityMessageData(product, order.qty, mode);

    try {
        const sentMsg = await bot.sendMessage(chatId, data.text, {
            parse_mode: 'Markdown',
            reply_markup: data.reply_markup
        });

        order.messageId = sentMsg.message_id;
        saveActiveOrders(userOrderState);
    } catch (err) {
        log.error('order', 'Send Qty Menu Error', err);
    }
};

const updateQuantityMessage = (bot, chatId, userOrderState, PRODUCTS) => {
    const order = userOrderState[chatId];
    if (!order) return;

    const product = PRODUCTS.find(p => p.id === order.productId);
    if (!product) return;

    const data = ui.getQuantityMessageData(product, order.qty, order.mode);

    bot.editMessageText(data.text, {
        chat_id: chatId,
        message_id: order.messageId,
        parse_mode: 'Markdown',
        reply_markup: data.reply_markup
    }).catch(err => {
        if (err.description && err.description.includes('message is not modified')) return;
        log.debug('ui', `Update Qty Error: ${err.message}`);
    });
};

const sendPaymentPage = async (bot, chatId, PRODUCTS, userOrderState) => {
    const order = userOrderState[chatId];
    if (!order) return;

    const PaymentService = require('./payment/PaymentService');
    let totalAmount = 0;
    let product = null;

    // A. Single Product Mode
    if (order.productId) {
        product = PRODUCTS.find(p => p.id === order.productId);
        if (!product) {
            deleteOrderPreserveCart(userOrderState, chatId);
            saveActiveOrders(userOrderState);
            return bot.sendMessage(chatId, MESSAGES.STOCK_EMPTY);
        }
        if (product.stock < order.qty) {
            // New strict stock check for race condition
            deleteOrderPreserveCart(userOrderState, chatId);
            saveActiveOrders(userOrderState);
            return bot.sendMessage(chatId, `❌ Stok untuk **${product.name}** tidak mencukupi (Sisa: ${product.stock}).\nSilakan kurangi jumlah pembelian.`, { parse_mode: 'Markdown' });
        }
        const price = parsePrice(product.price);
        totalAmount = price * order.qty;
    }
    // B. Multi-Item / Cart Mode
    else if (order.items && order.items.length > 0) {
        // Re-calculate total for security
        for (const item of order.items) {
            const p = PRODUCTS.find(prod => prod.id === item.productId);
            if (p) {
                if (p.stock < item.qty) {
                    bot.sendMessage(chatId, `❌ Stok untuk **${p.name}** tidak mencukupi (Sisa: ${p.stock}).\nSilakan edit keranjang Anda.`);
                    return;
                }
                const price = parsePrice(p.price);
                totalAmount += price * item.qty;
                item.productName = p.name; // Ensure name is up to date
            } else {
                bot.sendMessage(chatId, `❌ Produk ID ${item.productId} tidak ditemukan. Hapus dari keranjang.`);
                return;
            }
        }
    } else {
        return; // Invalid state
    }

    order.amount = totalAmount;

    try {
        // Pass 'product' only if single item, otherwise null. 
        // Adapter handles 'order.items' check.
        const result = await PaymentService.createInvoice(order, product);

        if (!result.success) {
            throw new Error(result.error);
        }

        const replyMarkup = result.replyMarkup;

        // Inject Owner Button if needed
        if (isOwner(chatId)) {
            const hasOwnerBtn = replyMarkup.inline_keyboard.some(row => row.some(btn => btn.callback_data === CALLBACKS.BUY_NOW_OWNER));
            if (!hasOwnerBtn) {
                replyMarkup.inline_keyboard.unshift([{ text: '⚡ Buy Now (Owner)', callback_data: CALLBACKS.BUY_NOW_OWNER }]);
            }
        }

        const sentMsg = await bot.sendPhoto(chatId, result.qrImageUrl, {
            caption: result.caption,
            parse_mode: 'Markdown',
            reply_markup: replyMarkup
        });

        order.status = result.status || 'WAITING_PROOF';
        order.invoiceMessageId = sentMsg.message_id;
        order.createdAt = Date.now();

        saveActiveOrders(userOrderState);

    } catch (err) {
        log.error('payment', 'Create Invoice Error', err);
        deleteOrderPreserveCart(userOrderState, chatId);
        saveActiveOrders(userOrderState);
        bot.sendMessage(chatId, MESSAGES.INVOICE_ERROR);
    }
};

const sendOrderSuccessMessage = (bot, userId, adminChatId, result) => {
    let successMsg = TEXTS.PAYMENT_ACCEPTED_HEADER;

    if (result.isMulti) {
        // Multi-Item
        result.processedItems.forEach((item, idx) => {
            const accList = item.accounts.map((acc, i) => {
                const accStr = typeof acc === 'object' && acc.account ? acc.account : acc;
                return `   • \`${accStr}\``;
            }).join('\n');

            successMsg += `\n📦 **${idx + 1}. ${item.productName}**\n${accList}\n`;
            if (item.accessLink) successMsg += `   🔗 Link: ${item.accessLink}\n`;
        });
        successMsg += TEXTS.PAYMENT_SUCCESS_FOOTER;

        bot.sendMessage(userId, successMsg, { parse_mode: 'Markdown' });
        bot.sendMessage(adminChatId, `✅ Order Multi-Item ID ${userId} sukses diproses. (${result.processedItems.length} items)`);

    } else {
        // Single Item
        const { product, accounts } = result;
        const accList = accounts.map((acc, i) => {
            const accStr = typeof acc === 'object' && acc.account ? acc.account : acc;
            return `👤 **Akun #${i + 1}**:\n\`${accStr}\``;
        }).join('\n\n');

        successMsg += util.format(TEXTS.PAYMENT_SUCCESS_BODY, accList);

        if (product.accessLink) {
            successMsg += `\n\n🔗 **Link Akses / Webmail:**\n${product.accessLink}`;
        }
        if (product.snk) {
            successMsg += `\n\n📜 **SYARAT & KETENTUAN (S&K):**\n${product.snk}`;
        }

        successMsg += TEXTS.PAYMENT_SUCCESS_FOOTER;

        bot.sendMessage(userId, successMsg, { parse_mode: 'Markdown' });
        bot.sendMessage(adminChatId, `✅ Order ID ${userId} sukses diproses. Stok tersisa: ${product.stock}`);
    }
};

const sendAdminPanel = (bot, chatId, username, isAdmin, isOwner) => {
    if (!isAdmin && !isOwner) return;

    const users = loadUsers();
    const totalUsers = Object.keys(users).length;

    let msg = util.format(TEXTS.ADMIN_PANEL_HEADER, username, isOwner ? '👑 OWNER' : '👮 ADMIN', totalUsers);

    const keyboard = [
        [{ text: '📦 Kelola Stok', callback_data: CALLBACKS.ADMIN_STOCK_MENU }, { text: '📊 Laporan Penjualan', callback_data: CALLBACKS.ADMIN_SALES_REPORT }],
        [{ text: '📢 Broadcast Pesan', callback_data: CALLBACKS.ADMIN_BROADCAST_MSG }]
    ];

    if (isOwner) {
        msg += TEXTS.OWNER_MENU_LABEL;
        if (CONFIG.saldoEnabled) {
            keyboard.push(
                [{ text: '➕ Tambah Saldo', callback_data: CALLBACKS.ADMIN_SALDO_ADD }]
            );
        }
        keyboard.push(
            [{ text: '👥 Tambah Admin', callback_data: CALLBACKS.ADMIN_MANAGE_ADD }, { text: '❌ Hapus Admin', callback_data: CALLBACKS.ADMIN_MANAGE_DEL }],
            [{ text: '📋 List Admin', callback_data: CALLBACKS.ADMIN_MANAGE_LIST }]
        );
    }

    bot.sendMessage(chatId, msg, {
        parse_mode: 'Markdown',
        reply_markup: { inline_keyboard: keyboard }
    });
};

const sendSalesReport = (bot, chatId, PRODUCTS, isAdminUser) => {
    if (!isAdminUser) return;

    const history = loadHistory();
    const now = Date.now();
    const oneDay = 24 * 60 * 60 * 1000;
    const oneWeek = 7 * oneDay;
    const oneMonth = 30 * oneDay;

    const todayOrders = history.filter(h => (now - h.date) < oneDay);
    const weekOrders = history.filter(h => (now - h.date) < oneWeek);
    const monthOrders = history.filter(h => (now - h.date) < oneMonth);

    const sumRevenue = (orders) => orders.reduce((sum, h) => sum + (h.totalPrice || 0), 0);
    const sumQty = (orders) => orders.reduce((sum, h) => sum + (h.qty || 0), 0);

    let reportText = TEXTS.DASHBOARD_HEADER;

    reportText += TEXTS.REPORT_TODAY;
    reportText += util.format(TEXTS.REPORT_ITEM, todayOrders.length, sumQty(todayOrders), sumRevenue(todayOrders).toLocaleString('id-ID'));

    reportText += TEXTS.REPORT_WEEK;
    reportText += util.format(TEXTS.REPORT_ITEM, weekOrders.length, sumQty(weekOrders), sumRevenue(weekOrders).toLocaleString('id-ID'));

    reportText += TEXTS.REPORT_MONTH;
    reportText += util.format(TEXTS.REPORT_ITEM, monthOrders.length, sumQty(monthOrders), sumRevenue(monthOrders).toLocaleString('id-ID'));

    reportText += `━━━━━━━━━━━━━━━━━━\n`;

    let totalRevenue = 0;
    reportText += TEXTS.REPORT_PER_PRODUCT;
    PRODUCTS.forEach((p, index) => {
        const sold = p.sold || 0;
        if (sold > 0) {
            const price = parsePrice(p.price);
            const revenue = sold * price;
            totalRevenue += revenue;
            reportText += util.format(TEXTS.REPORT_PRODUCT_ITEM, index + 1, p.name, sold, revenue.toLocaleString('id-ID'));
        }
    });

    if (totalRevenue === 0) reportText += MESSAGES.NO_SALES;
    else reportText += util.format(TEXTS.REPORT_TOTAL_REVENUE, totalRevenue.toLocaleString('id-ID'));

    const buttons = [
        [{ text: '📥 Export CSV', callback_data: CALLBACKS.EXPORT_SALES_CSV }]
    ];

    if (isOwner(chatId)) {
        buttons[0].push({ text: '🗑️ Reset Data', callback_data: CALLBACKS.RESET_SALES_REPORT });
    }

    buttons.push([{ text: LABELS.BACK, callback_data: CALLBACKS.ADMIN_BACK_PANEL }]);

    bot.sendMessage(chatId, reportText, {
        parse_mode: 'Markdown',
        reply_markup: { inline_keyboard: buttons }
    });
};

const exportSalesCSV = (bot, chatId) => {
    const history = loadHistory();

    if (history.length === 0) {
        return bot.sendMessage(chatId, '⚠️ Belum ada data penjualan untuk di-export.');
    }

    const escapeCsv = (val) => {
        const str = String(val == null ? '' : val);
        if (str.includes(',') || str.includes('"') || str.includes('\n') || str.includes('\r')) {
            return '"' + str.replace(/"/g, '""') + '"';
        }
        return str;
    };

    let csv = 'Order ID,Tanggal,Produk,Qty,Harga Satuan,Total,User ID\n';

    history.forEach(h => {
        const date = new Date(h.date).toLocaleString('id-ID', { timeZone: 'Asia/Jakarta' });
        csv += `${escapeCsv(h.id)},${escapeCsv(date)},${escapeCsv(h.productName)},${h.qty},${escapeCsv(h.price)},${h.totalPrice},${h.userId}\n`;
    });

    const buffer = Buffer.from(csv, 'utf8');
    const filename = `laporan_penjualan_${new Date().toISOString().split('T')[0]}.csv`;

    bot.sendDocument(chatId, buffer, {
        caption: `📊 **LAPORAN PENJUALAN**\nTotal: ${history.length} transaksi`,
        parse_mode: 'Markdown'
    }, {
        filename: filename,
        contentType: 'text/csv'
    });
};

const sendStockManagementMenu = (bot, chatId) => {
    bot.sendMessage(chatId, TEXTS.STOCK_MENU_HEADER, {
        parse_mode: 'Markdown',
        reply_markup: {
            inline_keyboard: [
                [{ text: '➕ Tambah Produk', callback_data: CALLBACKS.STOCK_ADD_NEW }, { text: '❌ Hapus Produk', callback_data: CALLBACKS.STOCK_DELETE_PRODUCT }],
                [{ text: '🔍 Cek Stok', callback_data: `${CALLBACKS.STOCK_MENU_PREFIX}check` }, { text: '➕ Input Stok', callback_data: `${CALLBACKS.STOCK_MENU_PREFIX}add` }],
                [{ text: '🗑️ Hapus 1 Akun', callback_data: `${CALLBACKS.STOCK_MENU_PREFIX}delete` }, { text: '✏️ Edit Produk', callback_data: `${CALLBACKS.STOCK_MENU_PREFIX}edit` }],
                [{ text: '⚠️ Reset Stok', callback_data: `${CALLBACKS.STOCK_MENU_PREFIX}reset` }],
                [{ text: LABELS.BACK, callback_data: CALLBACKS.ADMIN_BACK_PANEL }]
            ]
        }
    });
};

const sendStockProductList = (bot, chatId, action, PRODUCTS) => {
    const buttons = [];
    for (let i = 0; i < PRODUCTS.length; i += 2) {
        const row = [];
        row.push({ text: `➕ ${PRODUCTS[i].name}`, callback_data: `${CALLBACKS.STOCK_SELECT_PREFIX}${action}_${PRODUCTS[i].id}` });
        if (i + 1 < PRODUCTS.length) row.push({ text: `➕ ${PRODUCTS[i + 1].name}`, callback_data: `${CALLBACKS.STOCK_SELECT_PREFIX}${action}_${PRODUCTS[i + 1].id}` });
        buttons.push(row);
    }

    let title = '';
    if (action === 'check') title = TEXTS.TITLE_CHECK_STOCK;
    else if (action === 'add') title = TEXTS.TITLE_ADD_STOCK;
    else if (action === 'delete') title = TEXTS.TITLE_DELETE_ACCOUNT;
    else if (action === 'delete_product') title = TEXTS.TITLE_DELETE_PRODUCT;
    else if (action === 'reset') title = TEXTS.TITLE_RESET_STOCK;
    else if (action === 'edit') title = TEXTS.TITLE_EDIT_PRODUCT;

    bot.sendMessage(chatId, util.format(TEXTS.SELECT_PRODUCT_PROMPT, title), {
        parse_mode: 'Markdown',
        reply_markup: {
            inline_keyboard: [...buttons, [{ text: LABELS.BACK, callback_data: CALLBACKS.ADMIN_STOCK_MENU }]]
        }
    });
};

const sendProductEditMenu = (bot, chatId, product) => {
    const numberPrice = typeof product.price === 'number' ? product.price : parsePrice(product.price);
    const msg = TEXTS.EDIT_PRODUCT_HEADER +
        `🆔 ID: ${product.id}\n` +
        `📦 Nama: **${product.name}**\n` +
        `💰 Harga: **Rp ${numberPrice.toLocaleString('id-ID')}**\n` +
        `📄 Detail: _${product.detail}_\n` +
        `🔗 Link Akses: ${product.accessLink ? `_${product.accessLink}_` : TEXTS.VALUE_NONE_YET}\n` +
        `📜 S&K: ${product.snk ? TEXTS.VALUE_EXIST : TEXTS.VALUE_NOT_EXIST}\n` +
        `⏳ Expired: ${product.expiryDays ? util.format(TEXTS.VALUE_DAYS, product.expiryDays) : TEXTS.VALUE_FOREVER}\n\n` +
        TEXTS.EDIT_SELECT_PROMPT;

    bot.sendMessage(chatId, msg, {
        parse_mode: 'Markdown',
        reply_markup: {
            inline_keyboard: [
                [{ text: TEXTS.EDIT_LABELS.NAME, callback_data: `${CALLBACKS.EDIT_FIELD_PREFIX}name_${product.id}` }],
                [{ text: TEXTS.EDIT_LABELS.PRICE, callback_data: `${CALLBACKS.EDIT_FIELD_PREFIX}price_${product.id}` }],
                [{ text: TEXTS.EDIT_LABELS.DETAIL, callback_data: `${CALLBACKS.EDIT_FIELD_PREFIX}detail_${product.id}` }],
                [{ text: TEXTS.EDIT_LABELS.ACCESS, callback_data: `${CALLBACKS.EDIT_FIELD_PREFIX}accessLink_${product.id}` }],
                [{ text: TEXTS.EDIT_LABELS.SNK, callback_data: `${CALLBACKS.EDIT_FIELD_PREFIX}snk_${product.id}` }],
                [{ text: TEXTS.EDIT_LABELS.EXPIRY, callback_data: `${CALLBACKS.EDIT_FIELD_PREFIX}expiryDays_${product.id}` }],
                [{ text: TEXTS.EDIT_LABELS.BACK, callback_data: `${CALLBACKS.STOCK_MENU_PREFIX}edit` }]
            ]
        }
    });
};

const sendCartPage = async (bot, chatId, cart) => {
    const data = ui.getCartMessageData(cart);
    try {
        await bot.sendMessage(chatId, data.text, {
            parse_mode: 'Markdown',
            reply_markup: data.reply_markup
        });
    } catch (err) {
        log.error('cart', 'Send Cart Page Error', err);
    }
};

module.exports = {
    sendProductCatalog,
    sendQuantityMenu,
    updateQuantityMessage,
    sendPaymentPage,
    sendOrderSuccessMessage,
    sendAdminPanel,
    sendSalesReport,
    exportSalesCSV,
    sendStockManagementMenu,
    sendStockProductList,
    sendProductEditMenu,
    sendCartPage
};
