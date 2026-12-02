import { ChevronDown, Flame } from "lucide-react";
import { useState } from "react";
import {
  CAMP_FEATURES,
  CAMP_SOURCE,
  PROFESSIONS,
  canProvideCampFeature,
} from "./lib/campfire";
import type { CampFeature } from "./lib/campfire";
import { ItemTooltip } from "./ItemTooltip";
import { RAID_BUFFS, providersFor } from "./lib/raid";
import { CLASS_COLORS } from "./lib/model";
import type { Character, RaidEvent } from "./lib/model";
import "./campfire-coverage.css";

export function CampfireCoverage({
  placed,
  bench,
  event,
  onReveal,
}: {
  placed: Character[];
  bench: Character[];
  event: RaidEvent;
  onReveal: (id: string) => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const providers = (characters: Character[], featureId: string) =>
    characters.filter((c) =>
      canProvideCampFeature(c.campProfessions, featureId),
    );
  const rows = CAMP_FEATURES.filter((feature) => !feature.variantOnly).map(
    (feature) => ({
      feature,
      profession: PROFESSIONS.find((p) => p.id === feature.profession)!.name,
      active: providers(placed, feature.id),
      waiting: providers(bench, feature.id),
    }),
  );
  const inLineup = rows.filter((row) => row.active.length);
  const benchOnly = rows.filter(
    (row) => !row.active.length && row.waiting.length,
  );
  const missing = rows.filter(
    (row) => !row.active.length && !row.waiting.length,
  );
  const kits = inLineup.filter((row) => row.feature.kind === "campfire");
  const buffs = inLineup.filter((row) => row.feature.kind === "buff").length;
  const totalBuffs = rows.filter((row) => row.feature.kind === "buff").length;
  const classBuffs = new Set(
    RAID_BUFFS.filter((b) => providersFor(b.id, placed).length).map(
      (b) => b.name,
    ),
  );
  const capacity = Math.max(0, ...kits.map((row) => row.feature.slots ?? 0));
  const unconfirmed = placed.flatMap((character) => {
    const professions = (character.campProfessions ?? [])
      .filter((p) => !p.features.length)
      .map((p) => PROFESSIONS.find((prof) => prof.id === p.id)!.name);
    return professions.length ? [{ character, professions }] : [];
  });

  const renderProvider = (
    c: Character,
    inGroup: boolean,
    feature?: CampFeature,
  ) => {
    const declared = c.campProfessions?.find(
      (p) => p.id === feature?.profession,
    )?.features;
    const bundled =
      feature && declared && !declared.includes(feature.id)
        ? CAMP_FEATURES.find(
            (f) => f.includes === feature.id && declared.includes(f.id),
          )
        : undefined;
    return (
      <button
        key={c.id}
        type="button"
        className="camp-provider"
        onClick={() => onReveal(c.id)}
        aria-label={`Find ${c.name} ${inGroup ? `in group ${event.lineup?.[c.id]}` : "on the bench"}`}
      >
        <span style={{ color: CLASS_COLORS[c.class] }}>{c.name}</span>
        <small>
          {inGroup ? `Group ${event.lineup?.[c.id]}` : "Bench"}
          {bundled && ` · via ${bundled.name}`}
        </small>
      </button>
    );
  };
  const renderRow = ({
    feature,
    profession,
    active,
    waiting,
  }: (typeof rows)[number]) => (
    <li key={feature.id} className="camp-feature-row">
      <div>
        <ItemTooltip
          id={feature.itemId}
          name={feature.name}
          className="camp-item"
        >
          <strong>{feature.name}</strong>
        </ItemTooltip>
        <small className="camp-profession">{profession}</small>
        <p>{feature.benefit}</p>
        {feature.overlap && (
          <small className="camp-overlap">
            Shares a buff with {feature.overlap}
            {classBuffs.has(feature.overlap) && " · declared in lineup"}
          </small>
        )}
      </div>
      {(active.length > 0 || waiting.length > 0) && (
        <div className="camp-providers">
          {active.map((c) => renderProvider(c, true, feature))}
          {waiting.map((c) => renderProvider(c, false, feature))}
        </div>
      )}
    </li>
  );
  return (
    <details
      className="camp-coverage panel"
      onToggle={(e) => setExpanded(e.currentTarget.open)}
    >
      <summary>
        <Flame size={22} aria-hidden="true" />
        <span>
          <strong>Campfire coverage</strong>
          <small>
            {buffs}/{totalBuffs} camp buffs available ·{" "}
            {capacity
              ? `${capacity}-slot fire in lineup`
              : "No campfire kit in lineup"}
          </small>
        </span>
        <ChevronDown size={18} aria-hidden="true" />
      </summary>
      {expanded && (
        <div className="camp-coverage-body">
          <p>
            Each raider can add one feature per campfire. A basic fire holds
            three features. Select a name to find its provider in the raid.
          </p>
          {inLineup.length > 0 ? (
            <section aria-label="Campfire options in lineup">
              <h4>In the active lineup</h4>
              <ul className="camp-feature-list">
                {kits.map(renderRow)}
                {inLineup
                  .filter((row) => row.feature.kind !== "campfire")
                  .map(renderRow)}
              </ul>
            </section>
          ) : (
            <p className="camp-empty">
              {placed.length
                ? "The active lineup has no declared campfire features. Raiders can add theirs to their character’s raid profile."
                : "Place a confirmed raider in a group to see their campfire contributions here."}
            </p>
          )}
          {benchOnly.length > 0 && (
            <details className="camp-fold">
              <summary>Available from the bench ({benchOnly.length})</summary>
              <ul className="camp-feature-list">{benchOnly.map(renderRow)}</ul>
            </details>
          )}
          {unconfirmed.length > 0 && (
            <details className="camp-fold">
              <summary>
                Active raiders with unconfirmed camp features (
                {unconfirmed.length})
              </summary>
              <ul className="camp-feature-list">
                {unconfirmed.map(({ character, professions }) => (
                  <li className="camp-unconfirmed" key={character.id}>
                    {renderProvider(character, true)}
                    <span>{professions.join(", ")} · No feature declared</span>
                  </li>
                ))}
              </ul>
            </details>
          )}
          {missing.length > 0 && (
            <details className="camp-fold">
              <summary>Features without a provider ({missing.length})</summary>
              <ul className="camp-feature-list camp-missing-list">
                {missing.map(renderRow)}
              </ul>
            </details>
          )}
          <a
            className="camp-rules-link"
            href={CAMP_SOURCE}
            target="_blank"
            rel="noreferrer"
          >
            Blizzard’s camping guide
          </a>
        </div>
      )}
    </details>
  );
}
