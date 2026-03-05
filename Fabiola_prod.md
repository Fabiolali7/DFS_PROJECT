## Fabiola_prod — Production runbook (`DFS_production`)

This runbook is for deploying the repo located at:
- **Repo root**: `/data/analyticuser/DFS_production`
- **Backend**: `/data/analyticuser/DFS_production/Backend` (FastAPI/Uvicorn)
- **Frontend**: `/data/analyticuser/DFS_production/Frontend` (Vite build served by Nginx)

### Ports (current codebase defaults)
- **Backend**: `8005`
- **Frontend (Nginx)**: `3000`

> Why `8005`? The frontend API client (`Frontend/lib/api-client.ts`) targets `:8005` in dev, and `Backend/main.py` runs on `8005` when started directly. For production, we standardize on `8005` for Uvicorn too.

---

## Production process (repeatable)

### A) Backend (systemd + Uvicorn on `8005`)

#### 1) Create venv + install deps
```bash
cd /data/analyticuser/DFS_production/Backend
python -m venv venv
source venv/bin/activate
pip install -r /data/analyticuser/DFS_production/requirements.txt
```

#### 2) Provide runtime configuration (recommended)
Create/update: `/data/analyticuser/DFS_production/Backend/.env`

Minimum recommended keys (do **not** hardcode secrets in git):
- `DEBUG=False`
- `LOG_LEVEL=INFO`
- `SECRET_KEY=<set-a-strong-secret>`
- `DATABASE_URL=<your-connection-string>`
- `REDIS_ENABLED=False` (or `True` if Redis is available and configured)

#### 3) Example systemd unit
File: `/etc/systemd/system/dfs_prod_backend.service`

```ini
[Unit]
Description=DFS Dashboard Backend (prod)
After=network.target

[Service]
Type=simple
WorkingDirectory=/data/analyticuser/DFS_production/Backend
Environment=PYTHONUNBUFFERED=1
Environment=DEBUG=False
ExecStart=/data/analyticuser/DFS_production/Backend/venv/bin/python -m uvicorn main:app --host 0.0.0.0 --port 8005 --workers 4
Restart=always
RestartSec=10

[Install]
WantedBy=multi-user.target
```

Apply + restart:
```bash
sudo systemctl daemon-reload
sudo systemctl enable dfs_prod_backend.service
sudo systemctl restart dfs_prod_backend.service
sudo systemctl status dfs_prod_backend.service --no-pager -l
```

Logs:
```bash
sudo journalctl -u dfs_prod_backend.service -f
```

Verify backend:
```bash
curl -sS http://127.0.0.1:8005/health
curl -sS http://127.0.0.1:8005/docs >/dev/null && echo "docs ok"
```

---

### B) Frontend (build once, serve via Nginx on `3000`)

#### 1) Build
```bash
cd /data/analyticuser/DFS_production/Frontend
npm install
npm run build
```

#### 2) Example Nginx config (static + reverse proxy)
File: `/etc/nginx/conf.d/dfsloans.conf` (server on port `3000`)

```nginx
server {
  listen 3000 default_server;
  server_name _;

  root /data/analyticuser/DFS_production/Frontend/dist;
  index index.html;

  location / {
    try_files $uri $uri/ /index.html;
  }

  location /api/ {
    proxy_pass http://127.0.0.1:8005;
    proxy_set_header Host $host;
    proxy_set_header X-Real-IP $remote_addr;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
  }

  location /auth/ {
    proxy_pass http://127.0.0.1:8005;
    proxy_set_header Host $host;
    proxy_set_header X-Real-IP $remote_addr;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
  }
}
```

Reload Nginx:
```bash
sudo nginx -t
sudo systemctl reload nginx
sudo systemctl status nginx --no-pager -l
```

Verify frontend + proxy:
```bash
curl -I http://127.0.0.1:3000
# Should NOT be 502. 405 is expected because login endpoint expects POST.
curl -i http://127.0.0.1:3000/auth/login | head -n 20
```

---

## What we stop / fix when there is a port conflict

If an old dev process is already listening on the backend port:
```bash
sudo fuser -k 8005/tcp
```

---

## Why “502 Bad Gateway” happens (common root cause)

- Nginx is proxying `/api/*` and `/auth/*` to the **wrong backend port** (or the backend is down).
- In this repo, the expected backend port is **8005**, so Nginx upstream must be `http://127.0.0.1:8005`.

---

## Quick troubleshooting

### 1) Confirm listeners
```bash
sudo ss -ltnp | egrep ':3000|:8005'
```

### 2) Backend failing
```bash
sudo systemctl status dfs_prod_backend.service --no-pager -l
sudo journalctl -u dfs_prod_backend.service -n 100 --no-pager
```

### 3) Nginx proxy errors
```bash
sudo tail -n 100 /var/log/nginx/error.log
sudo nginx -T | egrep -n 'listen 3000|server_name|proxy_pass|root '
```

---

## Notes

- In production behind Nginx, the frontend should use **same-origin** requests (it will, if you don’t set `VITE_API_BASE_URL` in production).
- If you run Vite dev server (not Nginx), the frontend can talk to backend directly; the codebase defaults to `http://<host>:8005` in dev.