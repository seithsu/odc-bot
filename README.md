# 🛍️ ODC STORE Bot

Bot Telegram untuk toko digital otomatis — kelola produk, terima pembayaran QRIS, dan kirim akun ke pembeli secara otomatis.

## ✨ Fitur

- 🛒 **Katalog Produk** — Browsing produk dengan pagination
- 🛍️ **Keranjang Belanja** — Multi-item cart system
- 💳 **Pembayaran QRIS** — Generate QRIS dinamis otomatis
- 📦 **Pengiriman Otomatis** — Akun dikirim setelah admin approve
- 📊 **Laporan Penjualan** — Report harian/mingguan + export CSV
- 🔔 **Notifikasi Admin** — Alert order masuk, reminder restock, timeout
- 💾 **Auto-Backup** — Backup data otomatis setiap 6 jam
- ⏰ **Auto-Timeout** — Order expired otomatis jika tidak bayar
- 🛡️ **Rate Limiter** — Proteksi anti-spam
- 📝 **Audit Log** — Semua aksi admin tercatat

## 📋 Prasyarat

- [Node.js](https://nodejs.org/) v16+
- [PM2](https://pm2.keymetrics.io/) (untuk production)
- Bot Token dari [@BotFather](https://t.me/BotFather)

## 🚀 Instalasi

1. **Clone repository**
   ```bash
   git clone https://github.com/seithsu/odc-bot.git
   cd odc-bot
   ```

2. **Install dependencies**
   ```bash
   npm install
   ```

3. **Konfigurasi environment**
   ```bash
   cp .env.example .env
   ```
   Edit file `.env` dan isi dengan data kamu:
   |  Variable               | Keterangan                           |
   |-------------------------|--------------------------------------|
   | `BOT_TOKEN`             | Token bot dari BotFather             |
   | `ACCESS_ADMIN_USERNAME` | Username Telegram admin              |
   | `ACCESS_OWNER_CHAT_ID`  | Chat ID owner (angka)                |
   | `PAYMENT_QRIS_STRING`   | String QRIS statis dari provider     |
   | `SAWERIA_JWT`           | JWT token Saweria (opsional)         |

4. **Jalankan bot**
   ```bash
   # Development
   npm start

   # Production (dengan PM2)
   pm2 start ecosystem.config.js
   ```

## 📁 Struktur Project

```
odc-bot/
├── index.js                 # Entry point
├── config/
│   └── config.js            # Konfigurasi (dari .env)
├── handlers/
│   ├── router.js            # Message router
│   ├── callbackRouter.js    # Callback query router
│   ├── admin/               # Admin handlers
│   └── user/                # User handlers
├── lib/
│   ├── database.js          # CRUD data (JSON-based)
│   ├── botActions.js        # Aksi bot (kirim katalog, invoice, dll)
│   ├── constants.js         # Teks & label
│   ├── payment/             # Payment adapters
│   ├── qris.js              # QRIS dynamic generator
│   ├── logger.js            # Logging system
│   ├── rateLimiter.js       # Anti-spam
│   └── utils.js             # Helper functions
├── data/                    # Data JSON (git-ignored)
├── tests/                   # Unit tests
├── .env.example             # Template environment
├── ecosystem.config.js      # PM2 config
└── package.json
```

## 🤖 Perintah Bot

| Perintah | Deskripsi |
|---|---|
| `/start` | Mulai & lihat produk |
| `/caraorder` | Panduan cara order |
| `/help` | Bantuan & daftar perintah |
| `/mystatus` | Cek order aktif |
| `/panel` | Panel admin (khusus admin) |

## ⚙️ Konfigurasi

Semua konfigurasi ada di `config/config.js`. Bisa diubah tanpa edit kode:

| Setting | Default | Keterangan |
|---|---|---|
| `paymentTimeoutMinutes` | 30 | Timeout pembayaran (menit) |
| `confirmTimeoutMinutes` | 120 | Timeout konfirmasi admin |
| `backupIntervalHours` | 6 | Interval auto-backup |
| `restockReminderHours` | 10 | Interval reminder restock |
| `restockAlertThreshold` | 3 | Alert jika stok ≤ angka ini |
| `itemsPerPage` | 10 | Jumlah produk per halaman |

## 🧪 Testing

```bash
npm test
```

## 📄 Lisensi

ISC
