# FoodPrice AI — architecture and engineering design

## Scope and assumptions

US pickup, USD, one requested item, a maximum five-mile straight-line radius, explicit user location, no checkout. The lowest price means the lowest item subtotal among checked candidates with a comparable reported portion. “Large” is a merchant-defined size and may vary; exact diameter or weight is preferred when published. Delivery prices, taxes, fees, tips, promotions, store hours and stock are not verified. Demo catalogs are entirely fictional. The live web adapter is a research aid, not an authoritative menu feed.

## Logical architecture

```mermaid
flowchart TD
 U[Browser] --> API[FastAPI REST gateway]
 API --> A[FoodAgent orchestrator]
 A --> I[Intent parser: OpenAI structured output]
 A --> G[Location provider: geocoding]
 G --> D[Restaurant discovery adapter]
 D --> R[Haversine radius filter and candidate cap]
 R --> M[Concurrent menu-provider calls]
 M --> V[Schema and URL provenance checks]
 V --> P[Group by portion and sort integer cents]
 P --> API
 API --> U
 U --> H[Merchant site / user-controlled order]
```

The code uses a bounded agent workflow, not an unconstrained autonomous agent. Python controls tool selection and data flow; the model handles language interpretation and evidence research. This is deliberately simpler than LangGraph for a first capstone. The live menu model uses hosted web-search tool calls; in demo no LLM is needed. There are no external write tools.

## Request sequence

1. Validate request: one food query, one location, radius >0 and <=5; optional portion and budget.
2. Parse the natural-language intent with a typed model response (fallback if unavailable).
3. Resolve location or accept user coordinates. Discover candidates with provider search bias.
4. Apply exact Haversine cutoff before rounding distance; exclude non-operational branches if status is supplied. Deduplicate by provider restaurant ID.
5. Check nearest N candidates (configurable, default six); this favors proximity over exhaustiveness. Run menu research concurrently with per-process semaphore and timeout. One failed lookup does not cancel the other candidates.
6. Verify model-reported URLs are in search sources, parse typed quotes, match requested item and portion, filter budget, and separate unknown sizes.
7. Sort price integer cents, then distance and restaurant name. Expose price source and order link where present, otherwise restaurant website or map link. Do not invent prices or claim checkout verification.

## API/data contracts

`POST /api/v1/search`: query, location OR coordinates, radius_miles, optional portion/max_price_cents. `SearchResult`: mode, intent, radius, number of nearby candidates and checked candidates, groups, unknown_portion, unpriced, warnings. Errors: 422 validation, 400 interpretation/location, 502 upstream errors. `/health`: process readiness after startup. `/docs`: OpenAPI UI.

Menu quote fields: restaurant ID, item, portion, price_cents, currency, evidence (demo/web_reported/merchant_feed), source_url, order_url, checked_at (retrieval time, not menu publication time). Evidence URL match does not establish factual accuracy. Future merchant feeds should supply exact variant ID, normalized serving dimensions, publication time, expiry, fulfillment channel, availability and taxes/fees where authorized. A full basket quote must be computed separately from per-item prices.

## Scaling plan (not implemented infrastructure)

| Stage | Proposed design |
|---|---|
| Local MVP | FastAPI, async HTTP, demo/live adapter, no persistence |
| Pilot | HTTPS/API gateway, authentication, per-user rate limits, global concurrency and spend controls, queue for slow menu research, request IDs, observability |
| Data layer | Licensed merchant menu ingestion with PostgreSQL/PostGIS spatial indexes; normalize item, variant and fulfillment channel; deduplicate by canonical branch and offer IDs |
| Search | Use fresh licensed feed first, web research as fallback; pagination, multi-query discovery, item synonyms/embedding retrieval, exact distance recheck |
| Cache | Redis for authorized merchant menu data with TTL by source; avoid persisting Google content except expressly permitted; no precise user location in shared cache keys |
| Horizontal scale | Stateless API replicas, shared quotas and worker queue, independent provider pools, circuit breakers, retry/backoff for transient failures |
| Ordering | Approved provider adapters, checkout quote refresh, explicit user confirmation; use idempotency keys and never submit payment without authorization |

Illustrative pilot flow: API returns 202 + job ID for slow requests; workers fan out provider lookups with bounded global parallelism; client polls or receives SSE partial results. The current implementation uses one synchronous-in-HTTP async workflow and per-process concurrency, no distributed queue or authentication. At 100 requests/minute and 6 candidates/request, up to 600 menu-research calls/minute are possible, before each tool's internal searches. Capacity depends on upstream limits and budget; do not deploy publicly as-is.

## Provider extension

`providers/base.py` defines three protocols. Implement `MenuProvider.quotes(intent, restaurant)` for a licensed merchant menu feed, returning `MenuQuote` with evidence `merchant_feed` and real source and order URLs. Inject that adapter in `main.py` without changing the ranker. For multiple feeds implement a composite that fans out safely, deduplicates true identical offers by canonical offer and branch IDs, and handles different fulfillment channels separately. Direct DoorDash/Uber Eats access is not assumed. Review contracts and authorized access before integration. Never scrape behind authentication or bypass restrictions.

## Security, privacy and quality

Server-only secrets, dotenv/Git exclusions, configurable models, typed requests, no SQL or remote arbitrary URL fetching, browser link protocol checks and textContent rendering. Model instructions treat web text as untrusted; prompt injection remains possible. Limit provider input to relevant restaurant and dish data; precise user coordinates are used for discovery and not directly sent to menu model. If a user includes an address in query text it may be sent to the intent model. No intentional database storage of user location. Provider logs/retention and applicable privacy disclosures require review. Do not log raw upstream exceptions or keys. Add structured metrics without sensitive data, security headers/CSP, key rotation, abuse protection, source domain reputation and evidence quality checks before production. Google Maps attribution, privacy policy, terms and restrictions must be reviewed; current UI includes basic text attribution, not a certification of compliance. Check licensing before transferring provider content to other services.

## Evaluation and operational metrics

Track intent extraction accuracy, branch and exact item match rate, menu-price error vs checkout, portion normalization accuracy, within-radius precision, price coverage, source-link validity, per-provider failure rates, p50/p95 latency, spend/search, user order click-through. Maintain a human-verified dataset of common food queries in multiple ZIP codes. Compare against merchant checkout manually; do not evaluate demo prices as real-world accuracy. Define measurable targets only after a baseline; sample targets are >=95% correct exact-item matching on a labeled test set and zero results outside the radius. Add integration tests with sandbox keys, adversarial prompt tests and concurrency/load tests.
