#!/bin/bash
# =============================================================
#  HiddenSix — DigitalOcean Droplet Setup Script
#  Run this ONCE on a fresh Ubuntu 22.04 droplet as root:
#    bash setup.sh
# =============================================================

set -e
echo "=============================="
echo "  HiddenSix Server Setup"
echo "=============================="

<!-- # --- 1. System update ---
echo "[1/9] Updating system packages..."
apt-get update -y && apt-get upgrade -y -->

<!-- # --- 2. Install Node.js 20 ---
echo "[2/9] Installing Node.js 20..."
curl -fsSL https://deb.nodesource.com/setup_20.x | bash -
apt-get install -y nodejs

# --- 3. Install Nginx ---
echo "[3/9] Installing Nginx..."
apt-get install -y nginx
systemctl enable nginx

# --- 4. Install PM2 (process manager) ---
echo "[4/9] Installing PM2..."
npm install -g pm2
pm2 startup systemd -u root --hp /root

# --- 5. Install Certbot (SSL) ---
echo "[5/9] Installing Certbot for SSL..."
apt-get install -y certbot python3-certbot-nginx -->

# --- 6. Create app directory ---
echo "[6/9] Creating app directory..."
mkdir -p /var/www/hiddensix
mkdir -p /var/log/hiddensix

<!-- # --- 7. Copy app files ---
echo "[7/9] Copying app files..."
# Run this from the directory where you uploaded the project:
# cp -r . /var/www/hiddensix/
echo "NOTE: Upload your project files to /var/www/hiddensix/ then run deploy.sh" -->

# --- 8. Setup Nginx ---
echo "[8/9] Configuring Nginx..."
cp /var/www/hiddensix/deploy/nginx.conf /etc/nginx/sites-available/hiddensix
ln -sf /etc/nginx/sites-available/hiddensix /etc/nginx/sites-enabled/hiddensix
rm -f /etc/nginx/sites-enabled/default
nginx -t && systemctl reload nginx

# --- 9. Firewall ---
echo "[9/9] Configuring firewall..."
ufw allow OpenSSH
ufw allow 'Nginx Full'
ufw --force enable

echo ""
echo "=============================="
echo "  Setup complete!"
echo ""
echo "  NEXT STEPS:"
echo "  1. Upload your project to /var/www/hiddensix/"
echo "  2. Run: bash /var/www/hiddensix/deploy/deploy.sh"
echo "  3. Get SSL cert: certbot --nginx -d hiddensix.com -d www.hiddensix.com"
echo "=============================="
