const fs = require('fs');
const path = require('path');
const util = require('util');
const CONFIG = require('../../config/config');
const log = require('../../lib/logger');
const { isAdmin, isOwner } = require('../../lib/utils');
const {
    loadProducts, loadUsers, getUser, loadAdmins, saveAdmins,
    addProduct, updateProduct, saveUsers, addStock, deleteStock,
    addAuditLog
} = require('../../lib/database');
const { sendAdminPanel, sendProductEditMenu } = require('../../lib/botActions');
const { MENUS, COMMANDS, STATES, MESSAGES, LABELS, CALLBACKS } = require('../../lib/constants');

// Helper to check if text is a blocked input (menu/command)
const isBlockedInput = (text) => {
    const blocked = Object.values(MENUS).concat(Object.values(COMMANDS));
    // Also block strict commands starting with /
    return blocked.some(b => text === b) || (text.startsWith('/') && text !== COMMANDS.CANCEL);
};

const handleAdminCommand = async (bot, msg) => {
    const chatId = msg.chat.id;
    const text = msg.text ? msg.text.trim() : '';
    const username = msg.from.username ? `@${msg.from.username}` : msg.from.first_name;

    const ADMINS = loadAdmins();
    const isAdminUser = isAdmin(chatId, ADMINS);
    const isOwnerUser = isOwner(chatId);

    if (text === COMMANDS.PANEL || text === COMMANDS.ADMIN || text === MENUS.ADMIN_PANEL) {
        // Security Check
        if (!isAdminUser) {
            return bot.sendMessage(chatId, MESSAGES.NO_ACCESS, { parse_mode: 'Markdown' });
        }

        try {
            sendAdminPanel(bot, chatId, username, isAdminUser, isOwnerUser);
        } catch (e) {
            log.error('panel', 'Error opening panel', e);
            bot.sendMessage(chatId, '❌ Gagal membuka panel.');
        }
        return true; // Handled
    }

    return false; // Not an admin command
};

const handleAdminState = async (bot, msg, state) => {
    const chatId = msg.chat.id;
    const textInput = msg.text ? msg.text.trim() : '';
    const { adminState } = state;
    const stateData = adminState[chatId];

    if (!stateData) return false;

    const PRODUCTS = loadProducts();

    // 1. Broadcasting
    if (stateData.action === STATES.BROADCASTING) {
        if (isBlockedInput(textInput)) {
            delete adminState[chatId];
            await bot.sendMessage(chatId, MESSAGES.BROADCAST_CANCEL);
            if (textInput === COMMANDS.CANCEL) return true;
            return false; // Let router handle the command/menu
        }

        const USERS = loadUsers();
        const totalUsers = Object.keys(USERS).length;

        adminState[chatId] = {
            action: STATES.BROADCAST_CONFIRM,
            messageId: msg.message_id,
            fromChatId: chatId,
            createdAt: Date.now()
        };

        await bot.sendMessage(chatId, `${MESSAGES.BROADCAST_CONFIRM} **${totalUsers} user**.\n\nLanjutkan?`, {
            parse_mode: 'Markdown',
            reply_markup: {
                inline_keyboard: [
                    [{ text: LABELS.SEND_BROADCAST, callback_data: CALLBACKS.BROADCAST_CONFIRM_YES }],
                    [{ text: LABELS.CANCEL, callback_data: CALLBACKS.CANCEL_STATE }]
                ]
            }
        });

        // Auto-expire
        setTimeout(() => {
            if (adminState[chatId] && adminState[chatId].action === STATES.BROADCAST_CONFIRM) {
                delete adminState[chatId];
                bot.sendMessage(chatId, MESSAGES.BROADCAST_TIMEOUT).catch(() => { });
            }
        }, 5 * 60 * 1000);

        return true;
    }

    // Cancel Handle
    if (textInput === COMMANDS.CANCEL) {
        delete adminState[chatId];
        await bot.sendMessage(chatId, MESSAGES.CANCELLED);
        return true;
    }

    // Check Product Existence for product-related actions
    const noProductActions = ['adding_product_', 'adding_admin', 'deleting_admin', 'adding_saldo_', 'broadcasting', 'editing_product'];
    const needsProductCheck = !noProductActions.some(prefix => stateData.action.startsWith(prefix));

    if (needsProductCheck) {
        const product = PRODUCTS.find(p => p.id === stateData.productId);
        if (!product) {
            delete adminState[chatId];
            await bot.sendMessage(chatId, MESSAGES.PRODUCT_NOT_FOUND + ' State reset.');
            return true;
        }
    }

    // --- LOGIC PER STATE ---

    // Adding Stock
    if (stateData.action === STATES.ADDING_STOCK) {
        const result = await processAddStock(bot, msg, stateData.productId, textInput);
        if (result.success) {
            delete adminState[chatId];
            addAuditLog({ action: 'add_stock', admin: msg.from.username || chatId, product: result.productName, added: result.added, totalStock: result.total });
            bot.sendMessage(chatId, result.message, { parse_mode: 'Markdown' });
        } else {
            if (result.isError) bot.sendMessage(chatId, result.message);
        }
        return true;
    }

    // Deleting Stock
    if (stateData.action === STATES.DELETING_STOCK) {
        const result = deleteStock(stateData.productId, textInput);
        if (result.success) {
            delete adminState[chatId];
            addAuditLog({ action: 'delete_stock', admin: msg.from.username || chatId, product: result.productName, deleted: textInput });
            bot.sendMessage(chatId, `✅ **AKUN DIHAPUS!**\n\nProduk: ${result.productName}\nSisa Stok: ${result.remaining}`, { parse_mode: 'Markdown' });
        } else {
            bot.sendMessage(chatId, `❌ ${result.error}`, {
                reply_markup: { inline_keyboard: [[{ text: '🔙 Kembali ke Menu Stok', callback_data: CALLBACKS.ADMIN_STOCK_MENU }]] }
            });
        }
        return true;
    }

    // Add Product Flow
    if (stateData.action.startsWith('adding_product_')) {
        return handleAddProductFlow(bot, chatId, textInput, stateData, adminState);
    }

    // Add Saldo User
    if (stateData.action === STATES.ADDING_SALDO_USER) {
        if (isBlockedInput(textInput)) {
            bot.sendMessage(chatId, MESSAGES.INPUT_INVALID_ID);
            return true;
        }
        stateData.targetUserId = textInput;
        stateData.action = STATES.ADDING_SALDO_AMOUNT;
        bot.sendMessage(chatId, `🆔 Target: \`${textInput}\`\n\n💰 Sekarang masukkan **Nominal Saldo** (Angka saja):`, {
            parse_mode: 'Markdown',
            reply_markup: { inline_keyboard: [[{ text: LABELS.CANCEL, callback_data: CALLBACKS.CANCEL_STATE }]] }
        });
        return true;
    }

    // Add Saldo Amount
    if (stateData.action === STATES.ADDING_SALDO_AMOUNT) {
        const amount = parseInt(textInput.replace(/[^0-9]/g, ''));
        if (!amount || amount <= 0) {
            bot.sendMessage(chatId, MESSAGES.NOMINAL_INVALID);
            return true;
        }

        const targetId = stateData.targetUserId;
        getUser(targetId, 'User'); // Ensure exists
        const FRESH_USERS = loadUsers();

        if (!FRESH_USERS[targetId]) {
            bot.sendMessage(chatId, MESSAGES.LOAD_USER_FAILED);
            return true;
        }

        const currentBalance = FRESH_USERS[targetId].balance || 0;
        FRESH_USERS[targetId].balance = currentBalance + amount;
        saveUsers(FRESH_USERS);
        delete adminState[chatId];

        bot.sendMessage(chatId, `${MESSAGES.SALDO_ADDED}\n\nUser ID: \`${targetId}\`\nJumlah: Rp ${amount.toLocaleString('id-ID')}\nTotal Saldo: Rp ${FRESH_USERS[targetId].balance.toLocaleString('id-ID')}`, { parse_mode: 'Markdown' });
        bot.sendMessage(targetId, `${MESSAGES.SALDO_RECEIVED}\n\nAdmin telah menambahkan saldo sebesar **Rp ${amount.toLocaleString('id-ID')}** ke akun Anda.`, { parse_mode: 'Markdown' }).catch(() => { });
        return true;
    }

    // Add Admin
    if (stateData.action === STATES.ADDING_ADMIN) {
        const newAdminId = textInput;
        const ADMINS = loadAdmins();
        if (ADMINS.includes(newAdminId)) {
            bot.sendMessage(chatId, MESSAGES.ADMIN_EXIST);
        } else {
            ADMINS.push(newAdminId);
            saveAdmins(ADMINS);
            bot.sendMessage(chatId, `${MESSAGES.ADMIN_ADDED} \`${newAdminId}\``, { parse_mode: 'Markdown' });
        }
        delete adminState[chatId];
        return true;
    }

    // Editing Product
    if (stateData.action === STATES.EDITING_PRODUCT) {
        return handleEditProduct(bot, chatId, textInput, stateData, adminState, PRODUCTS);
    }

    return false;
};

// --- SUB HANDLERS ---

async function processAddStock(bot, msg, productId, textInput) {
    let newAccountsRaw = [];
    if (msg.document) {
        try {
            const downloadPath = CONFIG.tempStockDir;
            if (!fs.existsSync(downloadPath)) fs.mkdirSync(downloadPath);
            const filePath = await bot.downloadFile(msg.document.file_id, downloadPath);
            const fileContent = fs.readFileSync(filePath, 'utf8');
            fs.unlinkSync(filePath);
            newAccountsRaw = fileContent.replace(/\r\n/g, '\n').replace(/\r/g, '\n').split('\n').map(s => s.trim()).filter(s => s.length > 0);
        } catch (err) {
            log.error('stock', 'Error download file', err);
            return { success: false, isError: true, message: MESSAGES.FILE_PROCESS_ERROR };
        }
    } else if (textInput) {
        newAccountsRaw = textInput.replace(/\r\n/g, '\n').split('\n').map(s => s.trim()).filter(s => s.length > 0);
    }

    if (newAccountsRaw.length > 0) {
        const result = addStock(productId, newAccountsRaw);
        if (!result.success) {
            if (result.error === 'ALL_DUPLICATE') {
                const sample = result.duplicates[0];
                return { success: false, isError: true, message: `${MESSAGES.ADD_STOCK_DUPLICATE}\n\nContoh: \`${sample.account}\` sudah ada di produk **${sample.existingIn}**.` };
            }
            return { success: false, isError: true, message: `❌ Gagal: ${result.error}` };
        }

        let successMsg = `${MESSAGES.ADD_STOCK_SUCCESS}\n\n📦 Produk: ${result.productName}\n➕ Tambah: ${result.added} akun\n🔢 Total Stok: ${result.total}`;
        if (result.duplicates.length > 0) successMsg += `\n\n⚠️ **${result.duplicates.length} Duplikat Dilewati**`;

        return { success: true, message: successMsg, added: result.added, total: result.total, productName: result.productName };
    }
    return { success: false, isError: true, message: MESSAGES.NO_ACCOUNT_READ };
}

function handleAddProductFlow(bot, chatId, textInput, stateData, adminState) {
    if (isBlockedInput(textInput)) {
        bot.sendMessage(chatId, MESSAGES.CALLBACK_BUSY); // Used existing
        return true;
    }

    if (stateData.action === STATES.ADDING_PRODUCT_NAME) {
        stateData.name = textInput;
        stateData.action = STATES.ADDING_PRODUCT_PRICE;
        bot.sendMessage(chatId, util.format(MESSAGES.INPUT_PRODUCT_NAME, textInput), {
            parse_mode: 'Markdown',
            reply_markup: { inline_keyboard: [[{ text: LABELS.CANCEL, callback_data: CALLBACKS.CANCEL_ADD_PRODUCT }]] }
        });
    }
    else if (stateData.action === STATES.ADDING_PRODUCT_PRICE) {
        const priceClean = textInput.replace(/[^0-9]/g, '');
        if (!priceClean) {
            bot.sendMessage(chatId, MESSAGES.NOMINAL_INVALID);
            return true;
        }
        stateData.price = parseInt(priceClean);
        stateData.action = STATES.ADDING_PRODUCT_DETAIL;
        bot.sendMessage(chatId, util.format(MESSAGES.INPUT_PRODUCT_PRICE, stateData.price.toLocaleString('id-ID')), {
            parse_mode: 'Markdown',
            reply_markup: { inline_keyboard: [[{ text: LABELS.CANCEL, callback_data: CALLBACKS.CANCEL_ADD_PRODUCT }]] }
        });
    }
    else if (stateData.action === STATES.ADDING_PRODUCT_DETAIL) {
        stateData.detail = textInput;
        stateData.action = STATES.ADDING_PRODUCT_SNK;
        bot.sendMessage(chatId, MESSAGES.INPUT_PRODUCT_DETAIL, {
            parse_mode: 'Markdown',
            reply_markup: { inline_keyboard: [[{ text: LABELS.CANCEL, callback_data: CALLBACKS.CANCEL_ADD_PRODUCT }]] }
        });
    }
    else if (stateData.action === STATES.ADDING_PRODUCT_SNK) {
        stateData.snk = textInput === '-' ? '' : textInput;
        stateData.action = STATES.ADDING_PRODUCT_ACCESS_LINK;
        bot.sendMessage(chatId, MESSAGES.INPUT_PRODUCT_SNK, {
            parse_mode: 'Markdown',
            reply_markup: { inline_keyboard: [[{ text: LABELS.CANCEL, callback_data: CALLBACKS.CANCEL_ADD_PRODUCT }]] }
        });
    }
    else if (stateData.action === STATES.ADDING_PRODUCT_ACCESS_LINK) {
        stateData.accessLink = textInput === '-' ? '' : textInput;

        const newProduct = addProduct({
            name: stateData.name,
            price: stateData.price,
            detail: stateData.detail,
            accessLink: stateData.accessLink,
            snk: stateData.snk,
            expiryDays: 0
        });

        delete adminState[chatId];
        const displayPrice = typeof newProduct.price === 'number' ? `Rp ${newProduct.price.toLocaleString('id-ID')}` : newProduct.price;
        // Using existing success msg
        bot.sendMessage(chatId, util.format(MESSAGES.PRODUCT_ADDED_SUCCESS, newProduct.id, newProduct.name, displayPrice, newProduct.accessLink), { parse_mode: 'Markdown' });
    }
    return true;
}

function handleEditProduct(bot, chatId, textInput, stateData, adminState, PRODUCTS) {
    const product = PRODUCTS.find(p => p.id === stateData.productId);
    if (!product) {
        delete adminState[chatId];
        bot.sendMessage(chatId, MESSAGES.PRODUCT_NOT_FOUND + ' State reset.');
        return true;
    }

    const field = stateData.field;
    let newValue = textInput;

    if (field === 'price') {
        const cleanPrice = textInput.replace(/[^0-9]/g, '');
        if (!cleanPrice) {
            bot.sendMessage(chatId, MESSAGES.FORMAT_ERROR_NUMBER);
            return true;
        }
        newValue = parseInt(cleanPrice);
    }
    if (field === 'expiryDays') {
        const days = parseInt(textInput.replace(/[^0-9]/g, ''));
        if (isNaN(days) || days < 0) {
            bot.sendMessage(chatId, MESSAGES.FORMAT_ERROR_DAYS);
            return true;
        }
        newValue = days;
    }
    if (field === 'snk') {
        newValue = textInput === '-' ? '' : textInput;
    }

    const updates = {};
    updates[field] = newValue;
    const success = updateProduct(product.id, updates);

    if (success) {
        bot.sendMessage(chatId, `${MESSAGES.UPDATE_SUCCESS}\nData ${field} telah diubah.`);
        const freshProducts = loadProducts();
        const updatedProduct = field === 'name' ? freshProducts.find(p => p.name === newValue) : freshProducts.find(p => p.id === product.id);
        if (updatedProduct) sendProductEditMenu(bot, chatId, updatedProduct);
    } else {
        bot.sendMessage(chatId, MESSAGES.DB_ERROR);
    }

    delete adminState[chatId];
    return true;
};


module.exports = {
    handleAdminCommand,
    handleAdminState
};
