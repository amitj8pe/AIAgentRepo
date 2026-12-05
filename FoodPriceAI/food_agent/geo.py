from math import radians, sin, cos, asin, sqrt
from food_agent.models import Coordinates

def distance_miles(a: Coordinates, b: Coordinates) -> float:
    lat1, lat2 = radians(a.lat), radians(b.lat)
    dlat = lat2 - lat1
    dlng = radians(b.lng - a.lng)
    h = sin(dlat / 2)**2 + cos(lat1) * cos(lat2) * sin(dlng / 2)**2
    return 3958.7613 * 2 * asin(sqrt(min(1, max(0, h))))
