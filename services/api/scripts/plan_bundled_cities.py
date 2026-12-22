"""Works out the repair plans the API serves for the cities it reads from data/networks.

Usage, from services/api, after the barriers, the network or the engine changes:
  uv run python scripts/plan_bundled_cities.py chicago ../../data/plans

A web request has seconds; checking every repair of a city takes minutes. Every mapped barrier
counts as present: the question is "if the map is right". At each budget the plan grows by the
repair that adds the most modeled access per dollar, or by all repairs of one street segment when
those only help together. The engine's evaluate() scores every candidate. The plans are not proven
best, and every number is a modeled estimate.
"""

import json
import sys
from collections import defaultdict
from dataclasses import replace
from math import inf
from pathlib import Path

import networkx as nx
from accessforge_engine import SolveParams, evaluate
from accessforge_engine.graph import build_graph
from accessforge_engine.optimization import PRIORITY_REPAIR_MULTIPLIER

from accessforge_api.bundled_network import load_bundled_network
from accessforge_api.mapped_barriers import with_mapped_barriers
from accessforge_api.planning_adapter import (
    DEMO_SEED,
    if_the_map_is_right,
    network_snapshot_id,
)

MAX_BUDGET_USD = 10_000
# The website's slider moves in these steps.
BUDGET_STEP_USD = 250
TIME_LIMIT_S = 1_800.0
WHEELCHAIR = "wheelchair"

Chosen = frozenset[str]


class _Search:
    def __init__(self, slug: str) -> None:
        bundled = load_bundled_network(slug)
        if bundled is None:
            raise SystemExit(f"No network is bundled for {slug}.")
        self.pilot = with_mapped_barriers(bundled, slug)
        instance = if_the_map_is_right(self.pilot.network.instance)
        # Repairs change nothing for the other profiles, so only this one needs scoring.
        self.instance = replace(
            instance, profiles=tuple(p for p in instance.profiles if p.id == WHEELCHAIR)
        )
        self.limit = self.instance.profiles[0].threshold_m or inf
        self.costs = {r.id: float(r.cost) for r in instance.repairs}
        self.barrier = {b.id: b for b in instance.barriers}
        self.fixes = {r.id: r.barrier_ids for r in instance.repairs}
        self.edges = {e.id: e for e in instance.edges}
        by_edge: dict[str, list[str]] = defaultdict(list)
        for key, fixed in self.fixes.items():
            edge_id = self.barrier[fixed[0]].edge_id
            if edge_id is not None:
                by_edge[edge_id].append(key)
        self.groups = [frozenset([key]) for key in sorted(self.costs)] + [
            frozenset(keys) for _, keys in sorted(by_edge.items()) if len(keys) > 1
        ]
        self.gains: dict[Chosen, float] = {}
        self.reach: dict[Chosen, list[dict[str, float]]] = {}

    def cost(self, chosen: Chosen) -> float:
        return sum(self.costs[key] for key in chosen)

    def gain(self, chosen: Chosen) -> float:
        if chosen not in self.gains:
            everything = sum(self.costs.values())
            params = SolveParams(everything, "B3", 1, DEMO_SEED, None, TIME_LIMIT_S)
            found = evaluate(self.instance, tuple(sorted(chosen)), params)
            self.gains[chosen] = found.delta_a_expected
        return self.gains[chosen]

    def _distances(self, chosen: Chosen) -> list[dict[str, float]]:
        """How far each home gets once `chosen` is repaired."""
        if chosen not in self.reach:
            gone = {b for key in chosen for b in self.fixes[key]}
            graph = build_graph(
                self.instance,
                WHEELCHAIR,
                directed=False,
                present_barrier_ids=frozenset(self.barrier.keys() - gone),
            )
            self.reach[chosen] = [
                nx.single_source_dijkstra_path_length(
                    graph, node, cutoff=self.limit, weight="weight"
                )
                for node in {o.node_id for o in self.instance.origins}
            ]
        return self.reach[chosen]

    def can_help(self, chosen: Chosen, group: Chosen) -> bool:
        """False only when no home would get anywhere sooner through the repaired segment."""
        for key in group:
            edge = self.edges.get(self.barrier[self.fixes[key][0]].edge_id or "")
            if edge is None:
                return True  # A corner touches several segments: let evaluate() decide.
            for far in self._distances(chosen):
                a, b = far.get(edge.u, inf), far.get(edge.v, inf)
                through = min(a, b) + edge.length_m
                if through <= self.limit and through < max(a, b):
                    return True
        return False

    def best_group(
        self, chosen: Chosen, budget: float, priority: frozenset[str]
    ) -> Chosen | None:
        best, best_ratio = None, 0.0
        for group in self.groups:
            added = group - chosen
            if (
                not added
                or self.cost(chosen | added) > budget
                or not self.can_help(chosen, added)
            ):
                continue
            ratio = (self.gain(chosen | added) - self.gain(chosen)) / self.cost(added)
            if added <= priority:
                ratio *= PRIORITY_REPAIR_MULTIPLIER
            if ratio > best_ratio:
                best, best_ratio = added, ratio
        return best

    def plans(self, priority: frozenset[str]) -> list[dict[str, object]]:
        """The plan at each budget, listed only where it gets better."""
        found: list[dict[str, object]] = []
        best: Chosen = frozenset()
        for budget in range(BUDGET_STEP_USD, MAX_BUDGET_USD + 1, BUDGET_STEP_USD):
            chosen: Chosen = frozenset()
            while added := self.best_group(chosen, budget, priority):
                chosen |= added
            if self.gain(chosen) > self.gain(best):
                best = chosen
                found.append({"budget": budget, "repair_ids": sorted(chosen)})
        return found


def main() -> None:
    slug, folder = sys.argv[1], Path(sys.argv[2])
    search = _Search(slug)
    weighted = search.plans(search.pilot.priority_repair_ids)
    plans = {
        "city": slug,
        "snapshot_id": network_snapshot_id(search.pilot.network),
        "weighted": weighted,
        "unweighted": search.plans(frozenset()),
    }
    folder.mkdir(parents=True, exist_ok=True)
    (folder / f"{slug}.json").write_text(json.dumps(plans, indent=1) + "\n")
    last = frozenset(weighted[-1]["repair_ids"]) if weighted else frozenset()  # type: ignore[call-overload]
    print(
        f"{slug}: {len(last)} of {len(search.costs)} repairs at ${MAX_BUDGET_USD:,}, "
        f"${search.cost(last):,.0f}, gain {search.gain(last)}, {len(weighted)} plans, "
        f"{len(search.gains)} sets checked"
    )


if __name__ == "__main__":
    main()
