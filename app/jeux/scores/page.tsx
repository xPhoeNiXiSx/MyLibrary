import Link from "next/link";

import { CATEGORIES, categoryOf, listSheets, rankPlayers, type SheetSummary } from "@/lib/scores";

import { Masthead } from "../../masthead";

export const dynamic = "force-dynamic";

export default async function SheetsPage({
  searchParams,
}: {
  searchParams: Promise<{ categorie?: string }>;
}) {
  const { categorie } = await searchParams;
  const only = categorie ? categoryOf(categorie) : null;
  const sheets = await listSheets(only ?? undefined);
  const groups = CATEGORIES.filter((c) => !only || c.key === only)
    .map((c) => ({ ...c, sheets: sheets.filter((s) => s.category === c.key) }))
    .filter((g) => g.sheets.length > 0);
  return (
    <main className="page narrow games">
      <Masthead />
      <Link href="/jeux" className="back-link">‹ Mes jeux</Link>
      <div className="title-row">
        <div>
          <h1 className="page-title">Feuilles de score</h1>
          <p className="subtitle">Les points de chaque manche, les totaux se font seuls.</p>
        </div>
        <Link href={`/jeux/scores/nouvelle${only ? `?categorie=${only}` : ""}`} className="pill-button">+ Partie</Link>
      </div>
      <nav className="segmented" aria-label="Catégories">
        <Link href="/jeux/scores" className={only ? undefined : "active"} aria-current={only ? undefined : "page"}>
          Toutes
        </Link>
        {CATEGORIES.map(({ key, label }) => (
          <Link
            key={key}
            href={`/jeux/scores?categorie=${key}`}
            className={only === key ? "active" : undefined}
            aria-current={only === key ? "page" : undefined}
          >
            {label}
          </Link>
        ))}
      </nav>

      {groups.length === 0 ? (
        <div className="panel">
          <h2>Aucune partie</h2>
          <p className="hint">Commence une partie pour compter les points manche après manche.</p>
        </div>
      ) : (
        groups.map((group) => (
          <section key={group.key}>
            <div className="section-head">
              <h2>{group.label}</h2>
              <span>{group.sheets.length}</span>
            </div>
            <ul className="series-list">
              {group.sheets.map((s) => (
                <SheetItem key={s.id} sheet={s} />
              ))}
            </ul>
          </section>
        ))
      )}
    </main>
  );
}

function SheetItem({ sheet: s }: { sheet: SheetSummary }) {
  const leaders = rankPlayers(
    s.players.map((p, i) => ({ id: String(i), name: p.name, startPoints: 0, total: p.total })),
    s.lowWins,
  ).filter((p) => p.leading);
  return (
    <li>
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
              {leaders.map((p) => p.name).join(" et ")}
            </span>
          </span>
          <span className="subtitle">{s.players.map((p) => `${p.name} ${p.total}`).join(" · ")}</span>
        </div>
      </Link>
    </li>
  );
}
