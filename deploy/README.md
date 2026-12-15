# Sarthi HRMS — VPS deployment

Deploys the full stack (web + API + Postgres + Redis + MinIO) to a VPS using Docker
Compose, **without touching any other project on the same box**.

## Target layout on the VPS

```
/opt/dsrj-canteen       ← existing canteen project (untouched)
/opt/sarthi-hrms        ← this repo
```

## Networking / ports

| Service    | Container | Published | Access                         |
| ---------- | --------- | --------- | ------------------------------ |
| web        | 3000      | **8080**  | `http://<VPS-IP>:8080`         |
| api        | 4000      | **8000**  | `http://<VPS-IP>:8000/api`     |
| postgres   | 5432      | —         | internal Docker network only   |
| redis      | 6379      | —         | internal Docker network only   |
| minio      | 9000      | —         | internal; accessed via presign |

- Isolation: all services run on a separate Docker network `sarthi_net` and use
  volumes `sarthi_pgdata` and `sarthi_miniodata`. Nothing shares anything with
  `dsrj-canteen_default`.
- Ports **80 and 443** are left alone — the canteen keeps owning them.

## First-time deploy

### 1. On the VPS

```bash
cd /opt
git clone https://github.com/srjstrips/SRJ_SARTHI_HRMS sarthi-hrms
cd sarthi-hrms

# Prepare the env file
cp deploy/.env.prod.example deploy/.env.prod

# Generate strong secrets (copy the outputs into deploy/.env.prod)
openssl rand -base64 48   # -> JWT_ACCESS_SECRET
openssl rand -base64 48   # -> JWT_REFRESH_SECRET
openssl rand -base64 32   # -> POSTGRES_PASSWORD
openssl rand -base64 32   # -> S3_SECRET_KEY

nano deploy/.env.prod     # paste the secrets, set PUBLIC_API_URL etc.
```

### 2. Launch

```bash
bash deploy/up.sh --seed
```

That script:

1. `git pull --ff-only`
2. Builds the API and Web images (2–4 min first time)
3. Starts Postgres → Redis → MinIO → API → Web
4. Waits for API to be healthy
5. Runs the seed (creates `admin` / `admin123`)
6. Creates the MinIO bucket
7. Prints the public URLs

### 3. Open in a browser

```
Web : http://<VPS-IP>:8080
API : http://<VPS-IP>:8000/api
```

Default login: `admin` / `admin123` — **change this immediately** inside the app.

## Updating later

```bash
cd /opt/sarthi-hrms
bash deploy/up.sh
```

The script pulls, rebuilds whatever changed, applies new Prisma migrations
on boot, and restarts only what needs restarting.

Add `--logs` at the end to follow API + Web logs after start:

```bash
bash deploy/up.sh --logs
```

## Mobile app

Set the API URL in `apps/mobile/app.json`:

```json
"extra": { "apiUrl": "http://<VPS-IP>:8000" }
```

Then rebuild the Expo client. No app-store release is needed if you're using Expo Go
for testing.

## Common operations

```bash
# View status
docker compose -f deploy/docker-compose.prod.yml ps

# Follow API logs
docker compose -f deploy/docker-compose.prod.yml logs -f api

# Shell into the API container
docker exec -it sarthi-api sh

# Open Prisma Studio from inside API container (DB admin GUI)
docker exec -it sarthi-api npx prisma studio --port 5555
# then ssh with -L 5555:localhost:5555 to view it on your laptop

# Full stop
docker compose -f deploy/docker-compose.prod.yml down

# Full stop + wipe DB (DESTRUCTIVE)
docker compose -f deploy/docker-compose.prod.yml down -v
```

## Troubleshooting

**API container keeps restarting**
```bash
docker logs sarthi-api --tail=100
```
Most common cause: DATABASE_URL points at the wrong host. Confirm `.env.prod`
has `POSTGRES_PASSWORD` set and matches the compose file.

**Web shows 500 on page load**
Same as above — usually the API is unreachable. Check `docker logs sarthi-api`.

**Port already in use**
If you get `bind: address already in use` for 8080 or 8000, edit
`deploy/docker-compose.prod.yml` and change the host side of the port mapping
(e.g. `"8090:3000"`). Update `PUBLIC_API_URL` in `.env.prod` to match and rebuild.

**Fresh database**
```bash
docker compose -f deploy/docker-compose.prod.yml down -v
bash deploy/up.sh --seed
```

## Security notes before going live

- [ ] Rotate the seed `admin/admin123` password.
- [ ] Put a reverse proxy with HTTPS in front once you have a domain
      (Caddy or Traefik — happy to write that config when the domain is ready).
- [ ] Lock down ports 8000 and 8080 to your office IP via UFW if the HRMS
      is internal-only.
- [ ] Set `WABA_PHONE_ID` and `WABA_TOKEN` so OTPs go over WhatsApp instead
      of printing to API logs.
