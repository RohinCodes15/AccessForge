"""Public, rate-limited modeled route analysis."""

from collections.abc import Iterator
from contextlib import contextmanager
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Query

from .pilot_plans import PlanNotReadyError
from .planning import PLAN_NOT_READY_RETRY_S, SNAPSHOT_ID_MAX_LENGTH
from .planning_schemas import Budget, PlanningDataset
from .report_limits import limit_planning
from .responses import Envelope
from .routing_adapter import StaleSnapshotError, analyze_demo_route
from .routing_schemas import RouteAnalysisView, StreetRouteAnalysisView
from .street_routes import analyze_street_route

router = APIRouter(prefix="/routing", tags=["routing"])
ID_MAX_LENGTH = 64
Latitude = Annotated[float, Query(ge=-90, le=90)]
Longitude = Annotated[float, Query(ge=-180, le=180)]


@router.get(
    "/analysis",
    response_model=Envelope[RouteAnalysisView],
    dependencies=[Depends(limit_planning)],
)
def get_route_analysis(
    dataset: PlanningDataset,
    origin: Annotated[str, Query(min_length=1, max_length=ID_MAX_LENGTH)],
    destination: Annotated[str, Query(min_length=1, max_length=ID_MAX_LENGTH)],
    profile: Annotated[str, Query(min_length=1, max_length=ID_MAX_LENGTH)],
    budget: Annotated[Budget, Query()],
    snapshot_id: Annotated[
        str | None, Query(min_length=1, max_length=ID_MAX_LENGTH)
    ] = None,
    equity_weighting: bool = True,
) -> Envelope[RouteAnalysisView]:
    """Modeled routes on fictional networks, never a safe-route determination."""
    with _route_errors():
        view = analyze_demo_route(
            dataset,
            origin,
            destination,
            profile,
            budget,
            expected_snapshot_id=snapshot_id,
            equity_weighting=equity_weighting,
        )
    return Envelope(data=view)


@router.get(
    "/city-analysis",
    response_model=Envelope[StreetRouteAnalysisView],
    dependencies=[Depends(limit_planning)],
)
def get_street_route_analysis(
    dataset: PlanningDataset,
    origin_lat: Latitude,
    origin_lon: Longitude,
    destination_lat: Latitude,
    destination_lon: Longitude,
    profile: Annotated[str, Query(min_length=1, max_length=ID_MAX_LENGTH)],
    budget: Annotated[Budget, Query()],
    snapshot_id: Annotated[
        str | None, Query(min_length=1, max_length=SNAPSHOT_ID_MAX_LENGTH)
    ] = None,
    equity_weighting: bool = True,
) -> Envelope[StreetRouteAnalysisView]:
    """Compare modeled street routes before and after the city's recommended repairs."""
    with _route_errors():
        view = analyze_street_route(
            dataset,
            (origin_lon, origin_lat),
            (destination_lon, destination_lat),
            profile,
            budget,
            snapshot_id,
            equity_weighting=equity_weighting,
        )
    return Envelope(data=view)


@contextmanager
def _route_errors() -> Iterator[None]:
    try:
        yield
    except LookupError as error:
        raise HTTPException(404) from error
    except StaleSnapshotError as error:
        # The caller's snapshot_id predates the current network; rerun the analysis.
        raise HTTPException(409, "snapshot_id is stale") from error
    except ValueError as error:
        raise HTTPException(422, str(error)) from error
    except PlanNotReadyError as error:
        raise HTTPException(
            503,
            "The city plans are unavailable or still being computed.",
            headers={"Retry-After": PLAN_NOT_READY_RETRY_S},
        ) from error
    except TimeoutError as error:
        raise HTTPException(503) from error
