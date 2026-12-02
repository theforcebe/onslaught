import { expect, test } from "@playwright/test";
import { member, testGuild } from "./guild";

test("a member declares a camp feature and sees the provider on the correct raid night", async ({
  page,
}) => {
  const guild = testGuild(1);
  const doc = guild.doc();
  const night = doc.state.events[0];
  night.signups = {
    frostleaf: "going",
    mosshorn: "going",
    skyward: "tentative",
  };
  night.lineup = { frostleaf: 1, skyward: 1 };
  const [, bench, tentative] = doc.state.characters;
  bench.campProfessions = [{ id: "cooking", features: ["basic-campfire"] }];
  tentative.campProfessions = [
    { id: "fishing", skill: 50, features: ["fish-bowl"] },
  ];
  await guild.open(page, member);
  await page
    .getByRole("button", { name: "Update character", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Edit professions", exact: true })
    .click();
  const editor = page.getByRole("dialog", { name: "Frostleaf’s professions" });
  await editor.getByRole("button", { name: "Mining", exact: true }).click();
  await expect(
    editor.getByRole("spinbutton", { name: "Mining skill" }),
  ).toHaveValue("100");
  const lodestone = editor.getByRole("checkbox", {
    name: "Lodestone",
    exact: true,
  });
  await expect(lodestone).not.toBeChecked();
  await lodestone.check();
  await editor.getByRole("button", { name: "Save professions" }).click();
  await expect(editor).toHaveCount(0);
  expect(guild.changes.map((action) => action.type)).toEqual([
    "character.camp",
  ]);
  await page.goto("/#planner");
  await page.getByText("Campfire coverage", { exact: true }).click();
  const lineup = page.getByRole("region", {
    name: "Campfire options in lineup",
  });
  await expect(lineup.getByText("Lodestone", { exact: true })).toBeVisible();
  await expect(
    lineup.getByRole("button", { name: "Find Frostleaf in group 1" }),
  ).toBeVisible();
  await expect(lineup.getByText("Fish Bowl", { exact: true })).toHaveCount(0);
  await expect(
    lineup.getByText("Basic Campfire Kit", { exact: true }),
  ).toHaveCount(0);
  await page.getByText(/Available from the bench/).click();
  await expect(
    page.getByRole("button", { name: "Find Mosshorn on the bench" }),
  ).toBeVisible();
  await page.reload();
  await page.getByText("Campfire coverage", { exact: true }).click();
  await expect(lineup.getByText("Lodestone", { exact: true })).toBeVisible();
});
