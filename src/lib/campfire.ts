import { z } from "zod";

export const CAMP_SOURCE =
  "https://news.blizzard.com/en-us/article/24301516/gather-around-the-campfire-in-world-of-warcraft-forever";

export const PROFESSIONS = [
  { id: "alchemy", name: "Alchemy", primary: true, skillLine: 171 },
  { id: "blacksmithing", name: "Blacksmithing", primary: true, skillLine: 164 },
  { id: "enchanting", name: "Enchanting", primary: true, skillLine: 333 },
  { id: "engineering", name: "Engineering", primary: true, skillLine: 202 },
  { id: "herbalism", name: "Herbalism", primary: true, skillLine: 182 },
  {
    id: "leatherworking",
    name: "Leatherworking",
    primary: true,
    skillLine: 165,
  },
  { id: "mining", name: "Mining", primary: true, skillLine: 186 },
  { id: "skinning", name: "Skinning", primary: true, skillLine: 393 },
  { id: "tailoring", name: "Tailoring", primary: true, skillLine: 197 },
  { id: "cooking", name: "Cooking", primary: false, skillLine: 185 },
  { id: "first-aid", name: "First Aid", primary: false, skillLine: 129 },
  { id: "fishing", name: "Fishing", primary: false, skillLine: 356 },
] as const;
export type ProfessionId = (typeof PROFESSIONS)[number]["id"];

export type CampFeature = {
  id: string;
  profession: ProfessionId;
  name: string;
  benefit: string;
  kind: "buff" | "utility" | "campfire";
  minSkill: number;
  itemId: number;
  overlap?: string;
  slots?: number;
  includes?: string;
  variantOnly?: boolean;
};

// Baseline effects follow Blizzard's camping guide above. Item IDs identify
// the Forever database records (www.wowhead.com/forever/item=<itemId>).
// minSkill is the item's placement requirement, which may differ from the recipe.
export const CAMP_FEATURES: readonly CampFeature[] = [
  {
    id: "mana-well",
    profession: "alchemy",
    name: "Mana Well",
    benefit: "Mana regeneration",
    kind: "buff",
    minSkill: 20,
    itemId: 279956,
    overlap: "Blessing of Wisdom",
  },
  {
    id: "sharpening-wheel",
    profession: "blacksmithing",
    name: "Sharpening Wheel",
    benefit: "Strength",
    kind: "buff",
    minSkill: 20,
    itemId: 279944,
    overlap: "Strength of Earth Totem",
  },
  {
    id: "enchanted-lute",
    profession: "enchanting",
    name: "Enchanted Lute",
    benefit: "Armor, stats and resistances",
    kind: "buff",
    minSkill: 20,
    itemId: 279976,
    overlap: "Mark of the Wild",
  },
  {
    id: "incense-candle",
    profession: "herbalism",
    name: "Incense Candle",
    benefit: "Intellect",
    kind: "buff",
    minSkill: 20,
    itemId: 279962,
    overlap: "Arcane Intellect",
  },
  {
    id: "lodestone",
    profession: "mining",
    name: "Lodestone",
    benefit: "Melee attack power",
    kind: "buff",
    minSkill: 20,
    itemId: 279960,
    overlap: "Blessing of Might",
  },
  {
    id: "camp-chair",
    profession: "skinning",
    name: "Camp Chair",
    benefit: "+2% attack and spell crit",
    kind: "buff",
    minSkill: 20,
    itemId: 279979,
    overlap: "Moonkin Aura",
  },
  {
    id: "faction-banner",
    profession: "tailoring",
    name: "Faction Banner",
    benefit: "Spirit for your faction",
    kind: "buff",
    minSkill: 20,
    itemId: 279972,
    overlap: "Divine Spirit",
  },
  {
    id: "first-aid-kit",
    profession: "first-aid",
    name: "First Aid Kit",
    benefit: "Stamina",
    kind: "buff",
    minSkill: 20,
    itemId: 279968,
    overlap: "Power Word: Fortitude",
  },
  {
    id: "fish-bowl",
    profession: "fishing",
    name: "Fish Bowl",
    benefit: "+8% all stats",
    kind: "buff",
    minSkill: 20,
    itemId: 279967,
    overlap: "Blessing of Kings",
  },
  {
    id: "reagent-bot",
    profession: "engineering",
    name: "Reagent Bot",
    benefit: "Reagent vendor",
    kind: "utility",
    minSkill: 20,
    itemId: 279950,
  },
  {
    id: "repair-bot",
    profession: "engineering",
    name: "Repair Bot",
    benefit: "Gear repairs and reagents",
    kind: "utility",
    minSkill: 140,
    itemId: 279949,
    includes: "reagent-bot",
  },
  {
    id: "camp-tent",
    profession: "leatherworking",
    name: "Camp Tent",
    benefit: "Rested XP up to 5% of a level",
    kind: "utility",
    minSkill: 20,
    itemId: 279978,
  },
  {
    id: "basic-campfire",
    profession: "cooking",
    name: "Basic Campfire Kit",
    benefit: "3 camp feature slots",
    kind: "campfire",
    minSkill: 1,
    itemId: 279981,
    slots: 3,
  },
  {
    id: "journeyman-campfire",
    profession: "cooking",
    name: "Journeyman Campfire Kit",
    benefit: "5 camp feature slots",
    kind: "campfire",
    minSkill: 90,
    itemId: 279961,
    slots: 5,
  },
  {
    id: "expert-campfire",
    profession: "cooking",
    name: "Expert Campfire Kit",
    benefit: "10 camp feature slots",
    kind: "campfire",
    minSkill: 220,
    itemId: 279974,
    slots: 10,
  },
  {
    id: "cookies-feast",
    profession: "cooking",
    name: "Cookie’s Feast",
    benefit: "Stamina food",
    kind: "utility",
    minSkill: 140,
    itemId: 279957,
  },
  {
    id: "toxin-study",
    profession: "first-aid",
    name: "Toxin Study",
    benefit: "Healing potions, anti-venom and Stamina",
    kind: "utility",
    minSkill: 140,
    itemId: 279940,
    includes: "first-aid-kit",
  },
  {
    id: "plague-doctors-laboratory",
    profession: "first-aid",
    name: "Plague Doctor’s Laboratory",
    benefit: "Healing potions, poultices and Stamina",
    kind: "utility",
    minSkill: 300,
    itemId: 279951,
    includes: "first-aid-kit",
  },
  // These objects have their own placement requirements but share an existing
  // raid buff. The planner groups them under the effect they supply.
  {
    id: "fermenter",
    profession: "alchemy",
    name: "Fermenter",
    benefit: "Mana regeneration and reagent crafting",
    kind: "utility",
    minSkill: 140,
    itemId: 279970,
    includes: "mana-well",
    variantOnly: true,
  },
  {
    id: "alchemy-laboratory",
    profession: "alchemy",
    name: "Alchemy Laboratory",
    benefit: "Mana regeneration and alchemy crafting",
    kind: "utility",
    minSkill: 300,
    itemId: 279990,
    includes: "mana-well",
    variantOnly: true,
  },
  {
    id: "anvil",
    profession: "blacksmithing",
    name: "Anvil",
    benefit: "Strength and an anvil",
    kind: "utility",
    minSkill: 140,
    itemId: 279988,
    includes: "sharpening-wheel",
    variantOnly: true,
  },
  {
    id: "master-forge",
    profession: "blacksmithing",
    name: "Master Forge",
    benefit: "Strength and forge crafting",
    kind: "utility",
    minSkill: 300,
    itemId: 279955,
    includes: "sharpening-wheel",
    variantOnly: true,
  },
  {
    id: "arcane-salvager",
    profession: "enchanting",
    name: "Arcane Salvager",
    benefit: "Armor, stats, resistances and improved disenchanting",
    kind: "utility",
    minSkill: 140,
    itemId: 279985,
    includes: "enchanted-lute",
    variantOnly: true,
  },
  {
    id: "arcane-forge",
    profession: "enchanting",
    name: "Arcane Forge",
    benefit: "Armor, stats, resistances and enchant crafting",
    kind: "utility",
    minSkill: 300,
    itemId: 279987,
    includes: "enchanted-lute",
    variantOnly: true,
  },
  {
    id: "greenhouse",
    profession: "herbalism",
    name: "Greenhouse",
    benefit: "Intellect and herb cultivation",
    kind: "utility",
    minSkill: 140,
    itemId: 279964,
    includes: "incense-candle",
    variantOnly: true,
  },
  {
    id: "seed-hybridizer",
    profession: "herbalism",
    name: "Seed Hybridizer",
    benefit: "Intellect and seed breeding",
    kind: "utility",
    minSkill: 300,
    itemId: 279947,
    includes: "incense-candle",
    variantOnly: true,
  },
  {
    id: "tanning-rack",
    profession: "leatherworking",
    name: "Tanning Rack",
    benefit: "Rested XP and reagent crafting",
    kind: "utility",
    minSkill: 125,
    itemId: 279941,
    includes: "camp-tent",
    variantOnly: true,
  },
  {
    id: "sewing-machine",
    profession: "leatherworking",
    name: "Sewing Machine",
    benefit: "Rested XP and leatherworking crafts",
    kind: "utility",
    minSkill: 300,
    itemId: 279945,
    includes: "camp-tent",
    variantOnly: true,
  },
  {
    id: "rock-garden",
    profession: "mining",
    name: "Rock Garden",
    benefit: "Melee attack power and an ore node",
    kind: "utility",
    minSkill: 140,
    itemId: 279948,
    includes: "lodestone",
    variantOnly: true,
  },
  {
    id: "molten-foundry",
    profession: "mining",
    name: "Molten Foundry",
    benefit: "Melee attack power and smelting",
    kind: "utility",
    minSkill: 300,
    itemId: 279952,
    includes: "lodestone",
    variantOnly: true,
  },
  {
    id: "field-guide",
    profession: "skinning",
    name: "Field Guide",
    benefit: "+2% crit and beast tracking",
    kind: "utility",
    minSkill: 140,
    itemId: 279969,
    includes: "camp-chair",
    variantOnly: true,
  },
  {
    id: "trappers-workbench",
    profession: "skinning",
    name: "Trapper’s Workbench",
    benefit: "+2% crit and a trap",
    kind: "utility",
    minSkill: 300,
    itemId: 279938,
    includes: "camp-chair",
    variantOnly: true,
  },
  {
    id: "spinning-wheel",
    profession: "tailoring",
    name: "Spinning Wheel",
    benefit: "Faction Spirit buff and reagent crafting",
    kind: "utility",
    minSkill: 140,
    itemId: 279943,
    includes: "faction-banner",
    variantOnly: true,
  },
  {
    id: "loom",
    profession: "tailoring",
    name: "Loom",
    benefit: "Faction Spirit buff and tailoring crafts",
    kind: "utility",
    minSkill: 300,
    itemId: 279959,
    includes: "faction-banner",
    variantOnly: true,
  },
  {
    id: "fishing-rack",
    profession: "fishing",
    name: "Fishing Rack",
    benefit: "+8% all stats, lures and uncommon catches",
    kind: "utility",
    minSkill: 140,
    itemId: 279965,
    includes: "fish-bowl",
    variantOnly: true,
  },
  {
    id: "fishing-hut",
    profession: "fishing",
    name: "Fishing Hut",
    benefit: "+8% all stats, lures and rare catches",
    kind: "utility",
    minSkill: 300,
    itemId: 279966,
    includes: "fish-bowl",
    variantOnly: true,
  },
];

const featuresById = new Map(CAMP_FEATURES.map((f) => [f.id, f]));
const professionSchema = z
  .object({
    id: z.enum(PROFESSIONS.map((p) => p.id)),
    skill: z.number().int().min(1).max(300).optional(),
    features: z.array(z.string().max(64)).max(CAMP_FEATURES.length),
  })
  .strict()
  .refine(
    (p) => new Set(p.features).size === p.features.length,
    "Choose each camp feature once.",
  )
  .refine(
    (p) =>
      p.features.every((id) => {
        const feature = featuresById.get(id);
        return (
          feature?.profession === p.id &&
          (p.skill === undefined || p.skill >= feature.minSkill)
        );
      }),
    "Check the profession and skill required for each camp feature.",
  );
export type CampProfession = z.infer<typeof professionSchema>;
export const CampProfessionsSchema = z
  .array(professionSchema)
  .max(5)
  .refine(
    (professions) =>
      new Set(professions.map((p) => p.id)).size === professions.length,
    "Choose each profession once.",
  )
  .refine(
    (professions) =>
      professions.filter((p) =>
        PROFESSIONS.some((entry) => entry.id === p.id && entry.primary),
      ).length <= 2,
    "Choose up to two primary professions.",
  );

export function canProvideCampFeature(
  selections: readonly CampProfession[] | undefined,
  featureId: string,
): boolean {
  const feature = featuresById.get(featureId);
  if (!feature) return false;
  const profession = selections?.find((p) => p.id === feature.profession);
  return !!profession?.features.some((id) => {
    const declared = featuresById.get(id);
    return (
      declared?.profession === profession.id &&
      (profession.skill === undefined ||
        profession.skill >= declared.minSkill) &&
      (id === featureId || declared.includes === featureId)
    );
  });
}

// SimC names its primary professions. The additional skills list also includes
// secondary professions, weapons and languages as skillLine:rank:bonus:cap.
export function importedCampProfessions(
  professions: string,
  skills = "",
): CampProfession[] {
  const ranks = new Map<ProfessionId, number>();
  for (const entry of professions.split("/")) {
    const match = /^([a-z _-]+)=(\d+)$/i.exec(entry.trim());
    if (!match) continue;
    const name = match[1].toLowerCase().replace(/[ _-]/g, "");
    const profession = PROFESSIONS.find((p) => p.id.replace("-", "") === name);
    const skill = Number(match[2]);
    if (profession && skill > 0 && skill <= 300)
      ranks.set(profession.id, skill);
  }
  for (const entry of skills.split("/")) {
    const match = /^(\d+):(\d+):-?\d+:\d+$/.exec(entry.trim());
    if (!match) continue;
    const profession = PROFESSIONS.find(
      (p) => p.skillLine === Number(match[1]),
    );
    const skill = Number(match[2]);
    if (profession && !ranks.has(profession.id) && skill > 0 && skill <= 300)
      ranks.set(profession.id, skill);
  }
  const result: CampProfession[] = [];
  let primaryCount = 0;
  // Prefer named professions over extra or stale skill-line entries.
  for (const [id, skill] of ranks) {
    if (PROFESSIONS.some((p) => p.id === id && p.primary)) {
      if (primaryCount >= 2) continue;
      primaryCount++;
    }
    result.push({ id, skill, features: [] });
  }
  return result;
}
