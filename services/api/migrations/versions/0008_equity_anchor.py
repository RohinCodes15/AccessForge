"""Mark destinations eligible for the repair proximity policy."""

import sqlalchemy as sa
from alembic import op

revision = "0008_equity_anchor"
down_revision = "0007_repair_tracking"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column(
        "destination",
        sa.Column(
            "equity_anchor", sa.Boolean(), nullable=False, server_default=sa.false()
        ),
    )
    op.execute(
        "CREATE INDEX ix_destination_equity_geography "
        "ON destination USING gist ((geom::geography)) WHERE equity_anchor"
    )


def downgrade() -> None:
    op.drop_index("ix_destination_equity_geography", table_name="destination")
    op.drop_column("destination", "equity_anchor")
