from conftest import AREA, node, way

from accessforge_ingest.export_network import export_network


def test_exports_walk_geometry_and_linked_osm_destination() -> None:
    data = export_network(
        "dc",
        AREA,
        [
            node(1, 37.001, -121.999, kerb="raised"),
            node(2, 37.002, -121.999),
            node(3, 37.003, -121.999, amenity="clinic", name="Clinic"),
            way(10, [1, 2, 3], highway="footway"),
        ],
    )

    assert len(data["edges"]) == 1
    assert len(data["edges"][0]["geometry"]) == 3
    assert data["destinations"][0]["node"] == "3"
    assert data["raised_kerbs"] == ["1"]
    assert data["license"] == "ODbL-1.0"
