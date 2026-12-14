"""Second migration — add an optional username to users.

Revision ID: 0002
Revises: 0001
Adds: users.username (unique, nullable) so sign-in accepts an email
or a handle such as "@Tahir123".
"""

import sqlalchemy as sa

from alembic import op

# revision identifiers, used by Alembic.
revision = "0002"
down_revision = "0001"
branch_labels = None
depends_on = None


def upgrade() -> None:
    # Batch mode: SQLite cannot ALTER a table to add a constraint, so
    # the table is copied-and-moved on SQLite; Postgres uses plain ALTER.
    with op.batch_alter_table("users", recreate="always") as batch_op:
        batch_op.add_column(sa.Column("username", sa.String(length=64), nullable=True))
        batch_op.create_unique_constraint("uq_users_username", ["username"])


def downgrade() -> None:
    with op.batch_alter_table("users", recreate="always") as batch_op:
        batch_op.drop_constraint("uq_users_username", type_="unique")
        batch_op.drop_column("username")
