from unittest.mock import patch

from accessforge_engine.contract import SolveParams
from accessforge_engine.evaluation import EvaluationMetrics
from accessforge_engine.optimization import _Run, greedy_with_deadline
from accessforge_engine.synthetic import SyntheticConfig, generate_network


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
