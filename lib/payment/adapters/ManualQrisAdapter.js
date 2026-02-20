const qris = require('../../qris');
const CONFIG = require('../../../config/config');
const { STATES, MESSAGES, TEXTS, CALLBACKS } = require('../../constants');
const util = require('util');
const log = require('../../logger');

class ManualQrisAdapter {
    constructor() {
        this.providerName = 'MANUAL';
    }

    /**
     * Create Invoice (Generate Dynamic QRIS)
     * @param {Object} order - Order object containing amount, productId, etc.
     * @param {Object} product - Product details
     * @returns {Object} { success, qrString, qrImageUrl, caption, replyMarkup, status }
     */
    async createInvoice(order, product) {
        try {
            const totalAmount = order.amount;
            if (totalAmount <= 0) return { success: false, error: 'Total amount must be greater than 0' };
            const qrString = qris.generate(CONFIG.QRIS_STATIC_STRING, totalAmount);

            if (!qrString) {
                return { success: false, error: 'Failed to generate QR string' };
            }

            const qrImageUrl = `https://api.qrserver.com/v1/create-qr-code/?size=300x300&data=${encodeURIComponent(qrString)}`;

            const expiryMs = Date.now() + (CONFIG.paymentTimeoutMinutes * 60000);
            const getExpiryTimeFormatted = () => {
                const d = new Date(expiryMs);
                const hours = d.getHours().toString().padStart(2, '0');
                const minutes = d.getMinutes().toString().padStart(2, '0');
                return `${hours}:${minutes}`;
            };

            let caption = TEXTS.INVOICE_HEADER;

            if (order.items && Array.isArray(order.items)) {
                // Multi-item Cart
                caption += `📦 **Order Cart** (${order.items.length} items)\n`;
                order.items.forEach((item, index) => {
                    caption += `${index + 1}. ${item.productName} (x${item.qty})\n`;
                });
                caption += `\n`;
            } else {
                // Single Item
                caption += `📦 **Produk**: ${product.name}\n` +
                    `🔢 **Jumlah**: ${order.qty} pcs\n`;
            }

            caption += `💲 **Total**: Rp ${totalAmount.toLocaleString('id-ID')}\n` +
                TEXTS.PAYMENT_GUIDE_HEADER +
                util.format(TEXTS.PAYMENT_INSTRUCTIONS, totalAmount.toLocaleString('id-ID'), getExpiryTimeFormatted());

            const replyMarkup = { inline_keyboard: [] };

            // Add Cancel Button by default (Owner button added by caller if needed)
            replyMarkup.inline_keyboard.push([{ text: '❌ Batalkan Pesanan', callback_data: CALLBACKS.CANCEL_ORDER }]);

            return {
                success: true,
                qrString,
                qrImageUrl,
                caption,
                replyMarkup,
                status: 'WAITING_PROOF', // Manual flow always waits for proof
                expiryMs
            };

        } catch (error) {
            log.error('payment', 'Manual Adapter Error', error);
            return { success: false, error: error.message };
        }
    }

    /**
     * Handle Webhook / Callback (Not used for Manual)
     */
    async handleCallback(data) {
        return { success: true, message: 'Manual payment has no automatic callback' };
    }
}

module.exports = ManualQrisAdapter;
