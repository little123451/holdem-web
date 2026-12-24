// Lightweight deterministic checks + timing for the post-hand exact equity function.
import assert from "node:assert/strict";
import { performance } from "node:perf_hooks";
import { calculateActualEquity } from "../src/core/equity.ts";

// River: hero has the nuts vs any opponent -> 100%.
{
  const r = calculateActualEquity({
    hole: ["As", "Ks"],
    board: ["Qs", "Js", "Ts", "2c", "3d"],
    opponents: [["2h", "2d"], ["4c", "5c"]],
  });
  assert.equal(r.totalRunouts, 1);
  assert.equal(r.equity, 1);
}
// River: both play the board's broadway straight -> split pot, hero share 1/2.
{
  const r = calculateActualEquity({
    hole: ["2c", "3c"],
    board: ["As", "Kd", "Qh", "Jc", "Td"],
    opponents: [["2d", "3d"]],
  });
  assert.equal(r.equity, 0.5);
  assert.equal(r.totalRunouts, 1);
}
// River: hero loses to a better full house.
{
  const r = calculateActualEquity({
    hole: ["Ac", "Kd"],
    board: ["As", "Ah", "7c", "2d", "9s"],
    opponents: [["Ad", "7d"]],
  });
  assert.equal(r.equity, 0);
}
// Turn: one river card remains; with only two players the deck has 44 cards.
{
  const r = calculateActualEquity({
    hole: ["As", "Ah"],
    board: ["2c", "7d", "9h", "4s"],
    opponents: [["Ks", "Kh"]],
  });
  assert.equal(r.totalRunouts, 44);
  assert.ok(r.equity > 0.9 && r.equity <= 1);
}
// Flop: C(45,2)=990 runouts without dead cards.
{
  const r = calculateActualEquity({
    hole: ["As", "Ah"],
    board: ["2c", "7d", "9h"],
    opponents: [["Ks", "Kh"]],
  });
  assert.equal(r.totalRunouts, 990);
  assert.ok(r.equity > 0.8 && r.equity < 1);
}
// Dead folded cards must shrink the deck but not become contestants.
{
  const withoutDead = calculateActualEquity({
    hole: ["As", "Ah"],
    board: [],
    opponents: [["Ks", "Kh"], ["Qs", "Qh"]],
  });
  const withDead = calculateActualEquity({
    hole: ["As", "Ah"],
    board: [],
    opponents: [["Ks", "Kh"], ["Qs", "Qh"]],
    deadCards: ["2c", "3d"],
  });
  assert.equal(withoutDead.totalRunouts, 1370754); // C(46,5)
  assert.equal(withDead.totalRunouts, 1086008); // C(44,5)
  assert.notEqual(withoutDead.equity, withDead.equity);
}

function timed(label: string, input: Parameters<typeof calculateActualEquity>[0]) {
  const t0 = performance.now();
  const r = calculateActualEquity(input);
  const ms = performance.now() - t0;
  console.log(`${label}: ${(r.equity * 100).toFixed(2)}% over ${r.totalRunouts} runouts, ${ms.toFixed(0)} ms`);
}

timed("AA vs KK preflop", {
  hole: ["As", "Ah"],
  board: [],
  opponents: [["Ks", "Kh"]],
});
timed("6-way preflop (5 opponents)", {
  hole: ["As", "Ah"],
  board: [],
  opponents: [
    ["Ks", "Kh"],
    ["Qs", "Qh"],
    ["Js", "Jh"],
    ["Ts", "Th"],
    ["9s", "9h"],
  ],
});
console.log("ACTUAL_EQUITY_SMOKE_OK");
