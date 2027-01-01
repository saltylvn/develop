// The rules on articles you add by hand, against a real Postgres (see database.ts).
import { beforeAll, describe, expect, it } from "vitest";
import type { PGlite } from "@electric-sql/pglite";
import { asUser, migratedDatabase } from "./database";

const ALICE = "00000000-0000-0000-0000-00000000000a";
const BOB = "00000000-0000-0000-0000-00000000000b";
const DEMO = "00000000-0000-0000-0000-0000000000de";

let db: PGlite;

beforeAll(async () => {
  db = await migratedDatabase();
  await db.exec("alter table auth.users disable trigger require_invite_code");
  for (const [id, email] of [[ALICE, "alice@example.com"], [BOB, "bob@example.com"], [DEMO, "demo@example.com"]]) {
    await db.query("insert into auth.users (id, email) values ($1, $2)", [id, email]);
  }
}, 60_000);

const save = (as: string, owner: string, url: string | null = "https://www.menshealth.com/fitness/a1/", exercises = "[]") =>
  asUser(db, as, () =>
    db.query("insert into public.saved_articles (user_id, saved_on, title, url, body, exercises) values ($1, '2027-01-01', 'Push day', $2, 'Text', $3::jsonb)", [
      owner,
      url,
      exercises,
    ]),
  );

describe("saved articles", () => {
  it("are private: only you can read, change or remove yours", async () => {
    await save(ALICE, ALICE);
    const rows = (as: string) => asUser(db, as, () => db.query("select title from public.saved_articles"));
    expect((await rows(ALICE)).rows).toEqual([{ title: "Push day" }]);
    expect((await rows(BOB)).rows).toEqual([]);
    const removed = await asUser(db, BOB, () => db.query("delete from public.saved_articles where user_id = $1", [ALICE]));
    expect(removed.affectedRows ?? 0).toBe(0);
    await expect(save(BOB, ALICE)).rejects.toThrow(/row-level security/);
  });

  it("can be changed by you (to take one exercise out) and by nobody else", async () => {
    const change = (as: string) => asUser(db, as, () => db.query("update public.saved_articles set body = 'Less text' where user_id = $1", [ALICE]));
    expect((await change(BOB)).affectedRows ?? 0).toBe(0);
    expect((await change(ALICE)).affectedRows).toBe(1);
  });

  it("take an https link or none", async () => {
    await save(ALICE, ALICE, null);
    await expect(save(ALICE, ALICE, "javascript:alert(1)")).rejects.toThrow(/check constraint/);
    await expect(save(ALICE, ALICE, "http://example.com/")).rejects.toThrow(/check constraint/);
  });

  it("keep exercises as a list", async () => {
    await expect(save(ALICE, ALICE, null, '{"name":"Squat"}')).rejects.toThrow(/check constraint/);
  });

  it("can't be saved by the shared demo account", async () => {
    await expect(save(DEMO, DEMO)).rejects.toThrow(/demo account/);
  });
});

describe("what the coach on the Raspberry Pi can read", () => {
  async function asCoach<T>(sql: string) {
    await db.exec("set role coach_reader");
    try {
      return (await db.query<{ r: T }>(sql)).rows[0]?.r;
    } finally {
      await db.exec("reset role");
    }
  }
  const mine = "select coach.saved_articles() as r";

  it("is the configured person's articles, newest first, without links or ids of people", async () => {
    await db.exec("delete from public.saved_articles");
    await db.query("insert into coach.config (user_id) values ($1)", [ALICE]);
    await save(ALICE, ALICE, "https://www.menshealth.com/fitness/a1/", '[{"name":"Squat","sets":3,"rep_min":5,"rep_max":5}]');
    await save(BOB, BOB);
    const articles = await asCoach<Record<string, unknown>[]>(mine);
    expect(articles).toEqual([
      { id: expect.any(String), title: "Push day", body: "Text", exercises: [{ name: "Squat", sets: 3, rep_min: 5, rep_max: 5 }] },
    ]);
  });

  it("is only that function, not the table, and nobody else can call it", async () => {
    await expect(asCoach("select 1 as r from public.saved_articles")).rejects.toThrow(/permission denied/);
    await expect(asUser(db, ALICE, () => db.query(mine))).rejects.toThrow(/permission denied/);
  });

  it("is never the demo account's", async () => {
    await db.query("update coach.config set user_id = $1", [DEMO]);
    await expect(asCoach(mine)).rejects.toThrow(/demo account/);
  });
});
