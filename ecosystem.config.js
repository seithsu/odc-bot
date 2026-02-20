module.exports = {
    apps: [
        {
            name: "odc-bot",
            script: "./index.js",
            watch: true,
            // Ignore data files to prevent restart loops
            ignore_watch: ["node_modules", "backups", "temp_stock", "logs", "data", "assets", "scripts", "*.log", "*.json", "*.txt", ".git"],

            env: {
                NODE_ENV: "production",
                TZ: 'Asia/Jakarta'
            },
            max_memory_restart: '300M',

            // Allow PM2 to manage the log files
            out_file: "./logs/bot.log",
            error_file: "./logs/error.log",
            merge_logs: true
        }
    ]
};