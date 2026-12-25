import Link from "next/link";
import { notFound } from "next/navigation";

import { getSheet, rankPlayers } from "@/lib/scores";

import { Masthead } from "../../../masthead";
import { SubmitButton } from "../../../submit-button";
import {
  addRoundAction,
  deleteRoundAction,
  deleteSheetAction,
  finishSheetAction,
  updateSheetAction,
} from "../actions";

export const dynamic = "force-dynamic";

/**
 * Une partie : le classement en tête, la saisie de la manche suivante, puis
 * le détail manche par manche. Le jeton `nonce` change à chaque affichage :
 * une manche envoyée deux fois n'est comptée qu'une fois.
 */
export default async function SheetPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ erreur?: string }>;
}) {
  const { id } = await params;
  const { erreur } = await searchParams;
  const sheet = await getSheet(id);
  if (!sheet) notFound();

  const ranked = rankPlayers(sheet.players, sheet.lowWins);
  const last = sheet.rounds.at(-1);
  const finished = sheet.finishedAt !== null;
  const hasStart = sheet.players.some((p) => p.startPoints !== 0);

  return (
    <main className="page narrow games">
      <Masthead />
      <Link href="/jeux/scores" className="back-link">‹ Feuilles de score</Link>

      <div>
        <h1 className="page-title">{sheet.title}</h1>
        <p className="subtitle">
          {finished ? "Partie terminée" : `Manche ${sheet.rounds.length + 1}`} ·{" "}
          {sheet.lowWins ? "le moins de points mène" : "le plus de points mène"}
        </p>
      </div>

      {/* Classement */}
      <ol className="scoreboard">
        {ranked.map((p) => {
          const delta = last ? (last.points[p.id] ?? 0) : null;
          return (
            <li key={p.id} className={p.leading ? "leading" : undefined}>
              <span className="score-rank">{p.rank}</span>
              <span className="score-name">
                {p.name}
                {p.leading ? <span className="badge">{finished ? "Gagnant" : "En tête"}</span> : null}
              </span>
              <span className="score-total">
                <em>{p.total}</em>
                {delta !== null ? <small>{delta > 0 ? `+${delta}` : delta} à la dernière manche</small> : null}
              </span>
            </li>
          );
        })}
      </ol>

      {/* Manche suivante */}
      {!finished ? (
        <section>
          <div className="section-head">
            <h2>Manche {sheet.rounds.length + 1}</h2>
            <span>Vide = 0</span>
          </div>
          <form action={addRoundAction} className="panel form">
            <input type="hidden" name="sheetId" value={sheet.id} />
            <input type="hidden" name="nonce" value={crypto.randomUUID()} />
            <div className="round-fields">
              {sheet.players.map((p) => (
                <label key={p.id}>
                  {p.name}
                  <input name={`p_${p.id}`} inputMode="numeric" pattern="-?[0-9]*" placeholder="0" autoComplete="off" />
                </label>
              ))}
            </div>
            <SubmitButton pending="Enregistrement…">Ajouter la manche</SubmitButton>
          </form>
        </section>
      ) : null}

      {/* Détail */}
      {sheet.rounds.length > 0 || hasStart ? (
        <section id="manches">
          <div className="section-head">
            <h2>Manches</h2>
            <span>{sheet.rounds.length}</span>
          </div>
          <div className="panel score-table-wrap">
            <table className="score-table">
              <thead>
                <tr>
                  <th scope="col">Manche</th>
                  {sheet.players.map((p) => (
                    <th scope="col" key={p.id}>{p.name}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {hasStart ? (
                  <tr className="start">
                    <th scope="row">Départ</th>
                    {sheet.players.map((p) => (
                      <td key={p.id}>{p.startPoints}</td>
                    ))}
                  </tr>
                ) : null}
                {sheet.rounds.map((r) => (
                  <tr key={r.id}>
                    <th scope="row">{r.number}</th>
                    {sheet.players.map((p) => (
                      <td key={p.id}>{r.points[p.id] ?? 0}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr>
                  <th scope="row">Total</th>
                  {sheet.players.map((p) => (
                    <td key={p.id}>{p.total}</td>
                  ))}
                </tr>
              </tfoot>
            </table>
          </div>
          {last && !finished ? (
            <form action={deleteRoundAction}>
              <input type="hidden" name="sheetId" value={sheet.id} />
              <input type="hidden" name="roundId" value={last.id} />
              <button type="submit" className="link-button">Annuler la manche {last.number}</button>
            </form>
          ) : null}
        </section>
      ) : null}

      <form action={finishSheetAction} className="form">
        <input type="hidden" name="sheetId" value={sheet.id} />
        <input type="hidden" name="finished" value={finished ? "0" : "1"} />
        <SubmitButton pending="…" className="secondary">
          {finished ? "Reprendre la partie" : "Terminer la partie"}
        </SubmitButton>
      </form>

      <details className="panel settings">
        <summary>Réglages de la partie</summary>
        <form action={updateSheetAction} className="form">
          <input type="hidden" name="sheetId" value={sheet.id} />
          <label>
            Jeu
            <input name="title" defaultValue={sheet.title} required />
          </label>
          <label className="check-row">
            <input type="checkbox" name="lowWins" defaultChecked={sheet.lowWins} />
            <span>Le moins de points mène</span>
          </label>
          <SubmitButton pending="Enregistrement…">Enregistrer</SubmitButton>
        </form>
        <form action={deleteSheetAction} className="form danger-zone">
          <input type="hidden" name="sheetId" value={sheet.id} />
          <label className="check-row">
            <input type="checkbox" name="confirm" required />
            <span>Je veux supprimer cette partie et ses manches</span>
          </label>
          {erreur === "confirmation" ? <p className="error">Coche la case pour confirmer.</p> : null}
          <button type="submit" className="danger">Supprimer la partie</button>
        </form>
      </details>
    </main>
  );
}
