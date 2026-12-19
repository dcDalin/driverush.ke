// ESLint (flat config): the shared house rules plus the 3D rules the main
// site keeps for its 3D folders (docs/3d.md): the scene graph is JSX, and
// the 3D code is fully typed.
import react from "@workspace/eslint-config/react";
import tseslint from "typescript-eslint";

const built = {
  selector:
    "NewExpression[callee.object.name='THREE'][callee.property.name=/^(Mesh|SkinnedMesh|Group|Sprite|InstancedMesh|LineSegments|Line|Points|Object3D|[A-Za-z]*Light|PerspectiveCamera|OrthographicCamera)$/]",
  message:
    "3D objects are JSX elements (<mesh>, <group>, lights), not `new THREE.X` (docs/3d.md, rule 1).",
};
const doubleCast = {
  selector:
    "TSAsExpression > TSAsExpression[typeAnnotation.type='TSUnknownKeyword']",
  message: "No `as unknown as` in 3D code: type it (docs/3d.md, rule 8).",
};

export default tseslint.config({ ignores: [".cloudflare/**"] }, ...react, {
  files: ["app/components/class/board/**"],
  rules: {
    // R3F elements take three.js's own props, which React doesn't know.
    "react/no-unknown-property": "off",
    "@typescript-eslint/no-explicit-any": "error",
    "@typescript-eslint/ban-ts-comment": [
      "error",
      { "ts-expect-error": true, "ts-ignore": true, "ts-nocheck": true },
    ],
    "no-restricted-syntax": ["error", built, doubleCast],
  },
});
