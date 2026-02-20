
require('dotenv').config();

// --- ENV VALIDATION ---
if (!process.env.BOT_TOKEN) {
    console.error('❌ FATAL: BOT_TOKEN tidak ditemukan di file .env!');
    console.error('   Pastikan file .env ada dan berisi BOT_TOKEN=<token_bot_anda>');
    process.exit(1);
}
if (!process.env.ACCESS_OWNER_CHAT_ID) {
    console.warn('⚠️ WARNING: ACCESS_OWNER_CHAT_ID tidak diset di .env.');
    console.warn('   Fitur notifikasi admin, restock reminder, dan error alert tidak akan berfungsi.');
}

try {
    const TelegramBot = require('node-telegram-bot-api');
    const CONFIG = require('./config/config');
    const { handleMessage, sendWelcome } = require('./handlers/router');
    const { handleCallbackQuery } = require('./handlers/callbackRouter');
    const { loadActiveOrders, saveActiveOrders, loadProducts, loadUsers, saveUsers, loadAdmins, resetHistory } = require('./lib/database');
    const { isOwner } = require('./lib/utils');
    const log = require('./lib/logger');
    const { handleSystemError } = log;
    const util = require('util');
    const { performBackup } = require('./lib/backup');

    // --- INITIALIZATION ---

    const bot = new TelegramBot(CONFIG.botToken, { polling: true });

    // Start Services
    bot.getMe().then(me => {
        log.info('bot', `GETME SUCCESS: ${me.username} (${me.id})`);
    }).catch(err => {
        log.error('bot', `GETME ERROR: ${err.message}`);
    });

    // Override Telegram command menu (only 3 commands)
    bot.setMyCommands([
        { command: 'start', description: '🛍️ Mulai & Lihat Produk' },
        // { command: 'panel', description: '🔒 Panel Admin' },
        { command: 'caraorder', description: '❓ Cara Order' },
        { command: 'help', description: '📖 Bantuan & Daftar Perintah' },
        { command: 'mystatus', description: '👤 Cek Order Aktif' }
    ]).catch(err => log.error('bot', `SetMyCommands Error: ${err.message}`));

    // Set Admin Commands (Exclusively for Admins/Owner)
    const adminCommands = [
        { command: 'start', description: '🛍️ Mulai & Lihat Produk' },
        { command: 'panel', description: '🔒 Panel Admin' },
        { command: 'caraorder', description: '❓ Cara Order' },
        { command: 'help', description: '📖 Bantuan & Daftar Perintah' },
        { command: 'mystatus', description: '👤 Cek Order Aktif' }
    ];

    const ADMINS_LIST = loadAdmins();
    const OWNER_ID = process.env.ACCESS_OWNER_CHAT_ID; // Use env directly or CONFIG if available
    const allAdmins = [OWNER_ID, ...ADMINS_LIST].filter(Boolean);
    const uniqueAdmins = [...new Set(allAdmins)];

    uniqueAdmins.forEach(adminId => {
        bot.setMyCommands(adminCommands, { scope: { type: 'chat', chat_id: adminId } })
            .catch(e => log.error('bot', `SetAdminCommands Error (${adminId}): ${e.message}`));
    });

    // --- STATE MANAGEMENT ---
    const adminState = {};
    const userOrderState = loadActiveOrders();

    // Combined State Object to pass down
    const STATE = {
        adminState,
        userOrderState
    };

    const { checkRateLimit } = require('./lib/rateLimiter');

    // --- HANDLERS ---

    // 1. Message Handler
    bot.on('message', (msg) => {
        // Rate Limit Check
        if (checkRateLimit(msg.from.id)) return;

        log.debug('msg', `[${msg.chat.id}] ${msg.from.username || 'anon'}: ${msg.text || '(media)'}`);
        try {
            const chatId = msg.chat.id;
            // Modal Block: If adding product OR other interactive admin states
            // The handler (handleMessage) logic will handle /cancel specifically.
            const action = STATE.adminState[chatId] && STATE.adminState[chatId].action;
            const isInteractiveState = action && (
                action.startsWith('adding_product') ||
                action.startsWith('adding_saldo') ||
                action.startsWith('adding_admin')
            );

            // Allow /cancel to pass through even if interactive
            const isCancelCommand = msg.text === '/cancel';

            if (!isInteractiveState && msg.text && msg.text.startsWith('/') && !isCancelCommand) {
                // Command Handling
                const text = msg.text;

                if (text === '/start') {
                    sendWelcome(bot, msg.chat.id);
                }
                else {
                    // All other commands -> Pass to handleMessage (e.g., /panel, /cancel, /caraorder)
                    handleMessage(bot, msg, STATE).catch(err => handleSystemError(bot, err, 'message_handler_cmd'));
                }
            }
            else {
                // Normal Message Handling (Non-Command)
                handleMessage(bot, msg, STATE).catch(err => handleSystemError(bot, err, 'message_handler'));
            }
        } catch (err) {
            handleSystemError(bot, err, 'message_wrapper');
        }
    });

    // 2. Callback Query Handler
    bot.on('callback_query', (query) => {
        // Rate Limit Check
        if (checkRateLimit(query.from.id)) return;

        try {
            log.debug('cb', `[${query.from.id}] ${query.from.username || 'anon'}: ${query.data}`);
            handleCallbackQuery(bot, query, STATE).catch(err => handleSystemError(bot, err, 'callback_handler'));
        } catch (err) {
            handleSystemError(bot, err, 'callback_wrapper');
        }
    });

    // 3. Polling Error
    bot.on('polling_error', (error) => {
        // Ignore harmless timeout errors, log others
        if (error.code !== 'EFATAL' && error.code !== 'ETIMEDOUT') {
            log.warn('polling', `${error.code}: ${error.message}`);
        }
    });


    log.info('bot', 'Bot ODC STORE is running...');

    // --- SCHEDULER: BACKUP & PAYMENT TIMEOUT & EXPIRY ---
    const checkExpiredStock = () => {
        try {
            const PRODUCTS = loadProducts();
            let isChanged = false;
            const now = Date.now();
            const { TEXTS } = require('./lib/constants'); // Lazy load constants

            let expiredReport = [];

            PRODUCTS.forEach(p => {
                if (!p.expiryDays || p.expiryDays <= 0) return;

                const expiryMs = p.expiryDays * 24 * 60 * 60 * 1000;
                const validAccounts = [];
                const expiredAccounts = [];

                p.accounts.forEach(acc => {
                    // Handle both object and legacy string
                    if (typeof acc === 'object' && acc.addedAt) {
                        if ((now - acc.addedAt) > expiryMs) {
                            expiredAccounts.push(acc);
                        } else {
                            validAccounts.push(acc);
                        }
                    } else {
                        validAccounts.push(acc);
                    }
                });

                if (expiredAccounts.length > 0) {
                    p.accounts = validAccounts;
                    p.stock = p.accounts.length;
                    isChanged = true;

                    expiredAccounts.forEach(accObj => {
                        addUnsold(p.name, accObj);
                        expiredReport.push(`[${p.name}] ${accObj.account}`);
                    });
                    log.info('expiry', `${expiredAccounts.length} accounts moved to unsold for ${p.name}`);
                }
            });

            if (isChanged) {
                saveProducts(PRODUCTS);
            }

            // Send Report to Owner
            if (expiredReport.length > 0 && CONFIG.ownerChatId) {
                const fileContent = expiredReport.join('\n');
                const buffer = Buffer.from(fileContent, 'utf8');
                const dateStr = new Date().toISOString().split('T')[0];
                const filename = `expired_stock_${dateStr}.txt`;

                bot.sendDocument(CONFIG.ownerChatId, buffer, {
                    caption: TEXTS.EXPIRY_NOTIFICATION_HEADER,
                    parse_mode: 'Markdown'
                }, {
                    filename: filename,
                    contentType: 'text/plain'
                }).catch(err => log.error('expiry', 'Failed to send report', err));
            }
        } catch (error) {
            log.error('expiry', 'Check Expired Stock Error', error);
        }
    };

    // Run Expiry Check every hour
    setInterval(checkExpiredStock, 60 * 60 * 1000);
    // Also run once on startup
    checkExpiredStock();


    // 1. Backup shortly after start (Delay 5s to ensure bot boots first)
    setTimeout(() => {
        try {
            log.info('backup', 'Running initial backup...');
            performBackup();
        } catch (err) {
            log.error('backup', 'Init Error', err);
        }
    }, 5000);

    // 2. Schedule Backup every 6 hours (21600000 ms)
    setInterval(() => {
        try {
            performBackup();
        } catch (evt) {
            log.error('backup', 'Schedule Error', evt);
        }
    }, CONFIG.backupIntervalMs);

    // --- PAYMENT TIMEOUT SYSTEM ---
    // --- AUTO-RESTOCK REMINDER (Configurable) ---
    setInterval(() => {
        try {
            const products = loadProducts();
            const lowStock = products.filter(p => p.stock <= CONFIG.restockAlertThreshold);

            if (lowStock.length > 0) {
                let msg = `🔔 **REMINDER RESTOCK**\n━━━━━━━━━━━━━━━━━━\n\nProduk berikut stoknya **RENDAH/KOSONG**:\n\n`;
                lowStock.forEach((p, i) => {
                    const icon = p.stock === 0 ? '❌' : '⚠️';
                    msg += `${i + 1}. ${icon} **${p.name}** (Stok: ${p.stock})\n`;
                });
                msg += `\nTotal: ${lowStock.length} produk perlu restock!`;

                bot.sendMessage(CONFIG.ownerChatId, msg, { parse_mode: 'Markdown' }).catch(() => { });
            }
        } catch (err) {
            log.error('restock', 'Reminder Error', err);
        }
    }, CONFIG.restockReminderIntervalMs);
    const PAYMENT_TIMEOUT_MS = CONFIG.paymentTimeoutMs;
    const CONFIRM_TIMEOUT_MS = CONFIG.confirmTimeoutMs;

    setInterval(() => {
        try {
            const now = Date.now();
            let canceledCount = 0;
            let updatesCount = 0;

            for (const chatId of Object.keys(userOrderState)) {
                const order = userOrderState[chatId];
                if (!order || !order.createdAt) continue;

                const orderAge = now - order.createdAt;

                // Timeout for payment/proof (30 min default)
                if ((order.status === 'WAITING_PAYMENT' || order.status === 'WAITING_PROOF') && orderAge > PAYMENT_TIMEOUT_MS) {
                    bot.sendMessage(chatId, `⏰ **ORDER KADALUARSA**\n\nOrder Anda telah dibatalkan otomatis karena tidak ada pembayaran dalam ${CONFIG.paymentTimeoutMinutes} menit.`, { parse_mode: 'Markdown' }).catch(() => { });

                    if (order.invoiceMessageId) {
                        bot.deleteMessage(chatId, order.invoiceMessageId).catch(() => { });
                    }

                    // Preserve cart when auto-cancelling expired payment
                    const existingCart = userOrderState[chatId]?.cart;
                    delete userOrderState[chatId];
                    if (existingCart && existingCart.length > 0) {
                        userOrderState[chatId] = { cart: existingCart, status: 'CARTING' };
                    }
                    canceledCount++;
                }
                // Reminder System for Admin Confirmation (No Auto-Cancel)
                else if (order.status === 'WAITING_CONFIRM' && orderAge > CONFIRM_TIMEOUT_MS) {
                    // Check if we should remind (Every X minutes)
                    const REMINDER_INTERVAL = CONFIG.reminderIntervalMs;
                    const lastReminded = order.lastRemindedAt || 0;

                    if (now - lastReminded > REMINDER_INTERVAL) {
                        const { TEXTS } = require('./lib/constants'); // Lazy load
                        const durationMins = Math.round(orderAge / 60000);

                        // Send spam notification to owner
                        bot.sendMessage(CONFIG.ownerChatId, util.format(TEXTS.ADMIN_REMINDER, chatId, durationMins), { parse_mode: 'Markdown' }).catch(() => { });

                        // Update last reminded time
                        order.lastRemindedAt = now;
                        updatesCount++;
                    }
                }
            }

            if (canceledCount > 0 || updatesCount > 0) {
                saveActiveOrders(userOrderState);
            }
            if (canceledCount > 0) {
                log.info('timeout', `Auto-canceled ${canceledCount} expired orders.`);
            }
        } catch (err) {
            log.error('timeout', 'Payment Timeout Error', err);
        }
    }, 30 * 1000); // Check every 30 seconds

    // Handle Uncaught Exceptions
    process.on('uncaughtException', (error) => {
        handleSystemError(bot, error, 'UncaughtException');
    });

    process.on('unhandledRejection', (reason, promise) => {
        log.error('rejection', `Unhandled Rejection: ${reason}`);
    });

    // --- GRACEFUL SHUTDOWN (penting untuk PM2 restart) ---
    const gracefulShutdown = async (signal) => {
        log.info('shutdown', `${signal} received. Saving state...`);
        try {
            // 1. Save active orders
            saveActiveOrders(userOrderState);
            log.info('shutdown', 'Active orders saved.');

            // 2. Perform backup
            const { performBackup } = require('./lib/backup');
            performBackup();
            log.info('shutdown', 'Backup completed.');

            // 3. Stop polling
            bot.stopPolling();
            log.info('shutdown', 'Polling stopped.');

            log.info('shutdown', 'Graceful shutdown complete. Bye!');
            process.exit(0);
        } catch (err) {
            log.error('shutdown', 'Error during shutdown', err);
            process.exit(1);
        }
    };

    process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
    process.on('SIGINT', () => gracefulShutdown('SIGINT'));

} catch (err) {
    console.error('FATAL STARTUP ERROR:', err);
}