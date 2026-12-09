// Vérifie une fois, avant les parcours, que le compte administrateur se connecte.
import { request, type FullConfig } from "@playwright/test";

export default async function globalSetup(config: FullConfig): Promise<void> {
  const admin = process.env.DARIJACARE_ADMIN_USERNAME;
  const adminPassword = process.env.DARIJACARE_ADMIN_PASSWORD;
  if (!admin || !adminPassword) {
    throw new Error("DARIJACARE_ADMIN_USERNAME et DARIJACARE_ADMIN_PASSWORD requis (.env)");
  }
  const baseURL = String(config.projects[0].use.baseURL);
  const api = await request.newContext({ baseURL, ignoreHTTPSErrors: true });
  try {
    const login = await api.post("/api/auth/login", {
      data: { username: admin, password: adminPassword },
    });
    if (!login.ok()) throw new Error(`Connexion administrateur impossible (${login.status()})`);
  } finally {
    await api.dispose();
  }
}
