# Optiva architecture

## Request flow

The Next.js App Router renders the storefront and account pages. Browser mutations and photos go through a same-origin Next.js route handler to FastAPI. Server-rendered pages fetch from FastAPI on the private network. PostgreSQL is the durable store for accounts, sessions, marketplace data, inquiries and normalized images.

| Layer | Responsibility |
| --- | --- |
| `web/app` | Routes, server-rendered pages and the same-origin API proxy |
| `web/components` | Listing cards, forms, gallery, selling workflow and account interactions |
| `api/optiva/accounts.py` | Registration, session lifecycle and member profiles |
| `api/optiva/market.py` | Listing lifecycle, sorting, filters and saved frames |
| `api/optiva/inquiries.py` | Private buyer inquiries and seller replies |
| `api/optiva/db.py` and `schema.sql` | Connection pooling and the initial PostgreSQL schema |

A listing, its photos, and the initial consent choice commit in one transaction. Saved frames use a composite key so clients can safely retry a save or unsave. Catalog ordering has deterministic tie-breakers and pages at 12 items. Account pages currently load the member’s listings and saves in full and show up to 100 recent inquiries.

## Privacy and authorization

Passwords are salted and scrypt-hashed. Login performs a hash check even for unknown emails. Opaque session tokens are stored as digests in PostgreSQL, expire after seven days and are revoked on logout. Cookies are HttpOnly, SameSite=Lax and Secure by default. The API checks the configured origin on writes and rate-limits auth attempts and selected authenticated writes using PostgreSQL. This is a single-deployment baseline. Use edge throttling for broader abuse control.

Lens type is public. Optional numeric lens powers are encrypted with Fernet using a server-only key. The seller sees their own listing’s values and may choose to share them with signed-in users. Search, saved and profile responses omit these values. Archiving a listing removes it and its photos from public access and clears its stored lens values. Backups can still contain prior ciphertext until their normal expiration. Keep encryption keys separate from database backups.

Public listing photos are decoded, resized and re-encoded to strip metadata. Sellers should photograph only the frames and avoid paperwork, personal identifiers and lens values in public descriptions. Seller and buyer email addresses are kept out of public profiles. Listing and inquiry changes are authorized against the authenticated actor on the API.

## PostgreSQL and production deployment

Use a private `optiva` schema and restrict the database role to this application. The schema revokes access from `PUBLIC` and stays outside exposed Supabase Data API schemas. Do not add it to those schemas or grant browser roles access. Use the Supabase direct connection or session pooler for this persistent API service and configure TLS verification with the provider’s certificate. No browser needs a Supabase key.

For local development, the API runs the initial schema under an advisory lock. In production, apply `schema.sql` in a transaction as a separate migration role, grant the runtime role schema usage and the necessary table operations, then set `AUTO_MIGRATE=false`. Add versioned migrations before subsequent schema changes. Keep FastAPI private, terminate HTTPS at the edge, set `APP_ORIGIN` to the canonical HTTPS URL, and keep `COOKIE_SECURE=true`. Avoid logging request bodies, cookies, and authorized prescription responses. Back up and test restore of PostgreSQL and the encryption key. Key rotation currently requires re-encrypting records in a controlled migration.

Before a public launch, add verified email and account recovery, reporting and moderation, and operational retention and deletion policies. Image bytes live in PostgreSQL in Phase 1 so writes are atomic and deployments have a single durable store.

## Future integrations

Use listing UUIDs as the boundary between the marketplace and future services. Image analysis and optical verification can write versioned observations linked to listings once those phases are approved. Matching can consume opt-in feature records and post suggestions without changing account authentication or listing ownership. Long-running analysis and graph computation belong in separate workers. Lens values should remain behind explicit, purpose-specific consent on each future data path.
