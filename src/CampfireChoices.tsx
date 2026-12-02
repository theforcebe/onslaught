import { useId, useState } from "react";
import { Check, Flame, Plus, X } from "lucide-react";
import { Dropdown } from "./Dropdown";
import {
  CAMP_FEATURES,
  PROFESSIONS,
  type CampProfession,
  type ProfessionId,
} from "./lib/campfire";
import "./campfire-choices.css";

export function CampfireChoices({
  value,
  suggestions,
  onChange,
}: {
  value: CampProfession[];
  suggestions: CampProfession[];
  onChange: (value: CampProfession[]) => void;
}) {
  const [selectedId, setSelectedId] = useState<ProfessionId>();
  const descriptionId = useId();
  const selected = value.find((p) => p.id === selectedId) ?? value[0];
  const profession = PROFESSIONS.find((p) => p.id === selected?.id);
  const imported = suggestions.find((p) => p.id === selected?.id);
  const selectedIds = new Set(value.map((p) => p.id));
  const primaryCount = PROFESSIONS.filter(
    (p) => p.primary && selectedIds.has(p.id),
  ).length;
  const available = PROFESSIONS.filter(
    (p) => !selectedIds.has(p.id) && (!p.primary || primaryCount < 2),
  );
  const update = (next: CampProfession) =>
    onChange(value.map((p) => (p.id === next.id ? next : p)));
  return (
    <fieldset className="camp-choices">
      <legend>
        <Flame size={17} aria-hidden="true" /> Professions &amp; campfire
      </legend>
      <p className="muted">
        Select a profession and check the camp features you can bring. Upgraded
        stations count for the effects they provide.
      </p>
      <div className="camp-choices-bar">
        {value.map((p) => {
          const name = PROFESSIONS.find((item) => item.id === p.id)?.name;
          return (
            <button
              type="button"
              key={p.id}
              className="camp-profession-button"
              aria-label={name}
              aria-pressed={selected?.id === p.id}
              onClick={() => setSelectedId(p.id)}
            >
              {name}
              {!!p.features.length && <Check size={14} aria-hidden="true" />}
            </button>
          );
        })}
        {!!available.length && (
          <Dropdown
            label="Add profession"
            value=""
            icon={<Plus size={15} />}
            options={[
              { value: "", label: "Add profession" },
              ...available.map((p) => ({
                value: p.id,
                label: p.name,
                detail: suggestions.some((s) => s.id === p.id)
                  ? "In your export"
                  : p.primary
                    ? "Primary profession"
                    : "Secondary profession",
              })),
            ]}
            onChange={(id) => {
              const choice = available.find((p) => p.id === id);
              if (!choice) return;
              onChange([
                ...value,
                suggestions.find((p) => p.id === id) ?? {
                  id: choice.id,
                  features: [],
                },
              ]);
              setSelectedId(choice.id);
            }}
          />
        )}
      </div>
      {primaryCount === 2 && (
        <small className="camp-primary-hint">
          Both primary slots are in use. Remove a primary profession here to
          switch it.
        </small>
      )}
      {selected && profession && (
        <div className="camp-profession-pane">
          <div className="camp-profession-heading">
            <h4>{profession.name}</h4>
            <button
              type="button"
              className="btn text"
              aria-label={`Remove ${profession.name}`}
              onClick={() =>
                onChange(value.filter((p) => p.id !== selected.id))
              }
            >
              <X size={14} aria-hidden="true" /> Remove
            </button>
          </div>
          <div className="camp-skill">
            <label>
              Skill{" "}
              <input
                type="number"
                inputMode="numeric"
                min={1}
                max={300}
                step={1}
                aria-label={`${profession.name} skill`}
                placeholder="Unknown"
                value={selected.skill ?? ""}
                onChange={(e) =>
                  update({
                    ...selected,
                    skill:
                      e.target.value === ""
                        ? undefined
                        : e.target.valueAsNumber,
                  })
                }
              />
            </label>
            {imported?.skill !== undefined &&
              (imported.skill === selected.skill ? (
                <small>Matches your export</small>
              ) : (
                <button
                  type="button"
                  className="btn text"
                  onClick={() => update({ ...selected, skill: imported.skill })}
                >
                  Use imported skill ({imported.skill})
                </button>
              ))}
          </div>
          <div className="camp-feature-list">
            {CAMP_FEATURES.filter((f) => f.profession === selected.id).map(
              (f) => {
                const checked = selected.features.includes(f.id);
                const belowSkill =
                  selected.skill !== undefined && selected.skill < f.minSkill;
                return (
                  <label key={f.id} className="camp-feature-choice">
                    <input
                      type="checkbox"
                      aria-label={f.name}
                      aria-describedby={`${descriptionId}-${f.id}`}
                      checked={checked}
                      disabled={belowSkill && !checked}
                      onChange={(e) =>
                        update({
                          ...selected,
                          features: e.target.checked
                            ? [...selected.features, f.id]
                            : selected.features.filter((id) => id !== f.id),
                        })
                      }
                    />
                    <span>
                      <strong>{f.name}</strong>
                      <small id={`${descriptionId}-${f.id}`}>
                        {f.benefit} · Requires skill {f.minSkill}
                      </small>
                    </span>
                  </label>
                );
              },
            )}
          </div>
        </div>
      )}
    </fieldset>
  );
}
