// Coquille de l'application : barre latérale violet nuit fixe (bureau), menu repliable sur
// mobile, lien d'évitement vers le contenu. Les entrées du personnel n'apparaissent qu'après
// connexion ; l'API revérifie toujours les droits.
import { useState } from "react";
import { NavLink, Outlet, useLocation } from "react-router";

import type { Role } from "../api/types";
import { useAuth } from "../lib/auth";
import { BrandMark, Icon, type IconName } from "./Icons";

interface NavItem {
  to: string;
  label: string;
  icon: IconName;
  roles: Role[] | null;
  group: "client" | "personnel" | "projet";
}

const NAV: NavItem[] = [
  { to: "/", label: "Assistant", icon: "chat", roles: null, group: "client" },
  {
    to: "/historique",
    label: "Historique de session",
    icon: "history",
    roles: null,
    group: "client",
  },
  {
    to: "/console",
    label: "Console conseiller",
    icon: "headset",
    roles: ["conseiller", "admin"],
    group: "personnel",
  },
  {
    to: "/tableau-de-bord",
    label: "Tableau de bord",
    icon: "chart",
    roles: ["conseiller", "ml", "admin"],
    group: "personnel",
  },
  {
    to: "/administration",
    label: "Base et modèles",
    icon: "database",
    roles: ["ml", "admin"],
    group: "personnel",
  },
  { to: "/credits", label: "Crédits", icon: "book", roles: null, group: "projet" },
];

const GROUP_LABELS: Record<NavItem["group"], string> = {
  client: "Client",
  personnel: "Personnel",
  projet: "À propos",
};

const ROLE_LABELS: Record<Role, string> = {
  conseiller: "Conseiller",
  ml: "ML / data",
  admin: "Administrateur",
};

const LINK =
  "group relative flex min-h-11 items-center gap-3 rounded-bouton px-3 text-sm font-medium transition focus-visible:outline-lumineux";

function linkClass(isActive: boolean): string {
  return `${LINK} ${
    isActive
      ? "bg-white/10 text-white before:absolute before:inset-y-2 before:-start-3 before:w-1 before:rounded-full before:bg-lumineux"
      : "text-lavande/85 hover:bg-white/5 hover:text-white"
  }`;
}

function initials(name: string): string {
  const [first = "", second = ""] = name.split(/[.\s_-]+/).filter(Boolean);
  return (second ? first.charAt(0) + second.charAt(0) : name.slice(0, 2)).toUpperCase();
}

export default function Layout() {
  const { user, logout } = useAuth();
  const [menuOpen, setMenuOpen] = useState(false);
  const location = useLocation();
  const items = NAV.filter(
    (item) => item.roles === null || (user && item.roles.includes(user.role)),
  );
  const groups = (["client", "personnel", "projet"] as const)
    .map((group) => ({ group, entries: items.filter((item) => item.group === group) }))
    .filter(({ entries }) => entries.length > 0);

  const nav = (
    <nav aria-label="Navigation principale" className="flex flex-1 flex-col gap-6">
      {groups.map(({ group, entries }) => (
        <div key={group} className="space-y-1">
          <p className="px-3 pb-1 text-[0.7rem] font-semibold tracking-[0.14em] text-lavande/60 uppercase">
            {GROUP_LABELS[group]}
          </p>
          {entries.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === "/"}
              onClick={() => setMenuOpen(false)}
              className={({ isActive }) => linkClass(isActive)}
            >
              {({ isActive }) => (
                <>
                  <Icon
                    name={item.icon}
                    className={`size-5 ${isActive ? "text-lumineux" : "text-lavande/70 group-hover:text-white"}`}
                  />
                  {item.label}
                </>
              )}
            </NavLink>
          ))}
        </div>
      ))}

      <div className="mt-auto space-y-3 border-t border-white/10 pt-5 text-sm">
        {user ? (
          <>
            <div className="flex items-center gap-3 rounded-bouton bg-white/5 p-3">
              <span
                className="grid size-10 shrink-0 place-items-center rounded-full bg-linear-to-br from-lumineux to-vif text-sm font-bold text-white"
                aria-hidden="true"
              >
                {initials(user.username)}
              </span>
              <p className="min-w-0 leading-tight text-lavande/85">
                <span className="block truncate font-semibold text-white">{user.username}</span>
                {ROLE_LABELS[user.role]}
              </p>
            </div>
            <button
              type="button"
              className="bouton w-full bg-white/10 text-white hover:bg-white/15 focus-visible:outline-lumineux"
              onClick={() => logout()}
            >
              <Icon name="logout" className="size-4" />
              Se déconnecter
            </button>
          </>
        ) : (
          <>
            <NavLink
              to="/connexion"
              state={{ from: location.pathname }}
              onClick={() => setMenuOpen(false)}
              className={({ isActive }) => linkClass(isActive)}
            >
              <Icon name="login" className="size-5 text-lavande/70 group-hover:text-white" />
              Connexion du personnel
            </NavLink>
            <NavLink
              to="/inscription"
              onClick={() => setMenuOpen(false)}
              className="bouton w-full bg-linear-to-b from-vif to-profond text-white shadow-lg shadow-black/20 hover:brightness-110 focus-visible:outline-lumineux"
            >
              <Icon name="userPlus" className="size-4" />
              S'inscrire
            </NavLink>
          </>
        )}
        <p className="flex gap-2 text-xs leading-relaxed text-lavande/70">
          <Icon name="shield" className="mt-0.5 size-4 text-lumineux" />
          Projet académique : données synthétiques, fiches fictives, aucun système réel.
        </p>
      </div>
    </nav>
  );

  const brand = (
    <div className="flex items-center gap-3">
      <BrandMark />
      <div className="leading-tight">
        <p className="text-lg font-bold tracking-tight text-white">DarijaCare</p>
        <p className="text-xs text-lavande/70">Service client en darija</p>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-dvh flex-col lg:flex-row">
      <a
        href="#contenu"
        className="sr-only z-50 rounded-bouton bg-white p-3 focus:not-sr-only focus:fixed focus:start-2 focus:top-2"
      >
        Aller au contenu
      </a>
      <header className="sticky top-0 z-40 flex h-16 items-center justify-between bg-nuit px-4 shadow-lg lg:hidden">
        {brand}
        <button
          type="button"
          className="bouton bg-white/10 text-white hover:bg-white/15 focus-visible:outline-lumineux"
          aria-expanded={menuOpen}
          aria-controls="menu-mobile"
          onClick={() => setMenuOpen((open) => !open)}
        >
          <Icon name={menuOpen ? "close" : "menu"} className="size-5" />
          {menuOpen ? "Fermer le menu" : "Menu"}
        </button>
      </header>
      {menuOpen && (
        <div
          id="menu-mobile"
          className="fixed inset-x-0 top-16 bottom-0 z-30 flex flex-col overflow-y-auto bg-nuit p-5 lg:hidden"
        >
          {nav}
        </div>
      )}
      <aside className="hidden w-72 shrink-0 flex-col gap-8 bg-linear-to-b from-nuit to-nuit-2 px-6 py-7 lg:sticky lg:top-0 lg:flex lg:h-dvh lg:overflow-y-auto">
        {brand}
        {nav}
      </aside>
      <main
        id="contenu"
        tabIndex={-1}
        className="min-w-0 flex-1 px-4 py-6 sm:px-6 lg:px-10 lg:py-9"
      >
        <div className="mx-auto max-w-7xl">
          <Outlet />
        </div>
      </main>
    </div>
  );
}
