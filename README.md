# HiddenSix — The Six Degrees Project
### hiddensix.com

> *Six degrees of separation is no longer a theory — it's a map.*

SixLink maps real connections between people and gets you a personal intro to anyone on Earth.

---

## Stack
- **Backend:** Node.js + Express
- **Frontend:** React + Vite + Tailwind CSS + shadcn/ui
- **Database:** SQLite (via Drizzle ORM)
- **Email:** SendGrid (optional — logs to console without API key)

---

## Local Development

```bash
# Install dependencies
npm install

# Start dev server (frontend + backend on port 5000)
npm run dev
```

Visit http://localhost:5000

---

## Production Deployment (DigitalOcean Droplet)

### First time — server setup
```bash
# On your Droplet as root:
bash deploy/setup.sh
```

### Upload project files
```bash
# From your local machine:
scp -r . root@YOUR_DROPLET_IP:/var/www/hiddensix/
```

Or push to GitHub and clone on the server:
```bash
git clone https://github.com/YOUR_USERNAME/hiddensix.git /var/www/hiddensix
```

### Deploy
```bash
cd /var/www/hiddensix
cp .env.example .env
nano .env          # fill in your values
bash deploy/deploy.sh
```

### SSL Certificate (free via Let's Encrypt)
```bash
certbot --nginx -d hiddensix.com -d www.hiddensix.com
```

### Update after code changes
```bash
cd /var/www/hiddensix
git pull
bash deploy/deploy.sh
```

---

## Environment Variables

Copy `.env.example` to `.env` and fill in:

| Variable | Required | Description |
|---|---|---|
| `NODE_ENV` | Yes | Set to `production` |
| `PORT` | Yes | Default: `5000` |
| `SENDGRID_API_KEY` | No | Enables real email sending |
| `SIXLINK_FROM_EMAIL` | No | Default: noreply@hiddensix.com |
| `SIXLINK_BASE_URL` | No | Default: https://hiddensix.com |

---

## Install as iPhone App (PWA)

1. Open Safari on iPhone
2. Go to **hiddensix.com**
3. Tap the Share button → **Add to Home Screen**
4. Tap **Add**

---

## Useful Commands

```bash
pm2 status               # Check app is running
pm2 logs hiddensix       # Live logs
pm2 restart hiddensix    # Restart app
pm2 reload hiddensix     # Zero-downtime reload
nginx -t                 # Test Nginx config
systemctl reload nginx   # Reload Nginx
```

---

© 2026 SixLink LLC, New York, NY
