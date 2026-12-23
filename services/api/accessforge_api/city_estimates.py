"""Find a US city center and infer barriers in a two-kilometer OSM box."""

import json
from collections import OrderedDict
from dataclasses import dataclass
from math import cos, degrees, radians
from threading import Lock
from time import monotonic
from urllib.parse import urlencode
from urllib.request import Request, urlopen

from .osm_tags import (
    OVERPASS_URLS,
    Barrier,
    BBox,
    extract_barriers,
    fetch_osm_elements,
)

CACHE_SECONDS = 3600
CACHE_CAPACITY = 128
HALF_SIDE_M = 1000
EARTH_RADIUS_M = 6_371_008.8
GEOCODER_URL = "https://nominatim.openstreetmap.org/search"
GEOCODER_TIMEOUT_S = 4
OSM_TIMEOUT_S = 12
GEOCODER_INTERVAL_S = 1
SETTLEMENT_TYPES = {"city", "town", "village", "hamlet", "municipality", "borough"}


class EstimateBusy(Exception):
    """Another uncached lookup is using the upstream service."""


@dataclass(frozen=True)
class CityEstimate:
    slug: str
    name: str
    barriers: tuple[Barrier, ...]


def normalize_city(city: str) -> str:
    return ", ".join(" ".join(part.split()) for part in city.casefold().split(","))


def downtown_box(lat: float, lon: float) -> BBox:
    lat_delta = degrees(HALF_SIDE_M / EARTH_RADIUS_M)
    lon_delta = lat_delta / cos(radians(lat))
    return BBox(lat - lat_delta, lon - lon_delta, lat + lat_delta, lon + lon_delta)


def lookup_city(query: str) -> tuple[str, float, float] | None:
    params = urlencode(
        {
            "q": query,
            "format": "jsonv2",
            "countrycodes": "us",
            "limit": 10,
            "namedetails": 1,
            "accept-language": "en",
        }
    )
    request = Request(
        f"{GEOCODER_URL}?{params}",
        headers={
            "User-Agent": "AccessForge/1.0 (+https://accessforge-zeta.vercel.app)"
        },
    )
    with urlopen(request, timeout=GEOCODER_TIMEOUT_S) as response:
        matches = json.load(response)
    if not isinstance(matches, list):
        raise TypeError("Invalid city search response")
    city_name = query.partition(",")[0]
    for match in matches:
        if (
            not isinstance(match, dict)
            or match.get("addresstype") not in SETTLEMENT_TYPES
        ):
            continue
        names = {match.get("name", ""), *match.get("namedetails", {}).values()}
        if any(normalize_city(name) == city_name for name in names):
            return match["display_name"], float(match["lat"]), float(match["lon"])
    return None


class CityEstimateCache:
    """Bounded, process-local TTL cache with one upstream lookup at a time."""

    def __init__(self) -> None:
        self.entries: OrderedDict[str, tuple[float, CityEstimate | None]] = (
            OrderedDict()
        )
        self.lock = Lock()
        self.upstream = Lock()
        self.next_lookup = 0.0

    def get(self, key: str) -> CityEstimate | None:
        with self.lock:
            entry = self.entries.get(key)
            if entry is not None and monotonic() < entry[0]:
                self.entries.move_to_end(key)
                return entry[1]
        if not self.upstream.acquire(blocking=False):
            raise EstimateBusy
        try:
            if monotonic() < self.next_lookup:
                raise EstimateBusy
            self.next_lookup = monotonic() + GEOCODER_INTERVAL_S
            estimate = self._fetch(key)
            with self.lock:
                self.entries[key] = (monotonic() + CACHE_SECONDS, estimate)
                self.entries.move_to_end(key)
                if len(self.entries) > CACHE_CAPACITY:
                    self.entries.popitem(last=False)
            return estimate
        finally:
            self.upstream.release()

    @staticmethod
    def _fetch(key: str) -> CityEstimate | None:
        city = lookup_city(key)
        if city is None:
            return None
        name, lat, lon = city
        box = downtown_box(lat, lon)
        elements = fetch_osm_elements(
            box,
            endpoints=OVERPASS_URLS,
            timeout=OSM_TIMEOUT_S,
            query_timeout=OSM_TIMEOUT_S - 2,
        )
        slug = "-".join(key.replace(",", " ").split())
        return CityEstimate(slug, name, extract_barriers(elements, box))
