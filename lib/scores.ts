import { query } from "@/lib/db";

/**
 * Feuilles de score : on note les points de chaque manche, les totaux et le
 * classement se déduisent. Rien de calculé n'est stocké.
 */

/** Catégories de parties : le rami à part, tout le reste ensemble. */
export type SheetCategory = "rami" | "autre";
export const CATEGORIES: { key: SheetCategory; label: string }[] = [
  { key: "rami", label: "Rami" },
  { key: "autre", label: "Autres jeux" },
];

export function categoryOf(value: unknown): SheetCategory {
  return value === "rami" ? "rami" : "autre";
}

/** Nombre de joueurs maximum d'une feuille : au-delà, la grille ne tient plus. */
export const MAX_PLAYERS = 8;

export type ScorePlayer = { id: string; name: string; startPoints: number; total: number };

export type ScoreRound = {
  id: string;
  /**
   * Numéro de manche. Quand la feuille a démarré avec des points déjà
   * marqués, ces points sont la manche 1 et la première manche saisie est la 2.
   */
  number: number;
  /** Points de la manche, par joueur. Un joueur absent de la manche vaut 0. */
  points: Record<string, number>;
};

export type ScoreSheet = {
  id: string;
  title: string;
  category: SheetCategory;
  /** Jour de la partie, `AAAA-MM-JJ`. */
  playedOn: string;
  lowWins: boolean;
  /** Place à la table de celui qui a distribué la manche 1. */
  firstDealer: number;
  /** Total qui fait perdre la partie, `null` s'il n'y en a pas. */
  loseAt: number | null;
  createdAt: Date;
  finishedAt: Date | null;
  players: ScorePlayer[];
  rounds: ScoreRound[];
  /** Des points de départ non nuls : ils comptent comme la manche 1. */
  startRound: boolean;
  /** Manches jouées, celle des points de départ comprise. */
  played: number;
};

export type SheetSummary = {
  id: string;
  title: string;
  category: SheetCategory;
  playedOn: string;
  lowWins: boolean;
  firstDealer: number;
  finishedAt: Date | null;
  /** Manches jouées, celle des points de départ comprise. */
  rounds: number;
  players: { name: string; total: number }[];
};

/**
 * Place à la table du donneur d'une manche : le premier donneur distribue la
 * manche 1, puis la donne passe au joueur suivant, dans l'ordre de la table.
 */
export function dealerIndex(firstDealer: number, round: number, players: number): number {
  if (players <= 0) return 0;
  const start = ((firstDealer % players) + players) % players;
  return (start + round - 1) % players;
}

/**
 * Les joueurs qui ont atteint le seuil de défaite. Seulement quand le moins
 * de points mène : à l'inverse, atteindre un total fait gagner, pas perdre.
 */
export function losers(players: ScorePlayer[], lowWins: boolean, loseAt: number | null): ScorePlayer[] {
  if (!lowWins || loseAt === null) return [];
  return players.filter((p) => p.total >= loseAt);
}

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
  input: {
    title: string;
    category: SheetCategory;
    /** `AAAA-MM-JJ` ; par défaut, aujourd'hui à Paris. */
    playedOn?: string | null;
    lowWins: boolean;
    firstDealer?: number;
    loseAt?: number | null;
    players: { name: string; startPoints: number }[];
  },
  nonce: string,
): Promise<{ id: string; created: boolean }> {
  const firstDealer = Math.min(Math.max(input.firstDealer ?? 0, 0), Math.max(input.players.length - 1, 0));
  const inserted = await query<{ id: string }>(
    `insert into score_sheets (title, category, low_wins, nonce, first_dealer, lose_at, played_on)
     values ($1, $2, $3, $4, $5, $6, coalesce($7::date, (now() at time zone 'Europe/Paris')::date))
     on conflict (nonce) do nothing returning id`,
    [
      input.title, input.category, input.lowWins, nonce, firstDealer,
      input.loseAt === undefined ? 500 : input.loseAt, input.playedOn ?? null,
    ],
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
    category: string | null;
    played_on: string;
    low_wins: boolean;
    first_dealer: number;
    lose_at: number | null;
    created_at: string | Date;
    finished_at: string | Date | null;
  }>(
    `select id, title, category, to_char(played_on, 'YYYY-MM-DD') as played_on,
            low_wins, first_dealer, lose_at, created_at, finished_at
       from score_sheets where id = $1`,
    [id],
  );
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
  const startRound = players.some((p) => Number(p.start_points) !== 0);
  const offset = startRound ? 1 : 0;
  const roundList = rounds.map((r, i) => ({ id: r.id, number: i + 1 + offset, points: byRound.get(r.id) ?? {} }));

  return {
    id: sheet.id,
    title: sheet.title,
    category: categoryOf(sheet.category),
    playedOn: sheet.played_on,
    lowWins: sheet.low_wins,
    firstDealer: Number(sheet.first_dealer),
    loseAt: sheet.lose_at === null ? null : Number(sheet.lose_at),
    createdAt: new Date(sheet.created_at),
    finishedAt: sheet.finished_at ? new Date(sheet.finished_at) : null,
    players: players.map((p) => ({
      id: p.id,
      name: p.name,
      startPoints: Number(p.start_points),
      total: Number(p.start_points) + roundList.reduce((sum, r) => sum + (r.points[p.id] ?? 0), 0),
    })),
    rounds: roundList,
    startRound,
    played: roundList.length + offset,
  };
}

/**
 * Parties en cours d'abord, puis les terminées, les plus récentes en tête ;
 * d'une seule catégorie si on la précise.
 */
export async function listSheets(category?: SheetCategory): Promise<SheetSummary[]> {
  const rows = await query<{
    id: string;
    title: string;
    category: string | null;
    played_on: string;
    low_wins: boolean;
    first_dealer: number;
    finished_at: string | Date | null;
    rounds: number | string;
    names: string[];
    totals: (number | string)[];
  }>(
    `select s.id, s.title, s.category, to_char(s.played_on, 'YYYY-MM-DD') as played_on,
            s.low_wins, s.first_dealer, s.finished_at,
            (select count(*) from score_rounds r where r.sheet_id = s.id)
              + (bool_or(p.start_points <> 0))::int as rounds,
            array_agg(p.name order by p.position) as names,
            array_agg(p.start_points + coalesce((
              select sum(e.points) from score_entries e where e.player_id = p.id
            ), 0) order by p.position) as totals
       from score_sheets s join score_players p on p.sheet_id = s.id
      where $1::text is null or coalesce(s.category, 'autre') = $1
      group by s.id
      order by s.finished_at is not null, s.played_on desc, s.created_at desc`,
    [category ?? null],
  );
  return rows.map((r) => ({
    id: r.id,
    title: r.title,
    category: categoryOf(r.category),
    playedOn: r.played_on,
    lowWins: r.low_wins,
    firstDealer: Number(r.first_dealer),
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

export async function updateSheet(
  id: string,
  fields: {
    title: string;
    category: SheetCategory;
    playedOn: string | null;
    lowWins: boolean;
    firstDealer: number;
    loseAt: number | null;
  },
): Promise<void> {
  // La place est bornée au nombre de joueurs de la feuille.
  await query(
    `update score_sheets
        set title = $2, low_wins = $3, lose_at = $5, category = $6,
            played_on = coalesce($7::date, played_on),
            first_dealer = least(greatest($4::int, 0),
              (select count(*) - 1 from score_players where sheet_id = $1))
      where id = $1`,
    [id, fields.title, fields.lowWins, fields.firstDealer, fields.loseAt, fields.category, fields.playedOn],
  );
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
