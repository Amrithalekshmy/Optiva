# Optiva

**Good frames deserve another look.**

Optiva is a marketplace for pre-owned prescription eyewear. Phase 1 lets members publish photographed listings, browse and filter frames, save favourites, and contact sellers through private inquiries.

**Owner and maintainer:** Amritha Lekshmy

## Run locally with Docker

Use Docker Compose v2. Copy `.env.example` to `.env`. Set `POSTGRES_PASSWORD` to a unique local database password and generate `PRESCRIPTION_KEY` with the command below. Keep the key off Git and back it up securely if you need to retain encrypted lens data.

```sh
docker run --rm python:3.13-slim python -c "import base64, secrets; print(base64.urlsafe_b64encode(secrets.token_bytes(32)).decode())"
docker compose up --build -d
docker compose ps
```

Open http://localhost:3000. The database uses a named volume. Create an account and choose **Sell a pair** to populate your marketplace. In a fresh database, the marketplace starts empty. The local Compose file binds the website to loopback and keeps PostgreSQL and FastAPI on the private Compose network.

Use the exact URL in `APP_ORIGIN`, including its port. If you change `WEB_PORT`, update `APP_ORIGIN` as well.

## Run without Docker

Use Node 24 LTS, Python 3.13, and PostgreSQL 17 or 18. Provision a database and a dedicated login. The account that bootstraps the schema needs permission to create it in the database.

1. Inside `api`, install `requirements.txt` into a virtual environment.
2. Set `DATABASE_URL` to the PostgreSQL connection string, `APP_ORIGIN` to `http://localhost:3000`, and `COOKIE_SECURE` to `false` for HTTP on localhost. Generate a key with `python -c "from cryptography.fernet import Fernet; print(Fernet.generate_key().decode())"` and set `PRESCRIPTION_KEY`.
3. Inside `api`, run `python -m uvicorn optiva.main:app --no-access-log`. In another terminal, inside `web`, run `npm ci` and `npm run dev`. The web server defaults to an API at `http://127.0.0.1:8000`. Set server-side `API_BASE_URL` to use a different internal API address.

For hosted PostgreSQL, including Supabase, use a direct or session-pooled connection and enforce TLS. See [Architecture](ARCHITECTURE.md) for role separation and migration guidance.

## Verify

- Inside `api`, install `requirements-test.txt` and run `python -m pytest -q`. Set `OPTIVA_TEST_DATABASE_URL` to a disposable PostgreSQL database whose name ends in `_test` to enable integration tests. The tests clear marketplace data in this database.
- Inside `web`, run `npm ci`, `npm run build`, and `npm run typecheck`.
- To run browser tests, start the web and API against a disposable database. Inside `web`, run `npx playwright install chromium` and `npx playwright test`. Set `OPTIVA_WEB_TEST_URL` if the site uses a port other than 3000. The tests create synthetic registrations and listings.
- The GitHub Actions workflow builds the application, runs the database and browser tests, and builds and smoke-tests the Compose stack.

## Phase 1 boundaries

Prices are in whole Indian rupees. Buyers and sellers can coordinate through Optiva inquiries. Checkout, payments, delivery, and exchanges are outside this release. Lens values are seller-reported. Ask an optician to verify the lenses and frame for your prescription and fit before use.

See [Architecture](ARCHITECTURE.md) and the [Roadmap](ROADMAP.md) for deployment considerations and future work.

## License

Optiva source is available under the [MIT License](LICENSE). The bundled eyewear imagery is original to this project. Third-party code remains under its own license. See [Third-party notices](THIRD_PARTY_NOTICES.md).
