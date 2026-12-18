import { Icon } from "@workspace/ui/components/icons/icon";
import { MicIcon } from "@workspace/ui/components/icons/icons";

/** How loud the mic is: ten bars that light as you speak. */
export function MicMeter({ level }: { level: number }) {
  const lit = Math.round(level * 10);
  return (
    <div className="flex items-center gap-2" aria-label="Mic level">
      <Icon icon={MicIcon} size={18} className="text-ink-3" />
      <div
        className="flex h-4 flex-1 items-end gap-1"
        role="meter"
        aria-valuemin={0}
        aria-valuemax={10}
        aria-valuenow={lit}
      >
        {Array.from({ length: 10 }, (_, i) => (
          <span
            key={i}
            className={
              i < lit
                ? "h-full flex-1 rounded-sm bg-kenya-green"
                : "h-full flex-1 rounded-sm bg-paper-3"
            }
          />
        ))}
      </div>
    </div>
  );
}
