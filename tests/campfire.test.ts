import { describe, expect, it } from "vitest";
import {
  CAMP_FEATURES,
  CampProfessionsSchema,
  canProvideCampFeature,
  importedCampProfessions,
} from "../src/lib/campfire";

describe("Forever campfire contributions", () => {
  it("imports primary and secondary ranks without declaring a camp item", () => {
    const imported = importedCampProfessions(
      "leatherworking=80/skinning=185",
      "44:53:0:125/129:56:0:150/165:80:0:150/185:18:0:75/356:16:0:75/393:185:5:225/2947:185:0:225",
    );
    expect(imported).toEqual([
      { id: "leatherworking", skill: 80, features: [] },
      { id: "skinning", skill: 185, features: [] },
      { id: "first-aid", skill: 56, features: [] },
      { id: "cooking", skill: 18, features: [] },
      { id: "fishing", skill: 16, features: [] },
    ]);
    expect(CampProfessionsSchema.safeParse(imported).success).toBe(true);
    expect(canProvideCampFeature(imported, "camp-chair")).toBe(false);
  });

  it("prefers named primary ranks and ignores stale, unknown or malformed skills", () => {
    const imported = importedCampProfessions(
      "engineering=50/mining=100/mystery=100",
      "171:140:0:225/202:48:10:75/356:0:0:0/185:wrong:0:75/129:320:0:300",
    );
    expect(imported).toEqual([
      { id: "engineering", skill: 50, features: [] },
      { id: "mining", skill: 100, features: [] },
    ]);
    expect(importedCampProfessions("")).toEqual([]);
  });

  it("allows only eligible, unique features and up to two primary professions", () => {
    const pick = (id: string, features: string[] = [], skill?: number) => ({
      id,
      skill,
      features,
    });
    const valid = (picks: ReturnType<typeof pick>[]) =>
      CampProfessionsSchema.safeParse(picks).success;
    expect(
      valid([
        pick("mining", ["lodestone"], 20),
        pick("tailoring", []),
        pick("fishing", ["fish-bowl"]),
        pick("first-aid"),
        pick("cooking"),
      ]),
    ).toBe(true);
    expect(valid([pick("mining", ["lodestone"], 19)])).toBe(false);
    expect(valid([pick("mining", ["fish-bowl"], 300)])).toBe(false);
    expect(valid([pick("engineering", ["unverified"])])).toBe(false);
    expect(valid([pick("mining", ["lodestone", "lodestone"])])).toBe(false);
    expect(valid([pick("fishing"), pick("fishing")])).toBe(false);
    expect(
      valid([pick("mining"), pick("leatherworking"), pick("skinning")]),
    ).toBe(false);
    expect(valid([pick("lockpicking")])).toBe(false);
  });

  it("uses placement ranks and separate capacities for cooking kits", () => {
    expect(
      CAMP_FEATURES.filter((f) => f.kind === "campfire").map((f) => [
        f.minSkill,
        f.slots,
      ]),
    ).toEqual([
      [1, 3],
      [90, 5],
      [220, 10],
    ]);
    expect(
      CampProfessionsSchema.safeParse([
        { id: "cooking", skill: 200, features: ["expert-campfire"] },
      ]).success,
    ).toBe(false);
    expect(
      canProvideCampFeature(
        [{ id: "cooking", skill: 220, features: ["expert-campfire"] }],
        "journeyman-campfire",
      ),
    ).toBe(false);
  });

  it("counts only explicitly offered items and their actual bundled effects", () => {
    expect(
      canProvideCampFeature(
        [{ id: "engineering", features: ["repair-bot"] }],
        "reagent-bot",
      ),
    ).toBe(true);
    expect(
      canProvideCampFeature(
        [{ id: "engineering", features: ["reagent-bot"] }],
        "repair-bot",
      ),
    ).toBe(false);
    expect(
      canProvideCampFeature(
        [{ id: "first-aid", features: ["toxin-study"] }],
        "first-aid-kit",
      ),
    ).toBe(true);
    expect(
      canProvideCampFeature(
        [{ id: "first-aid", features: ["plague-doctors-laboratory"] }],
        "toxin-study",
      ),
    ).toBe(false);
    expect(
      canProvideCampFeature(
        [{ id: "fishing", features: ["first-aid-kit"] }],
        "first-aid-kit",
      ),
    ).toBe(false);
    expect(
      canProvideCampFeature(
        [{ id: "engineering", skill: 100, features: ["repair-bot"] }],
        "reagent-bot",
      ),
    ).toBe(false);
    expect(canProvideCampFeature(undefined, "mana-well")).toBe(false);
  });
  it("groups confirmed upgraded items under the benefit they actually grant", () => {
    expect(new Set(CAMP_FEATURES.map((f) => f.id)).size).toBe(
      CAMP_FEATURES.length,
    );
    for (const feature of CAMP_FEATURES.filter((f) => f.includes)) {
      expect(
        CAMP_FEATURES.find((f) => f.id === feature.includes),
      ).toMatchObject({ profession: feature.profession });
      expect(
        canProvideCampFeature(
          [
            {
              id: feature.profession,
              skill: feature.minSkill,
              features: [feature.id],
            },
          ],
          feature.includes!,
        ),
      ).toBe(true);
    }
    expect(
      canProvideCampFeature(
        [{ id: "blacksmithing", skill: 140, features: ["anvil"] }],
        "sharpening-wheel",
      ),
    ).toBe(true);
    expect(
      canProvideCampFeature(
        [{ id: "leatherworking", skill: 124, features: ["tanning-rack"] }],
        "camp-tent",
      ),
    ).toBe(false);
    expect(
      canProvideCampFeature(
        [{ id: "leatherworking", skill: 125, features: ["tanning-rack"] }],
        "camp-tent",
      ),
    ).toBe(true);
  });
});
