import Link from "next/link";

import { listSheets, rankPlayers } from "@/lib/scores";

import { Masthead } from "../../masthead";

export const dynamic = "force-dynamic";

export default async function SheetsPage() {
  const sheets = await listSheets();
  return (
    <main className="page narrow games">
      <Masthead />
      <Link href="/jeux" className="back-link">‹ Mes jeux</Link>
      <div className="title-row">
        <div>
          <h1 className="page-title">Feuilles de score</h1>
          <p className="subtitle">Les points de chaque manche, les totaux se font seuls.</p>
        </div>
        <Link href="/jeux/scores/nouvelle" className="pill-button">+ Partie</Link>
      </div>
      {sheets.length === 0 ? (
        <div className="panel">
          <h2>Aucune partie</h2>
          <p className="hint">Commence une partie pour compter les points manche après manche.</p>
        </div>
      ) : (
        <ul className="series-list">
          {sheets.map((s) => {
            const leader = rankPlayers(
              s.players.map((p, i) => ({ id: String(i), name: p.name, startPoints: 0, total: p.total })),
              s.lowWins,
            ).filter((p) => p.leading);
            return (
              <li key={s.id}>
                <Link href={`/jeux/scores/${s.id}`} className="series-card sheet-card">
                  <div className="series-card-body">
                    <div className="series-card-head">
                      <span className="series-name">{s.title}</span>
                      <span className="series-count">
                        {s.finishedAt ? "Terminée" : `${s.rounds} manche${s.rounds > 1 ? "s" : ""}`}
                      </span>
                    </div>
                    <span className="series-line">
                      <span className="series-next">
                        {s.finishedAt ? "Gagné par " : "En tête : "}
                        {leader.map((p) => p.name).join(" et ")}
                      </span>
                    </span>
                    <span className="subtitle">{s.players.map((p) => `${p.name} ${p.total}`).join(" · ")}</span>
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </main>
  );
}
