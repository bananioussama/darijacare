// Échange entre le client et le conseiller d'un dossier. Le côté droit est celui de la
// personne qui lit (le client dans son espace, le conseiller dans ses demandes) ;
// l'administrateur voit le client à gauche et le conseiller à droite.
import type { AdvisorCase, ExchangeOut } from "../api/types";
import { formatDate, STATUS_LABELS } from "../lib/labels";
import { StatusPill } from "./Badges";
import { Icon } from "./Icons";

export function caseLine(c: AdvisorCase): string {
  if (c.status === "nouveau") return "En attente d'un conseiller";
  if (c.status === "en_cours") return `Pris en charge par ${c.advisor ?? "un conseiller"}`;
  return `${STATUS_LABELS.cloture}${c.closed_at ? ` le ${formatDate(c.closed_at)}` : ""}`;
}

export function ExchangeList({
  messages,
  right,
  empty,
}: {
  messages: ExchangeOut[];
  right: "client" | "conseiller";
  empty: string;
}) {
  if (messages.length === 0) return <p className="text-sm text-texte-2">{empty}</p>;
  return (
    <ol className="space-y-3">
      {messages.map((m) => {
        const mine = m.author === right;
        return (
          <li key={m.id} className={`flex ${mine ? "justify-end" : "justify-start"}`}>
            <div className="max-w-[85%] lg:max-w-[75%]">
              <p
                className={`mb-1 text-xs text-texte-2 ${mine ? "text-end" : "text-start"}`}
                dir="ltr"
              >
                {m.author === "conseiller" ? `Conseiller · ${m.advisor ?? "—"}` : "Client"} ·{" "}
                {formatDate(m.created_at)}
              </p>
              <p
                dir="auto"
                className={`whitespace-pre-wrap rounded-2xl px-4 py-3 leading-relaxed ${
                  mine
                    ? "rounded-ee-md bg-linear-to-br from-vif to-profond text-white"
                    : "rounded-es-md border border-bord bg-white text-texte"
                }`}
              >
                {m.text}
              </p>
            </div>
          </li>
        );
      })}
    </ol>
  );
}

/** Encadré « Échange avec un conseiller » : dossier, état et messages. */
export default function AdvisorThread({
  advisorCase,
  messages,
  right,
}: {
  advisorCase: AdvisorCase;
  messages: ExchangeOut[];
  right: "client" | "conseiller";
}) {
  return (
    <section
      className="carte apparition overflow-hidden border-vif/30"
      aria-labelledby="titre-echange"
    >
      <header className="flex flex-wrap items-center justify-between gap-2 border-b border-bord bg-lavande/60 px-4 py-3">
        <h2 id="titre-echange" className="flex items-center gap-2 font-semibold text-profond">
          <Icon name="headset" className="size-5" />
          Échange avec un conseiller
        </h2>
        <span className="flex flex-wrap items-center gap-2 text-sm text-texte-2">
          <span dir="ltr">Dossier {advisorCase.case_number}</span>
          <StatusPill status={advisorCase.status} />
        </span>
      </header>
      <div className="space-y-3 p-4">
        <p className="text-sm text-texte-2">{caseLine(advisorCase)}.</p>
        <ExchangeList
          messages={messages}
          right={right}
          empty={
            advisorCase.status === "cloture"
              ? "Aucun message n'a été échangé."
              : "Un conseiller va vous répondre ici. Vous pouvez déjà lui écrire."
          }
        />
      </div>
    </section>
  );
}
