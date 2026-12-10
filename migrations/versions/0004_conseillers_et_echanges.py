"""conseillers, échanges client-conseiller, conversations du personnel

Revision ID: 0004
Revises: 0003
Create Date: 2026-12-10 10:00:00

* le rôle ``conseiller`` revient : l'administrateur crée les comptes des conseillers ;
* table ``echange_conseiller`` : messages échangés entre le client et le conseiller
  d'un dossier d'escalade ;
* ``conversation.staff_id`` : conversations de l'assistant d'un membre du personnel.

"""

from __future__ import annotations

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0004"
down_revision: str | None = "0003"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    with op.batch_alter_table("utilisateur") as batch:
        batch.drop_constraint("ck_utilisateur_role", type_="check")
        batch.create_check_constraint("ck_utilisateur_role", "role IN ('admin', 'conseiller')")
    with op.batch_alter_table("conversation") as batch:
        batch.add_column(sa.Column("staff_id", sa.Uuid(), nullable=True))
        batch.create_foreign_key(
            op.f("fk_conversation_staff_id_utilisateur"),
            "utilisateur",
            ["staff_id"],
            ["id"],
            ondelete="CASCADE",
        )
        batch.create_index(op.f("ix_conversation_staff_id"), ["staff_id"])
    op.create_table(
        "echange_conseiller",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("escalation_id", sa.Uuid(), nullable=False),
        sa.Column("author", sa.String(length=16), nullable=False),
        sa.Column("advisor_id", sa.Uuid(), nullable=True),
        sa.Column("text", sa.Text(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.CheckConstraint(
            "author IN ('client', 'conseiller')", name=op.f("ck_echange_conseiller_author")
        ),
        sa.ForeignKeyConstraint(
            ["escalation_id"],
            ["escalade.id"],
            name=op.f("fk_echange_conseiller_escalation_id_escalade"),
            ondelete="CASCADE",
        ),
        sa.ForeignKeyConstraint(
            ["advisor_id"],
            ["utilisateur.id"],
            name=op.f("fk_echange_conseiller_advisor_id_utilisateur"),
            ondelete="SET NULL",
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_echange_conseiller")),
    )
    op.create_index(
        op.f("ix_echange_conseiller_escalation_id"), "echange_conseiller", ["escalation_id"]
    )


def downgrade() -> None:
    op.drop_index(op.f("ix_echange_conseiller_escalation_id"), table_name="echange_conseiller")
    op.drop_table("echange_conseiller")
    with op.batch_alter_table("conversation") as batch:
        batch.drop_index(op.f("ix_conversation_staff_id"))
        batch.drop_constraint(op.f("fk_conversation_staff_id_utilisateur"), type_="foreignkey")
        batch.drop_column("staff_id")
    op.execute(sa.text("DELETE FROM utilisateur WHERE role = 'conseiller'"))
    with op.batch_alter_table("utilisateur") as batch:
        batch.drop_constraint("ck_utilisateur_role", type_="check")
        batch.create_check_constraint("ck_utilisateur_role", "role IN ('admin')")
