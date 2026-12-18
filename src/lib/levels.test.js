import test from "node:test";
import assert from "node:assert/strict";
import { getLevel, getSkillPoints } from "./levels.js";

test("skill points use difficulty weights and ignore duplicate or unknown ids", () => {
  assert.equal(getSkillPoints(["push-ups", "push-ups", "muscle-up", "not-a-skill"]), 4);
});

test("level and next-level progress update at weighted thresholds", () => {
  assert.equal(getLevel(["push-ups", "pull-ups", "dips"]).name, "Rookie");
  assert.equal(getLevel(["push-ups", "pull-ups", "dips"]).progress, 0);
  assert.equal(getLevel(["push-ups", "pull-ups", "dips", "plank"]).progress, 25);
});

test("expert threshold awards the final level without exceeding full progress", () => {
  const result = getLevel([
    "push-ups", "pull-ups", "dips", "plank", "l-sit",
    "muscle-up", "handstand", "handstand-push-up", "front-lever", "back-lever",
    "planche", "full-front-lever", "human-flag", "victorian", "maltese"
  ]);
  assert.equal(result.name, "Calisthenics Master");
  assert.equal(result.progress, 100);
  assert.equal(result.nextLevel, null);
});
