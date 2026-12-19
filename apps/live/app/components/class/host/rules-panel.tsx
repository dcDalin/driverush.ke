import {
  ALL_RULES,
  allOff,
  NO_RULES,
  RULE_GROUPS,
  RULE_WORDS,
  type RuleSet,
} from "@workspace/board-core/rules";

import { SettingRow } from "../setting-row";

/**
 * The host's switches for the board's rules (docs/live/classroom.md,
 * Driving and the referee): every rule on, as a test would judge, or some
 * off to show a mistake without the drive ending. The groups are the board's
 * own (`@workspace/board-core/rules`), the same the main site's free drive
 * offers; everyone's board says which are off.
 */
export function RulesPanel({
  rules,
  onChange,
  disabled = false,
}: {
  rules: RuleSet;
  onChange: (rules: RuleSet) => void;
  disabled?: boolean;
}) {
  const off = allOff(rules);
  return (
    <div className="flex flex-col gap-4">
      <SettingRow
        id="rules-all"
        title="Judge the rules"
        hint={
          off
            ? "Off: the driver goes anywhere and nothing is said."
            : "A rule broken is said to everyone, as a test would judge it."
        }
        checked={!off}
        disabled={disabled}
        onChange={(on) => onChange(on ? ALL_RULES : NO_RULES)}
        className="rounded-xl border border-line bg-surface p-3"
      />
      {off
        ? null
        : RULE_GROUPS.map((group) => (
            <SettingRow
              key={group}
              id={`rules-${group}`}
              title={RULE_WORDS[group].title}
              hint={RULE_WORDS[group].hint}
              checked={rules[group]}
              disabled={disabled}
              onChange={(on) => onChange({ ...rules, [group]: on })}
              className="px-3"
            />
          ))}
    </div>
  );
}
