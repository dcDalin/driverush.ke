/** A badge over a scene: what just went wrong, in two words. */
export function SceneFlag({
  children,
  delay = 0,
}: {
  children: React.ReactNode;
  /** Milliseconds to wait, so it lands as the thing happens. */
  delay?: number;
}) {
  return (
    <span
      className="scene-flag absolute top-3 left-3 rounded-soft bg-danger px-2.5 py-1 text-[14px] font-bold text-danger-foreground"
      style={{ animationDelay: `${delay}ms` }}
    >
      {children}
    </span>
  );
}
