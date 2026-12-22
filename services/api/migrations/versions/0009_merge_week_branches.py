"""Join the equity-anchor and photo-report migrations, written in parallel."""

revision = "0009_merge_week_branches"
down_revision = ("0008_equity_anchor", "0008_photo_reports")
branch_labels = None
depends_on = None


def upgrade() -> None:
    """Nothing to change: both parents already did."""


def downgrade() -> None:
    """Nothing to undo."""
