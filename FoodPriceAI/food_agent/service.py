import asyncio
import logging
import re
from collections import defaultdict
from food_agent.geo import distance_miles
from food_agent.models import ComparisonGroup, Option, SearchResult, Unpriced
from food_agent.intent import parse_intent

log=logging.getLogger(__name__)
def normalize(s):
    return ' '.join(re.sub(r'[^a-z0-9]+',' ',s.lower()).split())

def portion_key(s):
    s=normalize(s or 'unknown')
    return {'lg':'large','md':'medium','med':'medium','sm':'small','regular serving':'single serving','one serving':'single serving','not specified':'unknown','unspecified':'unknown','':'unknown'}.get(s,s)

class FoodAgent:
    def __init__(self, location, restaurants, menus, settings, client=None):
        self.location,self.restaurants,self.menus,self.settings,self.client=location,restaurants,menus,settings,client
        self.menu_slots=asyncio.Semaphore(settings.menu_concurrency)
    async def search(self,req):
        warnings=['Pickup item prices only; tax, fees, tips and delivery are excluded. Distance is straight-line, not driving distance.',
                  'Rankings cover discovered and checked candidates only, not every restaurant. Compare portions within each group; merchant size labels may differ.']
        if self.settings.mode=='demo': warnings.append('FICTIONAL DEMO DATA. No real restaurants, prices or order links.')
        else: warnings.append('Web-reported prices are not checkout-verified; confirm portion, availability and final price on merchant site.')
        try: intent=await parse_intent(req,self.client,self.settings.intent_model)
        except Exception:
            if not self.client: raise
            warnings.append('AI intent parsing unavailable; used basic text parsing. Check interpreted item and portion.')
            intent=await parse_intent(req)
        center=req.coordinates or await self.location.geocode(req.location)
        candidates=await self.restaurants.discover(intent,center,req.radius_miles)
        nearby={}
        for r in candidates:
            d=distance_miles(center,r.coordinates)
            if d<=req.radius_miles: nearby[r.id]=(r,d)
        selected=sorted(nearby.values(),key=lambda v:v[1])[:self.settings.max_restaurants]
        if len(nearby)>len(selected): warnings.append('Search cap reached; some nearby candidates were not checked.')
        semaphore=self.menu_slots
        async def lookup(r,d):
            async with semaphore:
                try: return r,d,await asyncio.wait_for(self.menus.quotes(intent,r),timeout=75),None
                except Exception as exc:
                    log.warning('menu lookup failed: %s',type(exc).__name__)
                    return r,d,[], 'Menu research unavailable or timed out.'
        results=await asyncio.gather(*(lookup(r,d) for r,d in selected))
        groups=defaultdict(list); unknown=[]; unpriced=[]; seen=set()
        wanted=portion_key(intent.portion) if intent.portion else None
        for r,d,quotes,error in results:
            matched=False
            for q in quotes:
                if q.restaurant_id!=r.id or normalize(q.item)!=normalize(intent.item): continue
                portion=portion_key(q.portion)
                if wanted and portion!=wanted: continue
                if intent.budget_cents and q.price_cents>intent.budget_cents: continue
                key=(r.id,portion,q.price_cents,str(q.source_url))
                if key in seen: continue
                seen.add(key); matched=True
                opt=Option(restaurant=r,distance_miles=round(d,3),quote=q.model_copy(update={'portion':portion}))
                if portion=='unknown': unknown.append(opt)
                else: groups[portion].append(opt)
            if not matched: unpriced.append(Unpriced(restaurant=r,distance_miles=round(d,3),reason=error or 'No sourced price matching item, portion and budget.'))
        sort=lambda x:(x.quote.price_cents,x.distance_miles,x.restaurant.name)
        return SearchResult(mode=self.settings.mode,intent=intent,radius_miles=req.radius_miles,candidates_found=len(nearby),candidates_checked=len(selected),
            groups=[ComparisonGroup(portion=k,options=sorted(v,key=sort)) for k,v in sorted(groups.items())],
            unknown_portion=sorted(unknown,key=sort),unpriced=unpriced,warnings=warnings)
