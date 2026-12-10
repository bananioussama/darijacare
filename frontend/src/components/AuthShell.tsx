// Cadre des pages de connexion et d'inscription : panneau de marque à gauche sur grand
// écran, formulaire à droite. Deux variantes : espace client et espace du personnel.
import type { ReactNode } from "react";

import { BrandMark, Icon, type IconName } from "./Icons";

const VARIANTS: Record<
  "client" | "admin",
  { eyebrow: string; title: string; points: { icon: IconName; text: string }[] }
> = {
  client: {
    eyebrow: "Espace client",
    title: "Retrouvez toutes vos conversations avec l'assistant.",
    points: [
      { icon: "chat", text: "Écrivez en darija, en arabizi ou en français" },
      { icon: "history", text: "Vos conversations restent dans votre compte" },
      { icon: "shield", text: "Les autres clients ne peuvent pas les lire" },
    ],
  },
  admin: {
    eyebrow: "Espace du personnel",
    title: "Répondez aux clients, suivez le service et pilotez les modèles.",
    points: [
      { icon: "headset", text: "Conseillers : demandes des clients et échange de messages" },
      { icon: "chart", text: "Administrateurs : suivi des demandes et tableau de bord" },
      { icon: "database", text: "Fiches, modèle servi, configuration et comptes" },
    ],
  },
};

export default function AuthShell({
  variant = "client",
  children,
}: {
  variant?: "client" | "admin";
  children: ReactNode;
}) {
  const v = VARIANTS[variant];
  return (
    <div className="apparition mx-auto grid max-w-5xl overflow-hidden rounded-[24px] border border-bord bg-white shadow-[var(--shadow-relief)] lg:grid-cols-[1fr_1.1fr]">
      <div className="hidden flex-col gap-10 bg-linear-to-br from-nuit via-nuit-2 to-profond p-10 text-white lg:flex">
        <div className="flex items-center gap-3">
          <BrandMark className="size-11" />
          <p className="text-lg font-bold tracking-tight">DarijaCare</p>
        </div>
        <div className="my-auto">
          <p className="text-xs font-semibold tracking-[0.14em] text-lumineux uppercase">
            {v.eyebrow}
          </p>
          <p className="mt-3 text-2xl leading-snug font-bold">{v.title}</p>
          <ul className="mt-7 space-y-3.5 text-sm text-lavande/90">
            {v.points.map((point) => (
              <li key={point.text} className="flex items-center gap-3">
                <span className="grid size-9 place-items-center rounded-lg bg-white/10 text-lumineux">
                  <Icon name={point.icon} className="size-5" />
                </span>
                {point.text}
              </li>
            ))}
          </ul>
        </div>
      </div>
      <div className="p-6 sm:p-10 lg:p-12">{children}</div>
    </div>
  );
}
