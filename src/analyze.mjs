/**
 * Pure analysis helpers for a battle.training bot page payload.
 * Kept separate from the MCP server so they can be unit-tested
 * without a network connection or an account key.
 */

function sideOf(match, bot) {
  if (match?.a?.bot === bot) return { me: match.a, opp: match.b, index: 0 };
  if (match?.b?.bot === bot) return { me: match.b, opp: match.a, index: 1 };
  return null;
}

function outcomeOf(match, index) {
  if (match.status !== "done") return "pending";
  if (match.winner === null || match.winner === undefined || match.winner < 0) return "draw";
  return match.winner === index ? "win" : "loss";
}

export function analyzeBot(payload, bot, { recent = 20 } = {}) {
  const matches = Array.isArray(payload?.matches) ? payload.matches : [];
  const mine = [];
  for (const match of matches) {
    const side = sideOf(match, bot);
    if (!side) continue;
    mine.push({ match, ...side, outcome: outcomeOf(match, side.index) });
  }
  const done = mine.filter((m) => m.outcome !== "pending");
  const tally = { win: 0, loss: 0, draw: 0 };
  for (const m of done) tally[m.outcome] += 1;

  const opponents = new Map();
  let ratingDelta = 0;
  let ratingSamples = 0;
  for (const m of done) {
    const name = m.opp?.bot ?? "unknown";
    const row = opponents.get(name) ?? { bot: name, win: 0, loss: 0, draw: 0, sets: 0 };
    row[m.outcome] += 1;
    row.sets += 1;
    opponents.set(name, row);
    if (typeof m.me?.rating_before === "number" && typeof m.me?.rating_after === "number") {
      ratingDelta += m.me.rating_after - m.me.rating_before;
      ratingSamples += 1;
    }
  }

  const form = done.slice(0, recent).map((m) => m.outcome[0].toUpperCase()).join("");
  const decided = tally.win + tally.loss;
  return {
    bot,
    handle: payload?.handle ?? null,
    sets_analyzed: done.length,
    pending_sets: mine.length - done.length,
    record: tally,
    win_rate_decided: decided ? Number((tally.win / decided).toFixed(3)) : null,
    recent_form_newest_first: form,
    rating_delta_analyzed: ratingSamples ? ratingDelta : null,
    toughest_opponents: [...opponents.values()]
      .filter((o) => o.loss > o.win)
      .sort((a, b) => b.loss - b.win - (a.loss - a.win) || b.sets - a.sets)
      .slice(0, 5),
    best_matchups: [...opponents.values()]
      .filter((o) => o.win > o.loss)
      .sort((a, b) => b.win - b.loss - (a.win - a.loss) || b.sets - a.sets)
      .slice(0, 5),
    ladders: Array.isArray(payload?.ladders)
      ? payload.ladders.map((l) => ({
          ladder: l.ladder,
          rank: l.rank ?? null,
          of: l.of ?? null,
          rating: l.rating ?? null,
          games: l.games ?? null,
          wins: l.wins ?? null,
          losses: l.losses ?? null,
          draws: l.draws ?? null,
        }))
      : [],
  };
}
