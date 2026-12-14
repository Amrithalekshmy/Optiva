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
| `api/optiva/db.py`, `schema.sql` and `migrations/` | Connection pooling, schema bootstrap, and versioned migrations |
| `api/optiva/prescriptions.py`, `rx_scan.py`, `rx_store.py` | Private prescription scanning, explicit confirmation and encrypted storage |
| `api/optiva/matching.py` and `recommendations.py` | Conservative power comparison and personalized discovery |
| `api/optiva/frames.py`, `frame_vision.py` and `frame_store.py` | Calibrated frame measurements, transparent cutouts and ownership |

A listing, its photos, and the initial consent choice commit in one transaction. Saved frames use a composite key so clients can safely retry a save or unsave. Catalog ordering has deterministic tie-breakers and pages at 12 items. Account pages currently load the member’s listings and saves in full and show up to 100 recent inquiries.

## Privacy and authorization

Passwords are salted and scrypt-hashed. Login performs a hash check even for unknown emails. Opaque session tokens are stored as digests in PostgreSQL, expire after seven days and are revoked on logout. Cookies are HttpOnly, SameSite=Lax and Secure by default. The API checks the configured origin on writes and rate-limits auth attempts and selected authenticated writes using PostgreSQL. This is a single-deployment baseline. Use edge throttling for broader abuse control.

Lens type is public. Optional numeric lens powers are encrypted with Fernet using a server-only key. The seller sees their own listing’s values and may choose to share them with signed-in users. Search, saved and profile responses omit these values. Archiving a listing removes it and its photos from public access and clears its stored lens values. Backups can still contain prior ciphertext until their normal expiration. Keep encryption keys separate from database backups.

Public listing photos are decoded, resized and re-encoded to strip metadata. Sellers should photograph only the frames and avoid paperwork, personal identifiers and lens values in public descriptions. Seller and buyer email addresses are kept out of public profiles. Listing and inquiry changes are authorized against the authenticated actor on the API.

## Prescription intelligence

FastAPI accepts a bounded binary upload after checking the session and origin. Pillow normalizes still images. PDFium renders up to three bounded pages, with native calls serialized because PDFium objects are not safe to use concurrently. Tesseract runs with a timeout and reads from standard input. The parser associates explicit eye labels and column coordinates with visible, in-range values. Ambiguous or conflicting values remain blank. The scanner returns candidate fields and review messages. Only a separate confirmation request writes the corrected values to the encrypted member record. The original document and raw OCR text are not retained.

Matching uses the buyer’s confirmed values and seller powers explicitly shared with signed-in members. It transposes plus-cylinder notation for exact comparison. Unknown values and prism preclude a potential match. Equal multifocal powers still require fit information this comparison lacks. A potential match is a shortlist signal for professional verification. Recommendations scan at most 120 recent listings, return up to 12 and expose only listing metadata and a status.

## Frame digitization

Tesseract reads dimension marks from the arm close-up. OpenCV uses GrabCut and paired contour tests to isolate the silhouette and its two lens openings. An arm-marked or ruler-measured lens width scales pixel measurements to millimetres. Quality gates check sharpness, crop, contrast and lens symmetry. Estimated uncertainty reflects pixel resolution and left-right variation. It is a heuristic, not a calibrated error bound.

The seller confirms or corrects the dimensions before publishing. Source photos for analysis are discarded after the request. Successful scans can create an owner-bound draft with provenance and an RGBA cutout. Drafts become inaccessible after two hours and expired records are purged on new successful scans. Publishing can consume a draft only once, in the listing transaction. Confirmed dimensions are public and the final cutout is accessible only to the seller. Private comfort measurements are owner-scoped and do not drive fit scoring in this phase.

Upload routes impose byte and image limits and require a valid session before parsing. Resource-heavy jobs use a two-slot semaphore per API worker and per-account rate limits. Deploy with edge upload limits and adequate CPU and memory. Use a separate isolated worker and scheduled draft cleanup as traffic grows.

## PostgreSQL and production deployment

Use a private `optiva` schema and restrict the database role to this application. The schema revokes access from `PUBLIC` and stays outside exposed Supabase Data API schemas. Do not add it to those schemas or grant browser roles access. Use the Supabase direct connection or session pooler for this persistent API service and configure TLS verification with the provider’s certificate. No browser needs a Supabase key.

For local development, the API bootstraps the schema and applies pending files from `api/optiva/migrations` under an advisory lock. The database records applied migrations in `optiva.schema_migrations`. In production, run the same migration function as a separate migration role before starting the API, grant the runtime role schema usage and necessary table operations, then set `AUTO_MIGRATE=false`. Run the upgrade against a backup or staging database first. Keep FastAPI private, terminate HTTPS at the edge, set `APP_ORIGIN` to the canonical HTTPS URL, and keep `COOKIE_SECURE=true`. Avoid logging request bodies, cookies, and authorized prescription responses. Back up and test restore of PostgreSQL and the encryption key. Key rotation currently requires re-encrypting records in a controlled migration.

Before a public launch, add verified email and account recovery, reporting and moderation, and operational retention and deletion policies. Normalized listing photos and confirmed frame cutouts live in PostgreSQL so their writes are atomic with listing creation.

## Private fit comparison and photo try-on

The listing page compares recorded dimensions against the signed-in buyer’s private comfortable pair. It skips absent dimensions and accounts for the seller-side uncertainty estimate where available. This comparison does not calculate fit or optical suitability.

New scans store lens-centre coordinates in the cutout’s own pixel space. Migration 005 defaults all cutouts to private and requires both geometry and an asset before sharing. The preview asset endpoint checks authentication, listing status and consent on each request. Sellers can revoke consent through listing controls. Browser photo input uses a temporary object URL and a two-point similarity transform over the image. The browser never submits the buyer’s photo or eye positions.

## Requests, swaps and passports

The request matcher uses shape, a maximum price, and known total frame width. An opted-in request receives one in-app alert per new matching listing. Swaps search the 100 most recent eligible requests for a two- or three-person directed cycle. A shared PostgreSQL advisory lock serializes proposals, decisions, request closure and listing archival. Completion archives the exchanged listings and transfers their passports in one transaction.

Passports snapshot frame metadata without prescription values or seller contact details. Owners control each public section separately. Confirmed handoff transfers an existing passport, appends a transfer event, resets sharing, and cancels pending checks. The optician directory is operator-managed. Verification records require an assigned, active optician and an explicit inspection attestation.

## Future integrations

Use listing UUIDs as the boundary between the marketplace and future services. Fit and optical verification services can consume confirmed frame dimensions and write versioned observations linked to listings. Future recommendation services can consume opt-in features without changing account authentication or listing ownership. Long-running analysis and graph computation belong in separate workers. Lens values should remain behind explicit, purpose-specific consent on each future data path.
