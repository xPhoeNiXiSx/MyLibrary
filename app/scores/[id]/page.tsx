import Link from "next/link";
import { notFound } from "next/navigation";

import { longDate } from "@/lib/format";
import { CATEGORIES, dealerIndex, getSheet, losers, rankPlayers } from "@/lib/scores";

import { Masthead } from "../../masthead";
import { SubmitButton } from "../../submit-button";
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
  const hasStart = sheet.startRound;
  const count = sheet.players.length;
  const nextRound = sheet.played + 1;
  const dealerOf = (round: number) => sheet.players[dealerIndex(sheet.firstDealer, round, count)];
  const nextDealer = dealerOf(nextRound);
  const lost = losers(sheet.players, sheet.lowWins, sheet.loseAt);
  const lostIds = new Set(lost.map((p) => p.id));

  return (
    <main className="page narrow games">
      <Masthead />
      <Link href="/scores" className="back-link">‹ Feuilles de score</Link>

      <div className="sheet-title">
        <div className="chip-row">
          <span className="badge neutral">{sheet.category === "rami" ? "Rami" : "Autre jeu"}</span>
          <span className="badge neutral">
            {longDate(sheet.playedOn)} {sheet.playedOn.slice(0, 4)}
          </span>
        </div>
        <h1 className="page-title">{sheet.title}</h1>
        <p className="subtitle">
          {finished ? "Partie terminée" : `Manche ${nextRound} · ${nextDealer.name} distribue`} ·{" "}
          {sheet.lowWins ? "le moins de points mène" : "le plus de points mène"}
          {sheet.lowWins && sheet.loseAt !== null ? ` · perdu à ${sheet.loseAt}` : ""}
        </p>
      </div>

      {lost.length > 0 ? (
        <p className="lost-banner" role="status">
          {lost.map((p) => p.name).join(" et ")} {lost.length > 1 ? "ont" : "a"} atteint {sheet.loseAt} points :{" "}
          perdu !{!finished ? " Tu peux terminer la partie en bas de page." : ""}
        </p>
      ) : null}

      {/* Classement */}
      <ol className="scoreboard">
        {ranked.map((p, index) => {
          const delta = last ? (last.points[p.id] ?? 0) : null;
          // L'écart avec le joueur classé juste devant, posé entre les deux cartes.
          const ahead = ranked[index - 1];
          const gap = ahead ? Math.abs(p.total - ahead.total) : null;
          return (
            <li key={p.id} className={lostIds.has(p.id) ? "lost" : p.leading ? "leading" : undefined}>
              {gap !== null ? (
                <span className="score-gap" aria-label={`${gap} points d'écart avec ${ahead!.name}`}>
                  {gap === 0 ? "=" : `+${gap} pts`}
                </span>
              ) : null}
              <span className="score-rank">{p.rank}</span>
              <span className="score-name">
                <span className="score-player">{p.name}</span>
                {p.leading ? <span className="badge">{finished ? "Gagnant" : "En tête"}</span> : null}
                {lostIds.has(p.id) ? <span className="badge lost">Perdu</span> : null}
                {!finished && p.id === nextDealer.id ? <span className="badge peach">Donne</span> : null}
              </span>
              <span className="score-total">
                <em>{p.total}</em>
                {delta !== null ? <small>{delta > 0 ? `+${delta}` : delta} à la dernière manche</small> : null}
                {sheet.lowWins && sheet.loseAt !== null && !lostIds.has(p.id) ? (
                  <small>{sheet.loseAt - p.total} avant {sheet.loseAt}</small>
                ) : null}
              </span>
            </li>
          );
        })}
      </ol>

      {/* Manche suivante */}
      {!finished ? (
        <section>
          <div className="section-head">
            <h2>Manche {nextRound}</h2>
            <span>{nextDealer.name} distribue</span>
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
            <span>{sheet.played}</span>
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
                    <th scope="row">
                      1<small className="round-dealer">{dealerOf(1).name} · départ</small>
                    </th>
                    {sheet.players.map((p) => (
                      <td key={p.id}>{p.startPoints}</td>
                    ))}
                  </tr>
                ) : null}
                {sheet.rounds.map((r) => (
                  <tr key={r.id}>
                    <th scope="row">
                      {r.number}
                      <small className="round-dealer">{dealerOf(r.number).name}</small>
                    </th>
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
            Nom de la partie
            <input name="title" defaultValue={sheet.title} required />
          </label>
          <label>
            Date
            <input type="date" name="playedOn" defaultValue={sheet.playedOn} required />
          </label>
          <label>
            Catégorie
            <select name="category" defaultValue={sheet.category}>
              {CATEGORIES.map(({ key }) => (
                <option key={key} value={key}>{key === "rami" ? "Rami" : "Autre jeu"}</option>
              ))}
            </select>
          </label>
          <label className="check-row">
            <input type="checkbox" name="lowWins" defaultChecked={sheet.lowWins} />
            <span>Le moins de points mène</span>
          </label>
          <label>
            Perd à
            <input name="loseAt" inputMode="numeric" defaultValue={sheet.loseAt ?? ""} placeholder="Pas de limite" />
            <small>Le premier qui atteint ce total a perdu. Vide : pas de limite.</small>
          </label>
          <label>
            A distribué la manche 1
            <select name="firstDealer" defaultValue={String(sheet.firstDealer)}>
              {sheet.players.map((p, i) => (
                <option key={p.id} value={i}>{p.name}</option>
              ))}
            </select>
            <small>La donne passe ensuite au joueur suivant, dans l&apos;ordre de la table.</small>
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
