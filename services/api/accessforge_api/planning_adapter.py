"""Adapter from labeled networks (fictional or the Fremont pilot) to the engine.

No selection logic here.
"""

import hashlib
import json
from collections.abc import Mapping
from dataclasses import fields, is_dataclass, replace
from enum import Enum
from functools import lru_cache
from math import fsum

from accessforge_engine import EvaluationMetrics, SolveParams, evaluate, solve
from accessforge_engine.baselines import BASELINE_METHODS, select_baseline
from accessforge_engine.contract import Origin, ProblemInstance
from accessforge_engine.evaluation import evaluate_route_impacts
from accessforge_engine.optimization import (
    COST_PERTURBATION_FRACTION,
    ENGINE_VERSION,
    greedy_with_deadline,
)
from accessforge_engine.repair_pricing import CostSource
from accessforge_engine.synthetic import (
    SyntheticConfig,
    SyntheticNetwork,
    complementarity_case,
    generate_network,
)

from .planning_schemas import (
    BarrierView,
    CostSourceView,
    DestinationView,
    EdgeView,
    ExplanationView,
    MethodPlanView,
    NetworkView,
    NodeView,
    OriginView,
    PlanningDataset,
    PlanningMethod,
    PlanView,
    ProfileView,
    RepairView,
    RouteImpactView,
    WheelchairImpactView,
)

PLAN_TIME_LIMIT_S = 10.0
# Fixed so every visitor sees the same plan; every barrier a plan counts is certain.
DEMO_SEED = 1
DEMO_SCENARIOS = 1
GRID_WIDTH = 4
GRID_HEIGHT = 3
# Exhaustive search stays well inside the engine's 20-repair limit.
GRID_BARRIERS = 8
PLAN_CACHE_SIZE = 256
SMALL_PLAN_MAX_REPAIRS = 8
SMALL_PLAN_MAX_EDGES = 100


@lru_cache(maxsize=len(PlanningDataset))
def demo_network(dataset: PlanningDataset) -> SyntheticNetwork:
    if dataset == PlanningDataset.corridor:
        return complementarity_case()
    clustering = 1.0 if dataset == PlanningDataset.grid_clustered else 0.0
    config = SyntheticConfig(
        width=GRID_WIDTH,
        height=GRID_HEIGHT,
        barrier_count=GRID_BARRIERS,
        clustering=clustering,
    )
    return generate_network(config, seed=DEMO_SEED)


def _network_view(
    network: SyntheticNetwork,
    names: Mapping[str, str | None],
    cost_sources: Mapping[str, tuple[CostSource, ...]],
) -> NetworkView:
    instance = network.instance
    return NetworkView(
        nodes=tuple(
            NodeView(id=key, x_m=x, y_m=y) for key, (x, y) in network.positions.items()
        ),
        edges=tuple(
            EdgeView(id=e.id, u=e.u, v=e.v, length_m=e.length_m) for e in instance.edges
        ),
        barriers=tuple(
            BarrierView(
                id=b.id,
                edge_id=b.edge_id,
                node_id=b.node_id,
                type=b.type,
                severity=b.severity,
            )
            for b in instance.barriers
        ),
        repairs=tuple(
            RepairView(
                id=r.id,
                barrier_ids=r.barrier_ids,
                cost=r.cost,
                cost_low=r.cost_low if r.id in cost_sources else None,
                cost_high=r.cost_high if r.id in cost_sources else None,
                cost_sources=tuple(
                    CostSourceView.model_validate(source, from_attributes=True)
                    for source in cost_sources.get(r.id, ())
                ),
                cost_explanation=(
                    f"Modeled repair cost: ${r.cost:,.0f} typical "
                    f"(${r.cost_low:,.0f}–${r.cost_high:,.0f})."
                    if r.id in cost_sources
                    else None
                ),
            )
            for r in instance.repairs
        ),
        origins=tuple(
            OriginView(id=o.id, node_id=o.node_id, weight=o.weight, group=o.group)
            for o in instance.origins
        ),
        destinations=tuple(
            DestinationView(
                id=d.id,
                node_id=d.node_id,
                category=d.category,
                weight=d.weight,
                name=names.get(d.id),
            )
            for d in instance.destinations
        ),
        profiles=tuple(
            ProfileView(
                id=p.id,
                weight=p.weight,
                impassable_types=tuple(sorted(p.impassable_types)),
                threshold_m=p.threshold_m,
            )
            for p in instance.profiles
        ),
    )


def _method_plan(
    network: SyntheticNetwork,
    method: PlanningMethod,
    budget: float,
    time_limit_s: float,
) -> tuple[MethodPlanView, EvaluationMetrics]:
    params = SolveParams(
        budget, method.value, DEMO_SCENARIOS, DEMO_SEED, None, time_limit_s
    )
    explanations: tuple[ExplanationView, ...] = ()
    if method.value in BASELINE_METHODS:
        selected = select_baseline(network, params, seed=DEMO_SEED)
    else:
        result = solve(network.instance, params)
        selected = result.selected_repair_ids
        explanations = tuple(
            ExplanationView(
                repair_id=item.repair_id,
                marginal_delta_a=item.marginal_delta_a,
                profiles_benefiting=item.profiles_benefiting,
                destination_categories=item.destination_categories,
                complementary_repair_ids=item.complementary_repair_ids,
                stable_under_cost_perturbation=item.stable_under_cost_perturbation,
            )
            for item in result.explanations
        )
    metrics = evaluate(network.instance, selected, params)
    plan = MethodPlanView(
        method=method,
        selected_repair_ids=selected,
        total_cost=metrics.total_cost,
        accessibility_after=metrics.after.total,
        delta_a=metrics.delta_a_expected,
        delta_a_by_profile=dict(metrics.delta_a_by_profile),
        delta_a_by_group=dict(metrics.delta_a_by_group),
        optimality_proven=method == PlanningMethod.exhaustive,
        explanations=explanations,
        route_impacts=tuple(
            RouteImpactView.model_validate(impact, from_attributes=True)
            for impact in evaluate_route_impacts(network.instance, selected, params)
        ),
    )
    return plan, metrics


def if_the_map_is_right(instance: ProblemInstance) -> ProblemInstance:
    """Every recorded barrier counts as present; nobody has checked them on site."""
    return replace(
        instance,
        barriers=tuple(replace(b, presence_prob=1.0) for b in instance.barriers),
    )


def network_snapshot_id(network: SyntheticNetwork) -> str:
    """SHA-256 of the exact instance and engine version that plans and routes evaluate."""
    payload = {"engine_version": ENGINE_VERSION, "instance": network.instance}
    return hashlib.sha256(
        json.dumps(payload, sort_keys=True, default=_canonical).encode()
    ).hexdigest()


def _canonical(value: object) -> object:
    if is_dataclass(value) and not isinstance(value, type):
        return {f.name: getattr(value, f.name) for f in fields(value)}
    if isinstance(value, Mapping):
        return dict(value)  # e.g. mappingproxy edge attributes
    if isinstance(value, (set, frozenset)):
        return sorted(value)  # frozensets have no stable order across processes
    if isinstance(value, Enum):
        return value.value
    raise TypeError(f"cannot canonicalise {type(value).__name__}")


@lru_cache(maxsize=PLAN_CACHE_SIZE)
def run_plan(dataset: PlanningDataset, budget: float) -> PlanView:
    """Fictional networks only. Deterministic for a dataset and budget, so runs are cached."""
    if dataset.is_city:
        raise ValueError("city plans come from pilot_plans")
    return build_plan(demo_network(dataset), dataset, budget, PLAN_TIME_LIMIT_S, {})


def _city_greedy_plan(
    network: SyntheticNetwork,
    budget: float,
    time_limit_s: float,
    priority_repair_ids: frozenset[str],
    chosen: tuple[str, ...] | None,
) -> tuple[MethodPlanView, EvaluationMetrics]:
    method = PlanningMethod.greedy
    params = SolveParams(
        budget, method.value, DEMO_SCENARIOS, DEMO_SEED, None, time_limit_s
    )
    if chosen is None:
        selected, metrics = greedy_with_deadline(
            network.instance, params, priority_repair_ids=priority_repair_ids
        )
    else:
        selected = chosen
        metrics = evaluate(network.instance, chosen, params)
    return MethodPlanView(
        method=method,
        selected_repair_ids=selected,
        total_cost=metrics.total_cost,
        accessibility_after=metrics.after.total,
        delta_a=metrics.delta_a_expected,
        delta_a_by_profile=dict(metrics.delta_a_by_profile),
        delta_a_by_group=dict(metrics.delta_a_by_group),
        optimality_proven=False,
        explanations=(),
    ), metrics


def _wheelchair_impact(
    instance: ProblemInstance,
    metrics: EvaluationMetrics,
    clinic_ids: frozenset[str],
    population_available: bool,
) -> WheelchairImpactView:
    before = metrics.before.reachable_probabilities
    populated = {
        origin.id: origin.weight for origin in instance.origins if origin.weight > 0
    }
    gained_origins: set[str] = set()
    gained_destinations: set[str] = set()
    for trip, probability in metrics.after.reachable_probabilities.items():
        profile, origin, destination = trip
        if (
            profile == "wheelchair"
            and origin in populated
            and probability > 0
            and not before.get(trip)
        ):
            gained_origins.add(origin)
            gained_destinations.add(destination)
    return WheelchairImpactView(
        residents=fsum(populated[origin] for origin in gained_origins)
        if population_available
        else None,
        sample_origins=None if population_available else len(gained_origins),
        clinics=len(clinic_ids & gained_destinations),
        transit_stops=sum(
            d.category == "transit" and d.id in gained_destinations
            for d in instance.destinations
        ),
    )


def build_plan(
    network: SyntheticNetwork,
    dataset: PlanningDataset,
    budget: float,
    time_limit_s: float,
    destination_names: Mapping[str, str | None],
    *,
    priority_repair_ids: frozenset[str] = frozenset(),
    cost_sources: Mapping[str, tuple[CostSource, ...]] | None = None,
    chosen: tuple[str, ...] | None = None,
    clinic_ids: frozenset[str] = frozenset(),
    population_available: bool = True,
    impact_origins: tuple[Origin, ...] | None = None,
) -> PlanView:
    """`chosen` is a plan worked out earlier; without it the engine searches now.

    A city plan counts every mapped barrier as there. Drawing each unchecked one at random would
    leave out about half of them, and with them the repairs that open a way only together.
    """
    recorded = network
    if dataset.is_city:
        network = replace(network, instance=if_the_map_is_right(network.instance))
    if (
        chosen is None
        and not priority_repair_ids
        and len(network.instance.repairs) <= SMALL_PLAN_MAX_REPAIRS
        and len(network.instance.edges) <= SMALL_PLAN_MAX_EDGES
    ):
        results = tuple(
            _method_plan(network, method, budget, time_limit_s)
            for method in PlanningMethod
        )
    else:
        results = (
            _city_greedy_plan(
                network, budget, time_limit_s, priority_repair_ids, chosen
            ),
        )
    plans = []
    for plan, metrics in results:
        if dataset.is_city:
            impact_instance = network.instance
            if impact_origins is not None and plan.selected_repair_ids:
                impact_instance = replace(impact_instance, origins=impact_origins)
                params = SolveParams(
                    budget,
                    plan.method.value,
                    DEMO_SCENARIOS,
                    DEMO_SEED,
                    None,
                    time_limit_s,
                )
                metrics = evaluate(impact_instance, plan.selected_repair_ids, params)
            impact = _wheelchair_impact(
                impact_instance,
                metrics,
                clinic_ids,
                population_available or impact_origins is not None,
            )
            plan = plan.model_copy(update={"wheelchair_impact": impact})
        plans.append(plan)
    return PlanView(
        dataset=dataset,
        synthetic=not dataset.is_city,
        currency="USD" if dataset.is_city else None,
        budget=budget,
        total_repair_cost=fsum(r.cost for r in network.instance.repairs),
        accessibility_before=results[0][1].before.total,
        cost_perturbation_fraction=COST_PERTURBATION_FRACTION,
        engine_version=ENGINE_VERSION,
        snapshot_id=network_snapshot_id(recorded),
        network=_network_view(recorded, destination_names, cost_sources or {}),
        plans=tuple(plans),
    )
