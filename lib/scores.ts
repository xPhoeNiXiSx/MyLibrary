import { query } from "@/lib/db";

/**
 * Feuilles de score : on note les points de chaque manche, les totaux et le
 * classement se déduisent. Rien de calculé n'est stocké.
 */

/** Nombre de joueurs maximum d'une feuille : au-delà, la grille ne tient plus. */
export const MAX_PLAYERS = 8;

export type ScorePlayer = { id: string; name: string; startPoints: number; total: number };

export type ScoreRound = {
  id: string;
  /** Numéro de manche, à partir de 1. */
  number: number;
  /** Points de la manche, par joueur. Un joueur absent de la manche vaut 0. */
  points: Record<string, number>;
};

export type ScoreSheet = {
  id: string;
  title: string;
  lowWins: boolean;
  createdAt: Date;
  finishedAt: Date | null;
  players: ScorePlayer[];
  rounds: ScoreRound[];
};

export type SheetSummary = {
  id: string;
  title: string;
  lowWins: boolean;
  finishedAt: Date | null;
  rounds: number;
  players: { name: string; total: number }[];
};

export type Ranked = ScorePlayer & { rank: number; leading: boolean };

/**
 * Classement : le moins de points en tête quand `lowWins`, le plus sinon.
 * Les ex æquo partagent le même rang. L'ordre de la table départage
 * l'affichage, jamais le rang.
 */
export function rankPlayers(players: ScorePlayer[], lowWins: boolean): Ranked[] {
  const sorted = players
    .map((p, index) => ({ p, index }))
    .sort((a, b) => (lowWins ? a.p.total - b.p.total : b.p.total - a.p.total) || a.index - b.index);
  const best = sorted[0]?.p.total;
  let rank = 0;
  let previous: number | null = null;
  return sorted.map(({ p }, i) => {
    if (p.total !== previous) rank = i + 1;
    previous = p.total;
    return { ...p, rank, leading: p.total === best };
  });
}

export async function createSheet(
  input: { title: string; lowWins: boolean; players: { name: string; startPoints: number }[] },
  nonce: string,
): Promise<{ id: string; created: boolean }> {
  const inserted = await query<{ id: string }>(
    `insert into score_sheets (title, low_wins, nonce) values ($1, $2, $3)
     on conflict (nonce) do nothing returning id`,
    [input.title, input.lowWins, nonce],
  );
  if (!inserted[0]) {
    const existing = await query<{ id: string }>(`select id from score_sheets where nonce = $1`, [nonce]);
    return { id: existing[0].id, created: false };
  }
  const id = inserted[0].id;
  await query(
    `insert into score_players (sheet_id, position, name, start_points)
     select $1, p.position, p.name, p.start
       from unnest($2::int[], $3::text[], $4::int[]) as p(position, name, start)`,
    [
      id,
      input.players.map((_, i) => i),
      input.players.map((p) => p.name),
      input.players.map((p) => p.startPoints),
    ],
  );
  return { id, created: true };
}

export async function getSheet(id: string): Promise<ScoreSheet | null> {
  if (!isUuid(id)) return null;
  const sheets = await query<{
    id: string;
    title: string;
    low_wins: boolean;
    created_at: string | Date;
    finished_at: string | Date | null;
  }>(`select id, title, low_wins, created_at, finished_at from score_sheets where id = $1`, [id]);
  const sheet = sheets[0];
  if (!sheet) return null;

  const [players, rounds, entries] = await Promise.all([
    query<{ id: string; name: string; start_points: number }>(
      `select id, name, start_points from score_players where sheet_id = $1 order by position`,
      [id],
    ),
    query<{ id: string }>(
      `select id from score_rounds where sheet_id = $1 order by created_at, id`,
      [id],
    ),
    query<{ round_id: string; player_id: string; points: number }>(
      `select e.round_id, e.player_id, e.points
         from score_entries e join score_rounds r on r.id = e.round_id
        where r.sheet_id = $1`,
      [id],
    ),
  ]);

  const byRound = new Map<string, Record<string, number>>();
  for (const e of entries) {
    const points = byRound.get(e.round_id) ?? {};
    points[e.player_id] = Number(e.points);
    byRound.set(e.round_id, points);
  }
  const roundList = rounds.map((r, i) => ({ id: r.id, number: i + 1, points: byRound.get(r.id) ?? {} }));

  return {
    id: sheet.id,
    title: sheet.title,
    lowWins: sheet.low_wins,
    createdAt: new Date(sheet.created_at),
    finishedAt: sheet.finished_at ? new Date(sheet.finished_at) : null,
    players: players.map((p) => ({
      id: p.id,
      name: p.name,
      startPoints: Number(p.start_points),
      total: Number(p.start_points) + roundList.reduce((sum, r) => sum + (r.points[p.id] ?? 0), 0),
    })),
    rounds: roundList,
  };
}

/** Parties en cours d'abord, puis les terminées, les plus récentes en tête. */
export async function listSheets(): Promise<SheetSummary[]> {
  const rows = await query<{
    id: string;
    title: string;
    low_wins: boolean;
    finished_at: string | Date | null;
    rounds: number | string;
    names: string[];
    totals: (number | string)[];
  }>(
    `select s.id, s.title, s.low_wins, s.finished_at,
            (select count(*) from score_rounds r where r.sheet_id = s.id) as rounds,
            array_agg(p.name order by p.position) as names,
            array_agg(p.start_points + coalesce((
              select sum(e.points) from score_entries e where e.player_id = p.id
            ), 0) order by p.position) as totals
       from score_sheets s join score_players p on p.sheet_id = s.id
      group by s.id
      order by s.finished_at is not null, s.created_at desc`,
  );
  return rows.map((r) => ({
    id: r.id,
    title: r.title,
    lowWins: r.low_wins,
    finishedAt: r.finished_at ? new Date(r.finished_at) : null,
    rounds: Number(r.rounds),
    players: r.names.map((name, i) => ({ name, total: Number(r.totals[i]) })),
  }));
}

/** Ajoute une manche. Sans effet si ce formulaire a déjà été envoyé (`nonce`). */
export async function addRound(
  sheetId: string,
  nonce: string,
  points: Record<string, number>,
): Promise<void> {
  const inserted = await query<{ id: string }>(
    `insert into score_rounds (sheet_id, nonce) values ($1, $2)
     on conflict (sheet_id, nonce) do nothing returning id`,
    [sheetId, nonce],
  );
  if (!inserted[0]) return;
  const ids = Object.keys(points);
  // Seuls les joueurs de cette feuille sont retenus, quoi que le formulaire envoie.
  await query(
    `insert into score_entries (round_id, player_id, points)
     select $1, p.id, e.points
       from unnest($2::uuid[], $3::int[]) as e(player_id, points)
       join score_players p on p.id = e.player_id and p.sheet_id = $4`,
    [inserted[0].id, ids, ids.map((id) => points[id]), sheetId],
  );
}

export async function deleteRound(sheetId: string, roundId: string): Promise<void> {
  await query(`delete from score_rounds where id = $1 and sheet_id = $2`, [roundId, sheetId]);
}

export async function updateSheet(id: string, fields: { title: string; lowWins: boolean }): Promise<void> {
  await query(`update score_sheets set title = $2, low_wins = $3 where id = $1`, [id, fields.title, fields.lowWins]);
}

export async function setFinished(id: string, finished: boolean): Promise<void> {
  await query(
    `update score_sheets set finished_at = case when $2 then coalesce(finished_at, now()) else null end where id = $1`,
    [id, finished],
  );
}

export async function deleteSheet(id: string): Promise<void> {
  await query(`delete from score_sheets where id = $1`, [id]);
}

function isUuid(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
}
