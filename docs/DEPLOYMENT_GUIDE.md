# Live Server Deployment Guide (Ubuntu VPS + Docker + SSL + GitHub)

## 1. Recommended Server Specs (India Region)
- **Hostinger VPS KVM 2 / DigitalOcean Bangalore (BLR1) / AWS Lightsail Mumbai (`ap-south-1`)**
- Ubuntu 22.04 or 24.04 LTS, **2 vCPU, 4 GB RAM, 40 GB NVMe SSD** (handles thousands of daily bookings smoothly).

## 2. Install Docker & Git on Server
```bash
sudo apt update && sudo apt upgrade -y
sudo apt install -y git curl
curl -fsSL https://get.docker.com | sh
sudo usermod -aG docker $USER
newgrp docker
docker --version && docker compose version
```

## 3. Clone from GitHub & Configure `.env`
```bash
git clone https://github.com/<your-username>/truckbharat-marketplace.git
cd truckbharat-marketplace
cp .env.example .env
nano .env
```
**Must change before going live:**
- `JWT_SECRET` — generate via `openssl rand -hex 32`
- `POSTGRES_PASSWORD` — strong random password
- `DEMO_OTP_ENABLED=false` (once MSG91/Twilio SMS keys are added)
- `APP_URL=https://yourdomain.com`
- `CORS_ORIGIN=https://yourdomain.com`

## 4. Start Production Stack
```bash
docker compose up -d --build
docker compose ps
docker compose logs -f backend
```
Verify: `curl http://localhost/api/v1/health`

## 5. Point Domain & Enable Free HTTPS (Certbot)
Point your domain's `A` record (`yourdomain.com` and `www.yourdomain.com`) to your VPS IP.
Install Certbot on the host (or use Caddy / Cloudflare Flexible-Full SSL in front of port 80). For host Nginx or Cloudflare Proxy, simply enable **Full SSL** in Cloudflare for zero-downtime HTTPS + DDoS protection.

## 6. Updating Live Server from GitHub
```bash
cd truckbharat-marketplace
git pull origin main
docker compose up -d --build
```
PostgreSQL data (`postgres_data`), Redis data (`redis_data`), and POD uploads (`backend_uploads`) live in persistent Docker volumes and are **never lost** during rebuilds.

## 7. Automated PostgreSQL Backup (Cron)
```bash
docker exec truckbharat-postgres pg_dump -U truckbharat truckbharat > backup_$(date +%F).sql
```
