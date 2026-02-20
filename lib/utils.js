const CONFIG = require('../config/config');

const parsePrice = (priceString) => {
    if (!priceString) return 0;
    // "Rp 35.000" -> 35000
    // "Rp 20.000 / Bulan" -> 20000
    const num = priceString.toString().replace(/[^0-9]/g, '');
    return parseInt(num) || 0;
};

const formatCurrency = (number) => {
    return 'Rp ' + (number || 0).toLocaleString('id-ID');
};

const getCurrentTime = () => {
    const date = new Date().toLocaleDateString('id-ID', { timeZone: 'Asia/Jakarta', weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
    const time = new Date().toLocaleTimeString('en-GB', { timeZone: 'Asia/Jakarta', hour: '2-digit', minute: '2-digit', second: '2-digit' });
    return `\n📅 ${date}\n⏰ ${time} WIB`;
};

const isOwner = (chatId) => {
    return CONFIG.ownerChatId && chatId.toString() === CONFIG.ownerChatId;
};

const isAdmin = (chatId, adminsArray = []) => {
    return isOwner(chatId) || adminsArray.includes(chatId.toString());
};

const generateOrderId = () => {
    // Custom Epoch: 2024-01-01 (Agar angka timestamp jadi kecil)
    const CUSTOM_EPOCH = 1704067200000;

    // 1. Ambil selisih waktu sekarang - epoch
    const now = Date.now();
    let num = now - CUSTOM_EPOCH;

    // 2. Convert ke Base62 (0-9, a-z, A-Z)
    const chars = '0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ';
    let result = '';

    while (num > 0) {
        result = chars[num % 62] + result;
        num = Math.floor(num / 62);
    }

    // 3. Tambahkan prefix dan padding minimal 4 karakter
    return `ORD-${result.padStart(4, '0')}`;
};

module.exports = {
    parsePrice,
    formatCurrency,
    getCurrentTime,
    isOwner,
    isAdmin,
    generateOrderId
};
