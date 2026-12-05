import httpx
from food_agent.models import Coordinates, Restaurant

class GoogleProvider:
    def __init__(self, key: str, http: httpx.AsyncClient):
        self.key, self.http = key, http
    async def geocode(self, location):
        response = await self.http.get('https://maps.googleapis.com/maps/api/geocode/json', params={'address':location,'components':'country:US','key':self.key})
        response.raise_for_status()
        data = response.json()
        if data.get('status') != 'OK' or not data.get('results'):
            raise ValueError('US location could not be resolved. Check the address or Google API setup.')
        best = data['results'][0]
        if best.get('partial_match'):
            raise ValueError('Location was ambiguous; enter a full address or ZIP code.')
        point = best['geometry']['location']
        return Coordinates(**point)
    async def discover(self, intent, center, radius):
        response = await self.http.post('https://places.googleapis.com/v1/places:searchText', headers={
            'X-Goog-Api-Key':self.key,
            'X-Goog-FieldMask':'places.id,places.displayName,places.formattedAddress,places.location,places.websiteUri,places.googleMapsUri,places.businessStatus,places.attributions'},
            json={'textQuery':intent.item+' restaurant','includedType':'restaurant','pageSize':20,
                  'locationBias':{'circle':{'center':{'latitude':center.lat,'longitude':center.lng},'radius':radius*1609.344}}})
        response.raise_for_status()
        places=[]
        for p in response.json().get('places',[]):
            if 'location' not in p or p.get('businessStatus') not in (None,'OPERATIONAL'): continue
            loc=p['location']
            places.append(Restaurant(id=p['id'],name=p['displayName']['text'],address=p.get('formattedAddress',''),
                coordinates=Coordinates(lat=loc['latitude'],lng=loc['longitude']),website=p.get('websiteUri'),maps_url=p.get('googleMapsUri'),
                attribution='; '.join(a.get('provider','') for a in p.get('attributions',[])) or None))
        return places
