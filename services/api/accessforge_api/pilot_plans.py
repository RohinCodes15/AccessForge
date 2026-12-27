"""Fremont pilot plans, kept in memory and refreshed whenever barriers change.

Plans are computed in a background thread per city at startup. Fremont also refreshes
after each new report or review decision. Requests that arrive
while a refresh runs collapse into one more run. The previous plans keep being served until the
new ones are ready, and a failed refresh keeps the last good plans.
"""

import logging
import threading
from collections import OrderedDict
from collections.abc import Callable, Iterable, Mapping
from dataclasses import dataclass, field
from datetime import UTC, datetime
from functools import lru_cache, partial
from types import MappingProxyType

from sqlalchemy import Engine

from .bundled_network import bundled_choice, load_bundled_network
from .mapped_barriers import with_mapped_barriers
from .pilot_network import PilotNetwork, load_pilot_network
from .planning_adapter import build_plan
from .planning_schemas import MethodPlanView, PlanningDataset, PlanView

logger = logging.getLogger(__name__)

# Common USD budgets precomputed on refresh.
PILOT_BUDGETS = (0.0, 5_000.0, 10_000.0)
# About 2 s is enough for Fremont on a quiet machine; the web pages give up after 15 s.
PILOT_TIME_LIMIT_S = 8.0
# Nobody waits for the plans worked out ahead, and one cut short would be served until the next
# refresh, so a busy machine gets far more time than the search needs.
REFRESH_TIME_LIMIT_S = 120.0
CUSTOM_BUDGET_CACHE_SIZE = 32
CITY_METRIC_SRIDS = {
    PlanningDataset.city_dc: 32618,
    PlanningDataset.city_seattle: 32610,
}


class PlanNotReadyError(Exception):
    """The pilot plan is still being computed, or no pilot network is loaded."""


@dataclass(frozen=True)
class PilotSnapshot:
    """One network and the plans computed on it, published together."""

    network: PilotNetwork
    plans: Mapping[float, PlanView]
    unweighted_plans: Mapping[float, PlanView] = field(default_factory=dict)
    custom_plans: OrderedDict[tuple[bool, float], PlanView] = field(
        default_factory=OrderedDict
    )
    custom_lock: threading.Lock = field(default_factory=threading.Lock)


def compute_snapshot(
    engine: Engine, dataset: PlanningDataset = PlanningDataset.city_fremont
) -> PilotSnapshot | None:
    """Reads the current barriers and plans every pilot budget. None when no network is loaded."""
    # Taken before the read, so the plans include every barrier recorded up to this moment.
    barriers_as_of = datetime.now(UTC)
    srid = CITY_METRIC_SRIDS.get(dataset)
    pilot = (
        load_pilot_network(engine, srid)
        if srid is not None
        else load_pilot_network(engine)
    )
    if pilot is None:
        return None
    return _build_snapshot(pilot, dataset, barriers_as_of)


def _build_snapshot(
    pilot: PilotNetwork, dataset: PlanningDataset, barriers_as_of: datetime | None
) -> PilotSnapshot:
    pilot = with_mapped_barriers(pilot, _slug(dataset))
    budgets = (0.0,) if pilot.bundled else PILOT_BUDGETS
    plans = {
        budget: build_plan(
            pilot.network,
            dataset,
            budget,
            REFRESH_TIME_LIMIT_S,
            pilot.destination_names,
            cost_sources=pilot.cost_sources,
            clinic_ids=pilot.clinic_ids,
            population_available=not pilot.bundled,
            impact_origins=pilot.impact_origins,
            chosen=() if pilot.bundled else None,
        ).model_copy(update={"barriers_as_of": barriers_as_of})
        for budget in budgets
    }
    weighted = dict(plans)
    if pilot.priority_repair_ids:
        weighted.update(
            {
                budget: build_plan(
                    pilot.network,
                    dataset,
                    budget,
                    REFRESH_TIME_LIMIT_S,
                    pilot.destination_names,
                    priority_repair_ids=pilot.priority_repair_ids,
                    cost_sources=pilot.cost_sources,
                    clinic_ids=pilot.clinic_ids,
                    population_available=not pilot.bundled,
                    impact_origins=pilot.impact_origins,
                ).model_copy(update={"barriers_as_of": barriers_as_of})
                for budget in budgets
                if budget > 0
            }
        )
    return PilotSnapshot(
        pilot,
        _located(weighted, pilot.coordinates),
        _located(plans, pilot.coordinates),
    )


def _slug(dataset: PlanningDataset) -> str:
    return (
        "fremont"
        if dataset == PlanningDataset.fremont_pilot
        else dataset.value.removeprefix("city:")
    )


def _located(
    plans: Mapping[float, PlanView], lng_lat: Mapping[str, tuple[float, float]]
) -> Mapping[float, PlanView]:
    return MappingProxyType(
        {budget: _with_lng_lat(plan, lng_lat) for budget, plan in plans.items()}
    )


def _with_lng_lat(
    plan: PlanView, lng_lat: Mapping[str, tuple[float, float]]
) -> PlanView:
    nodes = tuple(
        node.model_copy(update=dict(zip(("lng", "lat"), lng_lat[node.id], strict=True)))
        if node.id in lng_lat
        else node
        for node in plan.network.nodes
    )
    network = plan.network.model_copy(update={"nodes": nodes})
    return plan.model_copy(update={"network": network})


class _Refresher:
    """Runs `compute` in one background worker; the latest good snapshot is what gets served."""

    def __init__(self, compute: Callable[[Engine], PilotSnapshot | None]) -> None:
        self._compute = compute
        self._lock = threading.Lock()
        self._engine: Engine | None = None
        self._snapshot: PilotSnapshot | None = None
        self._pending = False
        self._running = False

    def start(self, engine: Engine) -> None:
        with self._lock:
            self._engine = engine
        self.request()

    def request(self) -> None:
        """Asks for a fresh snapshot. Never blocks; a no-op before `start`."""
        with self._lock:
            if self._engine is None:
                return
            self._pending = True
            if self._running:
                return
            self._running = True
        threading.Thread(target=self._run, name="pilot-plans", daemon=True).start()

    def snapshot(self) -> PilotSnapshot:
        with self._lock:
            snapshot = self._snapshot
        if snapshot is None:
            raise PlanNotReadyError
        return snapshot

    def _run(self) -> None:
        while True:
            with self._lock:
                if not self._pending or self._engine is None:
                    self._running = False
                    return
                self._pending = False
                engine = self._engine
            self._refresh(engine)

    def _refresh(self, engine: Engine) -> None:
        try:
            snapshot = self._compute(engine)
        except Exception:
            # A failed refresh must not stop the API or the worker; the last good plans stay.
            logger.exception("City plan refresh failed; serving the previous plans")
            return
        if snapshot is None:
            logger.info("no city network loaded; plans unavailable")
            return
        with self._lock:
            self._snapshot = snapshot
        logger.info("City plans refreshed")


_refresher = _Refresher(compute_snapshot)
_dc_refresher = _Refresher(
    lambda engine: compute_snapshot(engine, PlanningDataset.city_dc)
)


_seattle_refresher = _Refresher(
    lambda engine: compute_snapshot(engine, PlanningDataset.city_seattle)
)


def start_dc_precompute(engine: Engine) -> None:
    _dc_refresher.start(engine)


def start_seattle_precompute(engine: Engine) -> None:
    _seattle_refresher.start(engine)


def start_precompute(engine: Engine) -> None:
    _refresher.start(engine)


def request_refresh() -> None:
    """Call after a change to the barrier table commits."""
    _refresher.request()


def pilot_snapshot(
    dataset: PlanningDataset = PlanningDataset.city_fremont,
) -> PilotSnapshot:
    """Raises PlanNotReadyError before the first snapshot is ready."""
    canonical = (
        PlanningDataset.city_fremont
        if dataset == PlanningDataset.fremont_pilot
        else dataset
    )
    refresher = {
        PlanningDataset.city_dc: _dc_refresher,
        PlanningDataset.city_seattle: _seattle_refresher,
        PlanningDataset.city_fremont: _refresher,
    }.get(canonical)
    if refresher is not None:
        # Not ready must stay an error here: the website then shows this city's saved
        # plans, which cover more homes and streets than the bundled extract.
        return refresher.snapshot()
    fallback = _bundled_snapshot(canonical)
    if fallback is None:
        raise PlanNotReadyError
    return fallback


@lru_cache(maxsize=3)
def _bundled_snapshot(dataset: PlanningDataset) -> PilotSnapshot | None:
    pilot = load_bundled_network(_slug(dataset))
    return _build_snapshot(pilot, dataset, None) if pilot is not None else None


def _best_affordable(plans: Iterable[PlanView], budget: float) -> MethodPlanView | None:
    """The plan already worked out that adds the most access within this budget."""
    affordable = (
        method for plan in plans for method in plan.plans if method.total_cost <= budget
    )
    return max(affordable, key=lambda method: method.delta_a, default=None)


def pilot_plan(
    budget: float,
    snapshot: PilotSnapshot | None = None,
    *,
    dataset: PlanningDataset = PlanningDataset.fremont_pilot,
    equity_weighting: bool = True,
) -> PlanView:
    """Return a precomputed or cached custom USD-budget plan on one city snapshot."""
    snapshot = snapshot or pilot_snapshot(dataset)
    plans = (
        snapshot.plans
        if equity_weighting
        else snapshot.unweighted_plans or snapshot.plans
    )
    key = (equity_weighting, budget)
    with snapshot.custom_lock:
        plan = plans.get(budget) or snapshot.custom_plans.get(key)
    if plan is None:
        pilot = snapshot.network
        build = partial(
            build_plan,
            pilot.network,
            dataset,
            budget,
            PILOT_TIME_LIMIT_S,
            pilot.destination_names,
            priority_repair_ids=pilot.priority_repair_ids
            if equity_weighting
            else frozenset(),
            cost_sources=pilot.cost_sources,
            clinic_ids=pilot.clinic_ids,
            population_available=not pilot.bundled,
            impact_origins=pilot.impact_origins,
        )
        plan = build(
            chosen=bundled_choice(_slug(dataset), budget, equity_weighting)
            if pilot.bundled
            else None
        )
        known = _best_affordable(plans.values(), budget)
        if known and known.delta_a > max(p.delta_a for p in plan.plans):
            # The search ran out of time before it reached a plan that is already known.
            plan = build(chosen=known.selected_repair_ids)
        plan = plan.model_copy(
            update={"barriers_as_of": next(iter(plans.values())).barriers_as_of}
        )
        plan = _with_lng_lat(plan, pilot.coordinates)
        with snapshot.custom_lock:
            plan = snapshot.custom_plans.setdefault(key, plan)
            if len(snapshot.custom_plans) > CUSTOM_BUDGET_CACHE_SIZE:
                snapshot.custom_plans.popitem(last=False)
    return plan.model_copy(
        update={
            "dataset": dataset,
            "equity_weighting": equity_weighting,
            "bundled_network": snapshot.network.bundled,
        }
    )
