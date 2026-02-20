const { isAdmin, isOwner, getCurrentTime } = require('../../lib/utils');
const CONFIG = require('../../config/config');
const log = require('../../lib/logger');
const { loadProducts, loadAdmins, saveAdmins, deleteProduct, saveActiveOrders, loadUsers, loadHistory, addAuditLog, resetStock, resetHistory } = require('../../lib/database');
const {
    getProductList,
    getStockListText,
    getStockListKeyboard
} = require('../../lib/ui');
const {
    sendAdminPanel,
    sendSalesReport,
    exportSalesCSV,
    sendStockManagementMenu,
    sendStockProductList,
    sendProductEditMenu,
    sendOrderSuccessMessage
} = require('../../lib/botActions');
const { processOrder } = require('../../lib/services/orderService');
const { CALLBACKS, MESSAGES, STATES, LABELS } = require('../../lib/constants');
const { deleteOrderPreserveCart } = require('../../lib/cart');

const handleAdminCallback = async (bot, query, state) => {
    const { adminState, userOrderState } = state;
    const chatId = query.message.chat.id;
    const messageId = query.message.message_id;
    const data = query.data;

    const PRODUCTS = loadProducts();
    const ADMINS = loadAdmins();
    const isAdminUser = isAdmin(chatId, ADMINS);
    const isOwnerUser = isOwner(chatId);

    // --- ACCESS CONTROL ---
    // Moved inside specific blocks to allow fall-through to userCallback

    // --- HANDLERS ---

    // 1. Global Cancel (Admin State)
    if (data === CALLBACKS.CANCEL_STATE || data === CALLBACKS.CANCEL_ADD_PRODUCT) {
        if (adminState[chatId]) {
            const action = adminState[chatId].action;
            delete adminState[chatId];

            if (data === CALLBACKS.CANCEL_ADD_PRODUCT) {
                try { bot.deleteMessage(chatId, messageId).catch(() => { }); } catch (e) { }
                bot.sendMessage(chatId, '❌ Tambah Produk dibatalkan.');
                sendStockManagementMenu(bot, chatId);
            } else {
                bot.sendMessage(chatId, MESSAGES.CANCELLED);
                if (action === STATES.ADDING_STOCK || action === STATES.DELETING_STOCK) {
                    sendStockProductList(bot, chatId, action === STATES.ADDING_STOCK ? 'add' : 'delete', PRODUCTS);
                }
            }
        } else {
            if (data === CALLBACKS.CANCEL_ADD_PRODUCT) {
                try { bot.deleteMessage(chatId, messageId).catch(() => { }); } catch (e) { }
                bot.sendMessage(chatId, '❌ Tambah Produk dibatalkan.');
            } else {
                bot.sendMessage(chatId, '⚠️ Tidak ada proses aktif.');
            }
        }
        bot.answerCallbackQuery(query.id);
        return true;
    }

    // 2. Admin Panels
    if (data === CALLBACKS.ADMIN_STOCK_LIST) {
        if (!isAdminUser && !isOwnerUser) return false; // Allow fallthrough or just return false
        const text = getStockListText(PRODUCTS, 1);
        bot.sendMessage(chatId, text, { parse_mode: 'Markdown', ...getStockListKeyboard(PRODUCTS, 1) });
        return true;
    }

    if (data.startsWith(CALLBACKS.STOCK_PAGE_PREFIX)) {
        if (!isAdminUser && !isOwnerUser) return false;
        const page = parseInt(data.split('_')[2]);
        const listText = getStockListText(PRODUCTS, page);
        bot.editMessageText(listText, {
            chat_id: chatId,
            message_id: messageId,
            parse_mode: 'Markdown',
            ...getStockListKeyboard(PRODUCTS, page)
        }).catch(err => log.error('stock', `Gagal edit stock page: ${err.message}`));
        return true;
    }

    if (data === CALLBACKS.ADMIN_SALES_REPORT) {
        if (!isAdminUser && !isOwnerUser) return false;
        sendSalesReport(bot, chatId, PRODUCTS, isAdminUser || isOwnerUser);
        return true;
    }

    if (data === CALLBACKS.EXPORT_SALES_CSV) {
        if (!isAdminUser && !isOwnerUser) return false;
        exportSalesCSV(bot, chatId);
        return true;
    }

    // 3. Reset Sales Report
    if (data === CALLBACKS.RESET_SALES_REPORT) {
        if (!isOwnerUser) return bot.answerCallbackQuery(query.id, { text: MESSAGES.OWNER_ONLY, show_alert: true });

        const history = loadHistory();
        bot.sendMessage(chatId, `⚠️ **KONFIRMASI RESET PENJUALAN**\n\nData saat ini: ${history.length} transaksi.\n\nApakah Anda yakin ingin **MENGHAPUS SEMUA** riwayat penjualan?\nData lama akan dibackup otomatis sebelum dihapus.`, {
            parse_mode: 'Markdown',
            reply_markup: {
                inline_keyboard: [
                    [
                        { text: '✅ Ya, Reset Data!', callback_data: CALLBACKS.CONFIRM_RESET_SALES },
                        { text: LABELS.CANCEL, callback_data: CALLBACKS.ADMIN_SALES_REPORT }
                    ]
                ]
            }
        });
        return true;
    }

    if (data === CALLBACKS.CONFIRM_RESET_SALES) {
        if (!isOwnerUser) return bot.answerCallbackQuery(query.id, { text: MESSAGES.OWNER_ONLY, show_alert: true });

        const result = resetHistory();
        if (result.success) {
            bot.editMessageText(`${MESSAGES.SUCCESS_RESET}\n\nTotal dihapus: ${result.count} data transaksi.\nTotal produk di-reset: ${result.statsReset || 0} item.\nBackup tersimpan di:\n\`${result.backupFile}\``, {
                chat_id: chatId,
                message_id: messageId,
                parse_mode: 'Markdown'
            }).catch(() => { });
            addAuditLog({ action: 'reset_sales_history', admin: query.from.username || chatId, count: result.count, backup: result.backupFile });
            setTimeout(() => sendAdminPanel(bot, chatId, query.from.username || query.from.first_name, isAdminUser, isOwnerUser), 3000);
        } else {
            bot.sendMessage(chatId, `❌ Gagal reset history: ${result.error}`);
        }
        return true;
    }

    if (data === CALLBACKS.ADMIN_BACK_PANEL) {
        if (!isAdminUser && !isOwnerUser) return false;
        sendAdminPanel(bot, chatId, query.from.username || query.from.first_name, isAdminUser, isOwnerUser);
        return true;
    }

    // 4. Admin Management (Owner Only)
    if (data === CALLBACKS.ADMIN_SALDO_ADD) {
        if (!isOwnerUser) return bot.sendMessage(chatId, MESSAGES.OWNER_ONLY);
        adminState[chatId] = { action: STATES.ADDING_SALDO_USER };
        bot.sendMessage(chatId, '💰 **TAMBAH SALDO USER**\n\nSilakan masukkan **ID Telegram User**:', {
            parse_mode: 'Markdown',
            reply_markup: { inline_keyboard: [[{ text: LABELS.CANCEL, callback_data: CALLBACKS.CANCEL_STATE }]] }
        });
        return true;
    }

    if (data === CALLBACKS.ADMIN_MANAGE_ADD) {
        if (!isOwnerUser) return bot.sendMessage(chatId, MESSAGES.OWNER_ONLY);
        adminState[chatId] = { action: STATES.ADDING_ADMIN };
        bot.sendMessage(chatId, '➕ **TAMBAH ADMIN BARU**\n\nSilakan masukkan **ID Telegram Calon Admin**:', {
            parse_mode: 'Markdown',
            reply_markup: { inline_keyboard: [[{ text: LABELS.CANCEL, callback_data: CALLBACKS.CANCEL_STATE }]] }
        });
        return true;
    }

    if (data === CALLBACKS.ADMIN_MANAGE_DEL) {
        if (!isOwnerUser) return bot.sendMessage(chatId, MESSAGES.OWNER_ONLY);
        if (ADMINS.length === 0) return bot.sendMessage(chatId, '⚠️ Belum ada admin yang terdaftar.');

        const USERS = loadUsers();
        const buttons = ADMINS.map(id => {
            const user = USERS[id];
            const displayName = user ? user.username : 'Unknown';
            return [{ text: `❌ ${displayName} (${id})`, callback_data: `${CALLBACKS.DEL_ADMIN_PREFIX}${id}` }];
        });
        buttons.push([{ text: LABELS.BACK, callback_data: CALLBACKS.ADMIN_BACK_PANEL }]);

        bot.sendMessage(chatId, '❌ **HAPUS ADMIN**\n\nPilih admin yang ingin dihapus:', {
            parse_mode: 'Markdown',
            reply_markup: { inline_keyboard: buttons }
        });
        return true;
    }

    if (data.startsWith(CALLBACKS.DEL_ADMIN_PREFIX)) {
        if (!isOwnerUser) return true;
        const targetId = data.replace(CALLBACKS.DEL_ADMIN_PREFIX, '');
        const index = ADMINS.indexOf(targetId);
        if (index === -1) return bot.answerCallbackQuery(query.id, { text: '⚠️ Admin tidak ditemukan.', show_alert: true });

        ADMINS.splice(index, 1);
        saveAdmins(ADMINS);
        bot.editMessageText(`✅ **Admin Dihapus!**\n\nID: \`${targetId}\` telah dihapus dari daftar admin.`, {
            chat_id: chatId, message_id: messageId, parse_mode: 'Markdown'
        }).catch(() => { });
        return true;
    }

    if (data === CALLBACKS.ADMIN_MANAGE_LIST) {
        if (!isOwnerUser) return bot.sendMessage(chatId, MESSAGES.OWNER_ONLY);
        const USERS = loadUsers();
        const adminList = ADMINS.map((id, i) => {
            const user = USERS[id];
            const displayName = user ? user.username : 'Unknown';
            return `${i + 1}. ${displayName} (\`${id}\`)`;
        }).join('\n');
        bot.sendMessage(chatId, `📋 **LIST ADMIN TERDAFTAR**\n\n${adminList || '_Belum ada admin lain._'}`, { parse_mode: 'Markdown' });
        return true;
    }

    // 5. Broadcast
    if (data === CALLBACKS.ADMIN_BROADCAST_MSG) {
        if (!isAdminUser && !isOwnerUser) return false;
        adminState[chatId] = { action: STATES.BROADCASTING };
        bot.sendMessage(chatId, '📢 **BROADCAST MESSAGE**\n\nSilakan kirim pesan (Text/Gambar) yang akan disebar ke seluruh user.', {
            parse_mode: 'Markdown',
            reply_markup: { inline_keyboard: [[{ text: LABELS.CANCEL, callback_data: CALLBACKS.CANCEL_STATE }]] }
        });
        return true;
    }

    if (data === CALLBACKS.BROADCAST_CONFIRM_YES) {
        if (!isAdminUser && !isOwnerUser) return false;
        const broadcastState = adminState[chatId];
        if (!broadcastState || broadcastState.action !== STATES.BROADCAST_CONFIRM) {
            return bot.answerCallbackQuery(query.id, { text: '⚠️ Tidak ada broadcast pending.', show_alert: true });
        }
        delete adminState[chatId];

        const USERS = loadUsers();
        const userIds = Object.keys(USERS);
        const totalUsers = userIds.length;
        let successCount = 0;
        let failCount = 0;

        bot.editMessageText(`${MESSAGES.BROADCAST_START}\nTarget: ${totalUsers} user.\n_Mohon tunggu..._`, {
            chat_id: chatId, message_id: messageId, parse_mode: 'Markdown'
        }).catch(() => { });

        const runBroadcast = async () => {
            for (const targetId of userIds) {
                try {
                    await bot.copyMessage(targetId, broadcastState.fromChatId, broadcastState.messageId);
                    successCount++;
                } catch (err) {
                    failCount++;
                }
                await new Promise(resolve => setTimeout(resolve, 200));
            }
            bot.sendMessage(chatId, `${MESSAGES.BROADCAST_DONE}\n\nSukses: ${successCount}\nGagal: ${failCount}`, { parse_mode: 'Markdown' });
            addAuditLog({ action: 'broadcast', admin: query.from.username || chatId, totalUsers, successCount, failCount });
        };
        runBroadcast();
        return true;
    }

    // 6. Stock Management
    if (data === CALLBACKS.ADMIN_STOCK_MENU) {
        if (!isAdminUser && !isOwnerUser) return false;
        sendStockManagementMenu(bot, chatId);
        return true;
    }

    if (data.startsWith(CALLBACKS.STOCK_MENU_PREFIX)) {
        if (!isAdminUser && !isOwnerUser) return false;
        const action = data.split('_')[2];
        if (data === CALLBACKS.STOCK_ADD_NEW) {
            adminState[chatId] = { action: STATES.ADDING_PRODUCT_NAME };
            bot.sendMessage(chatId, '➕ **TAMBAH PRODUK BARU**\n\nSilakan masukkan **Nama Produk**:', {
                parse_mode: 'Markdown',
                reply_markup: { inline_keyboard: [[{ text: LABELS.CANCEL, callback_data: CALLBACKS.CANCEL_ADD_PRODUCT }]] }
            });
            return true;
        }
        if (data === CALLBACKS.STOCK_DELETE_PRODUCT) {
            sendStockProductList(bot, chatId, 'delete_product', PRODUCTS);
            return true;
        }
        if (action === 'check') {
            const text = getStockListText(PRODUCTS, 1);
            bot.sendMessage(chatId, text, { parse_mode: 'Markdown', ...getStockListKeyboard(PRODUCTS, 1) });
        } else {
            sendStockProductList(bot, chatId, action, PRODUCTS);
        }
        return true;
    }

    if (data.startsWith(CALLBACKS.STOCK_SELECT_PREFIX)) {
        if (!isAdminUser && !isOwnerUser) return false;
        const parts = data.split('_');
        const action = parts[2];
        const productId = parts.slice(3).join('_');

        // Delete Product Confirmation
        if (action === 'delete' && parts[3] === 'product') {
            const realProductId = parts.slice(4).join('_');
            const product = PRODUCTS.find(p => p.id === realProductId);

            if (!product) return bot.sendMessage(chatId, `❌ Produk ID ${realProductId} tidak ditemukan.`);

            bot.sendMessage(chatId, `⚠️ **KONFIRMASI HAPUS PRODUK**\n\n🏷️ Nama: **${product.name}**\n🆔 ID: ${product.id}\n📦 Stok: ${product.stock}\n\nYakin ingin menghapus produk ini? **Data tidak bisa dikembalikan!**`, {
                parse_mode: 'Markdown',
                reply_markup: {
                    inline_keyboard: [
                        [
                            { text: '✅ Ya, Hapus!', callback_data: `${CALLBACKS.CONFIRM_DELETE_PRODUCT_PREFIX}${realProductId}` },
                            { text: LABELS.CANCEL, callback_data: CALLBACKS.ADMIN_STOCK_MENU }
                        ]
                    ]
                }
            });
            return true;
        }

        const product = PRODUCTS.find(p => p.id === productId);
        if (!product) {
            bot.sendMessage(chatId, MESSAGES.PRODUCT_NOT_FOUND);
            return true;
        }

        if (action === 'check') {
            if (!product.accounts || product.accounts.length === 0) {
                bot.sendMessage(chatId, `⚠️ Stok akun untuk ** ${product.name}** kosong.`, { parse_mode: 'Markdown' });
            } else if (product.accounts.length > 20) {
                const listText = product.accounts.map(a => typeof a === 'object' ? a.account : a).join('\n');
                const buffer = Buffer.from(listText, 'utf8');
                bot.sendDocument(chatId, buffer, {
                    caption: `📦 ** LIST AKUN: ${product.name}**\nTotal: ${product.accounts.length} akun.`,
                }, { filename: `stok.txt`, contentType: 'text/plain' });
            } else {
                const listText = product.accounts.map((acc, i) => {
                    const accStr = typeof acc === 'object' ? acc.account : acc;
                    return `${i + 1}. \`${accStr}\``;
                }).join('\n');
                bot.sendMessage(chatId, `📦 **LIST AKUN: ${product.name}**\n\n${listText}`, { parse_mode: 'Markdown' });
            }
        }
        else if (action === 'add') {
            adminState[chatId] = { action: STATES.ADDING_STOCK, productId: productId };
            bot.sendMessage(chatId, `📦 **INPUT STOK: ${product.name}**\n\nSilakan kirim Account Line ke chat ini.`, {
                parse_mode: 'Markdown',
                reply_markup: { inline_keyboard: [[{ text: LABELS.CANCEL, callback_data: CALLBACKS.CANCEL_STATE }]] }
            });
        }
        else if (action === 'delete') {
            adminState[chatId] = { action: STATES.DELETING_STOCK, productId: productId };
            bot.sendMessage(chatId, `🗑️ **HAPUS AKUN: ${product.name}**\n\nKirim Nomor Urut atau Text Match untuk dihapus.`, {
                parse_mode: 'Markdown',
                reply_markup: { inline_keyboard: [[{ text: LABELS.CANCEL, callback_data: CALLBACKS.CANCEL_STATE }]] }
            });
        }
        else if (action === 'reset') {
            bot.sendMessage(chatId, `⚠️ **KONFIRMASI RESET STOK**\n\n🏷️ Produk: **${product.name}**\n📦 Stok saat ini: ${product.stock}\n\nYakin reset semua stok? **Semua akun akan dihapus!**`, {
                parse_mode: 'Markdown',
                reply_markup: {
                    inline_keyboard: [
                        [
                            { text: '✅ Ya, Reset!', callback_data: `${CALLBACKS.CONFIRM_RESET_PREFIX}${productId}` },
                            { text: LABELS.CANCEL, callback_data: CALLBACKS.ADMIN_STOCK_MENU }
                        ]
                    ]
                }
            });
        }
        else if (action === 'edit') {
            sendProductEditMenu(bot, chatId, product);
        }
        return true;
    }

    if (data.startsWith(CALLBACKS.CONFIRM_DELETE_PRODUCT_PREFIX)) {
        if (!isAdminUser && !isOwnerUser) return false;
        const productId = data.replace(CALLBACKS.CONFIRM_DELETE_PRODUCT_PREFIX, '');
        const success = deleteProduct(productId);
        if (success) {
            bot.editMessageText(`✅ **Produk Berhasil Dihapus!**\nID: ${productId}\n\nList produk telah diurutkan ulang (Re-indexed).`, {
                chat_id: chatId, message_id: messageId, parse_mode: 'Markdown'
            }).catch(() => { });
            sendStockManagementMenu(bot, chatId);
        } else {
            bot.sendMessage(chatId, `❌ Gagal menghapus produk ID ${productId}.`);
        }
        return true;
    }

    if (data.startsWith(CALLBACKS.CONFIRM_RESET_PREFIX)) {
        if (!isAdminUser && !isOwnerUser) return false;
        const productId = data.replace(CALLBACKS.CONFIRM_RESET_PREFIX, '');
        const result = resetStock(productId);
        if (!result.success) return bot.sendMessage(chatId, `❌ ${result.error}`);

        bot.editMessageText(`🗑️ **STOK DIRESET!**\n\nProduk: ${result.productName}\nStok Dihapus: ${result.deleted}\nStok Sekarang: 0`, {
            chat_id: chatId, message_id: messageId, parse_mode: 'Markdown'
        }).catch(() => { });
        sendStockManagementMenu(bot, chatId);
        return true;
    }

    // 7. Edit Field
    if (data.startsWith(CALLBACKS.EDIT_FIELD_PREFIX)) {
        if (!isAdminUser && !isOwnerUser) return false;
        const parts = data.split('_');
        const field = parts[2];
        const productId = parts.slice(3).join('_');
        const product = PRODUCTS.find(p => p.id === productId);

        if (product) {
            adminState[chatId] = { action: STATES.EDITING_PRODUCT, productId: productId, field: field };
            let fieldName = field;
            if (field === 'price') fieldName = 'Harga Produk (Angka Saja)';
            if (field === 'expiryDays') fieldName = 'Masa Aktif (Hari) - 0 = Selamanya';

            bot.sendMessage(chatId, `✏️ **EDIT ${fieldName.toUpperCase()}**\n\nProduk: ${product.name}\nSilakan kirim nilai baru:`, {
                parse_mode: 'Markdown',
                reply_markup: { inline_keyboard: [[{ text: LABELS.CANCEL, callback_data: CALLBACKS.CANCEL_STATE }]] }
            });
        }
        return true;
    }

    // 8. Order Verification (Approve/Reject)
    if (data.startsWith(CALLBACKS.APPROVE_TX_PREFIX)) {
        if (!isAdminUser && !isOwnerUser) return false;
        const userId = data.split('_')[2];
        if (!userOrderState[userId]) {
            bot.editMessageCaption(`⏰ **ORDER KADALUARSA**\n\nOrder user ${userId} sudah expired.\nTidak bisa diproses.`, {
                chat_id: chatId, message_id: messageId
            }).catch(() => { });
            return bot.answerCallbackQuery(query.id, { text: MESSAGES.ORDER_EXPIRED, show_alert: true });
        }

        addAuditLog({ action: 'approve_order', admin: query.from.username || chatId, userId, amount: userOrderState[userId].amount });
        const result = processOrder(userId, userOrderState);

        if (result.success) {
            bot.editMessageCaption(`✅ **DISETUJUI OLEH ADMIN**\n\nProcessed by: @${query.from.username}`, {
                chat_id: chatId, message_id: messageId
            }).catch(() => { });

            sendOrderSuccessMessage(bot, userId, chatId, result);
            if (result.invoiceMessageId) bot.deleteMessage(userId, result.invoiceMessageId).catch(() => { });
            deleteOrderPreserveCart(userOrderState, userId);
            saveActiveOrders(userOrderState);
        } else {
            bot.editMessageCaption(`❌ **GAGAL DIPROSES: STOK HABIS/ERROR**\n\nProcessed by: @${query.from.username}`, {
                chat_id: chatId, message_id: messageId
            }).catch(() => { });

            bot.sendMessage(chatId, `❌ Gagal memproses order ID ${userId}. Error: ${result.message || result.error}`);
            bot.sendMessage(userId, `❌ Mohon maaf, transaksi dibatalkan: ${result.message || result.error}\n\nSilakan hubungi Admin jika Anda sudah terlanjur mentransfer dana.`);
            if (result.error === 'OUT_OF_STOCK') {
                deleteOrderPreserveCart(userOrderState, userId);
                saveActiveOrders(userOrderState);
            }
        }
        return true;
    }

    if (data.startsWith(CALLBACKS.REJECT_TX_PREFIX)) {
        if (!isAdminUser && !isOwnerUser) return false;
        const userId = data.split('_')[2];
        if (!userOrderState[userId]) {
            bot.editMessageCaption(`⏰ **ORDER KADALUARSA**\n\nOrder user ${userId} sudah expired.`, {
                chat_id: chatId, message_id: messageId
            }).catch(() => { });
            return bot.answerCallbackQuery(query.id, { text: MESSAGES.ORDER_EXPIRED, show_alert: true });
        }

        deleteOrderPreserveCart(userOrderState, userId);
        saveActiveOrders(userOrderState);

        bot.sendMessage(userId, '❌ **PEMBAYARAN DITOLAK**\n\nBukti pembayaran Anda tidak valid.', { parse_mode: 'Markdown' });
        bot.editMessageCaption(`❌ **DITOLAK OLEH ADMIN**\n\nRejected by: @${query.from.username}`, {
            chat_id: chatId, message_id: messageId
        }).catch(() => { });
        addAuditLog({ action: 'reject_order', admin: query.from.username || chatId, userId });
        return true;
    }

    return false; // Not handled
};

module.exports = { handleAdminCallback };
