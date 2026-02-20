const MENUS = {
    PRODUCT_CATALOG: '🛍️ Menu Produk',
    ORDER_HISTORY: '📜 Riwayat Order',
    ADMIN_PANEL: '🔒 Panel Admin',
    CONTACT_ADMIN: '📞 Hubungi Admin',
    HOW_TO_ORDER: '❓ Cara Order',
    CART: '🛒 Keranjang'
};

const COMMANDS = {
    START: '/start',
    PANEL: '/panel',
    ADMIN: '/admin', // Alias for panel
    HELP: '/help',
    MY_STATUS: '/mystatus',
    CARA_ORDER: '/caraorder',
    CANCEL: '/cancel',
};

const STATES = {
    // Admin Actions
    ADDING_PRODUCT_NAME: 'adding_product_name',
    ADDING_PRODUCT_PRICE: 'adding_product_price',
    ADDING_PRODUCT_DETAIL: 'adding_product_detail',
    ADDING_PRODUCT_SNK: 'adding_product_snk',
    ADDING_PRODUCT_ACCESS_LINK: 'adding_product_accessLink',

    ADDING_STOCK: 'adding_stock',
    DELETING_STOCK: 'deleting_stock',

    ADDING_SALDO_USER: 'adding_saldo_user',
    ADDING_SALDO_AMOUNT: 'adding_saldo_amount',

    ADDING_ADMIN: 'adding_admin',
    DELETING_ADMIN: 'deleting_admin', // if needed

    EDITING_PRODUCT: 'editing_product',
    BROADCASTING: 'broadcasting',
    BROADCAST_CONFIRM: 'broadcast_confirm',

    // User Order Status
    SELECTING_QTY: 'SELECTING_QTY',
    INPUTTING_QTY: 'INPUTTING_QTY',
    WAITING_PAYMENT: 'WAITING_PAYMENT',
    WAITING_PROOF: 'WAITING_PROOF',
    WAITING_CONFIRM: 'WAITING_CONFIRM',
};

const CALLBACKS = {
    // Global
    CANCEL_STATE: 'cancel_state',
    CANCEL_ADD_PRODUCT: 'cancel_add_product',

    // User
    OPEN_PRODUCTS: 'open_products',
    PAGE_PREFIX: 'page_',
    HISTORY_PAGE_PREFIX: 'history_page_',
    BUY_PRODUCT_PREFIX: 'buy_product_',

    QTY_INC: 'qty_inc',
    QTY_DEC: 'qty_dec',
    QTY_MANUAL: 'qty_manual',
    QTY_REFRESH: 'qty_refresh',
    QTY_CANCEL: 'qty_cancel',
    QTY_CONFIRM: 'qty_confirm',
    QTY_CONFIRM_CART: 'qty_confirm_cart',
    CANCEL_ORDER: 'cancel_order',

    // Admin
    ADMIN_STOCK_LIST: 'admin_stock_list',
    ADMIN_SALES_REPORT: 'admin_sales_report',
    EXPORT_SALES_CSV: 'export_sales_csv',
    RESET_SALES_REPORT: 'reset_sales_report',
    CONFIRM_RESET_SALES: 'confirm_reset_sales',
    ADMIN_BACK_PANEL: 'admin_back_panel',

    ADMIN_SALDO_ADD: 'admin_saldo_add',
    ADMIN_MANAGE_ADD: 'admin_manage_add',
    ADMIN_MANAGE_DEL: 'admin_manage_del',
    DEL_ADMIN_PREFIX: 'deladmin_',
    ADMIN_MANAGE_LIST: 'admin_manage_list',

    ADMIN_BROADCAST_MSG: 'admin_broadcast_msg',
    BROADCAST_CONFIRM_YES: 'broadcast_confirm_yes',

    ADMIN_STOCK_MENU: 'admin_stock_menu',
    STOCK_MENU_PREFIX: 'stock_menu_',
    STOCK_PAGE_PREFIX: 'stock_page_',
    STOCK_SELECT_PREFIX: 'stock_select_',

    STOCK_ADD_NEW: 'stock_menu_add_new',
    STOCK_DELETE_PRODUCT: 'stock_menu_delete_product',

    CONFIRM_DELETE_PRODUCT_PREFIX: 'confirm_delete_product_',
    CONFIRM_RESET_PREFIX: 'confirm_reset_',
    EDIT_FIELD_PREFIX: 'edit_field_',

    APPROVE_TX_PREFIX: 'approve_tx_',
    REJECT_TX_PREFIX: 'reject_tx_',

    BUY_NOW_OWNER: 'buy_now_owner',
};

const MESSAGES = {
    WELCOME: 'Halo! Selamat datang di Bot ODC STORE!',
    CANCELLED: '❌ Input dibatalkan.',
    NO_ACCESS: '⛔ **AKSES DITOLAK**\n\nAnda bukan admin.',
    ERROR_SYSTEM: '❌ Terjadi kesalahan sistem.',
    ONLY_NUMBER: '⚠️ Harap masukkan **ANGKA SAJA**.',
    PRODUCT_NOT_FOUND: '❌ Produk tidak ditemukan/terhapus.',
    STOCK_EMPTY: '❌ Stok habis / Produk tidak ditemukan!',
    ORDER_EXPIRED: '⚠️ Order expired.',
    ORDER_CANCELLED: '❌ Pembelian dibatalkan.',
    ORDER_UPDATED: '🔄 Updated!',
    STOK_LIMIT: 'Stok mentok bang!',

    // User Flow
    HISTORY_EMPTY: '📭 **RIWAYAT ORDER KOSONG**\n\nAnda belum pernah melakukan pembelian sukses.',
    INPUT_QTY_SUCCESS: '✅ Jumlah diubah jadi:',
    INPUT_QTY_INVALID: '⚠️ **Jumlah Tidak Valid!**',
    PROOF_RECEIVED: '✅ Bukti pembayaran diterima. Mohon tunggu verifikasi admin...',
    WAITING_CONFIRM: '⏳ Order kamu sedang menunggu konfirmasi admin. Silakan tunggu ya!',
    PENDING_ORDER_EXIST: '⚠️ Kamu masih punya order yang menunggu bukti pembayaran. Kirim foto/dokumen bukti bayar kapan saja untuk melanjutkan.',

    // Admin Messages
    ADMIN_ONLY: '❌ Akses ditolak.',
    OWNER_ONLY: '❌ Hanya Owner yang bisa akses menu ini.',
    NOT_FOUND: '⚠️ Data tidak ditemukan.',
    SUCCESS_RESET: '✅ **RIWAYAT PENJUALAN DIRESET!**',
    BROADCAST_START: '📢 **MEMULAI BROADCAST...**',
    BROADCAST_DONE: '✅ **BROADCAST SELESAI**',
    BROADCAST_CANCEL: '❌ **BROADCAST DIBATALKAN** (Pindah Menu)',
    BROADCAST_CONFIRM: '📢 **KONFIRMASI BROADCAST**\n\nPesan di atas akan dikirim ke',
    BROADCAST_TIMEOUT: '⏰ Konfirmasi broadcast kadaluarsa (5 menit). Silakan ulangi.',

    ADD_STOCK_SUCCESS: '✅ **SUKSES MENAMBAH STOK!**',
    ADD_STOCK_DUPLICATE: '⚠️ **SEMUA AKUN DUPLIKAT!**',
    DELETE_STOCK_SUCCESS: '✅ **AKUN DIHAPUS!**',

    SALDO_ADDED: '✅ **SALDO DITAMBAHKAN!**',
    SALDO_RECEIVED: '💰 **DEPOSIT BERHASIL!**',

    ADMIN_ADDED: '✅ Sukses menambahkan Admin baru:',
    ADMIN_EXIST: '⚠️ User tersebut sudah menjadi Admin.',

    UPDATE_SUCCESS: '✅ **UPDATE BERHASIL!**',
    DB_ERROR: '❌ Gagal update database.',

    // UI Helpers
    CALLBACK_BUSY: '⚠️ Sedang tambah produk! Selesaikan atau tekan Batal.',
    ADMIN_STATE_ERROR: '❌ Terjadi kesalahan pada state admin.',
    PANEL_ERROR: '❌ Gagal membuka panel.',
    INVOICE_ERROR: '❌ Gagal membuat invoice. Silakan coba lagi.',
    NO_PRODUCTS: 'Tidak ada produk.',
    NO_SALES: '_Belum ada penjualan._',

    // Input Prompts
    INPUT_PRODUCT_NAME: '✅ Nama tersimpan: **%s**\n\nSekarang masukkan **Harga Produk**:\n(Contoh: 15000 atau 15.000)',
    INPUT_PRODUCT_PRICE: '✅ Harga tersimpan: **Rp %s**\n\nTerakhir, masukkan **Deskripsi/Detail Produk**:',
    INPUT_PRODUCT_DETAIL: '✅ Detail tersimpan.\n\nSekarang masukkan **Syarat & Ketentuan (S&K)**:\n(Akan muncul setelah user beli). Kirim **-** jika tidak ada.',
    INPUT_PRODUCT_SNK: '✅ S&K Tersimpan.\n\nTerakhir, masukkan **Link Akses / Webmail** (Opsional):\nKirim **-** (strip) jika tidak ada.',
    PRODUCT_ADDED_SUCCESS: '✅ **PRODUK BERHASIL DITAMBAHKAN!**\n\n🆔 ID: %s\n🏷️ Nama: %s\n💰 Harga: %s\n🔗 Link: %s\n\nList produk telah diurutkan ulang.',

    INPUT_SALDO_TARGET: '🆔 Target: `%s`\n\n💰 Sekarang masukkan **Nominal Saldo** (Angka saja):',
    INPUT_SALDO_INVALID: '❌ Nominal tidak valid. Masukkan angka saja.',
    PRODUCT_DELETED: '✅ **PRODUK BERHASIL DIHAPUS!**',
    PRODUCT_NOT_FOUND_DELETE: '❌ Produk tidak ditemukan untuk dihapus.',
    PRODUCT_EDIT_SELECT: '✏️ **EDIT PRODUK**\n\nPilih field yang ingin diedit:',
    PRODUCT_EDIT_NAME: '✅ Nama tersimpan: **%s**\n\nSekarang masukkan **Nama Produk** yang baru:',
    PRODUCT_EDIT_PRICE: '✅ Harga tersimpan: **Rp %s**\n\nSekarang masukkan **Harga Produk** yang baru:\n(Contoh: 15000 atau 15.000)',
    PRODUCT_EDIT_DETAIL: '✅ Detail tersimpan.\n\nSekarang masukkan **Deskripsi/Detail Produk** yang baru:',
    PRODUCT_EDIT_SNK: '✅ S&K Tersimpan.\n\nSekarang masukkan **Syarat & Ketentuan (S&K)** yang baru:\n(Akan muncul setelah user beli). Kirim **-** jika tidak ada.',
    PRODUCT_EDIT_ACCESS_LINK: '✅ Link Akses tersimpan.\n\nSekarang masukkan **Link Akses / Webmail** yang baru (Opsional):\nKirim **-** (strip) jika tidak ada.',
    PRODUCT_EDIT_SUCCESS: '✅ **PRODUK BERHASIL DIUPDATE!**',
    PRODUCT_EDIT_CANCEL: '❌ Edit produk dibatalkan.',
    PRODUCT_EDIT_INVALID_PRICE: '❌ Harga tidak valid. Masukkan angka saja.',

    INPUT_BROADCAST_MESSAGE: '📢 **MASUKKAN PESAN BROADCAST**\n\nKirim pesan yang ingin Anda broadcast ke semua pengguna bot.',
    BROADCAST_EMPTY_MESSAGE: '❌ Pesan broadcast tidak boleh kosong.',

    ADMIN_DELETE_CONFIRM: '⚠️ Anda yakin ingin menghapus admin ini?',
    ADMIN_DELETED: '✅ Admin berhasil dihapus.',
    ADMIN_NOT_FOUND: '❌ Admin tidak ditemukan.',
    ADMIN_SELF_DELETE: '❌ Anda tidak bisa menghapus diri sendiri.',
    ADMIN_LIST_EMPTY: '❌ Tidak ada admin lain.',

    ORDER_APPROVED: '✅ Order berhasil disetujui.',
    ORDER_REJECTED: '❌ Order berhasil ditolak.',
    ORDER_NOT_FOUND: '❌ Order tidak ditemukan.',
    ORDER_ALREADY_PROCESSED: '⚠️ Order sudah diproses.',
    ORDER_ALREADY_REJECTED: '⚠️ Order sudah ditolak.',
    ORDER_ALREADY_APPROVED: '⚠️ Order sudah disetujui.',
    ORDER_ALREADY_CANCELLED: '⚠️ Order sudah dibatalkan.',
    ORDER_ALREADY_EXPIRED: '⚠️ Order sudah kadaluarsa.',
    ORDER_ALREADY_PAID: '⚠️ Order sudah dibayar.',
    ORDER_ALREADY_DELIVERED: '⚠️ Order sudah dikirim.',
    ORDER_ALREADY_REFUNDED: '⚠️ Order sudah direfund.',
    ORDER_ALREADY_COMPLETED: '⚠️ Order sudah selesai.',
    ORDER_ALREADY_PENDING: '⚠️ Order sudah pending.',
    ORDER_ALREADY_WAITING_PAYMENT: '⚠️ Order sudah menunggu pembayaran.',
    ORDER_ALREADY_WAITING_PROOF: '⚠️ Order sudah menunggu bukti pembayaran.',
    ORDER_ALREADY_WAITING_CONFIRM: '⚠️ Order sudah menunggu konfirmasi.',
    ORDER_ALREADY_WAITING_DELIVERY: '⚠️ Order sudah menunggu pengiriman.',
    ORDER_ALREADY_WAITING_REFUND: '⚠️ Order sudah menunggu refund.',
    ORDER_ALREADY_WAITING_COMPLETION: '⚠️ Order sudah menunggu penyelesaian.',
    ORDER_ALREADY_WAITING_CANCELLATION: '⚠️ Order sudah menunggu pembatalan.',
    ORDER_ALREADY_WAITING_EXPIRATION: '⚠️ Order sudah menunggu kadaluarsa.',
    ORDER_ALREADY_WAITING_APPROVAL: '⚠️ Order sudah menunggu persetujuan.',
    ORDER_ALREADY_WAITING_REJECTION: '⚠️ Order sudah menunggu penolakan.',

    // Admin Inputs
    INPUT_INVALID_ID: '⚠️ Input tidak valid. Masukkan ID User (angka). `/cancel` untuk batal.',
    LOAD_USER_FAILED: '❌ Gagal memuat data user.',
    NOMINAL_INVALID: '❌ Nominal tidak valid. Masukkan angka saja.',
    NO_ACCOUNT_READ: '⚠️ Tidak ada akun terbaca. Coba lagi.',
    FILE_PROCESS_ERROR: '❌ Gagal memproses file. Pastikan format .txt valid.',
    FORMAT_ERROR_NUMBER: '❌ **Format Salah!**\nHarap masukkan angka saja.',
    FORMAT_ERROR_DAYS: '❌ **Format Salah!**\nHarap masukkan angka (0 = Selamanya).',
};

const LABELS = {
    CANCEL: '❌ Batal',
    BACK: '🔙 Kembali',
    NEXT: 'Hal Berikut ➡️',
    PREV: '⬅️ Hal Lalu',
    BUY: '🛒 Beli',
    CONFIRM: '✅ Konfirmasi',
    SEND_BROADCAST: '✅ Kirim Broadcast',
    APPROVE: '✅ TERIMA',
    REJECT: '❌ TOLAK',
    STOCK_AVAILABLE: '✅ Tersedia',
    STOCK_EMPTY: '❌ HABIS',
};

const TEXTS = {
    HELP_HEADER: `📖 **BANTUAN BOT ODC STORE**\n━━━━━━━━━━━━━━━━━━\n\n`,
    HELP_USER: `**Perintah User:**\n/start — Mulai & Lihat Produk\n/caraorder — Panduan Cara Order\n/help — Bantuan\n/mystatus — Cek order aktif\n\n**Navigasi Menu:**\n🛍️ Menu Produk — Lihat katalog\n📜 Riwayat Order — Riwayat pembelian\n📞 Hubungi Admin — Kontak admin\n❓ Cara Order — Panduan pembelian\n`,
    HELP_ADMIN: `\n**Perintah Admin:**\n/panel — Buka Panel Admin\n`,

    CARA_ORDER: `🛍️ **CARA ORDER**\n\n1. Pilih Produk (contoh: 2)\n2. Klik Beli Sekarang\n3. Masukkan Jumlah\n4. Lanjut Bayar\n5. Scan QRIS (pastikan nominal sesuai)\n6. Kirim Bukti Pengiriman Ke BOT\n7. Tunggu Konfirmasi\n8. Selesai\n\nThanks for order!`,

    CONTACT_ADMIN: `Silakan chat admin di sini:`,

    // Headers
    PRODUCT_DETAIL_HEADER: `📦 **DETAIL PRODUK**\n━━━━━━━━━━━━━━━━━━\n`,
    STOCK_LIST_HEADER: `📦 **DAFTAR STOK (Hal %s/%s)**\n\n`,
    CATALOG_HEADER: `Berikut List Produk ODC STORE:\n\n`,
    ORDER_DETAIL_HEADER: `🛒 **DETAIL PESANAN**\n━━━━━━━━━━━━━━━━━━\n`,
    INVOICE_HEADER: `🧾 **INVOICE PEMBAYARAN**\n━━━━━━━━━━━━━━━━━━\n`,
    PAYMENT_GUIDE_HEADER: `━━━━━━━━━━━━━━━━━━\n\n📋 **PANDUAN PEMBAYARAN:**\n`,
    PAYMENT_ACCEPTED_HEADER: `✅ **PEMBAYARAN DITERIMA!**\n━━━━━━━━━━━━━━━━━━\n`,
    ADMIN_PANEL_HEADER: `🔒 **PANEL ADMIN**\n\nHalo, %s!\nStatus: %s\n👥 Total User: %s\n\nSilakan pilih menu di bawah:`,
    DASHBOARD_HEADER: `📊 **DASHBOARD PENJUALAN**\n━━━━━━━━━━━━━━━━━━\n\n`,
    STOCK_MENU_HEADER: `📦 **MENU MANAJEMEN STOK**\n\nSilakan pilih aksi yang ingin dilakukan:`,
    EDIT_PRODUCT_HEADER: `✏️ **EDIT PRODUK**\n\n`,
    STATUS_HEADER: `👤 <b>STATUS AKUN ANDA</b>\n━━━━━━━━━━━━━━━━━━\n`,

    // Templates
    PAYMENT_INSTRUCTIONS: `1️⃣ Scan QRIS di atas.\n2️⃣ Transfer sesuai nominal (**Rp %s**).\n3️⃣ Kirim Bukti Transfer (Screenshot) ke chat ini.\n\n⏳ _Mohon segera lakukan pembayaran._\n⏰ **Expired pada:** %s WIB\n_Menunggu bukti pembayaran..._`,
    PAYMENT_SUCCESS_BODY: `Terima kasih telah berbelanja di ODC STORE.\nBerikut detail pesanan Anda:\n\n%s`,
    PAYMENT_SUCCESS_FOOTER: `\n━━━━━━━━━━━━━━━━━━\n⚠️ _Mohon simpan data ini baik-baik._\n_Kami tidak bertanggung jawab jika data hilang._`,

    EXPIRY_NOTIFICATION_HEADER: `⚠️ **STOK KADALUARSA DITEMUKAN**\n\nBot telah menghapus stok yang melewati batas masa aktif.\nDetail akun terlampir dalam file di bawah ini.`,

    ADMIN_REMINDER: `🔔 **REMINDER ORDER**\n\nUser ID: \`%s\`\nStatus: **Menunggu Konfirmasi**\nDurasi: %s menit\n\nMohon segera proses order tersebut.`,

    // --- NEWLY ADDED FOR REFACTOR ---
    PAGE_INFO: `\n\n📄 Halaman %s / %s`,
    LAST_BOUGHT_MINS: `🕐 Terakhir dibeli: %s menit lalu`,
    LAST_BOUGHT_HOURS: `🕐 Terakhir dibeli: %s jam lalu`,
    LAST_BOUGHT_DAYS: `🕐 Terakhir dibeli: %s hari lalu`,
    STOCK_ITEM_DETAIL: `   └ Stok: %s | Terjual: %s`,
    OWNER_MENU_LABEL: `\n\n_Menu Owner:_`,

    // Sales Report
    REPORT_TODAY: `📅 **Hari Ini:**\n`,
    REPORT_WEEK: `📆 **7 Hari Terakhir:**\n`,
    REPORT_MONTH: `🗓️ **30 Hari Terakhir:**\n`,
    REPORT_ITEM: `   ├ Order: %s\n   ├ Qty: %s\n   └ Omzet: Rp %s\n\n`,
    REPORT_PER_PRODUCT: `\n📦 **Per Produk (All Time):**\n\n`,
    REPORT_PRODUCT_ITEM: `%s. %s\n   ├ Terjual: %s\n   └ Omzet: Rp %s\n`,
    REPORT_TOTAL_REVENUE: `\n💰 **TOTAL OMZET ALL TIME: Rp %s**`,

    // Stock Management Titles
    TITLE_CHECK_STOCK: `🔍 CEK STOK`,
    TITLE_ADD_STOCK: `➕ INPUT STOK`,
    TITLE_DELETE_ACCOUNT: `🗑️ HAPUS AKUN`,
    TITLE_DELETE_PRODUCT: `❌ HAPUS PRODUK (PERMANEN)`,
    TITLE_RESET_STOCK: `⚠️ RESET STOK`,
    TITLE_EDIT_PRODUCT: `✏️ EDIT PRODUK`,
    SELECT_PRODUCT_PROMPT: `📦 **%s - PILIH PRODUK:**`,

    // Edit Product
    EDIT_SELECT_PROMPT: `Silakan pilih data yang ingin diubah:`,
    EDIT_LABELS: {
        NAME: '📝 Ubah Nama',
        PRICE: '💰 Ubah Harga',
        DETAIL: '📄 Ubah Detail',
        ACCESS: '🔗 Ubah Link Akses',
        SNK: '📜 Ubah S&K',
        EXPIRY: '⏳ Ubah Masa Aktif',
        BACK: '🔙 Kembali'
    },
    VALUE_NONE_YET: '_(Belum ada)_',
    VALUE_EXIST: '_(Ada)_',
    VALUE_NOT_EXIST: '_(Tidak ada)_',
    VALUE_FOREVER: '_(Selamanya)_',
    VALUE_DAYS: '%s hari'
};

// --- MULTI-CART ADDITIONS ---
MENUS.CART = '🛒 Keranjang';
COMMANDS.CART = '/cart';

CALLBACKS.ADD_TO_CART_PREFIX = 'add_cart_';
CALLBACKS.VIEW_CART = 'view_cart';
CALLBACKS.CLEAR_CART = 'clear_cart';
CALLBACKS.CHECKOUT_CART = 'checkout_cart';
CALLBACKS.REMOVE_CART_ITEM_PREFIX = 'rm_cart_';

MESSAGES.CART_ADDED = '✅ **Sukses masuk keranjang!**\n\nProduk: %s\nJumlah: %s\n\nMau lanjut belanja atau checkout?';
MESSAGES.CART_EMPTY = '🛒 **Keranjang Belanja Kosong**\n\nYuk pilih produk dulu di menu produk!';
MESSAGES.CART_HEADER = '🛒 **KERANJANG BELANJA ANDA**\n━━━━━━━━━━━━━━━━━━\n\n';
MESSAGES.CART_ITEM = '%s. %s (x%s) - Rp %s\n';
MESSAGES.CART_TOTAL = '\n💰 **Total: Rp %s**';
MESSAGES.CART_CLEARED = '🗑️ Keranjang telah dikosongkan.';

LABELS.ADD_TO_CART = '🛒 Masuk Keranjang';
LABELS.VIEW_CART = '🛒 Lihat Keranjang';
LABELS.CHECKOUT = '✅ Checkout';
LABELS.CLEAR_CART = '🗑️ Kosongkan';
LABELS.CONTINUE_SHOPPING = '🔙 Lanjut Belanja';


module.exports = {
    MENUS,
    COMMANDS,
    STATES,
    CALLBACKS,
    MESSAGES,
    LABELS,
    TEXTS
};
