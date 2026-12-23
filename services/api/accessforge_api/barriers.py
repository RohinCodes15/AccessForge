"""Public, read-only merged barrier endpoint with source and license attribution."""

import json
import math
from dataclasses import dataclass
from pathlib import Path
from typing import Annotated

from fastapi import APIRouter, HTTPException, Query, Request, Response

from .city_estimates import CityEstimateCache, EstimateBusy, normalize_city
from .logging import logger
from .responses import Envelope
from .schemas import BarrierType, FrozenInput

router = APIRouter(prefix="/cities", tags=["cities"])

CACHE_SECONDS = 3600
DEFAULT_LIMIT = 1000
MAX_LIMIT = 5000
BARRIERS_RELATIVE_PATH = Path("data") / "barriers"
DEFAULT_BARRIERS_DIR = Path(__file__).resolve().parents[3] / BARRIERS_RELATIVE_PATH
MODELED_NOTE = (
    "Barrier records combine public municipal, crowdsourced, and OSM-inferred "
    "sources. OSM-inferred records are modeled/estimated and are not "
    "field-verified or official ADA inspections."
)


class SourceAttribution(FrozenInput):
    """Data source credit and license metadata."""

    source: str
    name: str
    license: str
    license_url: str
    attribution: str
    inferred: bool = False


class CityBarrier(FrozenInput):
    """Normalized barrier record with explicit source and license metadata."""

    id: str
    barrier_type: BarrierType
    lat: float
    lon: float
    source: str
    license: str
    license_url: str
    attribution: str
    inferred: bool
    reasons: tuple[str, ...] = ()
    severity: int | None = None


class CityBarriers(FrozenInput):
    """Merged city barriers with source and license attribution."""

    city: str
    city_name: str
    barriers: tuple[CityBarrier, ...]
    sources: tuple[SourceAttribution, ...]
    total: int
    note: str
    estimate: bool = False


@dataclass(frozen=True)
class CityConfig:
    slug: str
    name: str
    default_sources: tuple[str, ...]


SOURCE_CATALOG: dict[str, SourceAttribution] = {
    "project_sidewalk": SourceAttribution(
        source="project_sidewalk",
        name="Project Sidewalk",
        license="CC0 1.0",
        license_url="https://creativecommons.org/publicdomain/zero/1.0/",
        attribution="Project Sidewalk (University of Washington Makeability Lab)",
        inferred=False,
    ),
    "seattle_sdot": SourceAttribution(
        source="seattle_sdot",
        name="Seattle Department of Transportation (SDOT) Curb Ramps",
        license="Open Data Commons PDDL 1.0 (City of Seattle Open Data)",
        license_url="https://opendatacommons.org/licenses/pddl/",
        attribution=(
            "Seattle Department of Transportation (SDOT), City of Seattle Open Data"
        ),
        inferred=False,
    ),
    "dc_ddot": SourceAttribution(
        source="dc_ddot",
        name="District Department of Transportation (DDOT) ADA Curb Ramp",
        license="CC BY 4.0",
        license_url="https://creativecommons.org/licenses/by/4.0/",
        attribution="District Department of Transportation (DDOT), Open Data DC",
        inferred=False,
    ),
    "osm_inferred": SourceAttribution(
        source="osm_inferred",
        name="OpenStreetMap (tag-inferred fallback)",
        license="ODbL 1.0",
        license_url="https://opendatacommons.org/licenses/odbl/1-0/",
        attribution="© OpenStreetMap contributors",
        inferred=True,
    ),
}

SUPPORTED_CITIES: dict[str, CityConfig] = {
    "dc": CityConfig(
        slug="dc",
        name="Washington, DC",
        default_sources=("project_sidewalk", "dc_ddot"),
    ),
    "seattle": CityConfig(
        slug="seattle",
        name="Seattle, WA",
        default_sources=("project_sidewalk", "seattle_sdot"),
    ),
    "fremont": CityConfig(
        slug="fremont",
        name="Fremont, CA",
        default_sources=("osm_inferred",),
    ),
    "chicago": CityConfig(
        slug="chicago", name="Chicago, IL", default_sources=("project_sidewalk",)
    ),
    "st-louis": CityConfig(
        slug="st-louis", name="St. Louis, MO", default_sources=("project_sidewalk",)
    ),
    "columbus": CityConfig(
        slug="columbus", name="Columbus, OH", default_sources=("project_sidewalk",)
    ),
    "paterson": CityConfig(
        slug="paterson", name="Paterson, NJ", default_sources=("project_sidewalk",)
    ),
    "pittsburgh": CityConfig(
        slug="pittsburgh", name="Pittsburgh, PA", default_sources=("project_sidewalk",)
    ),
    "teaneck": CityConfig(
        slug="teaneck", name="Teaneck, NJ", default_sources=("project_sidewalk",)
    ),
}

_BARRIER_TYPE_ALIASES: dict[str, BarrierType] = {
    "missing_curb_ramp": BarrierType.missing_curb_ramp,
    "nocurbramp": BarrierType.missing_curb_ramp,
    "no_curb_ramp": BarrierType.missing_curb_ramp,
    "curbramp": BarrierType.missing_curb_ramp,
    "curb_ramp": BarrierType.missing_curb_ramp,
    "surface_problem": BarrierType.surface_problem,
    "surfaceproblem": BarrierType.surface_problem,
    "obstruction": BarrierType.obstruction,
    "obstacle": BarrierType.obstruction,
    "occlusion": BarrierType.obstruction,
    "no_sidewalk": BarrierType.no_sidewalk,
    "nosidewalk": BarrierType.no_sidewalk,
    "steep_slope": BarrierType.steep_slope,
    "steepslope": BarrierType.steep_slope,
    "steps": BarrierType.steep_slope,
}


def _barriers_dir(request: Request) -> Path:
    configured = getattr(request.app.state, "barriers_dir", None)
    if configured is not None:
        return Path(configured)
    if DEFAULT_BARRIERS_DIR.is_dir():
        return DEFAULT_BARRIERS_DIR
    return Path.cwd() / BARRIERS_RELATIVE_PATH


def _discover_city_files(barriers_dir: Path, slug: str) -> tuple[Path, ...]:
    if not barriers_dir.is_dir():
        return ()
    candidates: list[Path] = []
    for ext in ("json", "geojson"):
        direct = barriers_dir / f"{slug}.{ext}"
        if direct.is_file():
            candidates.append(direct)
        candidates.extend(sorted(barriers_dir.glob(f"{slug}_*.{ext}")))
    city_subdir = barriers_dir / slug
    if city_subdir.is_dir():
        for ext in ("json", "geojson"):
            candidates.extend(sorted(city_subdir.glob(f"*.{ext}")))
    seen: set[Path] = set()
    ordered: list[Path] = []
    for path in candidates:
        resolved = path.resolve()
        if resolved not in seen and path.is_file():
            seen.add(resolved)
            ordered.append(path)
    return tuple(ordered)


def _infer_source_from_filename(path: Path, slug: str, fallback: str) -> str:
    stem = path.stem.lower()
    if stem.startswith(f"{slug}_"):
        suffix = stem[len(slug) + 1 :]
        if suffix in SOURCE_CATALOG:
            return suffix
    for key in SOURCE_CATALOG:
        if key in stem:
            return key
    return fallback


def _normalize_barrier_type(raw: object) -> BarrierType | None:
    if not isinstance(raw, str):
        return None
    key = raw.strip().lower().replace("-", "_").replace(" ", "_")
    return _BARRIER_TYPE_ALIASES.get(key)


def _finite_float(value: object) -> float | None:
    if isinstance(value, bool) or not isinstance(value, (int, float)):
        return None
    num = float(value)
    return num if math.isfinite(num) else None


def _extract_coords(record: dict[str, object]) -> tuple[float, float] | None:
    lat = _finite_float(record.get("lat", record.get("latitude")))
    lon = _finite_float(record.get("lon", record.get("longitude")))
    if lat is None or lon is None:
        return None
    if not (-90.0 <= lat <= 90.0 and -180.0 <= lon <= 180.0):
        return None
    return (lat, lon)


def _extract_reasons(raw: object) -> tuple[str, ...]:
    if isinstance(raw, list):
        return tuple(str(item) for item in raw if isinstance(item, str) and item)
    return ()


def _extract_severity(raw: object) -> int | None:
    if isinstance(raw, bool) or not isinstance(raw, int):
        return None
    return raw if 1 <= raw <= 5 else None


def _resolve_source_info(
    source_key: str, record: dict[str, object]
) -> SourceAttribution:
    if source_key in SOURCE_CATALOG:
        return SOURCE_CATALOG[source_key]
    raw_license = record.get("license")
    raw_url = record.get("license_url")
    raw_attr = record.get("attribution")
    return SourceAttribution(
        source=source_key,
        name=source_key,
        license=str(raw_license) if isinstance(raw_license, str) else "Unknown",
        license_url=str(raw_url) if isinstance(raw_url, str) else "",
        attribution=str(raw_attr) if isinstance(raw_attr, str) else source_key,
        inferred=source_key == "osm_inferred",
    )


def _extract_records(
    payload: object, file_default_source: str
) -> list[tuple[dict[str, object], str]]:
    if isinstance(payload, list):
        return [
            (item, file_default_source) for item in payload if isinstance(item, dict)
        ]
    if not isinstance(payload, dict):
        return []
    top_source = payload.get("source")
    default_source = (
        top_source if isinstance(top_source, str) and top_source else file_default_source
    )
    if payload.get("type") == "FeatureCollection" and isinstance(
        payload.get("features"), list
    ):
        return _extract_geojson_features(payload["features"], default_source)
    barriers = payload.get("barriers")
    if isinstance(barriers, list):
        return [
            (item, default_source) for item in barriers if isinstance(item, dict)
        ]
    return []


def _extract_geojson_features(
    features: list[object], default_source: str
) -> list[tuple[dict[str, object], str]]:
    records: list[tuple[dict[str, object], str]] = []
    for feature in features:
        if not isinstance(feature, dict):
            continue
        props = feature.get("properties")
        merged: dict[str, object] = dict(props) if isinstance(props, dict) else {}
        if "id" not in merged and feature.get("id") is not None:
            merged["id"] = feature["id"]
        geometry = feature.get("geometry")
        if isinstance(geometry, dict) and geometry.get("type") == "Point":
            coords = geometry.get("coordinates")
            if isinstance(coords, list) and len(coords) >= 2:
                merged.setdefault("lon", coords[0])
                merged.setdefault("lat", coords[1])
        records.append((merged, default_source))
    return records


def _parse_barrier(
    record: dict[str, object], default_source: str, index: int
) -> CityBarrier | None:
    barrier_type = _normalize_barrier_type(
        record.get("barrier_type", record.get("type", record.get("label_type")))
    )
    coords = _extract_coords(record)
    if barrier_type is None or coords is None:
        return None
    raw_source = record.get("source")
    source_key = (
        raw_source.strip().lower()
        if isinstance(raw_source, str) and raw_source.strip()
        else default_source
    )
    info = _resolve_source_info(source_key, record)
    raw_id = (
        record.get("id")
        or record.get("osm_ref")
        or record.get("source_id")
        or record.get("label_id")
        or record.get("osm_id")
        or f"{source_key}-{index}"
    )
    return CityBarrier(
        id=str(raw_id),
        barrier_type=barrier_type,
        lat=coords[0],
        lon=coords[1],
        source=info.source,
        license=info.license,
        license_url=info.license_url,
        attribution=info.attribution,
        inferred=info.inferred,
        reasons=_extract_reasons(record.get("reasons")),
        severity=_extract_severity(record.get("severity")),
    )


def load_city_barriers(slug: str, barriers_dir: Path) -> CityBarriers:
    """Load and merge all barrier files for a supported city slug."""
    config = SUPPORTED_CITIES.get(slug.lower())
    if config is None:
        raise HTTPException(status_code=404, detail="City not found.")
    files = _discover_city_files(barriers_dir, config.slug)
    merged: dict[tuple[str, str], CityBarrier] = {}
    seen_sources: dict[str, SourceAttribution] = {}
    for path in files:
        payload = json.loads(path.read_text(encoding="utf-8"))
        fallback = _infer_source_from_filename(
            path, config.slug, config.default_sources[0]
        )
        for index, (record, default_source) in enumerate(
            _extract_records(payload, fallback)
        ):
            barrier = _parse_barrier(record, default_source, index)
            if barrier is None:
                continue
            key = (barrier.source, barrier.id)
            if key not in merged:
                merged[key] = barrier
                seen_sources[barrier.source] = _resolve_source_info(
                    barrier.source, record
                )
    if not seen_sources:
        for default_key in config.default_sources:
            seen_sources[default_key] = SOURCE_CATALOG[default_key]
    ordered_barriers = tuple(
        merged[key] for key in sorted(merged.keys())
    )
    ordered_sources = tuple(
        seen_sources[key] for key in sorted(seen_sources.keys())
    )
    return CityBarriers(
        city=config.slug,
        city_name=config.name,
        barriers=ordered_barriers,
        sources=ordered_sources,
        total=len(ordered_barriers),
        note=MODELED_NOTE,
    )


_city_estimates = CityEstimateCache()


@router.get("/estimate", response_model=Envelope[CityBarriers])
def get_city_barrier_estimate(
    response: Response,
    city: Annotated[str, Query(min_length=1, max_length=120)],
    source: Annotated[str | None, Query(min_length=1, max_length=64)] = None,
    barrier_type: BarrierType | None = None,
    limit: Annotated[int, Query(ge=1, le=MAX_LIMIT)] = DEFAULT_LIMIT,
    offset: Annotated[int, Query(ge=0)] = 0,
) -> Envelope[CityBarriers]:
    """Estimate barriers in a 2 km square around the US city's mapped center."""
    key = normalize_city(city)
    if not key.partition(",")[0]:
        raise HTTPException(422, detail="Enter a US city name.")
    try:
        estimate = _city_estimates.get(key)
    except EstimateBusy as exc:
        raise HTTPException(
            429, detail="City lookup is busy.", headers={"Retry-After": "1"}
        ) from exc
    except (OSError, RuntimeError, ValueError, KeyError, TypeError) as exc:
        # The upstream's own words: the only way to tell which service refused, and why.
        logger.warning("city_estimate_failed: %s", exc)
        raise HTTPException(
            503, detail="OpenStreetMap lookup is temporarily unavailable."
        ) from exc
    if estimate is None:
        raise HTTPException(404, detail="US city not found.")
    attribution = SOURCE_CATALOG["osm_inferred"]
    barriers = tuple(
        barrier
        for index, item in enumerate(estimate.barriers)
        if (barrier := _parse_barrier(item.to_dict(), attribution.source, index))
        is not None
    )
    return _barrier_page(
        CityBarriers(
            city=estimate.slug,
            city_name=estimate.name,
            barriers=barriers,
            sources=(attribution,),
            total=len(barriers),
            estimate=True,
            note="Estimated from OpenStreetMap tags within a 2 km square of the city center.",
        ),
        response,
        source,
        barrier_type,
        limit,
        offset,
    )


@router.get("/{slug}/barriers", response_model=Envelope[CityBarriers])
def get_city_barriers(
    slug: str,
    request: Request,
    response: Response,
    source: Annotated[str | None, Query(min_length=1, max_length=64)] = None,
    barrier_type: BarrierType | None = None,
    limit: Annotated[int, Query(ge=1, le=MAX_LIMIT)] = DEFAULT_LIMIT,
    offset: Annotated[int, Query(ge=0)] = 0,
) -> Envelope[CityBarriers]:
    city_data = load_city_barriers(slug, _barriers_dir(request))
    return _barrier_page(city_data, response, source, barrier_type, limit, offset)


def _barrier_page(
    city_data: CityBarriers,
    response: Response,
    source: str | None,
    barrier_type: BarrierType | None,
    limit: int,
    offset: int,
) -> Envelope[CityBarriers]:
    filtered = city_data.barriers
    if source is not None:
        normalized_source = source.strip().lower()
        filtered = tuple(b for b in filtered if b.source == normalized_source)
    if barrier_type is not None:
        filtered = tuple(b for b in filtered if b.barrier_type == barrier_type)
    total = len(filtered)
    page = filtered[offset : offset + limit]
    response.headers["Cache-Control"] = f"public, max-age={CACHE_SECONDS}"
    return Envelope(
        data=CityBarriers(
            city=city_data.city,
            city_name=city_data.city_name,
            barriers=page,
            sources=city_data.sources,
            total=total,
            note=city_data.note,
            estimate=city_data.estimate,
        ),
        meta={
            "total": total,
            "returned": len(page),
            "offset": offset,
            "limit": limit,
        },
    )
