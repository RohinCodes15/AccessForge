"""Public planning contracts; every figure is a modeled engine output."""

from datetime import datetime
from enum import Enum
from typing import Annotated, Literal

from pydantic import Field

from .schemas import FrozenInput

# Bounds the request, not a cost estimate; synthetic totals are far smaller.
MAX_BUDGET = 1_000_000.0
Budget = Annotated[float, Field(ge=0, le=MAX_BUDGET, allow_inf_nan=False)]


class PlanningDataset(str, Enum):
    """Fictional demonstration networks, plus the ingested Fremont pilot network."""

    fremont_pilot = "fremont_pilot"
    city_fremont = "city:fremont"
    city_dc = "city:dc"
    city_seattle = "city:seattle"
    city_chicago = "city:chicago"
    city_st_louis = "city:st-louis"
    city_columbus = "city:columbus"
    city_paterson = "city:paterson"
    city_pittsburgh = "city:pittsburgh"
    city_teaneck = "city:teaneck"
    corridor = "corridor"
    grid_scattered = "grid_scattered"
    grid_clustered = "grid_clustered"

    @property
    def is_city(self) -> bool:
        return self == PlanningDataset.fremont_pilot or self.value.startswith("city:")


class PlanningMethod(str, Enum):
    exhaustive = "exhaustive"
    greedy = "B3"
    severity_first = "B1"
    proximity_density = "B2"


class NodeView(FrozenInput):
    id: str
    x_m: float
    y_m: float
    # WGS84 position, so a real network can be drawn on a map; fictional networks have none.
    lng: float | None = None
    lat: float | None = None


class EdgeView(FrozenInput):
    id: str
    u: str
    v: str
    length_m: float


class BarrierView(FrozenInput):
    id: str
    edge_id: str | None
    node_id: str | None
    type: str
    severity: int


class CostSourceView(FrozenInput):
    tier: str
    name: str
    url: str


class RepairView(FrozenInput):
    id: str
    barrier_ids: tuple[str, ...]
    cost: float
    cost_low: float | None = None
    cost_high: float | None = None
    cost_sources: tuple[CostSourceView, ...] = ()
    cost_explanation: str | None = None


class OriginView(FrozenInput):
    id: str
    node_id: str
    weight: float
    group: str


class DestinationView(FrozenInput):
    id: str
    node_id: str
    category: str
    weight: float
    # OSM name on the Fremont pilot; fictional networks have none.
    name: str | None = None


class ProfileView(FrozenInput):
    id: str
    weight: float
    impassable_types: tuple[str, ...]
    threshold_m: float


class NetworkView(FrozenInput):
    nodes: tuple[NodeView, ...]
    edges: tuple[EdgeView, ...]
    barriers: tuple[BarrierView, ...]
    repairs: tuple[RepairView, ...]
    origins: tuple[OriginView, ...]
    destinations: tuple[DestinationView, ...]
    profiles: tuple[ProfileView, ...]


class ExplanationView(FrozenInput):
    repair_id: str
    marginal_delta_a: float
    profiles_benefiting: tuple[str, ...]
    destination_categories: tuple[str, ...]
    complementary_repair_ids: tuple[str, ...]
    stable_under_cost_perturbation: bool


class RouteImpactView(FrozenInput):
    """Modeled fraction of scenarios reaching this destination within the profile threshold."""

    profile_id: str
    origin_id: str
    destination_id: str
    modeled_reach_before: float
    modeled_reach_after: float
    contributing_repair_ids: tuple[str, ...]


class WheelchairImpactView(FrozenInput):
    """Unique origins and facilities with newly reachable modeled wheelchair trips."""

    residents: (
        float | None
    )  # Null when the graph uses sample origins instead of population.
    sample_origins: int | None
    clinics: int
    transit_stops: int


class MethodPlanView(FrozenInput):
    method: PlanningMethod
    selected_repair_ids: tuple[str, ...]
    total_cost: float
    accessibility_after: float
    delta_a: float
    delta_a_by_profile: dict[str, float]
    delta_a_by_group: dict[str, float]
    optimality_proven: bool
    # Present only for engine solvers; proxy rankings produce no explanations.
    explanations: tuple[ExplanationView, ...]
    route_impacts: tuple[RouteImpactView, ...] = ()
    wheelchair_impact: WheelchairImpactView | None = None


class PlanView(FrozenInput):
    dataset: PlanningDataset
    equity_weighting: bool = False
    bundled_network: bool = False
    currency: Literal["USD"] | None = None
    synthetic: bool
    budget: float
    total_repair_cost: float
    accessibility_before: float
    cost_perturbation_fraction: float
    engine_version: str
    snapshot_id: str  # identifies the exact network instance; route analysis checks it
    network: NetworkView
    plans: tuple[MethodPlanView, ...]
    # Fremont pilot only: the plans include every barrier recorded before this time.
    barriers_as_of: datetime | None = None
