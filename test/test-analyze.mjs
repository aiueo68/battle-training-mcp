import assert from "node:assert/strict";
import { analyzeBot } from "../src/analyze.mjs";

const payload = {
  handle: "tester",
  ladders: [
    { ladder: "public", rank: 12, of: 300, rating: 1400, games: 40, wins: 20, losses: 15, draws: 5 },
  ],
  matches: [
    {
      status: "done", winner: 1,
      a: { bot: "rival", rating_before: 1300, rating_after: 1290 },
      b: { bot: "mine", rating_before: 1300, rating_after: 1310 },
    },
    {
      status: "done", winner: 1,
      a: { bot: "mine", rating_before: 1310, rating_after: 1302 },
      b: { bot: "rival", rating_before: 1290, rating_after: 1298 },
    },
    {
      status: "done", winner: -1,
      a: { bot: "mine", rating_before: 1302, rating_after: 1302 },
      b: { bot: "other", rating_before: 1200, rating_after: 1200 },
    },
    {
      status: "running", winner: null,
      a: { bot: "mine" },
      b: { bot: "other" },
    },
    {
      status: "done", winner: 0,
      a: { bot: "someone" },
      b: { bot: "else" },
    },
  ],
};

const out = analyzeBot(payload, "mine", { recent: 3 });
assert.equal(out.sets_analyzed, 3);
assert.equal(out.pending_sets, 1);
assert.deepEqual(out.record, { win: 1, loss: 1, draw: 1 });
assert.equal(out.win_rate_decided, 0.5);
assert.equal(out.recent_form_newest_first, "WLD");
assert.equal(out.rating_delta_analyzed, 2);
assert.equal(out.ladders[0].rank, 12);
console.log("analyzeBot: all assertions passed");
