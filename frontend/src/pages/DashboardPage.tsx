// Tableau de bord (F-UI-07, maquette Figure 13), réservé aux administrateurs : indicateurs
// clés, activité de l'assistant, demandes de conseiller et retours des utilisateurs.
import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

import { ApiError } from "../api/client";
import type { AnalyticsSummary, EscalationOut, EscalationStats } from "../api/types";
import { LevelPill, StatusPill } from "../components/Badges";
import { Icon, type IconName } from "../components/Icons";
import { useStaffApi } from "../lib/auth";
import { ACTION_LABELS, pct, SCRIPT_LABELS, STATUS_LABELS } from "../lib/labels";
import { useTitle } from "../lib/useTitle";

const number = new Intl.NumberFormat("fr-FR");
const decimal = new Intl.NumberFormat("fr-FR", {
  minimumFractionDigits: 3,
  maximumFractionDigits: 3,
});
const BAR = "#7b2cbf"; // violet vif : une seule teinte (une seule série par graphique)
const PERIODS = [7, 30, 90] as const;

function reducedMotion(): boolean {
  return typeof window.matchMedia === "function"
    ? window.matchMedia("(prefers-reduced-motion: reduce)").matches
    : true;
}

function Kpi({
  label,
  value,
  hint,
  icon,
  accent,
}: {
  label: string;
  value: string;
  hint?: string;
  icon: IconName;
  accent: string;
}) {
  return (
    <div className="carte relative overflow-hidden p-5">
      <span className={`absolute inset-x-0 top-0 h-1 ${accent}`} aria-hidden="true" />
      <div className="flex items-start justify-between gap-3">
        <p className="text-sm font-medium text-texte-2">{label}</p>
        <span className="grid size-9 place-items-center rounded-xl bg-lavande text-vif">
          <Icon name={icon} className="size-5" />
        </span>
      </div>
      <p className="mt-2 text-3xl font-bold tracking-tight text-texte">{value}</p>
      {hint && <p className="mt-1 text-xs text-texte-2">{hint}</p>}
    </div>
  );
}

function Panel({
  title,
  subtitle,
  action,
  children,
  className = "",
}: {
  title: string;
  subtitle?: string;
  action?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section className={`carte flex flex-col ${className}`}>
      <header className="flex flex-wrap items-start justify-between gap-2 border-b border-bord px-5 py-4">
        <div>
          <h2 className="font-semibold text-texte">{title}</h2>
          {subtitle && <p className="text-xs text-texte-2">{subtitle}</p>}
        </div>
        {action}
      </header>
      <div className="flex-1 p-5">{children}</div>
    </section>
  );
}

interface Datum {
  name: string;
  value: number;
}

/** Barres horizontales d'une seule série, avec infobulle et tableau des données. */
function HorizontalBars({ data, unit }: { data: Datum[]; unit: string }) {
  const height = Math.max(120, data.length * 34 + 24);
  if (data.length === 0) {
    return <p className="text-sm text-texte-2">Pas encore de données sur la période.</p>;
  }
  return (
    <>
      <div style={{ height }} aria-hidden="true">
        <ResponsiveContainer width="100%" height="100%">
          {/* Graphique masqué aux technologies d'assistance : le tableau « Voir les
              données » en est l'équivalent ; la couche clavier de Recharts est donc coupée. */}
          <BarChart
            accessibilityLayer={false}
            data={data}
            layout="vertical"
            margin={{ top: 4, right: 16, bottom: 4, left: 4 }}
          >
            <CartesianGrid horizontal={false} stroke="#e9ddf9" />
            <XAxis
              type="number"
              allowDecimals={false}
              tick={{ fill: "#5b4e6e", fontSize: 12 }}
              axisLine={false}
              tickLine={false}
            />
            <YAxis
              type="category"
              dataKey="name"
              width={170}
              tick={{ fill: "#1e1530", fontSize: 13 }}
              axisLine={false}
              tickLine={false}
            />
            <Tooltip
              cursor={{ fill: "#f4f1f8" }}
              formatter={(value) => [`${String(value)} ${unit}`, ""]}
              separator=""
            />
            <Bar
              dataKey="value"
              fill={BAR}
              barSize={14}
              radius={[0, 4, 4, 0]}
              isAnimationActive={!reducedMotion()}
            />
          </BarChart>
        </ResponsiveContainer>
      </div>
      <details className="mt-2 text-sm">
        <summary className="min-h-11 cursor-pointer content-center text-vif">
          Voir les données
        </summary>
        <table className="mt-2 w-full text-start">
          <thead>
            <tr className="text-texte-2">
              <th className="py-1 text-start font-normal">Élément</th>
              <th className="py-1 text-end font-normal">{unit}</th>
            </tr>
          </thead>
          <tbody>
            {data.map((d) => (
              <tr key={d.name} className="border-t border-lavande">
                <td className="py-1">{d.name}</td>
                <td className="py-1 text-end">{number.format(d.value)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </>
  );
}

const STATUS_DOTS = {
  nouveau: "bg-[#D97706]",
  en_cours: "bg-vif",
  cloture: "bg-[#15803D]",
} as const;

export default function DashboardPage() {
  useTitle("Tableau de bord");
  const call = useStaffApi();
  const [days, setDays] = useState<number>(30);
  const [summary, setSummary] = useState<AnalyticsSummary | null>(null);
  const [stats, setStats] = useState<EscalationStats | null>(null);
  const [queue, setQueue] = useState<EscalationOut[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => {
    const fail = (e: unknown) => setError(e instanceof ApiError ? e.message : "Erreur inattendue.");
    call<AnalyticsSummary>(`/analytics/summary?days=${days}`).then(setSummary).catch(fail);
    call<EscalationStats>("/analytics/escalades").then(setStats).catch(fail);
    call<EscalationOut[]>("/escalades?limit=6").then(setQueue).catch(fail);
  }, [call, days]);

  useEffect(load, [load]);

  const evaluation = summary?.modele.evaluation;
  const useful = summary?.feedback.utile ?? 0;
  const toFix = summary?.feedback.a_corriger ?? 0;
  const ratings = useful + toFix;
  const openCases = stats ? (stats.par_statut.nouveau ?? 0) + (stats.par_statut.en_cours ?? 0) : 0;

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="surtitre">Administration</p>
          <h1 className="titre-page mt-1">Tableau de bord</h1>
          <p className="mt-1 text-sm text-texte-2">
            Activité du service client, qualité du modèle et demandes de conseiller.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <div
            role="group"
            aria-label="Période"
            className="inline-flex rounded-bouton bg-white p-1 ring-1 ring-bord"
          >
            {PERIODS.map((p) => (
              <button
                key={p}
                type="button"
                aria-pressed={days === p}
                className={`min-h-9 rounded-[10px] px-3 text-sm font-semibold transition ${
                  days === p ? "bg-vif text-white shadow-sm" : "text-texte-2 hover:bg-gris"
                }`}
                onClick={() => setDays(p)}
              >
                {p} jours
              </button>
            ))}
          </div>
          <button type="button" className="bouton-secondaire" onClick={load}>
            <Icon name="refresh" className="size-4" />
            Actualiser
          </button>
        </div>
      </header>
      {error && (
        <p className="rounded-bouton bg-[#FDECEC] p-3 text-sm text-[#9B1C1C]" role="alert">
          {error}
        </p>
      )}

      {summary && (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <Kpi
            label="Messages analysés"
            icon="chat"
            accent="bg-vif"
            value={number.format(summary.messages)}
            hint={`Sur les ${summary.periode_jours} derniers jours`}
          />
          <Kpi
            label="F1 macro du modèle (test)"
            icon="sparkle"
            accent="bg-[#0f5e4f]"
            value={evaluation?.f1_macro != null ? decimal.format(evaluation.f1_macro) : "—"}
            hint={summary.modele.version ? `Modèle ${summary.modele.version}` : undefined}
          />
          <Kpi
            label="Taux d'escalade"
            icon="headset"
            accent="bg-[#D97706]"
            value={pct(summary.taux_escalade)}
            hint={`${number.format(summary.escalades)} demandes de conseiller`}
          />
          <Kpi
            label="Latence p95"
            icon="chart"
            accent="bg-profond"
            value={
              summary.latence_ms.p95 != null
                ? `${number.format(Math.round(summary.latence_ms.p95))} ms`
                : "—"
            }
            hint={
              summary.latence_ms.p50 != null
                ? `Médiane ${number.format(Math.round(summary.latence_ms.p50))} ms`
                : undefined
            }
          />
        </div>
      )}

      {stats && (
        <Panel
          title="Demandes de conseiller"
          subtitle={`${number.format(openCases)} dossier${openCases > 1 ? "s" : ""} ouvert${
            openCases > 1 ? "s" : ""
          }`}
          action={
            <Link to="/suivi" className="bouton-secondaire">
              Suivi des demandes
            </Link>
          }
        >
          <div className="grid gap-4 lg:grid-cols-[1fr_1.4fr]">
            <div className="grid grid-cols-3 gap-3">
              {(["nouveau", "en_cours", "cloture"] as const).map((status) => (
                <div key={status} className="rounded-bouton bg-gris p-3">
                  <p className="flex items-center gap-2 text-xs font-semibold text-texte-2">
                    <span className={`size-2 rounded-full ${STATUS_DOTS[status]}`} />
                    {STATUS_LABELS[status]}
                  </p>
                  <p className="mt-1 text-2xl font-bold text-texte">
                    {number.format(stats.par_statut[status] ?? 0)}
                  </p>
                </div>
              ))}
              <div className="col-span-3 text-xs text-texte-2">
                <p className="mb-2">Dossiers ouverts par niveau :</p>
                <div className="grid grid-cols-2 gap-2">
                  {(["critique", "haute", "normale", "basse"] as const).map((level) => (
                    <span
                      key={level}
                      className="flex items-center justify-between rounded-lg border border-bord px-2 py-1"
                    >
                      <LevelPill level={level} />
                      <strong className="text-texte">
                        {stats.ouvertes_par_niveau[level] ?? 0}
                      </strong>
                    </span>
                  ))}
                </div>
              </div>
            </div>
            <div className="overflow-x-auto">
              {queue === null ? (
                <p className="text-sm text-texte-2">Chargement…</p>
              ) : queue.length === 0 ? (
                <p className="text-sm text-texte-2">Aucune demande en attente.</p>
              ) : (
                <table className="w-full text-sm">
                  <thead>
                    <tr className="text-xs tracking-wide text-texte-2 uppercase">
                      <th className="pb-2 text-start font-semibold">Dossier</th>
                      <th className="pb-2 text-start font-semibold">Sujet</th>
                      <th className="pb-2 text-start font-semibold">Conseiller</th>
                      <th className="pb-2 text-end font-semibold">État</th>
                    </tr>
                  </thead>
                  <tbody>
                    {queue.map((e) => (
                      <tr key={e.id} className="border-t border-bord">
                        <td className="py-2 font-semibold" dir="ltr">
                          {e.case_number}
                        </td>
                        <td className="py-2 text-texte-2">
                          {e.intent ?? "—"} · {e.script ? SCRIPT_LABELS[e.script] : "—"}
                        </td>
                        <td className="py-2 text-texte-2">{e.advisor ?? "—"}</td>
                        <td className="py-2">
                          <span className="flex justify-end gap-2">
                            <LevelPill level={e.priority_level} />
                            <StatusPill status={e.status} />
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        </Panel>
      )}

      {summary && (
        <div className="grid gap-4 xl:grid-cols-2">
          <Panel title="Répartition par écriture" subtitle="Messages reçus par l'assistant">
            <HorizontalBars
              unit="messages"
              data={Object.entries(summary.par_script).map(([script, n]) => ({
                name: SCRIPT_LABELS[script as keyof typeof SCRIPT_LABELS] ?? script,
                value: n,
              }))}
            />
          </Panel>
          <Panel title="Intentions les plus fréquentes" subtitle="Dix premières intentions">
            <HorizontalBars
              unit="messages"
              data={summary.top_intentions.map((t) => ({ name: t.intent, value: t.messages }))}
            />
          </Panel>
          <Panel title="Décisions de l'assistant" subtitle="Action choisie pour chaque message">
            <HorizontalBars
              unit="messages"
              data={Object.entries(summary.par_decision).map(([action, n]) => ({
                name: ACTION_LABELS[action] ?? action,
                value: n,
              }))}
            />
          </Panel>
          <Panel title="Retours des utilisateurs" subtitle="Boutons « Utile » et « Corriger »">
            <div className="space-y-4">
              <div className="flex items-end justify-between">
                <p className="text-3xl font-bold text-texte">
                  {ratings ? pct(useful / ratings) : "—"}
                  <span className="ms-2 text-sm font-medium text-texte-2">de réponses utiles</span>
                </p>
                <p className="text-sm text-texte-2">{number.format(ratings)} retours</p>
              </div>
              <div className="flex h-3 overflow-hidden rounded-full bg-gris" aria-hidden="true">
                <span
                  className="bg-[#15803D]"
                  style={{ width: ratings ? `${(useful / ratings) * 100}%` : 0 }}
                />
                <span
                  className="bg-[#D97706]"
                  style={{ width: ratings ? `${(toFix / ratings) * 100}%` : 0 }}
                />
              </div>
              <dl className="grid grid-cols-2 gap-3 text-sm">
                <div className="rounded-bouton bg-gris p-3">
                  <dt className="flex items-center gap-2 text-texte-2">
                    <span className="size-2 rounded-full bg-[#15803D]" />
                    Utile
                  </dt>
                  <dd className="mt-1 text-xl font-bold">{number.format(useful)}</dd>
                </div>
                <div className="rounded-bouton bg-gris p-3">
                  <dt className="flex items-center gap-2 text-texte-2">
                    <span className="size-2 rounded-full bg-[#D97706]" />À corriger
                  </dt>
                  <dd className="mt-1 text-xl font-bold">{number.format(toFix)}</dd>
                </div>
              </dl>
              {evaluation?.ece != null && (
                <p className="text-sm text-texte-2">
                  Calibration du modèle actif (test) : ECE {decimal.format(evaluation.ece)}
                </p>
              )}
            </div>
          </Panel>
        </div>
      )}
    </div>
  );
}
