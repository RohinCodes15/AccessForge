"""Small-instance exhaustive reference and fully recomputed single-repair greedy."""

from collections.abc import Iterator, Mapping
from dataclasses import dataclass, replace
from fractions import Fraction
from itertools import combinations
from math import fsum, inf
from sys import float_info
from time import monotonic

from .contract import Explanation, ProblemInstance, SolveParams, SolveResult
from .evaluation import Accessibility, EvaluationMetrics, evaluate
from .validation import InvalidInstanceError

ENGINE_VERSION = "0.1.0"
MAX_EXHAUSTIVE_REPAIRS = 20
COST_PERTURBATION_FRACTION = 0.30
EXHAUSTIVE_METHOD = "exhaustive"
GREEDY_METHODS = frozenset({"B3", "greedy"})
PRIORITY_REPAIR_MULTIPLIER = 2


@dataclass(frozen=True)
class _Run:
    instance: ProblemInstance
    params: SolveParams
    directed: bool
    deadline: float
    check_during_evaluation: bool = False
    known_before: Accessibility | None = None

    def check_deadline(self) -> None:
        if monotonic() >= self.deadline:
            raise TimeoutError("optimization time limit exceeded; no result returned")

    def evaluate(self, ids: tuple[str, ...]) -> EvaluationMetrics:
        self.check_deadline()
        metrics = evaluate(
            self.instance,
            ids,
            self.params,
            directed=self.directed,
            check_deadline=self.check_deadline
            if self.check_during_evaluation
            else None,
            known_before=self.known_before,
        )
        self.check_deadline()
        return metrics

    def cost(self, ids: tuple[str, ...]) -> float:
        costs = {repair.id: repair.cost for repair in self.instance.repairs}
        try:
            return fsum(costs[key] for key in ids)
        except OverflowError:
            # An overflowing nonnegative sum exceeds every finite budget.
            return inf


def _portfolio_key(
    ids: tuple[str, ...], metrics: EvaluationMetrics
) -> tuple[float, float, int, tuple[str, ...]]:
    return -metrics.delta_a_expected, metrics.total_cost, len(ids), ids


def _exhaustive(run: _Run) -> tuple[str, ...]:
    if len(run.instance.repairs) > MAX_EXHAUSTIVE_REPAIRS:
        raise InvalidInstanceError(
            f"exhaustive supports at most {MAX_EXHAUSTIVE_REPAIRS} repairs"
        )
    ids = tuple(sorted(r.id for r in run.instance.repairs))
    best: tuple[str, ...] = ()
    best_key = _portfolio_key(best, run.evaluate(best))
    for size in range(1, len(ids) + 1):
        for candidate in combinations(ids, size):
            run.check_deadline()
            if run.cost(candidate) > run.params.budget:
                continue
            key = _portfolio_key(candidate, run.evaluate(candidate))
            if key < best_key:
                best, best_key = candidate, key
    return best


def _greedy(run: _Run) -> tuple[str, ...]:
    return _greedy_search(run)[0]


def greedy_with_deadline(
    instance: ProblemInstance,
    params: SolveParams,
    *,
    priority_repair_ids: frozenset[str] = frozenset(),
) -> tuple[tuple[str, ...], EvaluationMetrics]:
    """Return the best evaluated greedy portfolio by the deadline."""
    run = _Run(
        instance,
        params,
        False,
        monotonic() + params.time_limit_s,
        check_during_evaluation=True,
    )
    return _greedy_search(run, bounded=True, priority_repair_ids=priority_repair_ids)


def _greedy_search(
    run: _Run,
    *,
    bounded: bool = False,
    priority_repair_ids: frozenset[str] = frozenset(),
) -> tuple[tuple[str, ...], EvaluationMetrics]:
    selected: tuple[str, ...] = ()
    current = run.evaluate(selected)
    run = replace(run, known_before=current.before)
    costs = {repair.id: repair.cost for repair in run.instance.repairs}
    repairs = sorted(
        run.instance.repairs,
        key=lambda repair: (repair.id not in priority_repair_ids, repair.id),
    )
    while True:
        best: tuple[str, ...] | None = None
        best_priority: tuple[bool, Fraction] | None = None
        best_metrics = current
        for repair in repairs:
            if monotonic() >= run.deadline:
                if bounded:
                    return (
                        (best, best_metrics)
                        if best is not None
                        else (selected, current)
                    )
                raise TimeoutError(
                    "optimization time limit exceeded; no result returned"
                )
            if repair.id in selected:
                continue
            candidate = tuple(sorted((*selected, repair.id)))
            try:
                cost = fsum(costs[key] for key in candidate)
            except OverflowError:
                continue
            if cost > run.params.budget:
                continue
            try:
                metrics = run.evaluate(candidate)
            except TimeoutError:
                if not bounded:
                    raise
                return (best, best_metrics) if best is not None else (selected, current)
            gain = metrics.delta_a_expected - current.delta_a_expected
            if gain <= 0:
                continue
            ratio = (
                Fraction(gain) / Fraction(repair.cost)
                if repair.cost
                else Fraction(gain)
            )
            if repair.id in priority_repair_ids:
                ratio *= PRIORITY_REPAIR_MULTIPLIER
            priority = repair.cost == 0, ratio
            if best_priority is None or priority > best_priority:
                best, best_priority, best_metrics = candidate, priority, metrics
        if best is None and bounded:
            best, best_metrics = _best_pair(run, selected, current, priority_repair_ids)
        if best is None:
            return selected, current
        selected, current = best, best_metrics


def _best_pair(
    run: _Run,
    selected: tuple[str, ...],
    current: EvaluationMetrics,
    priority_repair_ids: frozenset[str],
) -> tuple[tuple[str, ...] | None, EvaluationMetrics]:
    """The affordable pair with the most gain per dollar, for when no single repair helps."""
    costs = {repair.id: repair.cost for repair in run.instance.repairs}
    best: tuple[str, ...] | None = None
    best_ratio = Fraction(0)
    best_metrics = current
    try:
        for pair, metrics in _helpful_pairs(run, selected, current, costs):
            ratio = Fraction(metrics.delta_a_expected - current.delta_a_expected)
            ratio /= (
                Fraction(costs[pair[0]]) + Fraction(costs[pair[1]]) or 1
            )  # Free pair.
            if priority_repair_ids.intersection(pair):
                ratio *= PRIORITY_REPAIR_MULTIPLIER
            if ratio > best_ratio:
                best = tuple(sorted((*selected, *pair)))
                best_ratio, best_metrics = ratio, metrics
    except TimeoutError:
        pass  # The best pair found by the deadline still beats stopping without one.
    return best, best_metrics


def _helpful_pairs(
    run: _Run,
    selected: tuple[str, ...],
    current: EvaluationMetrics,
    costs: Mapping[str, float],
) -> Iterator[tuple[tuple[str, str], EvaluationMetrics]]:
    """Every affordable pair that adds access.

    A repair only removes barriers, so it never takes access away. When repairing a whole group
    adds nothing, no pair inside it can, and one evaluation rules them all out.
    """

    def gain(ids: tuple[str, ...]) -> EvaluationMetrics | None:
        metrics = run.evaluate(tuple(sorted((*selected, *ids))))
        return metrics if metrics.delta_a_expected > current.delta_a_expected else None

    def is_affordable(one: str, other: str) -> bool:
        return run.cost((*selected, one, other)) <= run.params.budget

    def across(
        left: tuple[str, ...], right: tuple[str, ...]
    ) -> Iterator[tuple[tuple[str, str], EvaluationMetrics]]:
        cheapest = min(left, key=costs.__getitem__), min(right, key=costs.__getitem__)
        if not is_affordable(*cheapest) or (metrics := gain(left + right)) is None:
            return
        if len(left) == len(right) == 1:
            yield (left[0], right[0]), metrics
            return
        if len(left) < len(right):
            left, right = right, left
        middle = len(left) // 2
        yield from across(left[:middle], right)
        yield from across(left[middle:], right)

    def within(
        group: tuple[str, ...],
    ) -> Iterator[tuple[tuple[str, str], EvaluationMetrics]]:
        if len(group) < 2 or gain(group) is None:
            return
        middle = len(group) // 2
        yield from across(group[:middle], group[middle:])
        yield from within(group[:middle])
        yield from within(group[middle:])

    yield from within(tuple(key for key in sorted(costs) if key not in selected))


def _search(run: _Run) -> tuple[str, ...]:
    return _exhaustive(run) if run.params.method == EXHAUSTIVE_METHOD else _greedy(run)


def _cost_stability(run: _Run, selected: tuple[str, ...]) -> set[str]:
    stable = set(selected)
    for factor in (1 - COST_PERTURBATION_FRACTION, 1 + COST_PERTURBATION_FRACTION):
        # Uniform cost scaling is equivalent to inverse scaling of the budget.
        # Every representable portfolio cost fits once the scaled budget overflows.
        budget = min(run.params.budget / factor, float_info.max)
        perturbed = replace(run, params=replace(run.params, budget=budget))
        stable.intersection_update(_search(perturbed))
    return stable


def _categories(
    instance: ProblemInstance, full: EvaluationMetrics, without: EvaluationMetrics
) -> tuple[str, ...]:
    profiles = {p.id for p in instance.profiles if p.weight > 0}
    origins = {o.id for o in instance.origins if o.weight > 0}
    destinations = {d.id: d.category for d in instance.destinations if d.weight > 0}
    return tuple(
        sorted(
            {
                destinations[d]
                for (p, o, d), chance in full.after.reachable_probabilities.items()
                if p in profiles
                and o in origins
                and d in destinations
                and chance > without.after.reachable_probabilities.get((p, o, d), 0)
            }
        )
    )


def _partners(
    run: _Run,
    selected: tuple[str, ...],
    repair_id: str,
    loss: float,
    removals: Mapping[str, EvaluationMetrics],
) -> tuple[str, ...]:
    partners = []
    for other in selected:
        if other == repair_id:
            continue
        without_both = run.evaluate(
            tuple(key for key in selected if key not in (repair_id, other))
        )
        conditional_loss = removals[other].after.total - without_both.after.total
        if loss > conditional_loss:
            partners.append(other)
    return tuple(partners)


def _explanations(
    run: _Run, selected: tuple[str, ...], full: EvaluationMetrics
) -> tuple[Explanation, ...]:
    if not selected:
        return ()
    stable = _cost_stability(run, selected)
    removals = {
        key: run.evaluate(tuple(r for r in selected if r != key)) for key in selected
    }
    explanations = []
    for key in selected:
        without = removals[key]
        loss = full.after.total - without.after.total
        profiles = tuple(
            sorted(
                profile
                for profile, value in full.after.by_profile.items()
                if value > without.after.by_profile[profile]
            )
        )
        explanations.append(
            Explanation(
                key,
                loss,
                profiles,
                _categories(run.instance, full, without),
                None,
                _partners(run, selected, key, loss, removals),
                key in stable,
            )
        )
    return tuple(explanations)


def solve(
    instance: ProblemInstance, params: SolveParams, *, directed: bool = False
) -> SolveResult:
    """Optimize fixed-sample modeled gain; return only a completed run.

    Exhaustive search proves optimality for the evaluated sample, not the true
    distribution. Greedy is a baseline without an approximation guarantee.
    Dependencies mean joint access effects; the contract has no prerequisites.
    """
    if params.method != EXHAUSTIVE_METHOD and params.method not in GREEDY_METHODS:
        raise InvalidInstanceError("method must be 'exhaustive', 'B3', or 'greedy'")
    run = _Run(instance, params, directed, monotonic() + params.time_limit_s)
    selected = _search(run)
    metrics = run.evaluate(selected)
    explanations = _explanations(run, selected, metrics)
    run.check_deadline()
    return SolveResult(
        params.method,
        selected,
        metrics.total_cost,
        metrics.delta_a_expected,
        metrics.delta_a_by_profile,
        metrics.delta_a_by_group,
        explanations,
        {
            "optimality_proven": float(params.method == EXHAUSTIVE_METHOD),
            "n_scenarios": float(metrics.n_scenarios),
            "cost_perturbation_fraction": COST_PERTURBATION_FRACTION,
        },
        ENGINE_VERSION,
    )
