import react from "@workspace/eslint-config/react";
import tseslint from "typescript-eslint";

export default tseslint.config(...react, {
  // shadcn primitives export variants beside components.
  files: ["src/components/ui/**"],
  rules: { "react-refresh/only-export-components": "off" },
});
