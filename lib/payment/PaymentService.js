const ManualQrisAdapter = require('./adapters/ManualQrisAdapter');
const CONFIG = require('../../config/config');

class PaymentService {
    constructor() {
        this.adapter = new ManualQrisAdapter();
    }

    /**
     * Create Invoice
     * @param {Object} order 
     * @param {Object} product 
     */
    async createInvoice(order, product) {
        return await this.adapter.createInvoice(order, product);
    }

    /**
     * Handle Callback/Webhook from Provider
     * @param {Object} data 
     */
    async handleCallback(data) {
        if (this.adapter.handleCallback) {
            return await this.adapter.handleCallback(data);
        }
        return { success: false, error: 'Adapter does not support callbacks' };
    }
}

module.exports = new PaymentService();
