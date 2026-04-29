module.exports = {
  apps: [
    {
      name: 'hiddensix',
      script: './dist/index.cjs',
      instances: 1,
      autorestart: true,
      watch: false,
      max_memory_restart: '512M',
      env: {
        NODE_ENV: 'production',
        PORT: 5000,
      },
      env_production: {
        NODE_ENV: 'production',
        PORT: 5000,
      },
      error_file: '/var/log/hiddensix/error.log',
      out_file: '/var/log/hiddensix/out.log',
      log_date_format: 'YYYY-MM-DD HH:mm:ss',
    },
  ],
};
