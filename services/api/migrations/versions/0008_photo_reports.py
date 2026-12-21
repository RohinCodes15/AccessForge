"""Add reviewer-only report photos and browser-suggested barrier classifications."""

import sqlalchemy as sa
from alembic import op

revision = "0008_photo_reports"
down_revision = "0007_repair_tracking"
branch_labels = None
depends_on = None

SUGGESTED_BARRIER_TYPE = sa.Enum(
    "missing_curb_ramp",
    "surface_problem",
    "obstruction",
    "no_sidewalk",
    "steep_slope",
    name="suggested_barrier_type",
    native_enum=False,
    create_constraint=True,
)


def upgrade() -> None:
    op.create_table(
        "report_photo",
        sa.Column(
            "id",
            sa.Uuid(),
            primary_key=True,
            server_default=sa.text("gen_random_uuid()"),
        ),
        sa.Column(
            "report_id",
            sa.Uuid(),
            sa.ForeignKey("report.id", ondelete="RESTRICT"),
            nullable=False,
        ),
        sa.Column("media_type", sa.String(32), nullable=False),
        sa.Column("width", sa.SmallInteger(), nullable=False),
        sa.Column("height", sa.SmallInteger(), nullable=False),
        sa.Column("image_bytes", sa.LargeBinary(), nullable=False),
        sa.Column("suggested_type", SUGGESTED_BARRIER_TYPE, nullable=False),
        sa.Column("suggested_severity", sa.SmallInteger(), nullable=False),
        sa.Column("suggested_confidence", sa.Float(), nullable=False),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.func.now(),
        ),
        sa.CheckConstraint(
            "media_type = 'image/jpeg'",
            name="ck_report_photo_media_type",
        ),
        sa.CheckConstraint(
            "width BETWEEN 1 AND 1280 AND height BETWEEN 1 AND 1280",
            name="ck_report_photo_dimensions",
        ),
        sa.CheckConstraint(
            "octet_length(image_bytes) BETWEEN 1 AND 5242880",
            name="ck_report_photo_bytes",
        ),
        sa.CheckConstraint(
            "suggested_severity BETWEEN 1 AND 5",
            name="ck_report_photo_suggested_severity",
        ),
        sa.CheckConstraint(
            "suggested_confidence BETWEEN 0 AND 1",
            name="ck_report_photo_suggested_confidence",
        ),
    )
    op.create_index(
        "ix_report_photo_report_id",
        "report_photo",
        ["report_id"],
        unique=True,
    )


def downgrade() -> None:
    op.drop_table("report_photo")
