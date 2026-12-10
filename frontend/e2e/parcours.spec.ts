// Parcours de bout en bout (cahier des charges, Tableau 35 : chat, escalades, tableau de
// bord), avec les vrais modèles, via le frontal HTTPS de la pile Docker.
import { expect, test, type Locator, type Page } from "@playwright/test";

const ADMIN = process.env.DARIJACARE_ADMIN_USERNAME ?? "";
const ADMIN_PASSWORD = process.env.DARIJACARE_ADMIN_PASSWORD ?? "";
const MODEL_TIMEOUT = 90_000;

test.describe.configure({ mode: "serial" });

/** Erreurs du navigateur et boîtes de dialogue (une alerte trahirait un script injecté). */
function watch(page: Page): string[] {
  const problems: string[] = [];
  page.on("pageerror", (e) => problems.push(e.message));
  page.on("dialog", (d) => {
    problems.push(`dialogue inattendu : ${d.message()}`);
    void d.dismiss();
  });
  return problems;
}

const answers = (page: Page): Locator => page.locator("article[aria-busy='false']");

async function send(page: Page, text: string): Promise<Locator> {
  const before = await answers(page).count();
  await page.getByLabel("Votre message").fill(text);
  await page.getByLabel("Votre message").press("Enter");
  const answer = answers(page).nth(before);
  await expect(answer).toBeVisible({ timeout: MODEL_TIMEOUT });
  return answer;
}

async function adminLogin(page: Page): Promise<void> {
  await page.goto("/admin/connexion");
  await page.getByLabel("Identifiant").fill(ADMIN);
  await page.getByLabel("Mot de passe").fill(ADMIN_PASSWORD);
  await page.getByRole("button", { name: "Se connecter" }).click();
  await expect(page.getByRole("heading", { name: "Tableau de bord" })).toBeVisible();
}

let caseNumber = "";

test("chat : exemple cliquable, réponse en flux, sources, sans analyse NLU, retour « Utile »", async ({
  page,
}) => {
  const problems = watch(page);
  await page.goto("/");
  await page.getByRole("button", { name: /solde dyali sala/ }).click();
  const answer = answers(page).first();
  await expect(answer).toBeVisible({ timeout: MODEL_TIMEOUT });
  await expect(answer.getByText("Réponse automatique")).toBeVisible();
  await expect(answer.getByRole("heading", { name: "Sources" })).toBeVisible();
  const fiche = answer.getByRole("button", { name: /Ouvrir la fiche KB-/ }).first();
  await expect(fiche).toBeVisible();

  await expect(page.getByLabel("Sorties du modèle NLU")).toHaveCount(0);
  await expect(page.getByRole("button", { name: /analyse/ })).toHaveCount(0);

  await answer.getByRole("button", { name: "Utile" }).click();
  await expect(page.getByText("Merci, réponse notée utile.")).toBeVisible();

  await fiche.click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  expect(problems).toEqual([]);
});

test("chat : trois écritures, script refusé sans exécution, transfert à un conseiller", async ({
  page,
}) => {
  const problems = watch(page);
  await page.goto("/");
  await send(page, "الكونيكسيون مقطوعة من البارح ف الدار");
  await send(page, "Bonjour, ma facture de ce mois est trop élevée");
  const refused = await send(page, "<img src=x onerror=alert(1)> salam");
  await expect(refused.getByText("Message non traité").first()).toBeVisible();

  await page.getByRole("button", { name: "Parler à un conseiller" }).click();
  const transfer = page.getByText(/Transmis à un conseiller · dossier DC-[0-9A-F]{8}/).last();
  await expect(transfer).toBeVisible({ timeout: MODEL_TIMEOUT });
  caseNumber = /DC-[0-9A-F]{8}/.exec((await transfer.textContent()) ?? "")?.[0] ?? "";
  expect(caseNumber).not.toBe("");
  expect(problems).toEqual([]);
});

/** Conseiller fixe des tests : créé une fois par l'administrateur, puis réutilisé. */
const ADVISOR = "e2e.conseiller";
const ADVISOR_PASSWORD = "e2e-conseiller-mot-de-passe";

async function staffLogin(page: Page, username: string, password: string): Promise<void> {
  await page.goto("/admin/connexion");
  await page.getByLabel("Identifiant").fill(username);
  await page.getByLabel("Mot de passe").fill(password);
  await page.getByRole("button", { name: "Se connecter" }).click();
}

test("demandes : le conseiller prend le dossier, échange avec le client, puis le clôture", async ({
  page,
  browser,
  baseURL,
}) => {
  expect(caseNumber, "le test précédent fournit le numéro de dossier").not.toBe("");
  // L'administrateur crée le conseiller (déjà présent après un premier passage).
  const admin = await (await browser.newContext({ ignoreHTTPSErrors: true, baseURL })).newPage();
  const adminProblems = watch(admin);
  await adminLogin(admin);
  await admin.getByRole("link", { name: "Base et modèles" }).click();
  await admin.getByLabel("Rôle").selectOption("conseiller");
  await admin.locator("#nouvel-identifiant").fill(ADVISOR);
  await admin.locator("#nouveau-mot-de-passe").fill(ADVISOR_PASSWORD);
  await admin.getByRole("button", { name: "Créer un conseiller" }).click();
  await expect(
    admin.getByText(new RegExp(`Compte conseiller ${ADVISOR} créé|Identifiant déjà utilisé`)),
  ).toBeVisible();

  const problems = watch(page);
  await staffLogin(page, ADVISOR, ADVISOR_PASSWORD);
  await expect(page.getByRole("heading", { name: "Demandes des clients" })).toBeVisible();
  await expect(page.getByText("Mode conseiller")).toBeVisible();
  await page.getByRole("button", { name: new RegExp(caseNumber) }).click();
  await expect(page.getByRole("heading", { name: `Dossier ${caseNumber}` })).toBeVisible();
  await page.getByRole("button", { name: "Prendre en charge" }).click();
  await page.getByLabel("Réponse au client").fill("Salam, ana conseiller dyalek.");
  await page.getByRole("button", { name: "Envoyer" }).click();
  const exchange = page.getByRole("region", { name: "Échange entre le client et le conseiller" });
  await expect(exchange.getByText("Salam, ana conseiller dyalek.")).toBeVisible();
  await page.getByRole("button", { name: "Clôturer le dossier" }).click();
  const detail = page.locator("section[aria-labelledby='titre-dossier']");
  await expect(detail.getByText("Clôturé", { exact: true })).toBeVisible();

  // L'administrateur suit la demande en lecture seule, dossiers clôturés compris.
  await admin.getByRole("link", { name: "Suivi des demandes" }).first().click();
  await admin.getByRole("checkbox", { name: "Afficher les dossiers clôturés" }).check();
  await admin.getByRole("button", { name: new RegExp(caseNumber) }).click();
  await expect(
    admin
      .getByRole("region", { name: "Échange entre le client et le conseiller" })
      .getByText("Salam, ana conseiller dyalek."),
  ).toBeVisible();
  await expect(admin.getByRole("button", { name: "Prendre en charge" })).toHaveCount(0);
  expect(problems).toEqual([]);
  expect(adminProblems).toEqual([]);
});

test("tableau de bord : indicateurs, répartition par écriture, graphiques", async ({ page }) => {
  const problems = watch(page);
  await adminLogin(page);
  for (const label of [
    "Messages analysés",
    "F1 macro du modèle (test)",
    "Taux d'escalade",
    "Latence p95",
  ]) {
    await expect(page.getByText(label, { exact: true })).toBeVisible();
  }
  await expect(page.getByText("Répartition par écriture")).toBeVisible();
  await expect(page.locator(".recharts-bar-rectangle").first()).toBeVisible();
  expect(problems).toEqual([]);
});
