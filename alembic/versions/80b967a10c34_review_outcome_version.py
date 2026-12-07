"""Record the outcome and exact resulting version of each completed review."""

import sqlalchemy as sa
from alembic import op

revision = "80b967a10c34"
down_revision = "4f2c9a8d1e70"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("human_reviews", sa.Column("result_version_id", sa.Uuid(), nullable=True))
    op.add_column("human_reviews", sa.Column("outcome", sa.String(20), nullable=True))


def downgrade() -> None:
    op.drop_column("human_reviews", "outcome")
    op.drop_column("human_reviews", "result_version_id")
