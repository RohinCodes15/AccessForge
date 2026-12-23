import pytest

from accessforge_engine.contract import Barrier
from accessforge_engine.repair_pricing import price_repair


@pytest.mark.parametrize(
    ("kind", "severity", "expected"),
    [
        ("missing_curb_ramp", 3, (2200, 4436, 25000)),
        ("no_sidewalk", 3, (250, 417, 711)),
        ("surface_problem", 3, (250, 417, 711)),
        ("surface_problem", 4, (250, 417, 711)),
    ],
)
def test_antigravity_ranges_preserve_all_tier_sources(
    kind: str, severity: int, expected: tuple[int, int, int]
) -> None:
    price = price_repair(Barrier("barrier", None, "node", kind, severity, 1))
    repair = price.repair

    assert (repair.cost_low, repair.cost, repair.cost_high) == expected
    assert {source.tier for source in price.sources} == {"low", "typical", "high"}
    assert all(
        source.name and source.url.startswith("https://") for source in price.sources
    )


@pytest.mark.parametrize(
    ("kind", "severity", "tags", "expected"),
    [
        ("surface_problem", 3, ("height difference",), 99),
        ("surface_problem", 3, ("height difference", "very broken"), 417),
        ("surface_problem", 3, ("cracks",), 417),
        ("surface_problem", 4, ("height difference",), 417),
        ("obstruction", 3, ("pole",), 6375),
        ("obstruction", 3, ("sign",), 170),
        ("obstruction", 3, ("vegetation",), 170),
        ("obstruction", 3, ("trash/recycling can",), 170),
        ("obstruction", 3, ("height difference",), 99),
        ("obstruction", 3, ("fire hydrant",), 1408),
        ("obstruction", 3, (), 1408),
        ("missing_curb_ramp", 3, ("pole",), 4436),
    ],
)
def test_price_follows_type_severity_and_tags(
    kind: str, severity: int, tags: tuple[str, ...], expected: int
) -> None:
    price = price_repair(Barrier("barrier", None, "node", kind, severity, 1), tags)

    assert price.repair.cost == expected
    assert {source.tier for source in price.sources} == {"low", "typical", "high"}
