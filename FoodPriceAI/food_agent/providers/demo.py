import json
from datetime import datetime, timezone
from food_agent.config import ROOT
from food_agent.models import Coordinates, Restaurant, MenuQuote

class DemoProvider:
    def __init__(self):
        self.rows = json.loads((ROOT / 'data/demo_menus.json').read_text())
    async def geocode(self, location):
        if location.lower().strip() not in {'94566','pleasanton','pleasanton, ca','pleasanton, california'}:
            raise ValueError('Demo location supports Pleasanton, CA or ZIP 94566 only. Live mode supports other US locations.')
        return Coordinates(lat=37.6624, lng=-121.8747)
    async def discover(self, intent, center, radius):
        return [Restaurant(id=r['id'],name=r['name'],address='Fictional Pleasanton-area location',coordinates=Coordinates(lat=r['lat'],lng=r['lng']))
                for r in self.rows if any(i[0] == intent.item for i in r['items'])]
    async def quotes(self, intent, restaurant):
        return [MenuQuote(restaurant_id=r['id'],item=i[0],portion=i[1],price_cents=i[2], evidence='demo',checked_at=datetime.now(timezone.utc))
                for r in self.rows if r['id']==restaurant.id for i in r['items'] if i[0]==intent.item]
