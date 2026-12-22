"""Writes the website's saved city plans: real engine results for when no city database is online.

Usage, from services/api, for each loaded city database:
  DATABASE_URL=... DC_DATABASE_URL=... SEATTLE_DATABASE_URL=... \
    uv run python scripts/export_saved_plans.py seattle ../../apps/web/public/plans

Like scripts/pilot_finding.py, every mapped barrier counts as present: the question is "if
OpenStreetMap is right". With no web request waiting, the search can check every affordable set of
repairs, so it finds repairs that only help together. Routes keep the barriers marked unverified,
as the API does. Every number is a modeled estimate, never an inspection or a safe route.

Ids are shortened and repeated tables stored once, so a city stays small enough for a phone;
apps/web/src/lib/saved-plans.ts turns the file back into the API's own shapes.
"""

import json
import sys
from collections import Counter
from concurrent.futures import ProcessPoolExecutor
from dataclasses import replace
from datetime import UTC, datetime
from itertools import combinations, product
from multiprocessing import get_context
from pathlib import Path

import networkx as nx
from accessforge_engine import SolveParams, evaluate
from accessforge_engine.contract import ProblemInstance
from accessforge_engine.graph import build_graph
from accessforge_engine.optimization import MAX_EXHAUSTIVE_REPAIRS
from accessforge_engine.synthetic import SyntheticNetwork

from accessforge_api.config import Settings
from accessforge_api.database import make_engine
from accessforge_api.pilot_network import PilotNetwork, load_pilot_network
from accessforge_api.pilot_plans import CITY_METRIC_SRIDS
from accessforge_api.planning_adapter import (
    COST_PERTURBATION_FRACTION,
    DEMO_SEED,
    ENGINE_VERSION,
    _method_plan,
    _network_view,
    network_snapshot_id,
)
from accessforge_api.planning_schemas import (
    MethodPlanView,
    PlanningDataset,
    PlanningMethod,
)
from accessforge_api.routing_core import (
    NodeRouteQuery,
    RouteQuery,
    compare_node_routes,
    compare_routes,
)
from accessforge_api.routing_schemas import RouteOutcome

# The most the website's budget slider offers.
MAX_BUDGET_USD = 10_000.0
TIME_LIMIT_S = 1_800.0
WORKERS = 6
WHEELCHAIR = "wheelchair"
STARTS = 5
ENDS = 8
ENDS_PER_CATEGORY = 4
COORDINATE_DIGITS = 6


def _load(city: str) -> tuple[PlanningDataset, PilotNetwork]:
    settings = Settings()
    urls = {
        "fremont": settings.database_url,
        "dc": settings.dc_database_url,
        "seattle": settings.seattle_database_url,
    }
    dataset = PlanningDataset(f"city:{city}")
    engine = make_engine(settings, database_url=urls[city])
    srid = CITY_METRIC_SRIDS.get(dataset)
    pilot = load_pilot_network(engine, srid) if srid else load_pilot_network(engine)
    if pilot is None:
        raise SystemExit(f"No network is loaded for {city}.")
    return dataset, pilot


def _params(budget: float) -> SolveParams:
    return SolveParams(budget, "B3", 1, DEMO_SEED, None, TIME_LIMIT_S)


def _if_the_map_is_right(instance: ProblemInstance) -> ProblemInstance:
    return replace(
        instance,
        barriers=tuple(replace(b, presence_prob=1.0) for b in instance.barriers),
    )


_worker_instance: ProblemInstance | None = None


def _start_worker(instance: ProblemInstance) -> None:
    global _worker_instance
    _worker_instance = instance


def _gain(chosen: tuple[str, ...]) -> float:
    assert _worker_instance is not None
    return evaluate(_worker_instance, chosen, _params(MAX_BUDGET_USD)).delta_a_expected


def _affordable(instance: ProblemInstance, budget: float) -> list[tuple[str, ...]]:
    costs = {repair.id: float(repair.cost) for repair in instance.repairs}
    sets: list[tuple[str, ...]] = []
    for size in range(1, len(costs) + 1):
        found = [
            chosen
            for chosen in combinations(sorted(costs), size)
            if sum(costs[key] for key in chosen) <= budget
        ]
        if not found:
            break
        sets.extend(found)
    return sets


def _gains(instance: ProblemInstance) -> dict[tuple[str, ...], float]:
    """The modeled gain of every set of repairs the largest budget can pay for."""
    sets = _affordable(instance, MAX_BUDGET_USD)
    # Forked workers inherit the instance, whose read-only attribute maps cannot be pickled.
    fork = get_context("fork")
    with ProcessPoolExecutor(WORKERS, fork, _start_worker, (instance,)) as pool:
        return dict(zip(sets, pool.map(_gain, sets, chunksize=4), strict=True))


def _best(gains: dict[tuple[str, ...], float], affordable: set[tuple[str, ...]]) -> tuple[str, ...]:
    """The engine's own order: most gain, then fewest repairs, then ID."""
    options = [((-gain, len(ids), ids), ids) for ids, gain in gains.items() if ids in affordable]
    return min([((0.0, 0, ()), ()), *options])[1]


def _method_plans(
    network: SyntheticNetwork, gains: dict[tuple[str, ...], float], budget: float
) -> list[MethodPlanView]:
    """All four methods at one budget, as the API returns them for a small network."""
    best = _best(gains, set(_affordable(network.instance, budget)))
    # The engine explains the winning set itself. Above its exhaustive limit it is handed only the
    # winner, because every other affordable set was already checked above.
    small = len(network.instance.repairs) <= MAX_EXHAUSTIVE_REPAIRS
    repairs = tuple(r for r in network.instance.repairs if small or r.id in best)
    exact = replace(network, instance=replace(network.instance, repairs=repairs))
    plans = [_method_plan(exact, PlanningMethod.exhaustive, budget, TIME_LIMIT_S)[0]]
    if tuple(sorted(plans[0].selected_repair_ids)) != best:
        raise SystemExit("The engine's exhaustive search disagrees with the full check.")
    return plans + [
        _method_plan(network, method, budget, TIME_LIMIT_S)[0]
        for method in PlanningMethod
        if method is not PlanningMethod.exhaustive
    ]


def _trip_ends(pilot: PilotNetwork, best: MethodPlanView) -> tuple[list[str], list[str]]:
    """The homes and named places the plan connects most; with none, a few short everyday trips."""
    instance, names = pilot.network.instance, pilot.destination_names
    named = {d.id: d for d in instance.destinations if names.get(d.id)}
    opened = [
        (trip.origin_id, trip.destination_id)
        for trip in best.route_impacts
        if trip.profile_id == WHEELCHAIR and trip.destination_id in named
    ]
    if not opened:
        opened = _short_trips(instance, set(named))
    starts = [key for key, _ in Counter(start for start, _ in opened).most_common(STARTS)]
    ends: list[str] = []
    for place, _ in Counter(end for start, end in opened if start in starts).most_common():
        same = sum(named[item].category == named[place].category for item in ends)
        used = {names[item] for item in ends}
        if len(ends) < ENDS and same < ENDS_PER_CATEGORY and names[place] not in used:
            ends.append(place)
    return starts, ends


def _short_trips(instance: ProblemInstance, places: set[str]) -> list[tuple[str, str]]:
    graph = build_graph(
        _if_the_map_is_right(instance), WHEELCHAIR, directed=False, present_barrier_ids=None
    )
    limit = next(p.threshold_m for p in instance.profiles if p.id == WHEELCHAIR)
    trips = []
    for origin in instance.origins:
        reached = nx.single_source_dijkstra_path_length(
            graph, origin.node_id, cutoff=limit, weight="weight"
        )
        trips += [
            (origin.id, d.id)
            for d in instance.destinations
            if d.id in places and reached.get(d.node_id, 0) > 0
        ]
    return trips


class _Exporter:
    def __init__(self, dataset: PlanningDataset, pilot: PilotNetwork) -> None:
        self.dataset, self.pilot = dataset, pilot
        self.instance = pilot.network.instance
        self.nodes = {node.id: i for i, node in enumerate(self.instance.nodes)}
        self.edges = {edge.id: i for i, edge in enumerate(self.instance.edges)}
        self.barriers = {barrier.id: i for i, barrier in enumerate(self.instance.barriers)}
        self.repairs = {repair.id: i for i, repair in enumerate(self.instance.repairs)}
        self.shapes: dict[int, list[list[float]]] = {}

    def network(self) -> dict[str, object]:
        view = _network_view(
            self.pilot.network, self.pilot.destination_names, self.pilot.cost_sources
        )
        at = self.pilot.coordinates
        sources = [source.model_dump() for source in view.repairs[0].cost_sources]
        return {
            "nodes": [
                [round(node.x_m, 1), round(node.y_m, 1)]
                + [round(value, COORDINATE_DIGITS) for value in at[node.id]]
                for node in view.nodes
            ],
            "edges": [
                [self.nodes[edge.u], self.nodes[edge.v], round(edge.length_m, 1)]
                for edge in view.edges
            ],
            "barriers": [
                [
                    None if b.edge_id is None else self.edges[b.edge_id],
                    None if b.node_id is None else self.nodes[b.node_id],
                    b.type,
                    b.severity,
                ]
                for b in view.barriers
            ],
            "repairs": [
                [[self.barriers[b] for b in r.barrier_ids], r.cost, r.cost_low, r.cost_high]
                for r in view.repairs
            ],
            "cost_sources": sources,
            "origins": [[o.id, self.nodes[o.node_id], o.weight, o.group] for o in view.origins],
            "destinations": [
                [self.nodes[d.node_id], d.category, d.weight, d.name] for d in view.destinations
            ],
            "profiles": [profile.model_dump(mode="json") for profile in view.profiles],
        }

    def plan(self, plan: MethodPlanView) -> dict[str, object]:
        body = plan.model_dump(mode="json", exclude={"route_impacts"})
        body["selected_repair_ids"] = [self.repairs[key] for key in plan.selected_repair_ids]
        for item in body["explanations"]:
            item["repair_id"] = self.repairs[item["repair_id"]]
            item["complementary_repair_ids"] = [
                self.repairs[key] for key in item["complementary_repair_ids"]
            ]
        return body

    def opened(self, plan: MethodPlanView) -> dict[str, object]:
        """How many trips, homes and places the plan connects, for the headline numbers."""
        trips = {(t.origin_id, t.destination_id) for t in plan.route_impacts}
        homes = {start for start, _ in trips}
        places = {end for _, end in trips}
        return {
            "trips": len(trips),
            "blocks": len(homes),
            "residents": sum(o.weight for o in self.instance.origins if o.id in homes),
            "places": len(places),
            "categories": dict(
                Counter(d.category for d in self.instance.destinations if d.id in places)
            ),
        }

    def outcome(self, outcome: RouteOutcome, affecting: tuple[str, ...]) -> list[object]:
        """[status, reason, cost, metres, signed edges, barriers on the route, barriers avoided]."""
        starts = {edge.id: edge.u for edge in self.instance.edges}
        path: list[int] = []
        for edge_id, node in zip(outcome.edge_ids, outcome.node_ids, strict=False):
            index = self.edges[edge_id]
            shape = json.loads(self.pilot.edge_geojson[edge_id])["coordinates"]
            self.shapes[index] = [
                [round(value, COORDINATE_DIGITS) for value in point] for point in shape
            ]
            path.append(index + 1 if starts[edge_id] == node else -index - 1)
        on_route = {barrier.id for barrier in outcome.barriers_on_route}
        avoided = [b for b in affecting if b not in on_route] if path else []
        return [
            outcome.status.value,
            outcome.reason.value if outcome.reason else None,
            outcome.generalized_cost,
            outcome.distance_m,
            path,
            [self.barriers[barrier.id] for barrier in outcome.barriers_on_route],
            [self.barriers[barrier] for barrier in avoided],
        ]

    def trips(
        self, starts: list[str], ends: list[str], selections: list[tuple[str, ...]]
    ) -> list[dict[str, object]]:
        """Every saved start, end and traveler: today's route and the route after each plan."""
        nodes = {item.id: item.node_id for item in (*self.instance.origins, *self.instance.destinations)}
        places = {item.id: i for i, item in enumerate(self.instance.destinations)}
        rows = []
        for start, end, profile in product(starts, ends, self.instance.profiles):
            row: dict[str, object] = {"start": start, "end": places[end], "profile": profile.id}
            # `street` follows any distance (the planner's map); `reach` stops at the profile's
            # own walking limit (the route analysis page).
            for key, compare in (
                (
                    "street",
                    lambda chosen: compare_node_routes(
                        self.instance, NodeRouteQuery(nodes[start], nodes[end], profile.id), chosen
                    ),
                ),
                (
                    "reach",
                    lambda chosen: compare_routes(
                        self.instance, RouteQuery(start, end, profile.id), chosen, city=True
                    ),
                ),
            ):
                results = [compare(chosen) for chosen in selections]
                blocking = tuple(
                    b.id for b in results[0].affecting_barriers if b.blocks_profile
                )
                row[key] = {
                    "threshold_m": results[0].threshold_m,
                    "affecting": [self.barriers[b.id] for b in results[0].affecting_barriers],
                    "current": self.outcome(results[0].current, blocking),
                    "after": [self.outcome(item.after_repairs, blocking) for item in results],
                }
                row["limitations"] = results[0].limitations
            rows.append(row)
        return rows


def export(city: str) -> dict[str, object]:
    dataset, pilot = _load(city)
    exporter = _Exporter(dataset, pilot)
    instance = _if_the_map_is_right(pilot.network.instance)
    network = replace(pilot.network, instance=instance)
    gains = _gains(instance)
    costs = {repair.id: float(repair.cost) for repair in instance.repairs}
    budgets = sorted({0.0, *(sum(costs[key] for key in chosen) for chosen in gains)})
    selections: list[tuple[str, ...]] = [()]
    steps: list[dict[str, object]] = []
    best: MethodPlanView | None = None
    for budget in budgets:
        plans = _method_plans(network, gains, budget)
        best = plans[0]
        chosen = tuple(sorted(best.selected_repair_ids))
        if chosen not in selections:
            selections.append(chosen)
        steps.append(
            {
                "from_budget": budget,
                "selection": selections.index(chosen),
                "opened": exporter.opened(best),
                "plans": [exporter.plan(plan) for plan in plans],
            }
        )
        print(city, budget, [(p.method.value, len(p.selected_repair_ids), p.delta_a) for p in plans], flush=True)
    assert best is not None
    everything = evaluate(instance, tuple(sorted(costs)), _params(sum(costs.values())))
    starts, ends = _trip_ends(pilot, best)
    trips = exporter.trips(starts, ends, selections)
    return {
        "dataset": dataset.value,
        "computed_at": datetime.now(UTC).isoformat(timespec="seconds"),
        "engine_version": ENGINE_VERSION,
        "snapshot_id": network_snapshot_id(network),
        "sets_checked": len(gains),
        "helpful_alone": sum(gain > 0 for ids, gain in gains.items() if len(ids) == 1),
        "accessibility_before": everything.before.total,
        "gain_from_every_repair": everything.delta_a_expected,
        "cost_perturbation_fraction": COST_PERTURBATION_FRACTION,
        "network": exporter.network(),
        "steps": steps,
        "trips": trips,
        "shapes": {str(key): shape for key, shape in sorted(exporter.shapes.items())},
    }


def main() -> None:
    city, folder = sys.argv[1], Path(sys.argv[2])
    folder.mkdir(parents=True, exist_ok=True)
    target = folder / f"{city}.json"
    target.write_text(json.dumps(export(city), separators=(",", ":"), ensure_ascii=False))
    print(f"{target}: {target.stat().st_size / 1024:.0f} KB")


if __name__ == "__main__":
    main()
