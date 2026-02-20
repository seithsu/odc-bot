const CONFIG = require('../../config/config');
const log = require('../../lib/logger');
const { isAdmin, isOwner, getCurrentTime } = require('../../lib/utils');
const {
    loadProducts, loadUsers, getUser, saveActiveOrders, loadHistory, loadAdmins,
    addOrderToHistory, saveProducts
} = require('../../lib/database');
const {
    getPaginationInlineKeyboard,
    getProductList,
    getProductDetail
} = require('../../lib/ui');
const {
    sendQuantityMenu,
    sendPaymentPage,
    sendProductCatalog,
    updateQuantityMessage,
    sendOrderSuccessMessage,
    sendCartPage
} = require('../../lib/botActions');
const { getCart, deleteOrderPreserveCart } = require('../../lib/cart');
const { MENUS, COMMANDS, STATES, MESSAGES, TEXTS, CALLBACKS, LABELS } = require('../../lib/constants');

const handleUserCommand = async (bot, msg, state) => {
    const chatId = msg.chat.id;
    const text = msg.text ? msg.text.trim() : '';
    const username = msg.from.username ? `@${msg.from.username}` : msg.from.first_name;

    // --- COMMANDS ---

    if (text === COMMANDS.START) {
        await sendWelcomeMessage(bot, chatId);
        return true;
    }

    if (text === COMMANDS.HELP) {
        const ADMINS = loadAdmins();
        const isAdminUser = isAdmin(chatId, ADMINS);
        const isOwnerUser = isOwner(chatId);

        let helpText = TEXTS.HELP_HEADER + TEXTS.HELP_USER;

        if (isAdminUser || isOwnerUser) {
            helpText += TEXTS.HELP_ADMIN;
        }

        bot.sendMessage(chatId, helpText, { parse_mode: 'Markdown' });
        return true;
    }

    if (text === COMMANDS.CARA_ORDER || text === MENUS.HOW_TO_ORDER) {
        bot.sendMessage(chatId, TEXTS.CARA_ORDER, { parse_mode: 'Markdown' });
        return true;
    }

    if (text === COMMANDS.MY_STATUS) {
        const user = getUser(chatId, username);
        const activeOrder = state && state.userOrderState ? state.userOrderState[chatId] : null; // Access from passed state
        const PRODUCTS = loadProducts();

        // Ensure name is string and safe for HTML
        const safeName = String(username || 'User').replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

        let statusText = TEXTS.STATUS_HEADER;
        statusText += `🆔 <b>ID</b>: <code>${chatId}</code>\n`;
        statusText += `📛 <b>Nama</b>: ${safeName}\n`;
        if (CONFIG.saldoEnabled) {
            statusText += `💰 <b>Saldo</b>: Rp ${(user.balance || 0).toLocaleString('id-ID')}\n`;
        }
        if (activeOrder) {
            const product = PRODUCTS.find(p => p.id === activeOrder.productId);

            // Translate Status
            let statusIndo = activeOrder.status;
            if (activeOrder.status === STATES.WAITING_PROOF) statusIndo = 'Menunggu Pembayaran (Kirim Bukti)';
            else if (activeOrder.status === STATES.WAITING_CONFIRM) statusIndo = 'Menunggu Konfirmasi Admin';
            else if (activeOrder.status === STATES.INPUTTING_QTY) statusIndo = 'Memasukkan Jumlah';
            else if (activeOrder.status === STATES.SELECTING_QTY) statusIndo = 'Memilih Jumlah';
            statusText += `━━━━━━━━━━━━━━━━━━\n`;
            statusText += `📦 <b>Order Aktif</b>\n`;
            statusText += ` - Produk: ${product ? product.name : 'Unknown'}\n`;
            statusText += ` - Jumlah: ${activeOrder.qty || '-'}\n`;
            statusText += ` - Status: ${statusIndo}\n`;
        } else {
            statusText += `━━━━━━━━━━━━━━━━━━\n`;
            statusText += `📦 <b>Order Aktif</b>: Tidak ada\n`;
        }

        bot.sendMessage(chatId, statusText, { parse_mode: 'HTML' }).catch(err => {
            console.error('[MyStatus] HTML Error:', err.message);
            // Fallback to simple text
            const plainText = statusText.replace(/<b>/g, '').replace(/<\/b>/g, '').replace(/<code>/g, '').replace(/<\/code>/g, '');
            bot.sendMessage(chatId, plainText);
        });
        return true;
    }

    if (text === MENUS.PRODUCT_CATALOG) {
        const PRODUCTS = loadProducts();
        sendProductCatalog(bot, chatId, PRODUCTS, 1);
        return true;
    }

    if (text === MENUS.CART || text === COMMANDS.CART) {
        const cart = getCart(chatId);
        sendCartPage(bot, chatId, cart);
        return true;
    }

    if (text === MENUS.ORDER_HISTORY) {
        const history = loadHistory();
        const userHistory = history.filter(h => h.userId === chatId.toString());

        if (userHistory.length === 0) {
            bot.sendMessage(chatId, MESSAGES.HISTORY_EMPTY, { parse_mode: 'Markdown' });
            return true;
        }

        userHistory.sort((a, b) => b.date - a.date);
        const page = 1;
        const perPage = 5;
        const totalPages = Math.ceil(userHistory.length / perPage);
        const pageOrders = userHistory.slice(0, perPage);

        let historyMsg = `📜 **RIWAYAT ORDER ANDA**\n(Hal ${page}/${totalPages} • Total: ${userHistory.length} transaksi)\n\n`;
        historyMsg += pageOrders.map((h, i) => {
            const dateObj = new Date(h.date);
            const date = dateObj.toLocaleDateString('id-ID', { day: '2-digit', month: 'short' });
            const time = dateObj.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
            return `${i + 1}. 📦 **${h.productName} (x${h.qty})**\n   💰 Rp ${parseInt(h.totalPrice).toLocaleString('id-ID')}  |  📅 ${date}, ${time}\n   🆔 \`${h.id || '???'}\``;
        }).join('\n\n');

        const navButtons = [];
        if (totalPages > 1) navButtons.push({ text: LABELS.NEXT, callback_data: `${CALLBACKS.HISTORY_PAGE_PREFIX}2` });

        bot.sendMessage(chatId, historyMsg, {
            parse_mode: 'Markdown',
            reply_markup: navButtons.length > 0 ? { inline_keyboard: [navButtons] } : undefined
        });
        return true;
    }

    if (text === MENUS.CONTACT_ADMIN) {
        bot.sendMessage(chatId, `${TEXTS.CONTACT_ADMIN} ${CONFIG.ownerUsername}`);
        return true;
    }

    return false;
};

// State logic
const handleUserState = async (bot, msg, state) => {
    const chatId = msg.chat.id;
    const textInput = msg.text ? msg.text.trim() : '';
    const { userOrderState } = state;
    const order = userOrderState[chatId];

    if (!order) return false;

    const PRODUCTS = loadProducts();

    // 1. Inputting Quantity
    if (order.status === STATES.INPUTTING_QTY) {
        const product = PRODUCTS.find(p => p.id === order.productId);
        if (!product) {
            deleteOrderPreserveCart(userOrderState, chatId);
            saveActiveOrders(userOrderState);
            bot.sendMessage(chatId, MESSAGES.PRODUCT_NOT_FOUND);
            return true;
        }

        if (textInput && /^\d+$/.test(textInput)) {
            const qty = parseInt(textInput);
            if (qty > 0 && qty <= product.stock) {
                order.qty = qty;
                order.status = STATES.SELECTING_QTY;
                updateQuantityMessage(bot, chatId, userOrderState, PRODUCTS);
                saveActiveOrders(userOrderState);
                bot.deleteMessage(chatId, msg.message_id).catch(() => { });
                bot.sendMessage(chatId, `${MESSAGES.INPUT_QTY_SUCCESS} ${qty}`);
            } else {
                bot.sendMessage(chatId, `${MESSAGES.INPUT_QTY_INVALID}\nMasukkan angka antara 1 - ${product.stock}.`, { parse_mode: 'Markdown' })
                    .then(s => setTimeout(() => bot.deleteMessage(chatId, s.message_id).catch(() => { }), 3000));
                bot.deleteMessage(chatId, msg.message_id).catch(() => { });
            }
            return true;
        } else {
            const isNavigation = Object.values(MENUS).includes(textInput) || (textInput.startsWith('/') && textInput !== '/mystatus');
            if (isNavigation) return false;

            bot.sendMessage(chatId, MESSAGES.ONLY_NUMBER, { parse_mode: 'Markdown' })
                .then(s => setTimeout(() => bot.deleteMessage(chatId, s.message_id).catch(() => { }), 3000));
            bot.deleteMessage(chatId, msg.message_id).catch(() => { });
            return true;
        }
    }

    // 2. Waiting Proof
    if (order.status === STATES.WAITING_PROOF) {
        if (msg.photo || msg.document) {
            // IMMEDIATE STATE UPDATE to prevent race condition (double events)
            order.status = STATES.WAITING_CONFIRM;
            saveActiveOrders(userOrderState);

            bot.sendMessage(chatId, MESSAGES.PROOF_RECEIVED);

            // Notify Admins
            const username = msg.from.username ? `@${msg.from.username}` : msg.from.first_name;
            const caption = `📢 **ORDER BARU**\n\nUser: ${username} (ID: \`${chatId}\`)\nTotal: **Rp ${order.amount.toLocaleString('id-ID')}**\nStatus: Menunggu Konfirmasi`;
            const opts = {
                caption: caption, parse_mode: 'Markdown',
                reply_markup: { inline_keyboard: [[{ text: LABELS.APPROVE, callback_data: `${CALLBACKS.APPROVE_TX_PREFIX}${chatId}` }, { text: LABELS.REJECT, callback_data: `${CALLBACKS.REJECT_TX_PREFIX}${chatId}` }]] }
            };

            const ADMINS = loadAdmins();
            const recipients = [...new Set([...ADMINS, CONFIG.ownerChatId])].filter(Boolean); // Unique

            recipients.forEach(adminId => {
                const fwdOpts = { ...opts, disable_notification: false };
                if (msg.photo) bot.sendPhoto(adminId, msg.photo[msg.photo.length - 1].file_id, fwdOpts).catch(() => { });
                else bot.sendDocument(adminId, msg.document.file_id, fwdOpts).catch(() => { });
            });
            return true;
        }
    } else if (order.status === STATES.WAITING_CONFIRM) {
        // If user sends more photos while already waiting confirm, just ignore or remind them
        if (msg.photo || msg.document) {
            return true; // Ignore without reply to avoid spam, or:
            // bot.sendMessage(chatId, MESSAGES.PENDING_ORDER_EXIST);
        }
    }

    // Default: Check if number input for product switching
    if (textInput && /^\d+$/.test(textInput)) {
        // PERBAIKAN: Jika user dalam status WAITING_CONFIRM, biarkan lihat produk TAPI JANGAN HAPUS ORDER LAMA.
        const targetProduct = PRODUCTS.find(p => String(p.id) === String(textInput));
        if (targetProduct) {
            // JANGAN HAPUS ORDER LAMA jika statusnya WAITING_CONFIRM atau WAITING_PROOF
            const isProtected = order && (order.status === STATES.WAITING_CONFIRM || order.status === STATES.WAITING_PROOF);

            if (!isProtected) {
                // Preserve cart data when switching products
                deleteOrderPreserveCart(userOrderState, chatId);
                saveActiveOrders(userOrderState);
            }

            try {
                const detailObj = getProductDetail(PRODUCTS, targetProduct.id);
                if (detailObj) {
                    await bot.sendMessage(chatId, detailObj.text, detailObj.options);
                    log.info('product', `User ${chatId} viewed details for ${targetProduct.name} while order active`);
                }
            } catch (err) {
                log.error('product', `Failed to send product detail: ${err.message}`);
                // Fallback: Notify user of error
                bot.sendMessage(chatId, MESSAGES.ERROR_SYSTEM).catch(() => { });
            }
            return true;
        }
    }

    return false;
};

// Generic Message (e.g. Search Product)
const handleGenericMessage = async (bot, msg) => {
    const textInput = msg.text ? msg.text.trim() : '';
    if (!textInput) return false;

    // Commands/Menus should already be handled.
    // This is for "Searching Product by Name / ID"
    const PRODUCTS = loadProducts();
    const detailObj = getProductDetail(PRODUCTS, textInput);
    if (detailObj) {
        bot.sendMessage(msg.chat.id, detailObj.text, detailObj.options);
        return true;
    }
    return false;
};

// --- LOCAL HELPERS ---
async function sendWelcomeMessage(bot, chatId) {
    const adminStatus = isAdmin(chatId, loadAdmins());

    const contextKeyboard = [
        [MENUS.PRODUCT_CATALOG, MENUS.CART, MENUS.ORDER_HISTORY]
    ];
    if (adminStatus) {
        contextKeyboard.push([MENUS.ADMIN_PANEL, MENUS.CONTACT_ADMIN, MENUS.HOW_TO_ORDER]);
    } else {
        contextKeyboard.push([MENUS.CONTACT_ADMIN, MENUS.HOW_TO_ORDER]);
    }

    const opts = {
        reply_markup: {
            keyboard: contextKeyboard,
            resize_keyboard: true,
            one_time_keyboard: false
        }
    };

    await bot.sendMessage(chatId, MESSAGES.WELCOME, opts);

    // Auto-Show Product Catalog
    const PRODUCTS = loadProducts();
    try {
        await sendProductCatalog(bot, chatId, PRODUCTS, 1);
    } catch (e) {
        log.debug('catalog', `Auto-show catalog error: ${e.message}`);
    }
}

module.exports = {
    handleUserCommand,
    handleUserState,
    handleGenericMessage,
    sendWelcomeMessage // Export if needed by others
};
