# Deployment Guide (`R3-view`)

Reference for how **Cert Command Center (`R3-view`)** is deployed, updated, and exposed in the homelab.

---

## 1. Environment & Topology

| Component | Details |
| :--- | :--- |
| **Proxmox Host** | `suzuka` (`192.168.1.5`) |
| **VM** | `201 (r3-view)` — Ubuntu, 2 vCores, 4 GB RAM, 32 GB (`local-lvm`) |
| **Static IP** | `192.168.1.12/24` (Gateway: `192.168.1.1`, DNS: `192.168.1.6`) |
| **Runtime** | Docker Engine + Docker Compose v2 |
| **App Directory** | `/opt/r3-view/` |
| **Git Repository** | `https://github.com/ProjectNEKKO/R3-View.git` (`main`) |
| **Direct URL** | `http://192.168.1.12:3000` |
| **HTTPS URL** | `https://r3view.home.lan` *(no hyphen)* |
| **Health Endpoint** | `/api/health` (`GET` → `{ ok: true, app, timestamp }`) |

> **Naming note:** The Proxmox VM uses `r3-view` (hyphenated), while the DNS record, Caddy route, and Homepage entry use **`r3view.home.lan`** (no hyphen).

---

## 2. Homelab Networking Integration

| Service | Host / CT | IP | Role for `R3-view` |
| :--- | :--- | :--- | :--- |
| **Pi-hole** | CT `100` | `192.168.1.6` | Local DNS A-record: `r3view.home.lan` → `192.168.1.8` |
| **Homepage** | CT `101` | `192.168.1.7` | Dashboard card linking to `https://r3view.home.lan` |
| **Caddy** | CT `102` | `192.168.1.8` | Internal HTTPS reverse proxy (`tls internal`) → `192.168.1.12:3000` |
| **Tailscale** | CT `104` | `192.168.1.10` | Subnet router enabling remote access & SSH updates off-LAN |

### Caddy Block (`/etc/caddy/Caddyfile` in CT `102`)

```caddyfile
r3view.home.lan {
    tls internal
    reverse_proxy 192.168.1.12:3000
}
```

### Homepage Card *(example — `/opt/homepage/config/services.yaml` in CT `101`)*

```yaml
- r3-view:
    href: https://r3view.home.lan
    description: Cert Command Center (VM 201)
    siteMonitor: http://192.168.1.12:3000/api/health
```

---

## 3. Docker Setup (in Repo Root)

- **`next.config.ts`:** `output: "standalone"` enabled for a small, fast production image (keeps `cacheComponents`, `partialPrefetching`, `turbopack`, and `serverExternalPackages: ["pg", "@prisma/adapter-pg"]`).
- **`.dockerignore`:** Excludes `node_modules`, `.next`, `out`, `.git`, `.agents`, `docs`, `.env*`, `src/generated/prisma`, editor files, and local markdown docs from the build context.
- **`Dockerfile`:** Multi-stage `node:22-alpine` build that runs `npx prisma generate` before `npm run build`, then runs `node server.js` as non-root `nextjs` user on port `3000` (includes `libc6-compat` and copies `public/`, `.next/standalone/`, and `.next/static/`).
- **`docker-compose.yml`:** Runs three services:
  - **`postgres` (`r3-view-db`):** `postgres:16-alpine` bound to `127.0.0.1:5432`, persistent `pgdata` volume, `TZ=Asia/Manila`, `pg_isready` healthcheck.
  - **`migrate` (`r3-view-migrate`):** One-shot `builder` target that runs `npx prisma migrate deploy` once `postgres` is healthy (`restart: "no"`).
  - **`r3-view`:** Production `runner` target waiting for `postgres` (healthy) and `migrate` (completed successfully), publishing `3000:3000`, and polling `http://127.0.0.1:3000/api/health` every 30s.

> **RAM note:** VM `201` was bumped from 2 GB to **4 GB RAM** so Next.js production builds inside Docker have enough headroom without needing extra swap.

---

## 4. Initial Deploy & Update Workflow

### First-Time Clone & Start (on `VM 201`)

```bash
ssh <user>@192.168.1.12
git clone https://github.com/ProjectNEKKO/R3-View.git /opt/r3-view
cd /opt/r3-view
cp .env.example .env
nano .env   # Set a strong POSTGRES_PASSWORD and matching DATABASE_URL
docker compose up -d --build
```

### Routine Updates (at home or remotely via Tailscale)

1. Commit and push changes from your dev machine:
   ```bash
   git add .
   git commit -m "Describe update"
   git push
   ```
2. Pull and rebuild on `VM 201`:
   ```bash
   ssh <user>@192.168.1.12
   cd /opt/r3-view && git pull && docker compose up -d --build
   ```

> **Note:** `migrate` runs automatically on every `docker compose up -d --build` before `r3-view` starts. Keep `.env` untracked on VM `201` (it is already in `.gitignore`).

### Useful Runtime Commands

```bash
docker compose ps                     # Check container status & health
docker compose logs -f r3-view        # Tail live app logs
docker compose logs migrate           # Check last Prisma migration output
curl http://localhost:3000/api/health # Verify app + database health directly
```

### Backup & Restore PostgreSQL

```bash
# Backup (run on VM 201 inside /opt/r3-view)
set -a && source .env && set +a
docker compose exec -T postgres pg_dump -U "$POSTGRES_USER" "$POSTGRES_DB" > "backup-$(date +%F).sql"

# Restore
set -a && source .env && set +a
cat backup-YYYY-MM-DD.sql | docker compose exec -T postgres psql -U "$POSTGRES_USER" -d "$POSTGRES_DB"
```

---

## 5. Data Persistence (PostgreSQL + Prisma 7)

- Flashcards and review logs are persisted server-side in **PostgreSQL 16** (`pgdata` Docker volume) via **Prisma 7** (`@prisma/adapter-pg`).
- On a completely empty database (0 flashcards and 0 review logs), `GET /api/flashcards` automatically seeds the 16 CCNA & AWS CLF-C02 starter cards.
- Continue using **`https://r3view.home.lan`** for HTTPS access; data is now shared across all devices and browsers.
- `GET /api/health` checks database connectivity (`SELECT 1`) and returns `200` with `db: "ok"` (or `503` with `db: "error"` if Postgres is unreachable).

---

## 6. Troubleshooting

### `https://r3view.home.lan` shows "can't provide a secure connection" (`ERR_SSL_PROTOCOL_ERROR`)

Common causes (previously hit from a hyphen mismatch between `r3-view.home.lan` and `r3view.home.lan`):
1. Hostname mismatch between Pi-hole (`r3view.home.lan`) and `/etc/caddy/Caddyfile`.
2. Pi-hole A-record pointing directly to `192.168.1.12` instead of Caddy (`192.168.1.8`).
3. Caddy config not reloaded or containing a syntax error.

Quick checks:
```powershell
# On Windows PC — should return 192.168.1.8
nslookup r3view.home.lan
```
```bash
# On suzuka -> CT 102 (caddy)
pct enter 102
caddy validate --config /etc/caddy/Caddyfile
systemctl reload caddy
journalctl -u caddy -n 25 --no-pager
```

### Ubuntu LVM Disk Only Shows ~15 GB Instead of ~30 GB

Ubuntu Server's default installer often allocates only half of the LVM group:
```bash
sudo lvextend -l +100%FREE -r /dev/ubuntu-vg/ubuntu-lv
df -h /
```
