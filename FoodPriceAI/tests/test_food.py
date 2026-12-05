import asyncio
from datetime import datetime, timezone
import pytest
from fastapi.testclient import TestClient
from food_agent.main import app
from food_agent.config import Settings
from food_agent.models import Coordinates, SearchRequest, MenuQuote
from food_agent.geo import distance_miles
from food_agent.intent import fallback_intent
from food_agent.providers.demo import DemoProvider
from food_agent.providers.web_menu import parse_quotes
from food_agent.service import FoodAgent

@pytest.fixture
def client(monkeypatch):
    monkeypatch.setenv('APP_MODE','demo')
    with TestClient(app) as c: yield c

def test_demo_api(client):
    r=client.post('/api/v1/search',json={'query':'cheapest large cheese pizza','location':'94566'}); assert r.status_code==200
    data=r.json(); assert data['mode']=='demo'; assert len(data['groups'])==1
    options=data['groups'][0]['options']; assert [o['quote']['price_cents'] for o in options]==[999,1099,1299]
    assert all(o['distance_miles']<=5 and o['quote']['source_url'] is None for o in options)

def test_biryani_grouping(client):
    data=client.post('/api/v1/search',json={'query':'chicken biryani','location':'94566'}).json()
    assert {g['portion'] for g in data['groups']}=={'single serving','family pack'}
    assert data['unknown_portion'][0]['quote']['price_cents']==899

def test_budget(client):
    data=client.post('/api/v1/search',json={'query':'chicken biryani under $12','location':'94566'}).json()
    assert [o['quote']['price_cents'] for g in data['groups'] for o in g['options']]==[1099,1199]

def test_invalid_radius(client):
    assert client.post('/api/v1/search',json={'query':'pizza','location':'94566','radius_miles':6}).status_code==422

def test_location_exclusive(client):
    assert client.post('/api/v1/search',json={'query':'pizza','location':'94566','coordinates':{'lat':37,'lng':-121}}).status_code==422

def test_invalid_location(client):
    assert client.post('/api/v1/search',json={'query':'pizza','location':'New York'}).status_code==400

def test_coordinates(client):
    assert client.post('/api/v1/search',json={'query':'cheese pizza','coordinates':{'lat':37.6624,'lng':-121.8747}}).status_code==200

def test_source_rejection():
    raw='[{"item":"cheese pizza","portion":"large","price_cents":999,"currency":"USD","source_url":"https://example.com/menu","order_url":"https://example.com/unseen"}]'
    assert parse_quotes(raw,set(),'a')==[]
    q=parse_quotes(raw,{'https://example.com/menu'},'a')[0]; assert q.order_url is None and q.price_cents==999

def test_no_live_without_source():
    with pytest.raises(ValueError): MenuQuote(restaurant_id='x',item='pizza',price_cents=1000,evidence='web_reported',checked_at=datetime.now(timezone.utc))

def test_partial_failure():
    p=DemoProvider()
    class Broken:
        async def quotes(self,intent,restaurant): raise TimeoutError()
    service=FoodAgent(p,p,Broken(),Settings())
    result=asyncio.run(service.search(SearchRequest(query='cheese pizza',location='94566')))
    assert not result.groups and len(result.unpriced)==3

def test_distance():
    a=Coordinates(lat=0,lng=0); b=Coordinates(lat=0,lng=1)
    assert 69<distance_miles(a,b)<70

def test_intent():
    i=fallback_intent('Find large cheese pizza under $12.50 within 5 miles')
    assert (i.item,i.portion,i.budget_cents)==('cheese pizza','large',1250)

def test_home(client):
    assert 'FoodPrice AI' in client.get('/').text
