# Deployment notes

A suggested setup on a Linux VPS (Ubuntu) with Nginx and HTTPS. This was not deployed as part of the
course project, so treat it as a checklist and test it.

## 1. Production settings (backend/.env and settings.py)

- `DEBUG = False`
- Set `ALLOWED_HOSTS` to your domain.
- Set `CORS_ALLOWED_ORIGINS` to your frontend domain only.
- Use a new, long `JWT_SECRET` (never the development one).
- Use a new MongoDB user with a strong password, and in Atlas restrict network access to the server's IP.
- Add `SECURE_SSL_REDIRECT`, `SESSION_COOKIE_SECURE`, `CSRF_COOKIE_SECURE` and `SECURE_HSTS_SECONDS`
  once HTTPS works. Re-run `python manage.py check --deploy`.
- Rate limiting uses Django's cache. The default in-memory cache is per process, so with several
  workers configure a shared cache (for example Redis).

## 2. Backend (Gunicorn)

```bash
pip install gunicorn
gunicorn config.wsgi:application --workers 3 --threads 8 --timeout 60 --bind 127.0.0.1:8000
```

The notification stream (SSE) keeps a request open for about 25 seconds, so use threaded workers
(`--threads`) so that it does not block the others. Run Gunicorn under systemd so it restarts itself.

## 3. Frontend

```bash
cd frontend
npm ci
npm run build
npm run start
```

Set `NEXT_PUBLIC_API_URL=https://your-domain/api` before building (it is baked in at build time).
Run `npm run start` under systemd or a process manager such as pm2.

## 4. Nginx

```nginx
server {
    server_name your-domain;

    location /api/ {
        proxy_pass http://127.0.0.1:8000;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
    location /api/notifications/stream/ {
        proxy_pass http://127.0.0.1:8000;
        proxy_buffering off;      # required for live notifications
        proxy_read_timeout 60s;
    }
    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_set_header Host $host;
    }
}
```

Get a free certificate with Certbot (`certbot --nginx`).

## 5. Backups

- Enable Atlas Cloud Backup, or run `mongodump` on a schedule and copy the dump off the server.
- Back up `.env` files in a safe place, not in git.

## 6. Scheduled automation

The app runs scheduled rules lazily. For production, add a cron job or systemd timer that calls the
"run now" endpoint or a small management command, so rules run even when nobody is signed in.