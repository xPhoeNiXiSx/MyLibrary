import Link from "next/link";

import { MAX_PLAYERS } from "@/lib/scores";

import { Masthead } from "../../../masthead";
import { SubmitButton } from "../../../submit-button";
import { createSheetAction } from "../actions";

export const dynamic = "force-dynamic";

/**
 * Nouvelle feuille de score. Le formulaire se pré-remplit depuis l'adresse —
 * `?titre=Rami&j=Anaïs:108&j=Maman:26` — pour partager une partie déjà
 * commencée en un lien.
 */
export default async function NewSheetPage({
  searchParams,
}: {
  searchParams: Promise<{ titre?: string; j?: string | string[]; erreur?: string }>;
}) {
  const { titre, j, erreur } = await searchParams;
  const preset = (Array.isArray(j) ? j : j ? [j] : []).map((entry) => {
    const at = entry.lastIndexOf(":");
    return at > 0 ? { name: entry.slice(0, at), start: entry.slice(at + 1) } : { name: entry, start: "" };
  });
  const rows = Math.max(4, preset.length);

  return (
    <main className="page narrow games">
      <Masthead />
      <Link href="/jeux/scores" className="back-link">‹ Feuilles de score</Link>
      <h1 className="page-title">Nouvelle partie</h1>

      <form action={createSheetAction} className="panel form">
        <input type="hidden" name="nonce" value={crypto.randomUUID()} />
        <label>
          Jeu
          <input name="title" defaultValue={titre ?? ""} placeholder="Rami, Tarot, Skyjo…" required />
        </label>
        <label className="check-row">
          <input type="checkbox" name="lowWins" defaultChecked />
          <span>
            Le moins de points mène
            <small>Comme au rami, où les points sont des pénalités. Décoché, le plus de points mène.</small>
          </span>
        </label>
        <fieldset className="check-group">
          <legend>Joueurs et points déjà marqués</legend>
          <div className="player-fields">
            {Array.from({ length: Math.min(MAX_PLAYERS, rows + 2) }, (_, i) => (
              <div className="row" key={i}>
                <label className="grow">
                  <span className="sr-only">Joueur {i + 1}</span>
                  <input name={`name${i}`} defaultValue={preset[i]?.name ?? ""} placeholder={`Joueur ${i + 1}`} />
                </label>
                <label className="narrow">
                  <span className="sr-only">Points de départ du joueur {i + 1}</span>
                  <input name={`start${i}`} inputMode="numeric" defaultValue={preset[i]?.start ?? ""} placeholder="0" />
                </label>
              </div>
            ))}
          </div>
        </fieldset>
        {erreur === "joueurs" ? <p className="error">Il faut au moins deux joueurs.</p> : null}
        <SubmitButton pending="Création…">Commencer la partie</SubmitButton>
      </form>
    </main>
  );
}
