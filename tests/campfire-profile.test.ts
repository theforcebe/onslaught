import { describe, expect, it } from "vitest";
import { authorizeAction, project } from "../src/lib/access";
import { applyChange } from "../src/lib/reducer";
import { raidNightCharacter } from "../src/lib/raid";
import { EXAMPLE_EXPORT } from "../src/lib/example";
import type { RaidAction, Identity } from "../src/lib/model";
import type { CampProfession } from "../src/lib/campfire";
import { privateFixture } from "./access-fixture";

const actor: Identity = {
  provider: "battlenet",
  id: "member-id",
  label: "Raider",
};
const professions: CampProfession[] = [
  { id: "mining", skill: 75, features: ["lodestone"] },
];

describe("character campfire declarations", () => {
  it("persists professions without a gear import or completed build and preserves them through older saves", () => {
    const doc = privateFixture();
    const c = doc.state.characters[0];
    c.role = "unassigned";
    c.spec = "";
    const characterId = c.id;
    function save(action: RaidAction) {
      doc.state = applyChange(
        doc.state,
        {
          version: 1,
          id: crypto.randomUUID(),
          expectedRevision: doc.state.revision,
          action,
        },
        authorizeAction(doc, actor, action),
      );
      return doc.state.characters[0];
    }
    const saved = save({
      type: "character.camp",
      characterId,
      campProfessions: professions,
    });
    expect(saved).toMatchObject({
      role: "unassigned",
      spec: "",
      snapshot: c.snapshot,
      campProfessions: professions,
    });
    const imported = save({
      type: "character.import",
      characterId,
      raw: EXAMPLE_EXPORT,
    });
    expect(imported.campProfessions).toEqual(professions);
    const profile = { role: "ranged" as const, spec: "Survival", notes: "" };
    expect(
      save({ type: "character.update", characterId, ...profile })
        .campProfessions,
    ).toEqual(professions);
    expect(
      raidNightCharacter(saved, {
        ...doc.state.events[0],
        signupBuilds: { [characterId]: { role: "melee", spec: "Survival" } },
      }).campProfessions,
    ).toEqual(professions);
    expect(
      save({
        type: "character.update",
        characterId,
        ...profile,
        campProfessions: [],
      }).campProfessions,
    ).toEqual([]);
    expect(
      save({
        type: "character.import",
        characterId,
        raw: EXAMPLE_EXPORT,
        campProfessions: professions,
      }).campProfessions,
    ).toEqual(professions);
  });

  it("applies ownership, team grants and private section grants to camp declarations", () => {
    const doc = privateFixture();
    const [c, other] = doc.state.characters;
    c.campProfessions = professions;
    other.campProfessions = professions;
    for (const viewer of [undefined, { ...actor, id: "not-a-member" }]) {
      expect(JSON.stringify(project(doc, viewer))).not.toContain(
        "campProfessions",
      );
    }
    doc.members[0].sections = ["planner", "attendance"];
    const view = project(doc, actor);
    expect(view.state.characters[0].campProfessions).toEqual(professions);
    expect(view.state.characters[0].snapshot).toBeUndefined();
    expect(view.state.characters[1].campProfessions).toBeUndefined();
    const action: RaidAction = {
      type: "character.camp",
      characterId: c.id,
      campProfessions: [],
    };
    expect(() => authorizeAction(doc, actor, action)).toThrow("access");
    doc.members[0].sections = ["planner"];
    expect(
      project(doc, actor).state.characters[0].campProfessions,
    ).toBeUndefined();
    doc.members[0].sections = ["gear"];
    doc.members[0].allTeams = true;
    const change = { ...action, characterId: other.id };
    expect(() =>
      applyChange(
        doc.state,
        {
          version: 1,
          id: "another-owner",
          expectedRevision: 0,
          action: change,
        },
        authorizeAction(doc, actor, change),
      ),
    ).toThrow("own character");
  });
});
