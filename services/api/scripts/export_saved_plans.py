"""Writes the website's saved city plans: real engine results for when no city database is online.

Usage, from services/api, for each loaded city database:
  DATABASE_URL=... DC_DATABASE_URL=... SEATTLE_DATABASE_URL=... \
    uv run python scripts/export_saved_plans.py seattle ../../apps/web/public/plans

Like scripts/pilot_finding.py, every mapped barrier counts as present: the question is "if
OpenStreetMap is right". With no web request waiting, the search checks every set of repairs that
EXHAUSTIVE_BUDGET_USD can pay for, so it finds repairs that only help together. Larger plans grow
from that best set by the most helpful repair or pair, and are not proven best. Routes keep the
barriers marked unverified, as the API does. Every number is a modeled estimate, never an
inspection or a safe route.

Ids are shortened and repeated tables stored once, so a city stays small enough for a phone;
apps/web/src/lib/saved-plans.ts turns the file back into the API's own shapes.
"""

import json
import sys
from collections import Counter
from collections.abc import Iterable
from concurrent.futures import ProcessPoolExecutor
from dataclasses import replace
from datetime import UTC, datetime
from itertools import combinations, product
from multiprocessing import get_context
from pathlib import Path
from typing import NamedTuple

import networkx as nx
from accessforge_engine import SolveParams, evaluate
from accessforge_engine.contract import ProblemInstance
from accessforge_engine.graph import build_graph
from accessforge_engine.optimization import COST_PERTURBATION_FRACTION, ENGINE_VERSION

from accessforge_api.config import Settings
from accessforge_api.database import make_engine
from accessforge_api.mapped_barriers import with_mapped_barriers
from accessforge_api.pilot_network import STEPS_TYPE, PilotNetwork, load_pilot_network
from accessforge_api.pilot_plans import CITY_METRIC_SRIDS
from accessforge_api.planning_adapter import (
    DEMO_SEED,
    _network_view,
    _wheelchair_impact,
    if_the_map_is_right,
    network_snapshot_id,
)
from accessforge_api.planning_schemas import PlanningDataset
from accessforge_api.routing_core import (
    NodeRouteQuery,
    RouteQuery,
    compare_node_routes,
    compare_routes,
)
from accessforge_api.routing_schemas import RouteComparison, RouteOutcome

# Nothing here waits on a clock, but the engine asks for a limit.
TIME_LIMIT_S = 1_800.0
# Every set of repairs this pays for is checked.
EXHAUSTIVE_BUDGET_USD = 10_000.0
LONGEST_PLAN = 10
WORKERS = 6
WHEELCHAIR = "wheelchair"
STARTS = 5
ENDS = 8
ENDS_PER_CATEGORY = 4
COORDINATE_DIGITS = 6

Chosen = tuple[str, ...]
# Profile, home, destination.
Trip = tuple[str, str, str]


class Outcome(NamedTuple):
    """What the engine's evaluate() says about one set of repairs."""

    cost: float
    access: float
    gain: float
    access_by_profile: dict[str, float]
    gain_by_profile: dict[str, float]
    gain_by_group: dict[str, float]
    opened: frozenset[Trip]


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
    return dataset, with_mapped_barriers(pilot, city)


# Forked workers inherit the network, whose read-only attribute maps cannot be pickled.
_as_mapped: ProblemInstance | None = None
_if_right: ProblemInstance | None = None


def _start_worker(as_mapped: ProblemInstance, if_right: ProblemInstance) -> None:
    global _as_mapped, _if_right
    _as_mapped, _if_right = as_mapped, if_right


def _outcome(chosen: Chosen) -> Outcome:
    assert _if_right is not None
    budget = sum(repair.cost for repair in _if_right.repairs)
    found = evaluate(
        _if_right, chosen, SolveParams(budget, "B3", 1, DEMO_SEED, None, TIME_LIMIT_S)
    )
    before = found.before.reachable_probabilities
    return Outcome(
        found.total_cost,
        found.after.total,
        found.delta_a_expected,
        dict(found.after.by_profile),
        dict(found.delta_a_by_profile),
        dict(found.delta_a_by_group),
        frozenset(
            trip
            for trip, chance in found.after.reachable_probabilities.items()
            if chance > before.get(trip, 0)
        ),
    )


def wheelchair_impact(
    instance: ProblemInstance, chosen: Chosen, clinic_ids: frozenset[str]
) -> dict[str, object]:
    """Who newly reaches what, counted the way the planning API counts it."""
    budget = sum(repair.cost for repair in instance.repairs)
    found = evaluate(
        instance, chosen, SolveParams(budget, "B3", 1, DEMO_SEED, None, TIME_LIMIT_S)
    )
    # A database network's homes carry Census population.
    return _wheelchair_impact(instance, found, clinic_ids, True).model_dump()


class RouteTask(NamedTuple):
    origin: str
    destination: str
    profile: str
    selections: tuple[Chosen, ...]


def _routes(task: RouteTask) -> tuple[list[RouteComparison], list[RouteComparison]]:
    """The trip at any distance (the planner's map), then within the profile's own limit."""
    assert _as_mapped is not None
    at = {home.id: home.node_id for home in _as_mapped.origins}
    at |= {place.id: place.node_id for place in _as_mapped.destinations}
    street = NodeRouteQuery(at[task.origin], at[task.destination], task.profile)
    reach = RouteQuery(task.origin, task.destination, task.profile)
    return (
        [compare_node_routes(_as_mapped, street, chosen) for chosen in task.selections],
        [
            compare_routes(_as_mapped, reach, chosen, city=True)
            for chosen in task.selections
        ],
    )


def _without(chosen: Chosen, *removed: str) -> Chosen:
    return tuple(key for key in chosen if key not in removed)


class _Search:
    """Remembers every set of repairs it has checked."""

    def __init__(self, instance: ProblemInstance, pool: ProcessPoolExecutor) -> None:
        self.instance, self.pool = instance, pool
        self.costs = {repair.id: float(repair.cost) for repair in instance.repairs}
        self.found: dict[Chosen, Outcome] = {}

    def check(self, sets: Iterable[Chosen]) -> None:
        new = [chosen for chosen in dict.fromkeys(sets) if chosen not in self.found]
        self.found |= zip(new, self.pool.map(_outcome, new, chunksize=4), strict=True)

    def cost(self, chosen: Chosen) -> float:
        return sum(self.costs[key] for key in chosen)

    def affordable(self) -> list[Chosen]:
        sets: list[Chosen] = [()]
        for size in range(1, len(self.costs) + 1):
            of_size = [
                chosen
                for chosen in combinations(sorted(self.costs), size)
                if self.cost(chosen) <= EXHAUSTIVE_BUDGET_USD
            ]
            if not of_size:
                break
            sets += of_size
        return sets

    def best(self, budget: float) -> Chosen:
        """The engine's own order: most gain, then lowest cost, then fewest repairs, then ID."""
        return min(
            (chosen for chosen in self.found if self.cost(chosen) <= budget),
            key=lambda chosen: (
                -self.found[chosen].gain,
                self.cost(chosen),
                len(chosen),
                chosen,
            ),
        )

    def grown(self, chosen: Chosen) -> Chosen | None:
        """The set with one more repair, or the pair when no single one helps; best per dollar."""
        before = self.found[chosen]
        left = [key for key in sorted(self.costs) if key not in chosen]
        for size in (1, 2):
            larger = [
                tuple(sorted((*chosen, *added))) for added in combinations(left, size)
            ]
            self.check(larger)
            helpful = [item for item in larger if self.found[item].gain > before.gain]
            if helpful:
                return max(
                    helpful,
                    key=lambda item: (
                        (self.found[item].gain - before.gain)
                        / (self.cost(item) - self.cost(chosen))
                    ),
                )
        return None

    def plans(self) -> list[Chosen]:
        """The best set at every budget up to the limit, then that set grown step by step."""
        sets = self.affordable()
        self.check(sets)
        budgets = sorted({self.cost(chosen) for chosen in sets})
        plans = list(dict.fromkeys(self.best(budget) for budget in budgets))
        while len(plans[-1]) < LONGEST_PLAN and (larger := self.grown(plans[-1])):
            plans.append(larger)
        # What each plan would lose without one or two of its repairs explains why it has them.
        self.check(
            _without(chosen, *removed)
            for chosen in plans
            for size in (1, 2)
            for removed in combinations(chosen, size)
        )
        return plans


def _trip_ends(pilot: PilotNetwork, opened: list[Trip]) -> tuple[list[str], list[str]]:
    """The homes and named places the plans connect most; with none, a few short everyday trips."""
    instance, names = pilot.network.instance, pilot.destination_names
    named = {d.id: d for d in instance.destinations if names.get(d.id)}
    trips = [(o, d) for profile, o, d in opened if profile == WHEELCHAIR and d in named]
    if not trips:
        trips = _short_trips(instance, set(named))
    # Ties are common, so order by ID too: the same database always gives the same file.
    trips.sort()
    starts = [
        key for key, _ in Counter(start for start, _ in trips).most_common(STARTS)
    ]
    ends: list[str] = []
    for place, _ in Counter(
        end for start, end in trips if start in starts
    ).most_common():
        same = sum(named[item].category == named[place].category for item in ends)
        used = {names[item] for item in ends}
        if len(ends) < ENDS and same < ENDS_PER_CATEGORY and names[place] not in used:
            ends.append(place)
    return starts, ends


def _short_trips(instance: ProblemInstance, places: set[str]) -> list[tuple[str, str]]:
    graph = build_graph(
        if_the_map_is_right(instance),
        WHEELCHAIR,
        directed=False,
        present_barrier_ids=None,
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
        self.barriers = {
            barrier.id: i for i, barrier in enumerate(self.instance.barriers)
        }
        self.repairs = {repair.id: i for i, repair in enumerate(self.instance.repairs)}
        self.places = {item.id: i for i, item in enumerate(self.instance.destinations)}
        self.shapes: dict[int, list[list[float]]] = {}

    def network(self) -> dict[str, object]:
        view = _network_view(
            self.pilot.network, self.pilot.destination_names, self.pilot.cost_sources
        )
        at = self.pilot.coordinates
        sources = list(dict.fromkeys(s for r in view.repairs for s in r.cost_sources))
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
                [
                    [self.barriers[b] for b in r.barrier_ids],
                    r.cost,
                    r.cost_low,
                    r.cost_high,
                    [sources.index(source) for source in r.cost_sources],
                ]
                for r in view.repairs
            ],
            "cost_sources": [source.model_dump() for source in sources],
            "origins": [
                [o.id, self.nodes[o.node_id], o.weight, o.group] for o in view.origins
            ],
            "destinations": [
                [self.nodes[d.node_id], d.category, d.weight, d.name]
                for d in view.destinations
            ],
            "profiles": [profile.model_dump(mode="json") for profile in view.profiles],
        }

    def plan(self, search: _Search, chosen: Chosen) -> dict[str, object]:
        found = search.found[chosen]
        return {
            "cost": found.cost,
            "repairs": [self.repairs[key] for key in chosen],
            "access": found.access,
            "gain": found.gain,
            "gain_by_profile": found.gain_by_profile,
            "gain_by_group": found.gain_by_group,
            "is_proven": search.cost(chosen) <= EXHAUSTIVE_BUDGET_USD,
            "reasons": [self.reason(search, chosen, key) for key in chosen],
        }

    def reason(self, search: _Search, chosen: Chosen, key: str) -> list[object]:
        """[what is lost without it, who loses it, kinds of place, repairs it depends on]."""
        full, less = search.found[chosen], search.found[_without(chosen, key)]
        categories = {item.id: item.category for item in self.instance.destinations}

        def loss(removed: str, *also: str) -> float:
            return (
                search.found[_without(chosen, *also)].access
                - search.found[_without(chosen, removed, *also)].access
            )

        return [
            loss(key),
            sorted(
                p
                for p, v in full.access_by_profile.items()
                if v > less.access_by_profile[p]
            ),
            sorted({categories[end] for _, _, end in full.opened - less.opened}),
            [
                self.repairs[other]
                for other in chosen
                if other != key and loss(key) > loss(key, other)
            ],
        ]

    def outcome(self, outcome: RouteOutcome, blocking: tuple[str, ...]) -> list[object]:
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
        avoided = [b for b in blocking if b not in on_route] if path else []
        return [
            outcome.status.value,
            outcome.reason.value if outcome.reason else None,
            outcome.generalized_cost,
            outcome.distance_m,
            path,
            [self.barriers[barrier.id] for barrier in outcome.barriers_on_route],
            [self.barriers[barrier] for barrier in avoided],
        ]

    def trip(
        self, task: RouteTask, both: tuple[list[RouteComparison], list[RouteComparison]]
    ) -> dict[str, object]:
        """Today's route and the route after each plan; most plans leave most trips unchanged."""
        routes: list[list[object]] = []

        def index(outcome: RouteOutcome, blocking: tuple[str, ...]) -> int:
            route = self.outcome(outcome, blocking)
            if route not in routes:
                routes.append(route)
            return routes.index(route)

        def compared(results: list[RouteComparison]) -> dict[str, object]:
            affecting = results[0].affecting_barriers
            blocking = tuple(
                barrier.id for barrier in affecting if barrier.blocks_profile
            )
            return {
                "threshold_m": results[0].threshold_m,
                "affecting": [self.barriers[barrier.id] for barrier in affecting],
                "current": index(results[0].current, blocking),
                "after": [index(item.after_repairs, blocking) for item in results],
            }

        street, reach = both
        return {
            "start": task.origin,
            "end": self.places[task.destination],
            "profile": task.profile,
            "street": compared(street),
            "reach": compared(reach),
            "routes": routes,
            "limitations": reach[0].limitations,
        }


def export(city: str) -> dict[str, object]:
    dataset, pilot = _load(city)
    # Stairs always count as present; only a report can be confirmed by someone.
    if any(
        b.presence_prob == 1 and b.type != STEPS_TYPE
        for b in pilot.network.instance.barriers
    ):
        # The file has no place for a barrier someone has confirmed; the website reads all as unverified.
        raise SystemExit(
            f"{city} has confirmed barriers, which a saved plan cannot show."
        )
    exporter = _Exporter(dataset, pilot)
    instance = if_the_map_is_right(pilot.network.instance)
    networks = (pilot.network.instance, instance)
    with ProcessPoolExecutor(
        WORKERS, get_context("fork"), _start_worker, networks
    ) as pool:
        search = _Search(instance, pool)
        plans = search.plans()
        everything = tuple(sorted(search.costs))
        search.check([everything])
        for chosen in plans:
            print(
                city, search.cost(chosen), search.found[chosen].gain, chosen, flush=True
            )
        # A trip counts once for every plan that opens it, so the ones opened early come first.
        opened = [trip for chosen in plans for trip in search.found[chosen].opened]
        starts, ends = _trip_ends(pilot, opened)
        tasks = [
            RouteTask(start, end, profile.id, tuple(plans))
            for start, end, profile in product(starts, ends, instance.profiles)
        ]
        trips = [
            exporter.trip(task, both)
            for task, both in zip(tasks, pool.map(_routes, tasks), strict=True)
        ]
    return {
        "dataset": dataset.value,
        "computed_at": datetime.now(UTC).isoformat(timespec="seconds"),
        "engine_version": ENGINE_VERSION,
        "snapshot_id": network_snapshot_id(replace(pilot.network, instance=instance)),
        "sets_checked": len(search.found),
        "helpful_alone": sum(search.found[(key,)].gain > 0 for key in search.costs),
        "access_before": search.found[()].access,
        "gain_from_every_repair": search.found[everything].gain,
        "cost_perturbation_fraction": COST_PERTURBATION_FRACTION,
        "network": exporter.network(),
        "plans": [
            exporter.plan(search, chosen)
            | {
                "wheelchair_impact": wheelchair_impact(
                    instance, chosen, pilot.clinic_ids
                )
            }
            for chosen in plans
        ],
        "trips": trips,
        "shapes": {str(key): shape for key, shape in sorted(exporter.shapes.items())},
    }


def main() -> None:
    city, folder = sys.argv[1], Path(sys.argv[2])
    folder.mkdir(parents=True, exist_ok=True)
    target = folder / f"{city}.json"
    target.write_text(
        json.dumps(export(city), separators=(",", ":"), ensure_ascii=False)
    )
    print(f"{target}: {target.stat().st_size / 1024:.0f} KB")


if __name__ == "__main__":
    main()
