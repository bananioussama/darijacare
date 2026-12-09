// Inscription du client : il crée lui-même son compte, qui garde ses conversations.
import { useState } from "react";
import { Link, useNavigate } from "react-router";

import { ApiError } from "../api/client";
import AuthShell from "../components/AuthShell";
import { useClient } from "../lib/clientAuth";
import { useTitle } from "../lib/useTitle";

const EMPTY = { username: "", password: "", confirm: "" };

function explain(error: unknown): string {
  if (!(error instanceof ApiError)) return "Inscription impossible.";
  if (error.status === 422) {
    return (
      "Vérifiez l'identifiant (3 à 64 caractères : lettres, chiffres, point, tiret, tiret bas) " +
      "et le mot de passe (8 caractères minimum)."
    );
  }
  return error.message;
}

export default function RegisterPage() {
  useTitle("Inscription");
  const { client, register } = useClient();
  const navigate = useNavigate();
  const [form, setForm] = useState(EMPTY);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (client) {
    return (
      <div className="carte mx-auto max-w-md p-6">
        <h1 className="titre-page">Déjà connecté</h1>
        <p className="mt-2">
          Vous êtes connecté en tant que <strong>{client.username}</strong>.
        </p>
        <Link to="/" className="bouton-principal mt-4">
          Aller à l'assistant
        </Link>
      </div>
    );
  }

  async function submit(event: React.FormEvent): Promise<void> {
    event.preventDefault();
    setError(null);
    if (form.password !== form.confirm) {
      setError("Les deux mots de passe ne correspondent pas.");
      return;
    }
    setBusy(true);
    try {
      await register(form.username.trim(), form.password);
      navigate("/", { replace: true });
    } catch (e) {
      setError(explain(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthShell>
      <h1 className="titre-page">Créer un compte</h1>
      <p className="mt-1 text-sm text-texte-2">
        Votre compte garde vos conversations : vous les retrouvez à chaque connexion, et personne
        d'autre ne peut les lire.
      </p>
      <form className="mt-4 space-y-4" onSubmit={(event) => void submit(event)}>
        <div>
          <label htmlFor="inscription-identifiant" className="block text-sm font-semibold">
            Identifiant
          </label>
          <input
            id="inscription-identifiant"
            className="champ mt-1"
            dir="ltr"
            autoComplete="username"
            required
            minLength={3}
            maxLength={64}
            pattern="[a-zA-Z0-9._\-]+"
            aria-describedby="inscription-identifiant-aide"
            value={form.username}
            onChange={(e) => setForm({ ...form, username: e.target.value })}
          />
          <p id="inscription-identifiant-aide" className="mt-1 text-xs text-texte-2">
            3 à 64 caractères : lettres, chiffres, point, tiret, tiret bas.
          </p>
        </div>
        <div>
          <label htmlFor="inscription-mot-de-passe" className="block text-sm font-semibold">
            Mot de passe (8 caractères min.)
          </label>
          <input
            id="inscription-mot-de-passe"
            type="password"
            className="champ mt-1"
            dir="ltr"
            autoComplete="new-password"
            required
            minLength={8}
            maxLength={256}
            value={form.password}
            onChange={(e) => setForm({ ...form, password: e.target.value })}
          />
        </div>
        <div>
          <label htmlFor="inscription-confirmation" className="block text-sm font-semibold">
            Confirmer le mot de passe
          </label>
          <input
            id="inscription-confirmation"
            type="password"
            className="champ mt-1"
            dir="ltr"
            autoComplete="new-password"
            required
            minLength={8}
            maxLength={256}
            value={form.confirm}
            onChange={(e) => setForm({ ...form, confirm: e.target.value })}
          />
        </div>
        {error && (
          <p className="text-sm text-[#9B1C1C]" role="alert">
            {error}
          </p>
        )}
        <button type="submit" className="bouton-principal w-full" disabled={busy}>
          {busy ? "Création…" : "Créer mon compte"}
        </button>
      </form>
      <p className="mt-4 text-center text-sm text-texte-2">
        Déjà un compte ?{" "}
        <Link to="/connexion" className="font-semibold text-vif underline">
          Se connecter
        </Link>
      </p>
    </AuthShell>
  );
}
