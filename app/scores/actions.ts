"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { isAuthenticated } from "@/lib/auth";
import {
  MAX_PLAYERS,
  categoryOf,
  addRound,
  createSheet,
  deleteRound,
  deleteSheet,
  getSheet,
  setFinished,
  updateSheet,
} from "@/lib/scores";

async function requireSession(next: string): Promise<void> {
  if (!(await isAuthenticated())) redirect(`/login?next=${encodeURIComponent(next)}`);
}

function text(form: FormData, name: string): string | null {
  const value = form.get(name);
  if (typeof value !== "string") return null;
  const trimmed = value.replace(/\s+/g, " ").trim();
  return trimmed === "" ? null : trimmed;
}

/** Une date `AAAA-MM-JJ` valide, ou `null`. */
function isoDate(form: FormData, name: string): string | null {
  const value = text(form, name);
  return value && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value)) ? value : null;
}

/** Seuil de défaite : un entier positif, ou `null` si le champ est vide. */
function threshold(form: FormData): number | null {
  const value = text(form, "loseAt")?.replace(/\s/g, "");
  return value && /^\d{1,6}$/.test(value) && Number(value) > 0 ? Number(value) : null;
}

/** Un entier, éventuellement négatif ; vide ou illisible vaut 0. */
function points(form: FormData, name: string): number {
  const value = text(form, name)?.replace(/\s/g, "").replace("−", "-");
  return value && /^-?\d{1,6}$/.test(value) ? Number(value) : 0;
}

export async function createSheetAction(form: FormData): Promise<void> {
  await requireSession("/scores/nouvelle");
  const category = categoryOf(form.get("category"));
  // Un rami n'a pas besoin de nom : « Rami » suffit.
  const title = text(form, "title") ?? (category === "rami" ? "Rami" : null);
  if (!title) redirect("/scores/nouvelle?categorie=autre&erreur=titre");
  const players: { name: string; startPoints: number }[] = [];
  // Le donneur est choisi par ligne du formulaire ; les lignes vides sont
  // sautées, d'où la conversion en place à la table.
  const dealerRow = Number(form.get("dealer") ?? 0);
  let firstDealer = 0;
  for (let i = 0; i < MAX_PLAYERS; i += 1) {
    const name = text(form, `name${i}`);
    if (!name) continue;
    if (i === dealerRow) firstDealer = players.length;
    players.push({ name, startPoints: points(form, `start${i}`) });
  }
  if (players.length < 2) redirect("/scores/nouvelle?erreur=joueurs");

  const { id } = await createSheet(
    {
      title,
      category,
      playedOn: isoDate(form, "playedOn"),
      lowWins: form.get("lowWins") === "on",
      firstDealer,
      loseAt: threshold(form),
      players,
    },
    text(form, "nonce") ?? crypto.randomUUID(),
  );
  revalidatePath("/scores");
  redirect(`/scores/${id}`);
}

export async function addRoundAction(form: FormData): Promise<void> {
  const id = text(form, "sheetId") ?? "";
  await requireSession(`/scores/${id}`);
  const sheet = await getSheet(id);
  if (!sheet) redirect("/scores");

  const entries: Record<string, number> = {};
  for (const player of sheet.players) entries[player.id] = points(form, `p_${player.id}`);
  await addRound(id, text(form, "nonce") ?? crypto.randomUUID(), entries);

  revalidatePath("/scores");
  redirect(`/scores/${id}`);
}

export async function deleteRoundAction(form: FormData): Promise<void> {
  const id = text(form, "sheetId") ?? "";
  await requireSession(`/scores/${id}`);
  const roundId = text(form, "roundId");
  if (roundId) await deleteRound(id, roundId);
  redirect(`/scores/${id}#manches`);
}

export async function updateSheetAction(form: FormData): Promise<void> {
  const id = text(form, "sheetId") ?? "";
  await requireSession(`/scores/${id}`);
  await updateSheet(id, {
    title: text(form, "title") ?? "Partie",
    category: categoryOf(form.get("category")),
    playedOn: isoDate(form, "playedOn"),
    lowWins: form.get("lowWins") === "on",
    firstDealer: Number(form.get("firstDealer") ?? 0) || 0,
    loseAt: threshold(form),
  });
  revalidatePath("/scores");
  redirect(`/scores/${id}`);
}

export async function finishSheetAction(form: FormData): Promise<void> {
  const id = text(form, "sheetId") ?? "";
  await requireSession(`/scores/${id}`);
  await setFinished(id, form.get("finished") === "1");
  revalidatePath("/scores");
  redirect(`/scores/${id}`);
}

export async function deleteSheetAction(form: FormData): Promise<void> {
  const id = text(form, "sheetId") ?? "";
  await requireSession(`/scores/${id}`);
  if (form.get("confirm") !== "on") redirect(`/scores/${id}?erreur=confirmation`);
  await deleteSheet(id);
  revalidatePath("/scores");
  redirect("/scores");
}
