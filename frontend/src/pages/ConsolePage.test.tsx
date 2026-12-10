import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { beforeEach, describe, expect, it } from "vitest";

import type { EscalationDetail, EscalationOut } from "../api/types";
import { resetIntentsCache } from "../components/IntentSelect";
import { AuthProvider } from "../lib/auth";
import { writeJson } from "../lib/storage";
import { json, mockFetch } from "../test/fetchMock";
import ConsolePage from "./ConsolePage";

const ITEM: EscalationOut = {
  id: "e-1",
  case_number: "DC-7F19B411",
  status: "nouveau",
  priority: 80.1,
  priority_level: "critique",
  reason: "règle 2 : escalade_prioritaire",
  summary: "Intention : lost_stolen (88 %).",
  created_at: "2026-11-18T10:00:00Z",
  taken_at: null,
  closed_at: null,
  advisor: null,
  intent: "lost_stolen",
  script: "arabic",
  corrected_intent: null,
  client: null,
  exchanges: 0,
  last_exchange_at: null,
  last_exchange_author: null,
};

function detail(status: EscalationOut["status"], advisor: string | null): EscalationDetail {
  return {
    ...ITEM,
    status,
    advisor,
    priority_contributions: { urgence: 50, needs_human: 2.7, incertitude: 2.4, bonus: 25 },
    message: {
      id: "m-1",
      turn: 1,
      created_at: ITEM.created_at,
      text: "تسرق ليا التيليفون، النمرة <TEL>",
      script: "arabic",
      intent: "lost_stolen",
      category: "sim_line",
      product: "mobile",
      urgency: 3,
      needs_human: false,
      confidence: 0.88,
      decision_rule: 2,
      decision_action: "escalade",
      reply: "فهمتك، غادي نحولك لمستشار بالأولوية.",
      sources: [{ id: "KB-lost_stolen", version: 1 }],
      fiche_id: "KB-lost_stolen",
    },
    analysis: null,
    proposed_fiche: {
      id: "KB-lost_stolen",
      version: 1,
      title: "Téléphone ou carte SIM perdu ou volé",
      etapes: ["Demander immédiatement le blocage de la ligne."],
      escalade: "Cas sensible traité en priorité par un conseiller.",
    },
    history: [],
    thread: [],
  };
}

function renderAs(role: "admin" | "conseiller") {
  writeJson("session", "darijacare.staff", {
    username: `${role}1`,
    role,
    token: `jeton-${role}`,
    expiresAt: Date.now() + 15 * 60 * 1000,
  });
  return render(
    <MemoryRouter>
      <AuthProvider>
        <ConsolePage mode={role} />
      </AuthProvider>
    </MemoryRouter>,
  );
}

describe("ConsolePage", () => {
  beforeEach(() => resetIntentsCache());

  it("lets the advisor take a case and answer the customer", async () => {
    let current = detail("nouveau", null);
    const calls = mockFetch({
      "GET /intents": () => json([]),
      "GET /escalades": () => json([{ ...ITEM, status: current.status, advisor: current.advisor }]),
      "GET /escalades/e-1": () => json(current),
      "PATCH /escalades/e-1": () => {
        current = detail("en_cours", "conseiller1");
        return json({ ...ITEM, status: "en_cours", advisor: "conseiller1" });
      },
      "POST /escalades/e-1/echanges": () => {
        const answer = {
          id: "x-1",
          author: "conseiller" as const,
          text: "Salam, ligne bloquée.",
          created_at: ITEM.created_at,
          advisor: "conseiller1",
        };
        current = { ...current, thread: [answer] };
        return json(answer, 201);
      },
    });
    const user = userEvent.setup();
    renderAs("conseiller");
    await user.click(await screen.findByRole("button", { name: /DC-7F19B411/ }));
    expect(
      await screen.findByText("Téléphone ou carte SIM perdu ou volé", { exact: false }),
    ).toBeInTheDocument();
    expect(screen.getByText("تسرق ليا التيليفون، النمرة <TEL>")).toBeInTheDocument();
    expect(screen.getByText("Bonus (sécurité, argent)")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Prendre en charge" }));
    expect(await screen.findByRole("button", { name: "Clôturer le dossier" })).toBeInTheDocument();
    const patch = calls.find((c) => c.method === "PATCH");
    expect(patch?.body).toEqual({ action: "prendre", corrected_intent: null });
    expect(patch?.headers.authorization).toBe("Bearer jeton-conseiller");
    await user.type(screen.getByLabelText("Réponse au client"), "Salam, ligne bloquée.");
    await user.click(screen.getByRole("button", { name: "Envoyer" }));
    expect(await screen.findByText("Salam, ligne bloquée.")).toBeInTheDocument();
    expect(calls.find((c) => c.path === "/escalades/e-1/echanges")?.body).toEqual({
      text: "Salam, ligne bloquée.",
    });
    expect(calls.find((c) => c.path.startsWith("/escalades?"))?.path).toContain(
      "status=nouveau&status=en_cours",
    );
  });

  it("shows the administrator a read-only follow-up with the advisor's answers", async () => {
    const followed = {
      ...detail("en_cours", "conseiller1"),
      client: "oussama",
      thread: [
        {
          id: "x-1",
          author: "conseiller" as const,
          text: "Salam, chno lmochkil ?",
          created_at: ITEM.created_at,
          advisor: "conseiller1",
        },
        {
          id: "x-2",
          author: "client" as const,
          text: "tsre9 lia tilifon",
          created_at: ITEM.created_at,
          advisor: null,
        },
      ],
    };
    const calls = mockFetch({
      "GET /intents": () => json([]),
      "GET /escalades": () => json([{ ...ITEM, status: "en_cours", advisor: "conseiller1" }]),
      "GET /escalades/e-1": () => json(followed),
    });
    const user = userEvent.setup();
    renderAs("admin");
    expect(await screen.findByRole("heading", { name: "Suivi des demandes" })).toBeInTheDocument();
    await user.click(await screen.findByRole("button", { name: /DC-7F19B411/ }));
    expect(await screen.findByText("Salam, chno lmochkil ?")).toBeInTheDocument();
    expect(screen.getByText("tsre9 lia tilifon")).toBeInTheDocument();
    expect(screen.getByText("oussama")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Prendre en charge" })).toBeNull();
    expect(screen.queryByLabelText("Réponse au client")).toBeNull();
    await user.click(screen.getByRole("checkbox", { name: "Afficher les dossiers clôturés" }));
    await user.click(screen.getByRole("button", { name: "Actualiser" }));
    expect(calls.some((c) => c.path.includes("status=cloture"))).toBe(true);
  });

  it("sorts the requests newest first by default, or by urgency, or oldest first", async () => {
    const queue: EscalationOut[] = [
      {
        ...ITEM,
        id: "a",
        case_number: "DC-AAAAAAAA",
        priority: 40,
        created_at: "2026-12-01T10:00:00Z",
      },
      {
        ...ITEM,
        id: "b",
        case_number: "DC-BBBBBBBB",
        priority: 90,
        created_at: "2026-12-03T10:00:00Z",
      },
      {
        ...ITEM,
        id: "c",
        case_number: "DC-CCCCCCCC",
        priority: 60,
        created_at: "2026-12-05T10:00:00Z",
      },
    ];
    mockFetch({
      "GET /intents": () => json([]),
      "GET /escalades": () => json(queue),
    });
    const user = userEvent.setup();
    renderAs("admin");
    const order = () =>
      screen
        .getAllByRole("button", { name: /DC-[A-C]{8}/ })
        .map((b) => /DC-([A-C])/.exec(b.textContent ?? "")?.[1]);
    await screen.findByRole("button", { name: /DC-AAAAAAAA/ });
    expect(screen.getByRole("button", { name: "Récentes" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(order()).toEqual(["C", "B", "A"]);
    expect(screen.getByRole("heading", { name: /les plus récentes d'abord/ })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Urgence" }));
    expect(order()).toEqual(["B", "C", "A"]);
    await user.click(screen.getByRole("button", { name: "Anciennes" }));
    expect(order()).toEqual(["A", "B", "C"]);
  });
});
