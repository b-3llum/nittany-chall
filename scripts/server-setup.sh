#!/usr/bin/env bash
# One-time server setup (Ubuntu 24.04), run with sudo. Idempotent: safe to re-run.
# Usage: sudo DEPLOY_USER=sam bash scripts/server-setup.sh
set -euo pipefail
export DEBIAN_FRONTEND=noninteractive

echo "== packages"
apt-get update -q
apt-get install -yq ca-certificates curl ufw unattended-upgrades fail2ban git

echo "== docker"
if ! command -v docker >/dev/null; then
  install -m 0755 -d /etc/apt/keyrings
  curl -fsSL https://download.docker.com/linux/ubuntu/gpg -o /etc/apt/keyrings/docker.asc
  chmod a+r /etc/apt/keyrings/docker.asc
  echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.asc] https://download.docker.com/linux/ubuntu $(. /etc/os-release && echo "$VERSION_CODENAME") stable" > /etc/apt/sources.list.d/docker.list
  apt-get update -q
  apt-get install -yq docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
fi
systemctl enable --now docker

echo "== swap (helps the Next.js build on 4 GB)"
if ! swapon --show | grep -q /swapfile; then
  fallocate -l 2G /swapfile && chmod 600 /swapfile && mkswap /swapfile && swapon /swapfile
  grep -q '/swapfile' /etc/fstab || echo '/swapfile none swap sw 0 0' >> /etc/fstab
fi

echo "== firewall: SSH only (web traffic arrives through the outbound Cloudflare Tunnel)"
ufw default deny incoming
ufw default allow outgoing
ufw allow OpenSSH
ufw --force enable

echo "== ssh: keys only"
sed -i 's/^#\?PasswordAuthentication .*/PasswordAuthentication no/' /etc/ssh/sshd_config
systemctl reload ssh || systemctl reload sshd

echo "== automatic security updates"
dpkg-reconfigure -fnoninteractive unattended-upgrades

mkdir -p /opt/gapcheck
if [ -n "${DEPLOY_USER:-}" ]; then
  usermod -aG docker "$DEPLOY_USER"
  chown "$DEPLOY_USER": /opt/gapcheck
fi
docker --version && docker compose version
echo "SETUP_DONE"
