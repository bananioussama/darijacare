// Comptes clients sur la pile HTTPS : inscription, conversation gardée dans le compte,
// reconnexion le même jour (conversation réaffichée), et un autre compte qui ne voit pas cette conversation.
// Chaque lancement laisse deux comptes de test « e2e.client.<horodatage>[.b] ».
import { expect, test, type Page } from "@playwright/test";

const PASSWORD = "mot-de-passe-e2e-client";
const MODEL_TIMEOUT = 90_000;

async function signUp(page: Page, username: string): Promise<void> {
  await page.goto("/");
  await page.getByRole("link", { name: "S'inscrire" }).click();
  await expect(page.getByRole("heading", { name: "Créer un compte" })).toBeVisible();
  await page.getByLabel("Identifiant").fill(username);
  await page.getByLabel("Mot de passe (8 caractères min.)").fill(PASSWORD);
  await page.getByLabel("Confirmer le mot de passe").fill(PASSWORD);
  await page.getByRole("button", { name: "Créer mon compte" }).click();
  await expect(page.getByRole("heading", { name: "Assistant clientèle" })).toBeVisible();
}

test("compte client : la conversation reste dans le compte, et seulement dans le sien", async ({
  page,
  browser,
}) => {
  const owner = `e2e.client.${Date.now()}`;
  const text = "ch7al taman pass 10 giga";
  await signUp(page, owner);
  await page.getByLabel("Votre message").fill(text);
  await page.getByLabel("Votre message").press("Enter");
  await expect(page.locator("article[aria-busy='false']").first()).toBeVisible({
    timeout: MODEL_TIMEOUT,
  });

  // Déconnexion puis reconnexion : la conversation est retrouvée.
  await page.getByRole("button", { name: "Se déconnecter" }).click();
  await page.goto("/connexion");
  await page.getByLabel("Identifiant").fill(owner);
  await page.getByLabel("Mot de passe").fill(PASSWORD);
  await page.getByRole("button", { name: "Se connecter" }).click();
  await expect(page.getByRole("heading", { name: "Assistant clientèle" })).toBeVisible();
  // Reconnexion le même jour : l'assistant réaffiche directement la dernière conversation.
  await expect(page.getByText(text, { exact: true })).toBeVisible();
  await expect(page.locator("article[aria-busy='false']").first()).toBeVisible();
  await page.getByRole("link", { name: "Mes conversations" }).click();
  await expect(page.getByRole("button", { name: new RegExp(text) })).toBeVisible();

  // Un autre client ne la voit pas.
  const other = await browser.newPage();
  await signUp(other, `${owner}.b`);
  await other.getByRole("link", { name: "Mes conversations" }).click();
  await expect(other.getByText("Aucune conversation pour l'instant")).toBeVisible();
  await other.close();
});
