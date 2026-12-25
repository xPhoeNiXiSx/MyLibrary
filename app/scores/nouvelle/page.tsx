import Link from "next/link";

import { parisToday } from "@/lib/format";
import { CATEGORIES, MAX_PLAYERS, categoryOf } from "@/lib/scores";

import { Masthead } from "../../masthead";
import { SubmitButton } from "../../submit-button";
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
  searchParams: Promise<{
    titre?: string;
    categorie?: string;
    j?: string | string[];
    donneur?: string;
    erreur?: string;
  }>;
}) {
  const { titre, categorie, j, donneur, erreur } = await searchParams;
  // Sans précision : un titre qui parle de rami est un rami.
  const category = categorie ? categoryOf(categorie) : /rami/i.test(titre ?? "") ? "rami" : "autre";
  const preset = (Array.isArray(j) ? j : j ? [j] : []).map((entry) => {
    const at = entry.lastIndexOf(":");
    return at > 0 ? { name: entry.slice(0, at), start: entry.slice(at + 1) } : { name: entry, start: "" };
  });
  const rows = Math.max(4, preset.length);
  const dealer = Math.max(0, preset.findIndex((p) => p.name === donneur));

  return (
    <main className="page narrow games">
      <Masthead />
      <Link href="/scores" className="back-link">‹ Feuilles de score</Link>
      <h1 className="page-title">Nouvelle partie</h1>

      <form action={createSheetAction} className="panel form">
        <input type="hidden" name="nonce" value={crypto.randomUUID()} />
        <fieldset className="check-group">
          <legend>Catégorie</legend>
          <div className="chip-row">
            {CATEGORIES.map(({ key, label }) => (
              <label key={key} className="choice">
                <input type="radio" name="category" value={key} defaultChecked={key === category} />
                <span>{key === "rami" ? "Rami" : "Autre jeu"}</span>
              </label>
            ))}
          </div>
        </fieldset>
        <label>
          Nom de la partie
          <input name="title" defaultValue={titre ?? ""} placeholder="Rami, Tarot, Skyjo…" />
          <small>Facultatif pour un rami. Obligatoire pour un autre jeu.</small>
        </label>
        {erreur === "titre" ? <p className="error">Donne le nom du jeu.</p> : null}
        <label>
          Date
          <input type="date" name="playedOn" defaultValue={parisToday()} required />
        </label>
        <label className="check-row">
          <input type="checkbox" name="lowWins" defaultChecked />
          <span>
            Le moins de points mène
            <small>Comme au rami, où les points sont des pénalités. Décoché, le plus de points mène.</small>
          </span>
        </label>
        <label>
            Perd à
            <input name="loseAt" inputMode="numeric" defaultValue={"500"} placeholder="Pas de limite" />
            <small>Le premier qui atteint ce total a perdu. Vide : pas de limite.</small>
          </label>
        <fieldset className="check-group">
          <legend>Joueurs dans l&apos;ordre de la table, points déjà marqués et premier donneur</legend>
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
                <label className="dealer-pick">
                  <input type="radio" name="dealer" value={i} defaultChecked={i === dealer} />
                  <span>Donne</span>
                </label>
              </div>
            ))}
          </div>
          <small className="hint">
            « Donne » : qui distribue la manche 1. La donne passe ensuite au joueur suivant de la liste.
          </small>
        </fieldset>
        {erreur === "joueurs" ? <p className="error">Il faut au moins deux joueurs.</p> : null}
        <SubmitButton pending="Création…">Commencer la partie</SubmitButton>
      </form>
    </main>
  );
}
