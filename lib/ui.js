const CONFIG = require('../config/config');
const { parsePrice, getCurrentTime } = require('./utils');
const { CALLBACKS, MESSAGES, LABELS, TEXTS } = require('./constants');
const util = require('util');
const { loadHistory } = require('./database'); // Needed for social proof in getProductDetail

const getProductList = (PRODUCTS, page = 1) => {
    const itemsPerPage = CONFIG.itemsPerPage;
    const startIndex = (page - 1) * itemsPerPage;
    const endIndex = startIndex + itemsPerPage;
    const pageProducts = PRODUCTS.slice(startIndex, endIndex);
    const totalPages = Math.ceil(PRODUCTS.length / itemsPerPage);

    let listText = pageProducts.map(p => {
        const stockStatus = p.stock > 0 ? `(Stok:${p.stock})` : '(Stok: 0)';
        return `[${p.id}]. ${p.name} ${stockStatus}`;
    }).join('\n');
    listText += util.format(TEXTS.PAGE_INFO, page, totalPages);
    return listText;
};

const getPaginationInlineKeyboard = (PRODUCTS, page) => {
    const itemsPerPage = CONFIG.itemsPerPage;
    const totalPages = Math.ceil(PRODUCTS.length / itemsPerPage);
    const keyboard = [];
    const navigationRow = [];

    if (page > 1) navigationRow.push({ text: LABELS.PREV, callback_data: `${CALLBACKS.PAGE_PREFIX}${page - 1}` });
    if (page < totalPages) navigationRow.push({ text: LABELS.NEXT, callback_data: `${CALLBACKS.PAGE_PREFIX}${page + 1}` });
    if (navigationRow.length > 0) keyboard.push(navigationRow);

    return { reply_markup: { inline_keyboard: keyboard } };
};



const getProductDetail = (PRODUCTS, id) => {
    let product = PRODUCTS.find(p => p.id === id);
    if (!product) {
        product = PRODUCTS.find(p => p.name.toLowerCase().includes(id.toLowerCase()));
    }

    if (!product) return null;

    const soldCount = product.sold || 0;
    const priceNum = typeof product.price === 'number' ? product.price : parsePrice(product.price);
    const stockStatus = product.stock > 0 ? `${LABELS.STOCK_AVAILABLE} (${product.stock})` : LABELS.STOCK_EMPTY;
    const timeInfo = getCurrentTime();

    let lastBoughtText = '';
    if (soldCount > 0) {
        const history = loadHistory();
        const productOrders = history.filter(h => h.productName === product.name);
        if (productOrders.length > 0) {
            const lastOrder = productOrders[productOrders.length - 1];
            if (typeof lastOrder.date === 'number') {
                const elapsed = Date.now() - lastOrder.date;
                const mins = Math.floor(elapsed / 60000);
                const hours = Math.floor(elapsed / 3600000);
                const days = Math.floor(elapsed / 86400000);
                if (mins < 60) lastBoughtText = util.format(TEXTS.LAST_BOUGHT_MINS, mins);
                else if (hours < 24) lastBoughtText = util.format(TEXTS.LAST_BOUGHT_HOURS, hours);
                else lastBoughtText = util.format(TEXTS.LAST_BOUGHT_DAYS, days);
            }
        }
    }

    // Handle multi-line descriptions safely for Markdown italic
    const rawDesc = product.detail || '-';
    const descFormatted = rawDesc.split('\n').map(line => `_${line}_`).join('\n');

    const msg = TEXTS.PRODUCT_DETAIL_HEADER +
        `🏷️ **Nama**: ${product.name}\n` +
        `💰 **Harga**: Rp ${priceNum.toLocaleString('id-ID')}\n` +
        `📦 **Stok**: ${stockStatus}\n` +
        `🔥 **Terjual**: ${soldCount}\n` +
        (lastBoughtText ? `${lastBoughtText}\n` : '') +
        `📝 **Deskripsi**: ${descFormatted}` +
        `\n━━━━━━━━━━━━━━━━━━` +
        timeInfo;

    const inlineKeyboard = [];
    if (product.stock > 0) {
        inlineKeyboard.push([
            { text: LABELS.BUY, callback_data: `${CALLBACKS.BUY_PRODUCT_PREFIX}${product.id}` }
        ]);
    } else {
        inlineKeyboard.push([
            { text: LABELS.BACK, callback_data: CALLBACKS.OPEN_PRODUCTS },
            { text: LABELS.VIEW_CART, callback_data: CALLBACKS.VIEW_CART }
        ]);
    }

    return {
        text: msg,
        options: {
            parse_mode: 'Markdown',
            reply_markup: { inline_keyboard: inlineKeyboard }
        }
    };
};

const getStockListText = (PRODUCTS, page = 1) => {
    const itemsPerPage = CONFIG.itemsPerPage;
    const startIndex = (page - 1) * itemsPerPage;
    const endIndex = startIndex + itemsPerPage;
    const pageProducts = PRODUCTS.slice(startIndex, endIndex);
    const totalPages = Math.ceil(PRODUCTS.length / itemsPerPage);

    if (pageProducts.length === 0) return MESSAGES.NO_PRODUCTS;

    let text = util.format(TEXTS.STOCK_LIST_HEADER, page, totalPages);
    text += pageProducts.map(p => {
        return `[${p.id}] ${p.name}\n${util.format(TEXTS.STOCK_ITEM_DETAIL, p.stock, p.sold || 0)}`;
    }).join('\n\n');
    return text;
};

const getStockListKeyboard = (PRODUCTS, page) => {
    const itemsPerPage = CONFIG.itemsPerPage;
    const totalPages = Math.ceil(PRODUCTS.length / itemsPerPage);
    const keyboard = [];
    const navigationRow = [];

    if (page > 1) navigationRow.push({ text: LABELS.PREV, callback_data: `${CALLBACKS.STOCK_PAGE_PREFIX}${page - 1}` });
    if (page < totalPages) navigationRow.push({ text: LABELS.NEXT, callback_data: `${CALLBACKS.STOCK_PAGE_PREFIX}${page + 1}` });

    keyboard.push(navigationRow);
    keyboard.push([{ text: LABELS.BACK, callback_data: CALLBACKS.ADMIN_BACK_PANEL }]);
    return { reply_markup: { inline_keyboard: keyboard } };
};

const getQuantityMessageData = (product, qty, mode = 'DIRECT') => {
    const priceNum = typeof product.price === 'number' ? product.price : parsePrice(product.price);
    const totalPrice = (priceNum * qty).toLocaleString('id-ID');
    const timeInfo = getCurrentTime();

    const rawDesc = (product.detail || '-').split('\n').map(line => `_${line}_`).join('\n');

    const msg = TEXTS.ORDER_DETAIL_HEADER +
        `📦 **Produk**: ${product.name}\n` +
        `📝 **Deskripsi**: ${rawDesc}\n` +
        `━━━━━━━━━━━━━━━━━━\n` +
        `🔢 **Jumlah Beli**: ${qty}\n` +
        `💰 **Harga Satuan**: Rp ${priceNum.toLocaleString('id-ID')}\n` +
        `💵 **Total Harga**: Rp ${totalPrice}\n` +
        `━━━━━━━━━━━━━━━━━━` +
        timeInfo;

    const keyboard = [
        [
            { text: '➖', callback_data: CALLBACKS.QTY_DEC },
            { text: '📝', callback_data: CALLBACKS.QTY_MANUAL },
            { text: '🔄', callback_data: CALLBACKS.QTY_REFRESH },
            { text: '➕', callback_data: CALLBACKS.QTY_INC }
        ],
        [
            { text: '✅ Beli Sekarang', callback_data: CALLBACKS.QTY_CONFIRM },
            { text: '🛒 Masuk Keranjang', callback_data: CALLBACKS.QTY_CONFIRM_CART }
        ],
        [
            { text: LABELS.CANCEL, callback_data: CALLBACKS.QTY_CANCEL }
        ]
    ];

    return { text: msg, reply_markup: { inline_keyboard: keyboard } };
};

const getCartMessageData = (cart) => {
    if (!cart || cart.length === 0) {
        return {
            text: MESSAGES.CART_EMPTY,
            reply_markup: { inline_keyboard: [[{ text: LABELS.CONTINUE_SHOPPING, callback_data: CALLBACKS.OPEN_PRODUCTS }]] } // Back to Main Menu
        };
    }

    let msg = MESSAGES.CART_HEADER;
    let total = 0;

    cart.forEach((item, index) => {
        const itemTotal = item.price * item.qty;
        total += itemTotal;
        msg += util.format(MESSAGES.CART_ITEM, index + 1, item.productName, item.qty, itemTotal.toLocaleString('id-ID'));
    });

    msg += util.format(MESSAGES.CART_TOTAL, total.toLocaleString('id-ID'));

    const keyboard = [
        [
            { text: LABELS.CHECKOUT, callback_data: CALLBACKS.CHECKOUT_CART },
            { text: LABELS.CLEAR_CART, callback_data: CALLBACKS.CLEAR_CART }
        ],
        [{ text: LABELS.CONTINUE_SHOPPING, callback_data: CALLBACKS.OPEN_PRODUCTS }]
    ];

    // Add remove buttons per item row
    const removeButtons = [];
    for (let i = 0; i < cart.length; i += 2) {
        const row = [];
        row.push({ text: `❌ Hapus #${i + 1}`, callback_data: `${CALLBACKS.REMOVE_CART_ITEM_PREFIX}${i}` });
        if (i + 1 < cart.length) {
            row.push({ text: `❌ Hapus #${i + 2}`, callback_data: `${CALLBACKS.REMOVE_CART_ITEM_PREFIX}${i + 1}` });
        }
        removeButtons.push(row);
    }

    // Prepend remove buttons
    keyboard.unshift(...removeButtons);

    return { text: msg, reply_markup: { inline_keyboard: keyboard } };
};

module.exports = {
    getProductList,
    getPaginationInlineKeyboard,
    getProductDetail,
    getStockListText,
    getStockListKeyboard,
    getQuantityMessageData,
    getCartMessageData
};
