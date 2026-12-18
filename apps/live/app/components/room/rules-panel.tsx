import {
  ALL_RULES,
  allOff,
  NO_RULES,
  RULE_GROUPS,
  RULE_WORDS,
  type RuleSet,
} from "@workspace/board-core/rules";
import { Label } from "@workspace/ui/components/ui/label";
import { Switch } from "@workspace/ui/components/ui/switch";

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
    <div className="flex flex-col gap-3">
      <div className="flex items-start justify-between gap-3 rounded-xl border border-line bg-surface p-3">
        <div className="min-w-0">
          <Label htmlFor="rules-all" className="text-sm font-semibold">
            Judge the rules
          </Label>
          <p className="mt-0.5 text-xs text-ink-3">
            {off
              ? "Off: the driver goes anywhere and nothing is said."
              : "A rule broken is said to everyone, as a test would judge it."}
          </p>
        </div>
        <Switch
          id="rules-all"
          checked={!off}
          disabled={disabled}
          onCheckedChange={(on) => onChange(on ? ALL_RULES : NO_RULES)}
        />
      </div>
      {off
        ? null
        : RULE_GROUPS.map((group) => (
            <div
              key={group}
              className="flex items-start justify-between gap-3 px-1"
            >
              <div className="min-w-0">
                <Label htmlFor={`rules-${group}`} className="text-sm">
                  {RULE_WORDS[group].title}
                </Label>
                <p className="mt-0.5 text-xs text-ink-3">
                  {RULE_WORDS[group].hint}
                </p>
              </div>
              <Switch
                id={`rules-${group}`}
                checked={rules[group]}
                disabled={disabled}
                onCheckedChange={(on) => onChange({ ...rules, [group]: on })}
              />
            </div>
          ))}
    </div>
  );
}
