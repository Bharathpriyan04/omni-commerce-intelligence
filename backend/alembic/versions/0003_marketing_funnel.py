"""Marketing funnel tables (Olist marketing qualified leads and closed deals).

Revision ID: 0003_marketing_funnel
Revises: 0002_analytics_mview
Create Date: 2026-12-13

"""
from __future__ import annotations

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = "0003_marketing_funnel"
down_revision: Union[str, Sequence[str], None] = "0002_analytics_mview"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "marketing_leads",
        sa.Column("mql_id", sa.String(length=64), nullable=False),
        sa.Column("first_contact_date", sa.DateTime(timezone=True), nullable=False),
        sa.Column("landing_page_id", sa.String(length=64), nullable=False),
        sa.Column("origin", sa.String(length=64), nullable=True),
        sa.PrimaryKeyConstraint("mql_id"),
    )
    op.create_index("ix_marketing_leads_first_contact_date", "marketing_leads", ["first_contact_date"])
    op.create_index("ix_marketing_leads_origin", "marketing_leads", ["origin"])

    op.create_table(
        "closed_deals",
        sa.Column("mql_id", sa.String(length=64), nullable=False),
        sa.Column("seller_id", sa.String(length=64), nullable=False),
        sa.Column("sdr_id", sa.String(length=64), nullable=False),
        sa.Column("sr_id", sa.String(length=64), nullable=False),
        sa.Column("won_date", sa.DateTime(timezone=True), nullable=False),
        sa.Column("business_segment", sa.String(length=64), nullable=True),
        sa.Column("lead_type", sa.String(length=64), nullable=True),
        sa.Column("lead_behaviour_profile", sa.String(length=64), nullable=True),
        sa.Column("has_company", sa.Boolean(), nullable=True),
        sa.Column("has_gtin", sa.Boolean(), nullable=True),
        sa.Column("average_stock", sa.String(length=32), nullable=True),
        sa.Column("business_type", sa.String(length=64), nullable=True),
        sa.Column("declared_product_catalog_size", sa.Float(), nullable=True),
        sa.Column("declared_monthly_revenue", sa.Numeric(16, 2), nullable=True),
        sa.ForeignKeyConstraint(["mql_id"], ["marketing_leads.mql_id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("mql_id"),
        sa.UniqueConstraint("seller_id"),
    )
    op.create_index("ix_closed_deals_seller_id", "closed_deals", ["seller_id"])
    op.create_index("ix_closed_deals_won_date", "closed_deals", ["won_date"])
    op.create_index("ix_closed_deals_business_segment", "closed_deals", ["business_segment"])


def downgrade() -> None:
    op.drop_table("closed_deals")
    op.drop_table("marketing_leads")
