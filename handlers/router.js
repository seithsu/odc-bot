const adminHandler = require('./admin/adminHandler');
const userHandler = require('./user/userHandler');
const { getUser } = require('../lib/database');
const log = require('../lib/logger');

const handleMessage = async (bot, msg, state) => {
    const chatId = msg.chat.id;
    const text = msg.text ? msg.text.trim() : '';
    const username = msg.from.username ? `@${msg.from.username}` : msg.from.first_name;

    // 1. Register User (Always)
    getUser(chatId, username);

    // 2. Admin State (Highest Priority)
    if (state.adminState[chatId]) {
        try {
            const handled = await adminHandler.handleAdminState(bot, msg, state);
            if (handled) return;
        } catch (e) {
            log.error('handler', 'Admin State Error', e);
            bot.sendMessage(chatId, '❌ Terjadi kesalahan pada state admin.');
            delete state.adminState[chatId]; // Reset on error
            return;
        }
    }

    // 3. User State (Interactive Order)
    if (state.userOrderState[chatId]) {
        try {
            const handled = await userHandler.handleUserState(bot, msg, state);
            if (handled) return;
            // If not handled (e.g. user typed a command), continue to Command Checks
        } catch (e) {
            log.error('handler', 'User State Error', e);
            // Don't modify state blindly, let user retry or manually cancel
        }
    }

    // 4. Admin Commands (e.g. /panel)
    // Check if text is admin command
    if (text) {
        try {
            const handledAdmin = await adminHandler.handleAdminCommand(bot, msg);
            if (handledAdmin) return;
        } catch (e) {
            log.error('handler', 'Admin Command Error', e);
        }
    }

    // 5. User Commands (e.g. /start, Menu)
    if (text) {
        log.debug('handler', `Handling user command: ${text}`);
        try {
            const handledUser = await userHandler.handleUserCommand(bot, msg, state);
            if (handledUser) return;
        } catch (e) {
            log.error('handler', 'User Command Error', e);
        }
    }

    // 6. Generic Message (Search Product)
    if (text) {
        try {
            await userHandler.handleGenericMessage(bot, msg);
        } catch (e) {
            console.error('Generic Message Error', e);
        }
    }
};

module.exports = {
    handleMessage,
    sendWelcome: userHandler.sendWelcomeMessage
};
