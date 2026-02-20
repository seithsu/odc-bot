const adminCallback = require('./admin/adminCallback');
const userCallback = require('./user/userCallback');
const log = require('../lib/logger');
const { CALLBACKS } = require('../lib/constants');

const handleCallbackQuery = async (bot, query, state) => {
    const { adminState } = state;
    const chatId = query.message.chat.id;
    const data = query.data;

    log.debug('cb', `[${chatId}] ${query.from.username || 'anon'}: ${data}`);

    // --- MODAL BLOCKER ---
    // If inside a modal state (like adding product), block interactions except cancel
    if (adminState[chatId] && adminState[chatId].action && adminState[chatId].action.startsWith('adding_product') && data !== CALLBACKS.CANCEL_ADD_PRODUCT) {
        return bot.answerCallbackQuery(query.id, {
            text: '⚠️ Sedang tambah produk! Selesaikan atau tekan Batal.',
            show_alert: true
        });
    }

    try {
        // 1. Try Admin Callback
        const handledAdmin = await adminCallback.handleAdminCallback(bot, query, state);
        if (handledAdmin) {
            return;
        }

        // 2. Try User Callback
        const handledUser = await userCallback.handleUserCallback(bot, query, state);
        if (handledUser) {
            return;
        }

        // 3. Unhandled
        bot.answerCallbackQuery(query.id);
        log.warn('cb', `Unhandled callback: ${data}`);

    } catch (err) {
        log.error('cb', `Error handling callback: ${err.message}`, err);
        bot.answerCallbackQuery(query.id, { text: '❌ Terjadi kesalahan sistem.', show_alert: true });
    }
};

module.exports = {
    handleCallbackQuery
};
