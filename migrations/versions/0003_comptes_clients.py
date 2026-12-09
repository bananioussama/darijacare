"""comptes clients ; personnel réduit aux administrateurs

Revision ID: 0003
Revises: 0002
Create Date: 2026-12-08 23:30:00

* table ``client`` (comptes créés par les clients) et ``conversation.client_id`` ;
* les rôles conseiller et ML / data sont supprimés : seuls les administrateurs restent.
  Les escalades prises par un compte supprimé sont détachées (``advisor_id`` à NULL).

"""

from __future__ import annotations

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0003"
down_revision: str | None = "0002"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "client",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("username", sa.String(length=64), nullable=False),
        sa.Column("password_hash", sa.String(length=255), nullable=False),
        sa.Column("active", sa.Boolean(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_client")),
        sa.UniqueConstraint("username", name=op.f("uq_client_username")),
    )
    with op.batch_alter_table("conversation") as batch:
        batch.add_column(sa.Column("client_id", sa.Uuid(), nullable=True))
        batch.create_foreign_key(
            op.f("fk_conversation_client_id_client"),
            "client",
            ["client_id"],
            ["id"],
            ondelete="CASCADE",
        )
        batch.create_index(op.f("ix_conversation_client_id"), ["client_id"])

    staff = sa.table("utilisateur", sa.column("id", sa.Uuid()), sa.column("role", sa.String()))
    escalade = sa.table("escalade", sa.column("advisor_id", sa.Uuid()))
    removed = sa.select(staff.c.id).where(staff.c.role != "admin")
    op.execute(escalade.update().where(escalade.c.advisor_id.in_(removed)).values(advisor_id=None))
    op.execute(staff.delete().where(staff.c.role != "admin"))
    with op.batch_alter_table("utilisateur") as batch:
        batch.drop_constraint("ck_utilisateur_role", type_="check")
        batch.create_check_constraint("ck_utilisateur_role", "role IN ('admin')")


def downgrade() -> None:
    with op.batch_alter_table("utilisateur") as batch:
        batch.drop_constraint("ck_utilisateur_role", type_="check")
        batch.create_check_constraint(
            "ck_utilisateur_role", "role IN ('conseiller', 'ml', 'admin')"
        )
    with op.batch_alter_table("conversation") as batch:
        batch.drop_index(op.f("ix_conversation_client_id"))
        batch.drop_constraint(op.f("fk_conversation_client_id_client"), type_="foreignkey")
        batch.drop_column("client_id")
    op.drop_table("client")
