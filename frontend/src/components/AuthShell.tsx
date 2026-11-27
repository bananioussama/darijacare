// Cadre des pages du personnel non connecté (connexion, inscription) : panneau de marque à
// gauche sur grand écran, formulaire à droite.
import type { ReactNode } from "react";

import { BrandMark, Icon, type IconName } from "./Icons";

const POINTS: { icon: IconName; text: string }[] = [
  { icon: "headset", text: "File des dossiers d'escalade, triée par priorité" },
  { icon: "chart", text: "Tableau de bord du service et des décisions" },
  { icon: "database", text: "Fiches, modèle servi, configuration et comptes" },
];

export default function AuthShell({ children }: { children: ReactNode }) {
  return (
    <div className="apparition mx-auto grid max-w-5xl overflow-hidden rounded-[24px] border border-bord bg-white shadow-[var(--shadow-relief)] lg:grid-cols-[1fr_1.1fr]">
      <div className="hidden flex-col justify-between gap-10 bg-linear-to-br from-nuit via-nuit-2 to-profond p-10 text-white lg:flex">
        <div className="flex items-center gap-3">
          <BrandMark className="size-11" />
          <p className="text-lg font-bold tracking-tight">DarijaCare</p>
        </div>
        <div>
          <p className="text-xs font-semibold tracking-[0.14em] text-lumineux uppercase">
            Espace du personnel
          </p>
          <p className="mt-3 text-2xl leading-snug font-bold">
            Traitez les escalades, suivez le service et pilotez les modèles.
          </p>
          <ul className="mt-7 space-y-3.5 text-sm text-lavande/90">
            {POINTS.map((point) => (
              <li key={point.text} className="flex items-center gap-3">
                <span className="grid size-9 place-items-center rounded-lg bg-white/10 text-lumineux">
                  <Icon name={point.icon} className="size-5" />
                </span>
                {point.text}
              </li>
            ))}
          </ul>
        </div>
        <p className="flex gap-2 text-xs leading-relaxed text-lavande/70">
          <Icon name="shield" className="mt-0.5 size-4 text-lumineux" />
          Projet académique : données synthétiques, aucun système réel.
        </p>
      </div>
      <div className="p-6 sm:p-10 lg:p-12">{children}</div>
    </div>
  );
}
