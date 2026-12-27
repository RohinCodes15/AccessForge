from dataclasses import replace
from itertools import combinations
from unittest.mock import patch

import pytest

from accessforge_engine.contract import SolveParams
from accessforge_engine.evaluation import EvaluationMetrics, evaluate
from accessforge_engine.optimization import _Run, greedy_with_deadline
from accessforge_engine.synthetic import SyntheticConfig, generate_network
from test_evaluation import corridor, params as solve_params


def test_deadline_returns_the_best_completed_evaluation() -> None:
    instance = generate_network(
        SyntheticConfig(
            width=4, height=3, barrier_count=8, cost_min=1, cost_max=1, threshold_m=100
        ),
        seed=1,
    ).instance
    params = SolveParams(2, "B3", 1, 1, None, 5)
    original = _Run.evaluate
    evaluated: list[tuple[tuple[str, ...], EvaluationMetrics]] = []

    def evaluate_then_timeout(run: _Run, ids: tuple[str, ...]) -> EvaluationMetrics:
        if len(evaluated) == 3:
            raise TimeoutError
        metrics = original(run, ids)
        evaluated.append((ids, metrics))
        return metrics

    with patch.object(_Run, "evaluate", evaluate_then_timeout):
        selected, metrics = greedy_with_deadline(instance, params)

    expected = max(evaluated, key=lambda item: item[1].delta_a_expected)
    assert (selected, metrics) == expected
    assert metrics.budget_feasible


def test_finds_the_pair_when_no_single_repair_helps() -> None:
    selected, metrics = greedy_with_deadline(corridor(), solve_params(budget=2))

    assert selected == ("a", "b")
    assert metrics.delta_a_expected == 6


def test_never_picks_a_pair_the_budget_cannot_pay_for() -> None:
    selected, metrics = greedy_with_deadline(corridor(), solve_params(budget=1))

    assert selected == ()
    assert metrics.total_cost == 0


@pytest.mark.parametrize("seed", range(12))
def test_stops_only_when_no_affordable_repair_or_pair_helps(seed: int) -> None:
    instance = generate_network(
        SyntheticConfig(
            width=5, height=4, barrier_count=10, cost_min=1, cost_max=3, threshold_m=300
        ),
        seed=seed,
    ).instance
    params = SolveParams(7, "greedy", 1, 1, None, 30)

    selected, metrics = greedy_with_deadline(instance, params)

    left = [repair.id for repair in instance.repairs if repair.id not in selected]
    larger = (
        evaluate(instance, (*selected, *added), params)
        for size in (1, 2)
        for added in combinations(left, size)
    )
    assert metrics.budget_feasible
    assert not any(
        plan.budget_feasible and plan.delta_a_expected > metrics.delta_a_expected
        for plan in larger
    )


def test_a_deadline_during_the_pair_search_keeps_the_plan_so_far() -> None:
    selected, metrics = greedy_with_deadline(
        corridor(), replace(solve_params(budget=2), time_limit_s=30)
    )
    original = _Run.evaluate

    def no_pairs_in_time(run: _Run, ids: tuple[str, ...]) -> EvaluationMetrics:
        if len(ids) > 1:
            raise TimeoutError
        return original(run, ids)

    with patch.object(_Run, "evaluate", no_pairs_in_time):
        cut_short, _ = greedy_with_deadline(corridor(), solve_params(budget=2))

    assert selected == ("a", "b") and metrics.budget_feasible
    assert cut_short == ()


def test_a_known_before_changes_nothing_but_the_work() -> None:
    instance, params = corridor(), solve_params(budget=2)
    before = evaluate(instance, (), params).before

    for ids in ((), ("a",), ("a", "b")):
        assert evaluate(instance, ids, params, known_before=before) == evaluate(
            instance, ids, params
        )
