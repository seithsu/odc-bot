require('dotenv').config();
const path = require('path');

const CONFIG = {
    botToken: process.env.BOT_TOKEN,
    ownerUsername: process.env.ACCESS_ADMIN_USERNAME,
    storeImage: process.env.ACCESS_STORE_IMAGE_ID,
    ownerChatId: process.env.ACCESS_OWNER_CHAT_ID,
    QRIS_STATIC_STRING: process.env.PAYMENT_QRIS_STRING,

    // Future Gateway Config
    // paymentConfig: {
    //     xendit: { secretKey: process.env.XENDIT_SECRET_KEY, callbackToken: process.env.XENDIT_CALLBACK_TOKEN },
    //     tripay: { apiKey: process.env.TRIPAY_API_KEY, privateKey: process.env.TRIPAY_PRIVATE_KEY, merchantCode: process.env.TRIPAY_MERCHANT_CODE }
    // },

    // Logging
    logLevel: (process.env.LOG_LEVEL || 'info').toLowerCase(),

    // Pagination
    itemsPerPage: 10,

    // Fitur Toggle
    saldoEnabled: false,          // Set true untuk aktifkan fitur Saldo

    // Interval & Threshold (pakai satuan jam/menit, auto konversi ke ms)
    restockReminderHours: 10,      // Reminder restock tiap berapa jam
    backupIntervalHours: 6,       // Backup otomatis tiap berapa jam
    paymentTimeoutMinutes: 30,    // Timeout pembayaran (menit)
    confirmTimeoutMinutes: 120,    // Timeout konfirmasi admin sebelum reminder (menit)
    reminderIntervalMinutes: 5,   // Interval spam notifikasi ke admin (menit)
    restockAlertThreshold: 3,     // Alert jika stok <= angka ini
    lowStockThreshold: 1,         // Peringatan stok menipis

    // Auto-computed (jangan diubah)
    get restockReminderIntervalMs() { return this.restockReminderHours * 60 * 60 * 1000; },
    get backupIntervalMs() { return this.backupIntervalHours * 60 * 60 * 1000; },
    get paymentTimeoutMs() { return this.paymentTimeoutMinutes * 60 * 1000; },
    get confirmTimeoutMs() { return this.confirmTimeoutMinutes * 60 * 1000; },
    get reminderIntervalMs() { return this.reminderIntervalMinutes * 60 * 1000; },

    // File Paths
    dataDir: '../data',
    logDir: '../logs',

    get dbFile() { return path.join(__dirname, this.dataDir, 'products.json'); },
    get adminFile() { return path.join(__dirname, this.dataDir, 'admins.json'); },
    get userFile() { return path.join(__dirname, this.dataDir, 'users.json'); },
    get settingsFile() { return path.join(__dirname, this.dataDir, 'settings.json'); },
    get logFile() { return path.join(__dirname, this.logDir, 'error.log'); },
    get oldLogFile() { return path.join(__dirname, this.logDir, 'error.log.old'); },
    get botLogFile() { return path.join(__dirname, this.logDir, 'bot.log'); },
    get tempStockDir() { return path.join(__dirname, this.dataDir, 'temp_stock'); },
    get activeOrderFile() { return path.join(__dirname, this.dataDir, 'active_orders.json'); },
    get historyFile() { return path.join(__dirname, this.dataDir, 'order_history.json'); },
    get unsoldFile() { return path.join(__dirname, this.dataDir, 'unsold.json'); },
    get auditLogFile() { return path.join(__dirname, this.dataDir, 'audit_log.json'); }
};

module.exports = CONFIG;
