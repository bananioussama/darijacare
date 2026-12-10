// Demandes de conseiller (séquence d'escalade, Figure 3). Une seule page, deux vues :
// * conseiller (« Demandes des clients ») : file triée par urgence ou par date, détail,
//   historique avec l'assistant, prise en charge, échange de messages avec le client,
//   clôture avec correction éventuelle de l'intention ;
// * administrateur (« Suivi des demandes ») : la même information en lecture seule, pour
//   suivre ce qui se passe entre les clients et les conseillers.
// La file et le dossier ouvert se relisent toutes les 10 secondes (et avec « Actualiser »).
import { useCallback, useEffect, useState } from "react";

import { ApiError } from "../api/client";
import type { EscalationDetail, EscalationOut } from "../api/types";
import { ExchangeList } from "../components/AdvisorThread";
import { LevelPill, StatusPill } from "../components/Badges";
import Composer from "../components/Composer";
import { Icon } from "../components/Icons";
import IntentSelect, { useIntents } from "../components/IntentSelect";
import { useAuth, useStaffApi } from "../lib/auth";
import { CONTRIBUTION_LABELS, formatDate, pct, SCRIPT_LABELS } from "../lib/labels";
import { useTitle } from "../lib/useTitle";

const REFRESH_MS = 10_000;

type SortOrder = "urgence" | "recentes" | "anciennes";

const SORTS: { value: SortOrder; label: string; heading: string }[] = [
  { value: "urgence", label: "Urgence", heading: "par urgence" },
  { value: "recentes", label: "Récentes", heading: "les plus récentes d'abord" },
  { value: "anciennes", label: "Anciennes", heading: "les plus anciennes d'abord" },
];

const time = (e: EscalationOut): number => new Date(e.created_at).getTime();

/** Urgence : priorité décroissante, puis la plus ancienne d'abord ; sinon par date. */
function sortQueue(queue: EscalationOut[], order: SortOrder): EscalationOut[] {
  return [...queue].sort((a, b) => {
    if (order === "recentes") return time(b) - time(a);
    if (order === "anciennes") return time(a) - time(b);
    return b.priority - a.priority || time(a) - time(b);
  });
}

function message(error: unknown): string {
  return error instanceof ApiError ? error.message : "Erreur inattendue.";
}

function clock(date: Date): string {
  return date.toLocaleTimeString("fr-FR", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

function Info({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="rounded-bouton bg-gris px-3 py-2">
      <dt className="text-xs font-semibold tracking-wide text-texte-2 uppercase">{label}</dt>
      <dd className="mt-0.5 text-sm font-medium text-texte">{children}</dd>
    </div>
  );
}

function Block({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="space-y-2">
      <h3 className="text-sm font-bold tracking-wide text-profond uppercase">{title}</h3>
      {children}
    </section>
  );
}

export default function ConsolePage({ mode }: { mode: "admin" | "conseiller" }) {
  const advisor = mode === "conseiller";
  const pageTitle = advisor ? "Demandes des clients" : "Suivi des demandes";
  useTitle(pageTitle);
  const call = useStaffApi();
  const { user } = useAuth();
  const { intents } = useIntents();
  const [showClosed, setShowClosed] = useState(false);
  const [order, setOrder] = useState<SortOrder>("recentes");
  const [queue, setQueue] = useState<EscalationOut[] | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detail, setDetail] = useState<EscalationDetail | null>(null);
  const [correction, setCorrection] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [refreshedAt, setRefreshedAt] = useState<Date | null>(null);
  const title = (intent: string | null): string =>
    (intent && intents?.find((i) => i.intent === intent)?.titles.fr) || intent || "—";

  const loadQueue = useCallback(async () => {
    const statuses = showClosed ? ["nouveau", "en_cours", "cloture"] : ["nouveau", "en_cours"];
    const query = statuses.map((s) => `status=${s}`).join("&");
    setQueue(await call<EscalationOut[]>(`/escalades?${query}&limit=200`));
  }, [call, showClosed]);

  const loadDetail = useCallback(
    async (id: string) => setDetail(await call<EscalationDetail>(`/escalades/${id}`)),
    [call],
  );

  const refresh = useCallback(async () => {
    try {
      await Promise.all([loadQueue(), selectedId ? loadDetail(selectedId) : Promise.resolve()]);
      setRefreshedAt(new Date());
      setError(null);
    } catch (e) {
      setError(message(e));
    }
  }, [loadQueue, loadDetail, selectedId]);

  // Liste relue à chaque changement du filtre « dossiers clôturés ».
  useEffect(() => {
    setQueue(null);
    loadQueue()
      .then(() => setRefreshedAt(new Date()))
      .catch((e: unknown) => setError(message(e)));
  }, [loadQueue]);

  useEffect(() => {
    setCorrection("");
    if (!selectedId) {
      setDetail(null);
      return;
    }
    loadDetail(selectedId).catch((e: unknown) => setError(message(e)));
  }, [selectedId, loadDetail]);

  useEffect(() => {
    const timer = window.setInterval(() => void refresh(), REFRESH_MS);
    return () => window.clearInterval(timer);
  }, [refresh]);

  async function act(action: "prendre" | "cloturer"): Promise<void> {
    if (!detail) return;
    setBusy(true);
    setError(null);
    try {
      await call(`/escalades/${detail.id}`, {
        method: "PATCH",
        body: { action, corrected_intent: action === "cloturer" && correction ? correction : null },
      });
      await refresh();
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false);
    }
  }

  async function answer(text: string): Promise<void> {
    if (!detail) return;
    setBusy(true);
    setError(null);
    try {
      await call(`/escalades/${detail.id}/echanges`, { method: "POST", body: { text } });
      await refresh();
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false);
    }
  }

  const mine = !!detail && detail.status === "en_cours" && detail.advisor === user?.username;
  const takeable =
    advisor &&
    !!detail &&
    (detail.status === "nouveau" || (detail.status === "en_cours" && !detail.advisor));

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="surtitre">{advisor ? "Espace conseiller" : "Administration"}</p>
          <h1 className="titre-page mt-1">{pageTitle}</h1>
          <p className="mt-1 max-w-2xl text-sm text-texte-2">
            {advisor
              ? "Les demandes « Parler à un conseiller » : prenez un dossier, échangez avec le client, puis clôturez-le."
              : "Vue administrative en lecture seule : les demandes des clients, les réponses des conseillers et l'état de chaque dossier."}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <label className="flex min-h-11 cursor-pointer items-center gap-2 rounded-bouton bg-white px-3 text-sm ring-1 ring-bord">
            <input
              type="checkbox"
              className="size-5 accent-vif"
              checked={showClosed}
              onChange={(event) => setShowClosed(event.target.checked)}
            />
            Afficher les dossiers clôturés
          </label>
          <button type="button" className="bouton-secondaire" onClick={() => void refresh()}>
            <Icon name="refresh" className="size-4" />
            Actualiser
          </button>
        </div>
      </header>
      <p className="text-xs text-texte-2" role="status">
        {queue === null
          ? "Chargement…"
          : `${queue.length} dossier${queue.length > 1 ? "s" : ""}${
              showClosed ? " (clôturés compris)" : " ouverts"
            }${refreshedAt ? ` · actualisé à ${clock(refreshedAt)}` : ""} · mise à jour automatique toutes les 10 s`}
      </p>
      {error && (
        <p className="rounded-bouton bg-[#FDECEC] p-3 text-sm text-[#9B1C1C]" role="alert">
          {error}
        </p>
      )}

      <div className="flex flex-col gap-5 lg:flex-row">
        <section className="carte p-3 lg:w-96 lg:shrink-0" aria-labelledby="titre-file">
          <h2 id="titre-file" className="px-1 font-semibold text-profond">
            Demandes ({SORTS.find((s) => s.value === order)?.heading})
          </h2>
          <div
            role="group"
            aria-label="Trier les demandes"
            className="my-3 flex gap-1 rounded-bouton bg-gris p-1"
          >
            {SORTS.map((s) => (
              <button
                key={s.value}
                type="button"
                aria-pressed={order === s.value}
                className={`min-h-9 flex-1 whitespace-nowrap rounded-[10px] px-2 text-sm font-semibold transition ${
                  order === s.value
                    ? "bg-vif text-white shadow-sm"
                    : "text-texte-2 hover:bg-white hover:text-profond"
                }`}
                onClick={() => setOrder(s.value)}
              >
                {s.label}
              </button>
            ))}
          </div>
          {queue?.length === 0 && (
            <p className="p-2 text-texte-2">
              {showClosed ? "Aucun dossier." : "Aucune demande en attente."}
            </p>
          )}
          <ul className="max-h-[70vh] space-y-2 overflow-y-auto pe-1">
            {queue &&
              sortQueue(queue, order).map((e) => {
                const waiting =
                  e.status === "en_cours" && e.last_exchange_author === "client" && advisor;
                return (
                  <li key={e.id}>
                    <button
                      type="button"
                      aria-current={selectedId === e.id ? "true" : undefined}
                      className={`w-full rounded-bouton p-3 text-start ring-1 transition ${
                        selectedId === e.id
                          ? "bg-lavande ring-vif"
                          : "bg-white ring-bord hover:bg-gris"
                      }`}
                      onClick={() => setSelectedId(e.id)}
                    >
                      <span className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-semibold" dir="ltr">
                          {e.case_number}
                        </span>
                        <StatusPill status={e.status} />
                      </span>
                      <span className="mt-1 flex flex-wrap items-center gap-2 text-sm">
                        <LevelPill level={e.priority_level} />
                        <span className="text-texte-2">priorité {e.priority.toFixed(1)}</span>
                      </span>
                      <span className="mt-1 block text-sm font-medium">{title(e.intent)}</span>
                      <span className="block text-xs text-texte-2">
                        {e.client ? `Client ${e.client}` : "Client sans compte"} ·{" "}
                        {formatDate(e.created_at)}
                      </span>
                      <span className="mt-1 flex flex-wrap items-center gap-2 text-xs text-texte-2">
                        {e.advisor ? `Conseiller : ${e.advisor}` : "Aucun conseiller"} ·{" "}
                        {e.exchanges} message{e.exchanges > 1 ? "s" : ""}
                        {waiting && (
                          <span className="rounded-full bg-vif px-2 py-0.5 font-semibold text-white">
                            Réponse attendue
                          </span>
                        )}
                      </span>
                    </button>
                  </li>
                );
              })}
          </ul>
        </section>

        <section className="carte min-w-0 flex-1 p-5" aria-labelledby="titre-dossier">
          {!detail ? (
            <p id="titre-dossier" className="text-texte-2">
              Choisissez une demande dans la liste.
            </p>
          ) : (
            <div className="space-y-6">
              <header className="flex flex-wrap items-center gap-2 border-b border-bord pb-4">
                <h2 id="titre-dossier" className="text-xl font-bold text-profond" dir="ltr">
                  Dossier {detail.case_number}
                </h2>
                <StatusPill status={detail.status} />
                <LevelPill level={detail.priority_level} />
                <span className="text-sm text-texte-2">priorité {detail.priority.toFixed(1)}</span>
              </header>

              <dl className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
                <Info label="Client">{detail.client ?? "Sans compte (conversation de 24 h)"}</Info>
                <Info label="Demande reçue">{formatDate(detail.created_at)}</Info>
                <Info label="Conseiller">
                  {detail.advisor ??
                    (detail.status === "en_cours" ? "Compte supprimé" : "Pas encore attribué")}
                </Info>
                <Info label="Clôture">
                  {detail.closed_at ? formatDate(detail.closed_at) : "Dossier ouvert"}
                </Info>
              </dl>

              <Block title="Sujet de la demande">
                <p className="text-base font-semibold text-texte">{title(detail.message.intent)}</p>
                <p className="text-sm text-texte-2" dir="auto">
                  {detail.summary}
                </p>
              </Block>

              <div className="grid gap-5 xl:grid-cols-2">
                <Block title="Message du client (masqué)">
                  <p className="rounded-bouton bg-gris p-3" dir="auto">
                    {detail.message.text}
                  </p>
                  {detail.analysis && (
                    <dl className="grid grid-cols-2 gap-x-3 gap-y-1 text-sm">
                      <dt className="text-texte-2">Intention</dt>
                      <dd>{detail.analysis.intent}</dd>
                      <dt className="text-texte-2">Confiance</dt>
                      <dd>{pct(detail.analysis.intent_joint_confidence)}</dd>
                      <dt className="text-texte-2">Urgence</dt>
                      <dd>{detail.analysis.urgency}</dd>
                      <dt className="text-texte-2">Besoin d'un conseiller</dt>
                      <dd>{pct(detail.analysis.needs_human_probability)}</dd>
                      <dt className="text-texte-2">Écriture</dt>
                      <dd>{SCRIPT_LABELS[detail.analysis.script]}</dd>
                    </dl>
                  )}
                </Block>
                <Block title="Calcul de la priorité">
                  <ul className="space-y-1 text-sm">
                    {Object.entries(detail.priority_contributions).map(([name, value]) => (
                      <li
                        key={name}
                        className="flex justify-between gap-2 border-b border-bord py-1"
                      >
                        <span>{CONTRIBUTION_LABELS[name] ?? name}</span>
                        <span className="font-semibold">+{value.toFixed(1)}</span>
                      </li>
                    ))}
                  </ul>
                  <p className="text-xs text-texte-2">{detail.reason}</p>
                </Block>
              </div>

              {detail.proposed_fiche && (
                <Block title={`Fiche proposée : ${detail.proposed_fiche.title}`}>
                  <ol className="list-decimal space-y-1 ps-6 text-sm">
                    {detail.proposed_fiche.etapes.map((step) => (
                      <li key={step}>{step}</li>
                    ))}
                  </ol>
                  <p className="text-sm text-texte-2">{detail.proposed_fiche.escalade}</p>
                </Block>
              )}

              <Block title="Historique avec l'assistant">
                <ol className="space-y-2">
                  {detail.history.map((m) => (
                    <li key={m.id} className="rounded-bouton bg-gris p-3 text-sm">
                      <p className="font-semibold" dir="auto">
                        {m.text}
                      </p>
                      <p className="mt-1 whitespace-pre-wrap text-texte-2" dir="auto">
                        {m.reply}
                      </p>
                    </li>
                  ))}
                </ol>
              </Block>

              <section
                className="overflow-hidden rounded-carte border border-vif/30"
                aria-labelledby="titre-echange-conseiller"
              >
                <h3
                  id="titre-echange-conseiller"
                  className="flex items-center gap-2 border-b border-bord bg-lavande/60 px-4 py-3 font-semibold text-profond"
                >
                  <Icon name="headset" className="size-5" />
                  Échange entre le client et le conseiller
                </h3>
                <div className="space-y-4 p-4">
                  <ExchangeList
                    messages={detail.thread}
                    right="conseiller"
                    empty={
                      advisor
                        ? "Aucun message : prenez le dossier puis écrivez au client."
                        : "Aucun message échangé pour l'instant."
                    }
                  />
                  {advisor && mine && (
                    <div className="rounded-bouton border border-bord p-2">
                      <Composer
                        disabled={busy}
                        minChars={1}
                        label="Réponse au client"
                        placeholder="Écrivez votre réponse au client…"
                        onSend={(text) => void answer(text)}
                      />
                    </div>
                  )}
                  {advisor && detail.status === "en_cours" && !mine && detail.advisor && (
                    <p className="text-sm text-texte-2">
                      Dossier pris en charge par {detail.advisor} : seul ce conseiller répond.
                    </p>
                  )}
                </div>
              </section>

              {takeable && (
                <button
                  type="button"
                  className="bouton-principal"
                  disabled={busy}
                  onClick={() => void act("prendre")}
                >
                  Prendre en charge
                </button>
              )}
              {advisor && mine && (
                <form
                  className="space-y-3 rounded-bouton bg-gris p-3"
                  onSubmit={(event) => {
                    event.preventDefault();
                    void act("cloturer");
                  }}
                >
                  <IntentSelect
                    id="intention-corrigee"
                    label="Intention corrigée (facultatif)"
                    value={correction}
                    onChange={setCorrection}
                  />
                  <button type="submit" className="bouton-principal" disabled={busy}>
                    Clôturer le dossier
                  </button>
                </form>
              )}
              {detail.corrected_intent && (
                <p className="text-sm">
                  Intention corrigée : <strong>{title(detail.corrected_intent)}</strong>
                </p>
              )}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
