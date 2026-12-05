# FoodPrice AI — Applied AI Engineering Capstone

[![Live demo](https://img.shields.io/badge/Launch-Live_AI_Agent-16803C?style=for-the-badge)](https://amitaiagents.onrender.com/)
[![Portfolio](https://img.shields.io/badge/Developer-AI_Portfolio-24292f?style=for-the-badge&logo=github)](https://github.com/amitj8pe)

## Live demonstration

**[Try FoodPrice AI](https://amitaiagents.onrender.com/)** — deployed on Render.

Enter a food item (e.g. large cheese pizza or chicken biryani), a US ZIP code such as 94568, and a radius of up to five miles. The application discovers nearby restaurants, researches public menu prices and ranks comparable pickup options. Prices and availability must be confirmed with the merchant.

## Architecture at a glance

```mermaid
flowchart TD
    A[Browser] --> B[FastAPI / Uvicorn]
    B --> C[Agent service]
    C --> D[OpenAI intent extraction]
    C --> E[Google Places and Geocoding]
    D --> F[Concurrent web menu research]
    E --> F
    F --> G[Source checks and deterministic ranking]
    G --> H[Ranked results and merchant links]
```

The design separates AI-assisted research from deterministic distance and price rules. The application supports interchangeable providers, typed data contracts, asynchronous menu research and offline regression tests. Docker configuration is included; the public demo is hosted on Render. This is an educational prototype rather than a production marketplace.

## Local development and technical reference

A local-first, extensible food-price comparison agent. Ask for a food item, supply a US ZIP/address or browser coordinates, and receive nearby pickup options grouped by portion and sorted by item price. The default radius is 5 miles (straight-line). This is an educational prototype, not a production marketplace.

## Start in Windows / VS Code

1. Extract the ZIP. Copy the **contents** of `FoodPriceAI` into `C:\Users\amitj\Training\AIAgentCapstone1` (or open the extracted FoodPriceAI folder directly). Do not overwrite existing work without reviewing it.
2. In VS Code select File → Open Folder and open that project folder. In Terminal → New Terminal, run the following. If the old genai virtual environment is active, run `deactivate` first.

```powershell
python -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
Copy-Item .env.example .env
python -m uvicorn food_agent.main:app --reload
```

Only run Copy-Item if `.env` does not already exist. If activation is blocked, run `.venv`'s Python directly as shown below (no policy change needed):

```powershell
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe -m uvicorn food_agent.main:app --reload
```

3. Open http://127.0.0.1:8000. Search `Find the cheapest large cheese pizza`, ZIP `94566`. Try `Chicken biryani under $12`. Demo uses invented locations and prices and has no order links. It works without any external API requests. Other demo locations are not supported (coordinates are allowed but only the fictional Pleasanton catalog is available).
4. Stop the server with Ctrl+C. API documentation: http://127.0.0.1:8000/docs. Health: http://127.0.0.1:8000/health.

VS Code debugging: open the project as a single folder, select its `.venv` Python interpreter, install the Python extension, then F5 and choose FoodPrice AI (FastAPI).

## Enable live research

Create an OpenAI API key at https://platform.openai.com/api-keys and configure API billing separately from ChatGPT. Create a Google Cloud project, enable billing, enable **Places API (New)** and **Geocoding API**, and create a restricted server API key. Configure quota limits. For local development use a key restricted to the relevant APIs; in production also restrict by server egress IP where possible. Review applicable Google and menu-site terms, required Google Maps attribution and privacy notices before exposing the app to others. Never publish keys.

Edit `.env` (not `.env.example`):

```dotenv
APP_MODE=live
OPENAI_API_KEY=your_key_here
GOOGLE_MAPS_API_KEY=your_key_here
OPENAI_INTENT_MODEL=gpt-4.1-mini
OPENAI_SEARCH_MODEL=gpt-4.1
MAX_RESTAURANTS=6
MENU_CONCURRENCY=3
```

Restart the server. The first model extracts the requested item, portion and optional budget. Google geocodes the user location and discovers restaurant candidates; Python applies the distance cutoff. The search model uses the Responses API hosted web search tool to research the public menus of individual branches. The app checks that supplied menu and order URLs occur in the tool's source list or citation annotations. It rejects unsourced quotes, ranks integer cents, and keeps unknown portions separate. Source presence is not independent factual verification: inspect links and confirm the price, portion and availability before ordering. The selected models are configurable and need to be available on your account with the relevant tools enabled. The original automated tests are offline; the developer subsequently confirmed live operation during local testing.

Live searches incur Google and OpenAI charges; each request may require a geocode, one Places search, an intent model call and up to MAX_RESTAURANTS web-research model calls (each may perform multiple web searches). Configure spending limits and usage controls before broad public distribution. The hosted demo is available for evaluation; production-grade abuse prevention and cost controls remain important future work. The default six-candidate cap limits cost and coverage; no guarantee of finding the absolute lowest price across every restaurant. If no price can be found, the UI shows unpriced candidates and any available websites. No automatic checkout, availability guarantee, delivery fee comparison, or payment processing. No real food order is placed.

## Files

| Path | Purpose |
|---|---|
| `food_agent/main.py` | FastAPI routes, lifecycle and dependency wiring |
| `food_agent/service.py` | Agent orchestration, concurrency, deterministic ranking |
| `food_agent/intent.py` | AI structured intent extraction and local fallback |
| `food_agent/models.py` | Typed request, restaurant, menu quote and response contracts |
| `food_agent/geo.py` | Haversine straight-line distance |
| `food_agent/config.py` | Environment-based configuration |
| `food_agent/providers/base.py` | Provider protocols |
| `food_agent/providers/demo.py` | Offline demonstration adapter |
| `food_agent/providers/google.py` | Live geocoding and restaurant discovery |
| `food_agent/providers/web_menu.py` | AI web menu research and provenance filter |
| `static/` | Browser UI, CSS and JavaScript |
| `data/demo_menus.json` | Synthetic test catalog |
| `tests/` | Automated regression tests |
| `docs/ARCHITECTURE.md` | Design and production scale roadmap |
| `.vscode/launch.json` | Debugger profile |
| `Dockerfile`, `.dockerignore` | Container build configuration |
| `.env.example`, `.gitignore` | Safe key configuration and Git exclusions |

## API example

```powershell
$body = @{ query = 'Find cheapest chicken biryani under $15'; location = '94566'; radius_miles = 5 } | ConvertTo-Json
Invoke-RestMethod -Method Post -Uri http://127.0.0.1:8000/api/v1/search -ContentType 'application/json' -Body $body | ConvertTo-Json -Depth 10
```

Alternative payload: `{"query":"large cheese pizza","coordinates":{"lat":37.6624,"lng":-121.8747},"radius_miles":5}`. Exactly one location or coordinate pair is required. The radius is an explicit input; query text does not override it. Explicit `portion` or `max_price_cents` overrides the parsed intent.

## Tests

```powershell
python -m pip install -r requirements-dev.txt
python -m pytest -q
```

Tests are offline: demo ranking, budget, distance cutoff, unknown portion, request validation, missing evidence, partial failure, HTML route and intent parser. They do not validate actual menu prices or live API behavior. Browser location requires permission; localhost is a secure context in modern browsers, but public deployments require HTTPS.

## Commit to your new GitHub repository

Run in the new project root, not the parent Training folder. If Git is not initialized, use `git init`. Review staged files and notebook outputs if you later add notebooks.

```powershell
git add .gitignore .env.example README.md requirements.txt requirements-dev.txt pytest.ini food_agent static data docs tests .vscode Dockerfile .dockerignore
git status --short
git diff --cached --name-only
git check-ignore -v .env
git commit -m "Initial FoodPrice AI agent capstone"
```

Create a separate empty private GitHub repository if you do not already have one, then set origin to its URL and push. Do not push `.env`, `.venv`, API keys or provider credentials. Use `git remote -v` first if the remote was previously configured.

## Docker (optional)

```powershell
docker build -t foodprice-ai .
docker run --rm -p 127.0.0.1:8000:8000 --env-file .env foodprice-ai
```

Docker build is provided but was not tested in the generation environment.

## References

- OpenAI Responses web search: https://developers.openai.com/api/docs/guides/tools-web-search
- OpenAI structured outputs: https://developers.openai.com/api/docs/guides/structured-outputs
- Google Places text search: https://developers.google.com/maps/documentation/places/web-service/text-search
- Google Geocoding: https://developers.google.com/maps/documentation/geocoding/guides-v3/requests-geocoding
- Google Maps attribution and data restrictions: https://developers.google.com/maps/documentation/places/web-service/policies
- DoorDash partner access: https://developer.doordash.com/en-US/docs/marketplace/overview/getting_started/requesting_access/
