const fs = require('fs');
const path = require('path');
const CONFIG = require('../config/config');
const log = require('./logger');
const { performBackup } = require('./backup');

// --- ATOMIC WRITE HELPER ---
const atomicWriteSync = (filePath, jsonData) => {
    const tempFile = filePath + '.tmp';
    fs.writeFileSync(tempFile, JSON.stringify(jsonData, null, 2));
    fs.renameSync(tempFile, filePath);
};

// --- DEEP COPY HELPER ---
const deepCopy = (obj) => JSON.parse(JSON.stringify(obj));

// --- CACHE VARIABLES ---
let PRODUCTS_CACHE = null;
let UNSOLD_CACHE = null;
let USERS_CACHE = null;
let ADMINS_CACHE = null;
let SETTINGS_CACHE = null;
let ACTIVE_ORDERS_CACHE = null;


// --- ACTIVE ORDERS ---
const loadActiveOrders = () => {
    if (ACTIVE_ORDERS_CACHE) return ACTIVE_ORDERS_CACHE;
    try {
        if (!fs.existsSync(CONFIG.activeOrderFile)) {
            ACTIVE_ORDERS_CACHE = {};
            return {};
        }
        const data = fs.readFileSync(CONFIG.activeOrderFile, 'utf8');
        ACTIVE_ORDERS_CACHE = JSON.parse(data);
        return ACTIVE_ORDERS_CACHE;
    } catch (err) {
        log.error('db', 'Gagal load active orders', err);
        return {};
    }
};

const saveActiveOrders = (data) => {
    ACTIVE_ORDERS_CACHE = data; // Update Cache
    try {
        atomicWriteSync(CONFIG.activeOrderFile, data);
    } catch (err) {
        log.error('db', 'Gagal save active orders', err);
    }
};

// --- PRODUCTS ---
const loadProducts = () => {
    if (PRODUCTS_CACHE) return deepCopy(PRODUCTS_CACHE);
    try {
        if (!fs.existsSync(CONFIG.dbFile)) return [];
        const data = fs.readFileSync(CONFIG.dbFile, 'utf8');
        let products = JSON.parse(data);

        // SCHEMA AUTO-MIGRATION: Convert String accounts to Object
        let isModified = false;
        products = products.map(p => {
            const accounts = p.accounts || [];
            if (accounts.length > 0 && typeof accounts[0] === 'string') {
                // Migrate to object
                p.accounts = accounts.map(acc => ({
                    account: acc,
                    addedAt: Date.now() // Set current time as adding time for migrated items
                }));
                isModified = true;
            }
            // Ensure shelf life and snk fields exist
            if (p.expiryDays === undefined) { p.expiryDays = 0; isModified = true; } // 0 = Never expire
            if (p.snk === undefined) { p.snk = ''; isModified = true; }

            return p;
        });

        if (isModified) {
            saveProducts(products); // Save back immediately
            console.log('[MIGRATION] Products schema updated to v2 (Objects + Expiry + SNK).');
        }

        PRODUCTS_CACHE = products;
        return deepCopy(PRODUCTS_CACHE);
    } catch (err) {
        log.error('db', 'Gagal load products', err);
        return [];
    }
};

const saveProducts = (data) => {
    PRODUCTS_CACHE = data;
    try {
        atomicWriteSync(CONFIG.dbFile, data);
    } catch (err) {
        log.error('db', 'Gagal save products', err);
    }
};

// --- UNSOLD PRODUCTS ---
const loadUnsold = () => {
    if (UNSOLD_CACHE) return deepCopy(UNSOLD_CACHE);
    try {
        if (!fs.existsSync(CONFIG.unsoldFile)) return [];
        const data = fs.readFileSync(CONFIG.unsoldFile, 'utf8');
        UNSOLD_CACHE = JSON.parse(data);
        return deepCopy(UNSOLD_CACHE);
    } catch (err) {
        log.error('db', 'Gagal load unsold', err);
        return [];
    }
};

const saveUnsold = (data) => {
    UNSOLD_CACHE = data;
    try {
        atomicWriteSync(CONFIG.unsoldFile, data);
    } catch (err) {
        log.error('db', 'Gagal save unsold', err);
    }
};

const addUnsold = (productName, accountData) => {
    const unsold = loadUnsold();
    unsold.push({
        productName: productName,
        account: accountData.account,
        addedAt: accountData.addedAt,
        expiredAt: Date.now()
    });
    saveUnsold(unsold);
};

// --- USERS ---
const loadUsers = () => {
    if (USERS_CACHE) return deepCopy(USERS_CACHE);
    try {
        if (!fs.existsSync(CONFIG.userFile)) return {};
        const data = fs.readFileSync(CONFIG.userFile, 'utf8');
        USERS_CACHE = JSON.parse(data);
        return deepCopy(USERS_CACHE);
    } catch (err) {
        log.error('db', 'Gagal load users', err);
        return {};
    }
};

const saveUsers = (data) => {
    USERS_CACHE = data;
    try {
        atomicWriteSync(CONFIG.userFile, data);
    } catch (err) {
        log.error('db', 'Gagal save users', err);
    }
};

// --- ADMINS ---
const loadAdmins = () => {
    if (ADMINS_CACHE) return deepCopy(ADMINS_CACHE);
    try {
        if (!fs.existsSync(CONFIG.adminFile)) return [];
        const data = fs.readFileSync(CONFIG.adminFile, 'utf8');
        ADMINS_CACHE = JSON.parse(data);
        return deepCopy(ADMINS_CACHE);
    } catch (err) {
        log.error('db', 'Gagal load admins', err);
        return [];
    }
};

const saveAdmins = (data) => {
    ADMINS_CACHE = data;
    try {
        atomicWriteSync(CONFIG.adminFile, data);
    } catch (err) {
        log.error('db', 'Gagal save admins', err);
    }
};

// --- SETTINGS ---
const loadSettings = () => {
    if (SETTINGS_CACHE) return deepCopy(SETTINGS_CACHE);
    try {
        if (!fs.existsSync(CONFIG.settingsFile)) return { paymentMode: 'MANUAL', gatewayProvider: 'MOCK' };
        const data = fs.readFileSync(CONFIG.settingsFile, 'utf8');
        SETTINGS_CACHE = JSON.parse(data);
        return deepCopy(SETTINGS_CACHE);
    } catch (err) {
        log.error('db', 'Gagal load settings', err);
        return { paymentMode: 'MANUAL', gatewayProvider: 'MOCK' };
    }
};

const saveSettings = (data) => {
    SETTINGS_CACHE = data;
    try {
        atomicWriteSync(CONFIG.settingsFile, data);
    } catch (err) {
        log.error('db', 'Gagal save settings', err);
    }
};

// --- HELPERS ---

const getUser = (chatId, username) => {
    const USERS = loadUsers();
    // Ensure chatId is string
    const id = chatId.toString();

    // Check if update needed
    let updated = false;

    if (!USERS[id]) {
        USERS[id] = { username: username, balance: 0 };
        updated = true;
    } else if (username && USERS[id].username !== username) {
        USERS[id].username = username;
        updated = true;
    }

    if (updated) saveUsers(USERS);

    return USERS[id];
};

// Internal Helper: Sort by Name (WITHOUT Re-indexing)
const sortProducts = (products) => {
    products.sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }));
    return products;
};

// Internal Helper: Re-index product IDs sequentially (1, 2, 3...) and remap active orders/carts
const reIndexProducts = (products) => {
    const idMap = {}; // oldId -> newId
    products.forEach((p, index) => {
        const newId = (index + 1).toString();
        if (p.id !== newId) {
            idMap[p.id] = newId;
            p.id = newId;
        }
    });

    // Remap active orders and carts if any IDs changed
    if (Object.keys(idMap).length > 0) {
        const activeOrders = loadActiveOrders();
        let ordersChanged = false;

        for (const chatId of Object.keys(activeOrders)) {
            const order = activeOrders[chatId];
            if (!order) continue;

            // Remap single-item productId
            if (order.productId && idMap[order.productId]) {
                order.productId = idMap[order.productId];
                ordersChanged = true;
            }

            // Remap cart items
            if (order.cart && Array.isArray(order.cart)) {
                order.cart.forEach(item => {
                    if (item.productId && idMap[item.productId]) {
                        item.productId = idMap[item.productId];
                        ordersChanged = true;
                    }
                });
            }

            // Remap multi-item checkout items
            if (order.items && Array.isArray(order.items)) {
                order.items.forEach(item => {
                    if (item.productId && idMap[item.productId]) {
                        item.productId = idMap[item.productId];
                        ordersChanged = true;
                    }
                });
            }
        }

        if (ordersChanged) {
            saveActiveOrders(activeOrders);
        }
    }

    return products;
};

const updateProduct = (id, updates) => {
    const products = loadProducts();
    const index = products.findIndex(p => p.id === id);
    if (index !== -1) {
        products[index] = { ...products[index], ...updates };

        // Auto Sort + Re-index if Name changed
        if (updates.name) {
            sortProducts(products);
            reIndexProducts(products);
        }

        saveProducts(products);
        return true;
    }
    return false;
};

const addProduct = (newProductData) => {
    const products = loadProducts();

    let maxId = 0;
    products.forEach(p => {
        const numericId = parseInt(p.id);
        if (!isNaN(numericId) && numericId > maxId) {
            maxId = numericId;
        }
    });

    const id = (maxId + 1).toString();

    const newProduct = {
        id: id,
        name: newProductData.name,
        price: newProductData.price,
        detail: newProductData.detail,
        accessLink: newProductData.accessLink || '',
        snk: newProductData.snk || '',
        expiryDays: newProductData.expiryDays || 0,
        stock: 0,
        accounts: []
    };

    products.push(newProduct);

    // AUTO SORT + Re-index
    sortProducts(products);
    reIndexProducts(products);

    // Update the newProduct reference with its final re-indexed ID
    const finalProduct = products.find(p => p.name === newProduct.name && p.price === newProduct.price);

    saveProducts(products);

    return finalProduct || newProduct;
};

const deleteProduct = (id) => {
    let products = loadProducts();
    const initialLength = products.length;

    // Filter out the deleted product
    const newProducts = products.filter(p => p.id !== id);

    if (newProducts.length === initialLength) return false; // Not found

    // Re-index remaining products sequentially
    reIndexProducts(newProducts);

    saveProducts(newProducts);
    return true;
};

const addStock = (productId, newAccountsList) => {
    // 1. Reload freshly to avoid race conditions
    const products = loadProducts();
    const product = products.find(p => p.id === productId);

    if (!product) return { success: false, error: 'Produk tidak ditemukan' };

    // 2. Global Duplicate Check
    const globalAccountSet = new Set();
    const accountLocation = {};

    products.forEach(p => {
        p.accounts.forEach(a => {
            const accStr = typeof a === 'object' ? a.account : a;
            globalAccountSet.add(accStr);
            accountLocation[accStr] = p.name;
        });
    });

    const uniqueToAdd = [];
    const duplicates = [];

    newAccountsList.forEach(acc => {
        if (globalAccountSet.has(acc)) {
            duplicates.push({ account: acc, existingIn: accountLocation[acc] });
        } else {
            uniqueToAdd.push(acc);
            globalAccountSet.add(acc); // Prevent duplicates inside same batch
        }
    });

    if (uniqueToAdd.length === 0 && duplicates.length > 0) {
        return { success: false, error: 'ALL_DUPLICATE', duplicates };
    }

    // 3. Add to Product
    const now = Date.now();
    const newStockObjects = uniqueToAdd.map(acc => ({
        account: acc,
        addedAt: now
    }));

    product.accounts.push(...newStockObjects);
    product.stock = product.accounts.length;
    saveProducts(products);

    return {
        success: true,
        added: uniqueToAdd.length,
        total: product.stock,
        duplicates,
        productName: product.name
    };
};

const deleteStock = (productId, inputRaw) => {
    const products = loadProducts();
    const product = products.find(p => p.id === productId);

    if (!product) return { success: false, error: 'Produk tidak ditemukan' };

    let deletedCount = 0;
    const initialLen = product.accounts.length;

    // 1. Prioritaskan Exact Match (Teks Persis) Terlebih Dahulu
    product.accounts = product.accounts.filter(a => {
        const accStr = typeof a === 'object' ? a.account : a;
        return accStr !== inputRaw;
    });

    deletedCount = initialLen - product.accounts.length;

    // 2. Jika Tidak Ada Exact Match, Cek Apakah Input Adalah Indeks/Nomor Urut (yang valid)
    if (deletedCount === 0 && /^\d+$/.test(inputRaw)) {
        const index = parseInt(inputRaw) - 1;
        if (index >= 0 && index < product.accounts.length) {
            product.accounts.splice(index, 1);
            deletedCount = 1;
        }
    }

    // 3. Jika Masih Nol, Coba Partial Match (Case Insensitive Substring)
    if (deletedCount === 0) {
        const searchLower = inputRaw.toLowerCase();
        const matches = product.accounts.filter(a => {
            const accStr = typeof a === 'object' ? a.account : a;
            return accStr.toLowerCase().includes(searchLower);
        });

        if (matches.length === 1) {
            // Exactly one match — safe to delete
            const matchStr = typeof matches[0] === 'object' ? matches[0].account : matches[0];
            product.accounts = product.accounts.filter(a => {
                const accStr = typeof a === 'object' ? a.account : a;
                return accStr !== matchStr;
            });
            deletedCount = 1;
        } else if (matches.length > 1) {
            // Multiple matches — ask user to be more specific
            const preview = matches.slice(0, 5).map(a => typeof a === 'object' ? a.account : a);
            return {
                success: false,
                error: `Ditemukan ${matches.length} akun yang cocok. Ketik lebih spesifik:\n${preview.map((p, i) => `${i + 1}. \`${p}\``).join('\n')}`
            };
        }
    }

    if (deletedCount > 0) {
        product.stock = product.accounts.length;
        saveProducts(products);
        return { success: true, deleted: deletedCount, remaining: product.stock, productName: product.name };
    } else {
        return { success: false, error: 'Item tidak ditemukan untuk dihapus' };
    }
};

const resetStock = (productId) => {
    const products = loadProducts();
    const product = products.find(p => p.id === productId);

    if (!product) return { success: false, error: 'Produk tidak ditemukan' };

    const oldStock = product.stock;
    product.accounts = [];
    product.stock = 0;
    saveProducts(products);

    return { success: true, deleted: oldStock, productName: product.name };
};

// --- ORDER HISTORY ---
let HISTORY_CACHE = null;

const loadHistory = () => {
    if (HISTORY_CACHE) return deepCopy(HISTORY_CACHE);
    try {
        if (!fs.existsSync(CONFIG.historyFile)) return [];
        const data = fs.readFileSync(CONFIG.historyFile, 'utf8');
        HISTORY_CACHE = JSON.parse(data);
        return deepCopy(HISTORY_CACHE);
    } catch (err) {
        log.error('db', 'Gagal load history', err);
        return [];
    }
};

const saveHistory = (data) => {
    HISTORY_CACHE = data;
    try {
        atomicWriteSync(CONFIG.historyFile, data);
    } catch (err) {
        log.error('db', 'Gagal save history', err);
    }
};

// --- ARCHIVE HELPER ---
const archiveOrderHistory = (currentHistory) => {
    const MAX_HISTORY = 2000;
    const KEEP_RECENT = 500;

    if (currentHistory.length <= MAX_HISTORY) return currentHistory;

    const toArchive = currentHistory.slice(0, currentHistory.length - KEEP_RECENT);
    const toKeep = currentHistory.slice(currentHistory.length - KEEP_RECENT);

    // Load or Init Archive
    const archiveFile = path.join(path.dirname(CONFIG.historyFile), 'history_archive.json');
    let archiveData = [];
    try {
        if (fs.existsSync(archiveFile)) {
            archiveData = JSON.parse(fs.readFileSync(archiveFile, 'utf8'));
        }
    } catch (e) {
        log.error('db', 'Failed to load archive', e);
    }

    // Append and Save
    archiveData = archiveData.concat(toArchive);
    try {
        atomicWriteSync(archiveFile, archiveData);
        log.info('db', `Archived ${toArchive.length} orders to history_archive.json`);
    } catch (e) {
        log.error('db', 'Failed to save archive', e);
        return currentHistory; // Abort if archive fails
    }

    return toKeep;
};

const addOrderToHistory = (orderData) => {
    let history = loadHistory();
    history.push(orderData);

    // Auto Archive if too large
    history = archiveOrderHistory(history);

    saveHistory(history);
};

const addMultipleOrdersToHistory = (ordersArray) => {
    if (!ordersArray || ordersArray.length === 0) return;

    let history = loadHistory();
    history.push(...ordersArray);

    // Auto Archive if too large
    history = archiveOrderHistory(history);

    saveHistory(history);
};

const resetHistory = () => {
    const history = loadHistory();
    const products = loadProducts();

    // Check if there's anything to reset (History OR Product Stats)
    const hasSales = products.some(p => p.sold > 0);

    if (history.length === 0 && !hasSales) {
        return { success: false, error: 'Data sudah bersih (0 Transaksi, 0 Terjual).' };
    }

    try {
        // PERFORMS FULL BACKUP (Creates folder like Backup_12-Feb-2026...)
        const backupResult = performBackup();

        if (!backupResult || !backupResult.success) {
            throw new Error(backupResult?.error || 'Backup failed');
        }

        // Clear history
        HISTORY_CACHE = [];
        atomicWriteSync(CONFIG.historyFile, []);

        // ALSO RESET PRODUCT 'SOLD' STATS
        const freshProducts = loadProducts();
        let statsResetCount = 0;
        freshProducts.forEach(p => {
            if (p.sold > 0) {
                p.sold = 0;
                statsResetCount++;
            }
        });
        saveProducts(freshProducts);

        return { success: true, backupFile: backupResult.folder, count: history.length, statsReset: statsResetCount };
    } catch (err) {
        log.error('db', 'Gagal reset history', err);
        return { success: false, error: err.message };
    }
};

// --- AUDIT LOG ---
let AUDIT_LOG_CACHE = null;

const loadAuditLog = () => {
    if (AUDIT_LOG_CACHE) return deepCopy(AUDIT_LOG_CACHE);
    try {
        if (!fs.existsSync(CONFIG.auditLogFile)) return [];
        const data = fs.readFileSync(CONFIG.auditLogFile, 'utf8');
        AUDIT_LOG_CACHE = JSON.parse(data);
        return deepCopy(AUDIT_LOG_CACHE);
    } catch (err) {
        log.error('db', 'Gagal load audit log', err);
        return [];
    }
};

const addAuditLog = (entry) => {
    const auditLog = loadAuditLog();
    auditLog.push({
        ...entry,
        timestamp: Date.now(),
        date: new Date().toLocaleString('id-ID', { timeZone: 'Asia/Jakarta' })
    });
    // Keep max 500 entries
    if (auditLog.length > 500) auditLog.splice(0, auditLog.length - 500);
    AUDIT_LOG_CACHE = auditLog;
    try {
        atomicWriteSync(CONFIG.auditLogFile, auditLog);
    } catch (err) {
        log.error('db', 'Gagal save audit log', err);
    }
};

module.exports = {
    loadProducts,
    saveProducts,
    loadUsers,
    saveUsers,
    loadAdmins,
    saveAdmins,
    updateProduct,
    addProduct,
    deleteProduct,
    addStock,    // NEW
    deleteStock, // NEW
    resetStock,  // NEW
    loadSettings,
    saveSettings,
    getUser,
    loadActiveOrders,
    saveActiveOrders,
    loadHistory,
    saveHistory,
    addOrderToHistory,
    addMultipleOrdersToHistory,
    resetHistory, // NEW
    loadAuditLog,
    addAuditLog,
    loadUnsold,
    saveUnsold,
    addUnsold,
};
