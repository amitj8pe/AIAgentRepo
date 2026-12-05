from contextlib import asynccontextmanager
import logging
import httpx
from fastapi import FastAPI, HTTPException, Request
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from food_agent.config import Settings, ROOT
from food_agent.models import SearchRequest, SearchResult
from food_agent.providers.demo import DemoProvider
from food_agent.providers.google import GoogleProvider
from food_agent.providers.web_menu import WebMenuProvider
from food_agent.service import FoodAgent

log=logging.getLogger(__name__)
@asynccontextmanager
async def lifespan(app):
    settings=Settings.from_env(); settings.validate()
    async with httpx.AsyncClient(timeout=15) as http:
        client=None
        try:
            if settings.mode=='demo':
                provider=DemoProvider(); app.state.agent=FoodAgent(provider,provider,provider,settings)
            else:
                from openai import AsyncOpenAI
                client=AsyncOpenAI(api_key=settings.openai_key,timeout=65,max_retries=0)
                google=GoogleProvider(settings.google_key,http)
                app.state.agent=FoodAgent(google,google,WebMenuProvider(client,settings.search_model),settings,client)
            app.state.mode=settings.mode
            yield
        finally:
            if client: await client.close()

app=FastAPI(title='FoodPrice AI',version='0.1.0',lifespan=lifespan)
app.mount('/static',StaticFiles(directory=ROOT/'static'),name='static')
@app.get('/',include_in_schema=False)
async def home(): return FileResponse(ROOT/'static/index.html')
@app.get('/health')
async def health(request:Request): return {'status':'ok','mode':request.app.state.mode}
@app.post('/api/v1/search',response_model=SearchResult)
async def search(payload:SearchRequest,request:Request):
    try: return await request.app.state.agent.search(payload)
    except ValueError as exc:
        # Do not return exception strings containing provider payloads or secrets.
        log.info('search validation/provider error: %s',type(exc).__name__)
        raise HTTPException(400,'Could not resolve location or interpret query. Demo supports ZIP 94566; check inputs and provider configuration.') from None
    except Exception as exc:
        log.warning('search failed: %s',type(exc).__name__)
        raise HTTPException(502,'Search provider unavailable. Check server configuration and retry.') from None
