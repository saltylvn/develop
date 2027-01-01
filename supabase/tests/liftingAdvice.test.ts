// Lifting plan advice (supabase/migrations/20261228000000_lifting_advice.sql), tested on a real
// Postgres built from every migration: what the Pi may save, that only you can apply a change to
// your own plan, and that a plan you've edited since is never overwritten.
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { PGlite } from "@electric-sql/pglite";
import { parseLiftingAdvice } from "../../lib/liftingAdvice";
import { asUser, migratedDatabase } from "./database";
import piNotes from "./fixtures/pi-advice.json";

const TYLER = "00000000-0000-0000-0000-0000000000e1";
const OTHER = "00000000-0000-0000-0000-0000000000e2";
const RDL = "00000000-0000-0000-0000-00000000aa01";
const PRESS = "00000000-0000-0000-0000-00000000aa02";
const THEIRS = "00000000-0000-0000-0000-00000000aa03";

const SOURCE = { title: "How to do it", source: "Legion", url: "https://legionathletics.com/single-leg-rdl/" };
const SWAP = {
  type: "alternative", exercise_id: RDL, weekday: 1, basis: "muscles", tip: null,
  from: { name: "Romanian Deadlift", sets: 3, rep_min: 8, rep_max: 10 },
  to: { name: "Single-Leg RDL", sets: 3, rep_min: 8, rep_max: 10 },
  log_reason: "Same top weight for 4 weeks.", article_reason: "Trains each side on its own.", source: SOURCE,
};
const ADJUST = {
  type: "adjustment", exercise_id: PRESS, weekday: 1, basis: "log", tip: null,
  from: { name: "Incline Press", sets: 3, rep_min: 8, rep_max: 10 },
  to: { name: "Incline Press", sets: 3, rep_min: 6, rep_max: 8 },
  log_reason: "10 reps on every set.", article_reason: "Make it harder.", source: SOURCE,
};
const TIP = {
  type: "improvement", exercise_id: null, weekday: null, basis: null, from: null, to: null,
  tip: "Lower the bar slowly", log_reason: "", article_reason: "A harder version.", source: SOURCE,
};
const ADVICE = { headline: "Two small changes", plan_summary: "Chest and back are covered.", items: [SWAP, ADJUST, TIP] };

let db: PGlite;
let today: string;

async function save(note: unknown, forDate = today) {
  await db.exec("set role coach_writer");
  try {
    await db.query("select coach.save_note('advice', $1::date, $2::jsonb, 'gemini-test', 'a1')", [forDate, JSON.stringify(note)]);
  } finally {
    await db.exec("reset role");
  }
}
const decide = (item: number, action: string, user = TYLER) =>
  asUser(db, user, async () =>
    (await db.query<{ r: string | null }>("select public.decide_lifting_advice($1::date, $2, $3) as r", [today, item, action])).rows[0].r);
const advice = (user = TYLER) =>
  asUser(db, user, async () =>
    (await db.query<{ a: { for_date: string; states: string[] } | null }>("select public.my_lifting_advice() as a")).rows[0]?.a ?? null);
const exercise = async (id: string) =>
  (await db.query("select name, target_sets as sets, rep_min, rep_max from public.workout_exercises where id = $1", [id])).rows[0];

beforeAll(async () => {
  db = await migratedDatabase();
  await db.exec("alter table auth.users disable trigger require_invite_code");
  await db.query("insert into auth.users (id, email) values ($1, 'tyler@example.com'), ($2, 'other@example.com')", [TYLER, OTHER]);
  await db.exec("alter table auth.users enable trigger require_invite_code");
  await db.query("insert into coach.config (user_id) values ($1)", [TYLER]);
  ({ today } = (await db.query<{ today: string }>("select current_date::text as today")).rows[0]);
}, 60_000);

beforeEach(async () => {
  await db.exec("delete from coach.notes; delete from public.workout_days;");
  for (const [user, rows] of [
    [TYLER, [[RDL, "Romanian Deadlift"], [PRESS, "Incline Press"]]],
    [OTHER, [[THEIRS, "Romanian Deadlift"]]],
  ] as const) {
    const { rows: days } = await db.query<{ id: string }>(
      "insert into public.workout_days (user_id, weekday, kind, title) values ($1, 1, 'lift', 'Lift') returning id", [user]);
    for (const [id, name] of rows)
      await db.query("insert into public.workout_exercises (id, user_id, day_id, name, target_sets, rep_min, rep_max) values ($1, $2, $3, $4, 3, 8, 10)",
        [id, user, days[0].id, name]);
  }
});

describe("what the Pi may save", () => {
  it("saves up to three cited suggestions, or none", async () => {
    await save(ADVICE);
    await save({ ...ADVICE, items: [] });
    expect((await advice())?.states).toEqual([]);
  });

  // The contract between the two repos: notes exactly as the Pi's code writes them (made with made-up
  // data by its advice.py) must be accepted here and readable by the app.
  it("accepts notes as the Pi writes them, and the app can read every suggestion", async () => {
    expect(piNotes.map((n) => n.items.length)).toEqual([2, 1, 0, 1, 0, 2]);
    for (const note of piNotes) {
      await save(note);
      expect(parseLiftingAdvice(await advice())?.items).toHaveLength(note.items.length);
    }
  });

  it.each([
    ["four suggestions", { ...ADVICE, items: [SWAP, ADJUST, TIP, TIP] }],
    ["no article", { ...ADVICE, items: [{ ...SWAP, source: null }] }],
    ["an off-list link", { ...ADVICE, items: [{ ...SWAP, source: { ...SOURCE, url: "https://evil.example.com/x" } }] }],
    ["a link on an upload", { ...ADVICE, items: [{ ...SWAP, source: { ...SOURCE, source: "Your upload" } }] }],
    ["a publisher's article without a link", { ...ADVICE, items: [{ ...SWAP, source: { ...SOURCE, url: null } }] }],
    ["a swap that also changes the sets", { ...ADVICE, items: [{ ...SWAP, to: { ...SWAP.to, sets: 5 } }] }],
    ["an adjustment that renames the exercise", { ...ADVICE, items: [{ ...ADJUST, to: { ...ADJUST.to, name: "Dips" } }] }],
    ["an adjustment that changes nothing", { ...ADVICE, items: [{ ...ADJUST, to: ADJUST.from }] }],
    ["21 sets", { ...ADVICE, items: [{ ...ADJUST, to: { ...ADJUST.to, sets: 21 } }] }],
    ["half a set", { ...ADVICE, items: [{ ...ADJUST, to: { ...ADJUST.to, sets: 2.5 } }] }],
    ["reps the wrong way round", { ...ADVICE, items: [{ ...ADJUST, to: { ...ADJUST.to, rep_min: 12, rep_max: 8 } }] }],
    ["only one end of the reps", { ...ADVICE, items: [{ ...ADJUST, to: { ...ADJUST.to, rep_min: null } }] }],
    ["an exercise id that isn't one", { ...ADVICE, items: [{ ...SWAP, exercise_id: "1 or 1=1" }] }],
    ["a tip that changes the plan", { ...ADVICE, items: [{ ...TIP, to: SWAP.to }] }],
    ["an unknown type", { ...ADVICE, items: [{ ...TIP, type: "delete" }] }],
    ["an extra field", { ...ADVICE, items: [{ ...TIP, html: "<b>" }] }],
    ["a missing field", { ...ADVICE, items: [{ ...SWAP, from: undefined }] }],
  ])("refuses %s", async (_label, note) => {
    await expect(save(note)).rejects.toThrow(/wrong shape/);
  });

  it("only saves today's, and keeps advice for 90 days", async () => {
    const { rows } = await db.query<{ old: string }>("select (current_date - 3)::text as old");
    await expect(save(ADVICE, rows[0].old)).rejects.toThrow(/only for today/);
    await db.query("insert into coach.notes (user_id, kind, for_date, note, model) values ($1, 'advice', current_date - 91, '{}', 'old')", [TYLER]);
    await save(ADVICE);
    expect((await db.query<{ n: number }>("select count(*)::int as n from coach.notes")).rows[0].n).toBe(1);
  });

  it("won't replace advice you've already acted on", async () => {
    await save(ADVICE);
    await decide(2, "skip");
    await expect(save(ADVICE)).rejects.toThrow(/already been acted on/);
  });

  it("can't change the plan itself", async () => {
    await save(ADVICE);
    await db.exec("set role coach_writer");
    try {
      await expect(db.query("update public.workout_exercises set name = 'x'")).rejects.toThrow(/permission denied/);
      await expect(db.query("select public.decide_lifting_advice(current_date, 0, 'apply')")).rejects.toThrow(/permission denied/);
    } finally {
      await db.exec("reset role");
    }
    expect(await exercise(RDL)).toEqual(SWAP.from);
  });
});

describe("apply, skip and undo", () => {
  beforeEach(() => save(ADVICE));

  it("applies a swap and an adjustment, and undoes them", async () => {
    expect(await decide(0, "apply")).toBe("applied");
    expect(await decide(1, "apply")).toBe("applied");
    expect(await exercise(RDL)).toEqual(SWAP.to);
    expect(await exercise(PRESS)).toEqual(ADJUST.to);
    expect((await advice())?.states).toEqual(["applied", "applied", "open"]);
    expect(await decide(0, "undo")).toBe("open");
    expect(await exercise(RDL)).toEqual(SWAP.from);
    expect((await advice())?.states).toEqual(["open", "applied", "open"]);
  });

  it("skips without touching the plan, and a tip never touches it", async () => {
    expect(await decide(0, "skip")).toBe("skipped");
    expect(await decide(0, "apply")).toBe("skipped"); // undo first
    expect(await decide(2, "apply")).toBe("applied");
    expect(await decide(2, "undo")).toBe("open");
    expect(await exercise(RDL)).toEqual(SWAP.from);
  });

  it("does nothing on a repeated tap", async () => {
    await decide(0, "apply");
    expect(await decide(0, "apply")).toBe("applied");
    expect(await decide(1, "undo")).toBe("open");
    expect(await exercise(RDL)).toEqual(SWAP.to);
  });

  it("never overwrites an exercise you've changed or deleted since", async () => {
    await db.query("update public.workout_exercises set target_sets = 5 where id = $1", [RDL]);
    await db.query("delete from public.workout_exercises where id = $1", [PRESS]);
    expect((await advice())?.states).toEqual(["stale", "stale", "open"]);
    expect(await decide(0, "apply")).toBe("stale");
    expect(await decide(1, "apply")).toBe("stale");
    expect(await exercise(RDL)).toEqual({ ...SWAP.from, sets: 5 });
  });

  it("won't undo over a later edit", async () => {
    await decide(0, "apply");
    await db.query("update public.workout_exercises set rep_max = 15 where id = $1", [RDL]);
    expect(await decide(0, "undo")).toBe("stale");
    expect(await exercise(RDL)).toEqual({ ...SWAP.to, rep_max: 15 });
  });

  it("won't swap in an exercise that's already on that day", async () => {
    await db.query("update public.workout_exercises set name = 'single-leg rdl' where id = $1", [PRESS]);
    expect(await decide(0, "apply")).toBe("stale");
  });

  it("refuses unknown suggestions and actions", async () => {
    expect(await decide(9, "apply")).toBeNull();
    expect(await decide(-1, "apply")).toBeNull();
    expect(await decide(0, "delete")).toBeNull();
  });
});

describe("whose advice it is", () => {
  it("shows and changes only your own", async () => {
    await save(ADVICE);
    expect(await advice(OTHER)).toBeNull();
    expect(await decide(0, "apply", OTHER)).toBeNull();
    expect(await exercise(RDL)).toEqual(SWAP.from);
  });

  it("can't reach another person's exercise, even if the note names it", async () => {
    await save({ ...ADVICE, items: [{ ...SWAP, exercise_id: THEIRS }] });
    expect(await decide(0, "apply")).toBe("stale");
    expect(await exercise(THEIRS)).toEqual(SWAP.from);
  });

  it("can't be used signed out, and the helpers aren't callable", async () => {
    await db.exec("set role anon");
    try {
      await expect(db.query("select public.my_lifting_advice()")).rejects.toThrow(/permission denied/);
      await expect(db.query("select public.decide_lifting_advice(current_date, 0, 'apply')")).rejects.toThrow(/permission denied/);
    } finally {
      await db.exec("reset role");
    }
    await asUser(db, TYLER, async () => {
      await expect(db.query("select coach.valid_advice_item('{}')")).rejects.toThrow(/permission denied/);
    });
  });

  it("tells the tab bar there's new advice that day", async () => {
    const ready = () => asUser(db, TYLER, async () =>
      (await db.query<{ r: boolean }>("select (public.my_coach_panel($1::date) ->> 'advice_ready')::boolean as r", [today])).rows[0].r);
    expect(await ready()).toBe(false);
    await save(ADVICE);
    expect(await ready()).toBe(true);
  });
});
