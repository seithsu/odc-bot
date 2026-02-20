const { loadProducts, saveProducts, addOrderToHistory } = require('../database');
const { generateOrderId, parsePrice } = require('../utils');

const processOrder = (userId, userOrderState) => {
    const order = userOrderState[userId];
    if (!order) return { success: false, error: 'NO_ORDER' };

    const FRESH_PRODUCTS = loadProducts();

    // A. Multi-Item / Cart Processing
    if (order.items && order.items.length > 0) {
        const processedItems = [];

        // 1. Validation Phase (Check Stock for ALL items)
        for (const item of order.items) {
            const product = FRESH_PRODUCTS.find(p => p.id === item.productId);
            if (!product) return { success: false, error: `Produk ID ${item.productId} tidak ditemukan (mungkin dihapus admin).` };
            if (product.stock < item.qty) return { success: false, error: 'OUT_OF_STOCK', message: `Stok tidak cukup untuk ${product.name} (Sisa: ${product.stock})` };

            // Prepare data for next phase
            processedItems.push({ product, qty: item.qty });
        }

        // 2. Execution Phase (Deduct Stock & Get Accounts)
        const resultAccounts = []; // [ { productName, accounts: [], accessLink } ]

        processedItems.forEach(pItem => {
            const { product, qty } = pItem;
            const itemAccounts = [];
            for (let i = 0; i < qty; i++) {
                itemAccounts.push(product.accounts.shift());
            }
            product.stock = product.accounts.length;
            product.sold = (product.sold || 0) + qty;

            resultAccounts.push({
                productName: product.name,
                accounts: itemAccounts,
                accessLink: product.accessLink,
                snk: product.snk
            });
        });

        saveProducts(FRESH_PRODUCTS);

        // 3. Save History (Grouped or Individual?) -> Let's do Individual for simpler tracking, or Grouped.
        // Existing history structure is flat. Let's add multiple entries sharing same ID or unique IDs.
        // Better: Unique logic.
        const txId = generateOrderId();

        // Save history per item to maintain compatibility with "Report" logic which iterates rows
        const historyEntries = processedItems.map((pItem, idx) => {
            return {
                id: `${txId}-${idx + 1}`, // Composite ID
                userId: userId.toString(),
                productName: pItem.product.name, // Use updated name
                price: pItem.product.price,
                qty: pItem.qty,
                totalPrice: parsePrice(pItem.product.price) * pItem.qty,
                date: Date.now(),
                accountCount: pItem.qty
            };
        });


        // Replace with single write
        const { addMultipleOrdersToHistory } = require('../database');
        addMultipleOrdersToHistory(historyEntries);

        return {
            success: true,
            isMulti: true,
            processedItems: resultAccounts,
            orderAmount: order.amount,
            invoiceMessageId: order.invoiceMessageId,
            historyId: txId
        };
    }

    // B. Single Item Processing (Legacy/Direct)
    const product = FRESH_PRODUCTS.find(p => p.id === order.productId);

    if (!product || product.stock < order.qty) {
        return { success: false, error: 'OUT_OF_STOCK' };
    }

    // Deduct Stock
    const accountsInfo = [];
    for (let i = 0; i < order.qty; i++) {
        accountsInfo.push(product.accounts.shift());
    }

    product.stock = product.accounts.length;
    product.sold = (product.sold || 0) + order.qty;
    saveProducts(FRESH_PRODUCTS);

    // Save History
    const historyData = {
        id: generateOrderId(),
        userId: userId.toString(),
        productName: product.name,
        price: product.price,
        qty: order.qty,
        totalPrice: order.amount,
        date: Date.now(),
        accountCount: accountsInfo.length
    };
    addOrderToHistory(historyData);

    return {
        success: true,
        product, // Updated product
        accounts: accountsInfo,
        orderAmount: order.amount,
        invoiceMessageId: order.invoiceMessageId,
        historyId: historyData.id
    };
};

module.exports = {
    processOrder
};
