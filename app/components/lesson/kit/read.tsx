/**
 * A reading block: the Markdown between other blocks (the MDX build wraps it
 * in `<Read>`). It is done as soon as it shows; Continue moves on.
 */
import * as React from "react";

import { useBlock } from "../lesson-runtime";

export function Read({ children }: { id: string; children?: React.ReactNode }) {
  const block = useBlock();
  const { active, result, complete } = block;
  React.useEffect(() => {
    if (active && !result) {
      complete({ score: 100, tries: 0, revealed: false });
    }
  }, [active, result, complete]);
  return (
    <div className="lesson-prose text-[18px] leading-relaxed text-ink">
      {children}
    </div>
  );
}
