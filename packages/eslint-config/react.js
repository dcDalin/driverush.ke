// React apps and packages: hooks, accessibility, Fast Refresh, and the
// react-three-fiber elements' three.js props (docs/3d.md).
import prettier from "eslint-config-prettier/flat";
import jsxA11y from "eslint-plugin-jsx-a11y";
import react from "eslint-plugin-react";
import reactHooks from "eslint-plugin-react-hooks";
import reactRefresh from "eslint-plugin-react-refresh";
import globals from "globals";
import tseslint from "typescript-eslint";

import base from "./base.js";

/** three.js props React does not know (react-three-fiber elements). */
const THREE_PROPS = [
  "alphaMap",
  "alphaTest",
  "args",
  "attach",
  "castShadow",
  "color",
  "depthWrite",
  "dispose",
  "emissive",
  "emissiveIntensity",
  "envMapIntensity",
  "flatShading",
  "fragmentShader",
  "geometry",
  "groundColor",
  "intensity",
  "map",
  "material",
  "metalness",
  "normalMap",
  "normalScale",
  "object",
  "opacity",
  "polygonOffset",
  "polygonOffsetFactor",
  "polygonOffsetUnits",
  "position",
  "position-y",
  "receiveShadow",
  "renderOrder",
  "rotation",
  "rotation-x",
  "roughness",
  "scale",
  "shadow-bias",
  "shadow-camera-far",
  "shadow-camera-near",
  "side",
  "toneMapped",
  "transparent",
  "uniforms",
  "vertexShader",
  "visible",
];

export default tseslint.config(
  ...base,
  {
    files: ["**/*.{js,mjs,cjs,jsx,ts,tsx}"],
    languageOptions: {
      globals: { ...globals.browser, ...globals.node },
    },
  },
  react.configs.flat.recommended,
  react.configs.flat["jsx-runtime"],
  jsxA11y.flatConfigs.recommended,
  {
    settings: { react: { version: "19" } },
    plugins: {
      "react-hooks": reactHooks,
      "react-refresh": reactRefresh,
    },
    rules: {
      ...reactHooks.configs.recommended.rules,
      "react-refresh/only-export-components": [
        "warn",
        {
          allowConstantExport: true,
          allowExportNames: [
            "loader",
            "action",
            "meta",
            "links",
            "headers",
            "shouldRevalidate",
            "ErrorBoundary",
            "HydrateFallback",
            "clientLoader",
            "clientAction",
            "middleware",
            "clientMiddleware",
            "handle",
            "Layout",
          ],
        },
      ],
      "react/prop-types": "off",
      "react/react-in-jsx-scope": "off",
      // Apostrophes in copy stay readable; only characters that break JSX are flagged.
      "react/no-unescaped-entities": ["error", { forbid: [">", "}"] }],
      // Sponsor links keep the referrer so schools see the visits came from us.
      "react/jsx-no-target-blank": ["error", { allowReferrer: true }],
      // shadcn/Radix controls render labelable elements (buttons, inputs), so a
      // <label> wrapped round one labels it.
      "jsx-a11y/label-has-associated-control": [
        "error",
        {
          controlComponents: [
            "Checkbox",
            "Input",
            "RadioGroupItem",
            "Select",
            "SelectTrigger",
            "Slider",
            "Switch",
            "Textarea",
          ],
          depth: 4,
        },
      ],
      // Sheets and dialogs focus their first field on open, as Radix expects.
      "jsx-a11y/no-autofocus": "off",
      "react/no-unknown-property": ["error", { ignore: THREE_PROPS }],
    },
  },
  prettier,
);
