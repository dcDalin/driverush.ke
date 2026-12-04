/**
 * The 3D models' names, for TypeScript: every GLB under `public/assets`
 * (the board's cars, the lesson world, the road signs) mapped to the names
 * its nodes and materials get once three's GLTFLoader has read it. Written
 * to `app/lib/three/models.gen.ts` by `npm run models:types` (the car and
 * world builds run it too); `models.gen.test.ts` fails when it is stale.
 *
 * `useModel(url)` reads it, so asking for a node a model does not have is a
 * compile error instead of a blank car on a phone.
 *
 * Names follow GLTFLoader exactly: node names are reserved depth first from
 * the scene's roots, before any mesh is named, made safe with
 * `PropertyBinding.sanitizeNodeName` (spaces to `_`, `[].:/` dropped), and a
 * repeat gets `_1`, `_2`, ...
 */
import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";

import { format, resolveConfig } from "prettier";

const ROOT = join(import.meta.dirname, "..");
const PUBLIC = join(ROOT, "public");
export const MODEL_TYPES_FILE = join(ROOT, "app/lib/three/models.gen.ts");

type Gltf = {
  scene?: number;
  scenes?: { nodes?: number[] }[];
  nodes?: {
    name?: string;
    mesh?: number;
    skin?: number;
    children?: number[];
  }[];
  meshes?: { primitives: unknown[] }[];
  materials?: { name?: string }[];
  skins?: { joints: number[] }[];
};

/** The JSON chunk of a binary glTF. */
function readGlb(file: string): Gltf {
  const buf = readFileSync(file);
  if (buf.readUInt32LE(0) !== 0x46546c67) throw new Error(`${file}: not a GLB`);
  const length = buf.readUInt32LE(12);
  const type = buf.readUInt32LE(16);
  if (type !== 0x4e4f534a) throw new Error(`${file}: first chunk not JSON`);
  return JSON.parse(buf.subarray(20, 20 + length).toString("utf8")) as Gltf;
}

const sanitize = (name: string) =>
  name.replace(/\s/g, "_").replace(/[[\].:/]/g, "");

type Kind = "Mesh" | "SkinnedMesh" | "Group" | "Bone" | "Object3D";

/** Node names (and what each becomes) and material names, as three reads them. */
export function namesOf(gltf: Gltf): {
  nodes: Map<string, Kind>;
  materials: string[];
} {
  const used = new Map<string, number>();
  const unique = (raw: string) => {
    const name = sanitize(raw);
    const count = used.get(name);
    if (count === undefined) {
      used.set(name, 0);
      return name;
    }
    used.set(name, count + 1);
    return `${name}_${count + 1}`;
  };
  const joints = new Set(gltf.skins?.flatMap((s) => s.joints) ?? []);
  const nodes = new Map<string, Kind>();
  const seen = new Set<number>();
  const visit = (index: number) => {
    if (seen.has(index)) return;
    seen.add(index);
    const node = gltf.nodes?.[index];
    if (!node) return;
    if (node.name) {
      const mesh =
        node.mesh === undefined ? undefined : gltf.meshes?.[node.mesh];
      const kind: Kind = mesh
        ? mesh.primitives.length === 1
          ? node.skin === undefined
            ? "Mesh"
            : "SkinnedMesh"
          : "Group"
        : joints.has(index)
          ? "Bone"
          : "Object3D";
      nodes.set(unique(node.name), kind);
    }
    for (const child of node.children ?? []) visit(child);
  };
  const scene = gltf.scenes?.[gltf.scene ?? 0];
  for (const root of scene?.nodes ?? []) visit(root);
  const materials = [
    ...new Set(
      (gltf.materials ?? []).map((m) => m.name).filter((n): n is string => !!n),
    ),
  ];
  return { nodes, materials };
}

function glbsUnder(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true, recursive: true })
    .filter((d) => d.isFile() && d.name.endsWith(".glb"))
    .map((d) => join(d.parentPath, d.name))
    .sort();
}

const quote = (s: string) => JSON.stringify(s);

/** The generated file's text, formatted as the repo formats code. */
export async function modelTypesSource(): Promise<string> {
  const files = glbsUnder(join(PUBLIC, "assets"));
  const entries = files.map((file) => {
    const url = `/${relative(PUBLIC, file).split("\\").join("/")}`;
    const { nodes, materials } = namesOf(readGlb(file));
    const nodeLines = [...nodes]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([name, kind]) => `      ${quote(name)}: ${kind};`);
    const materialLine = materials.length
      ? materials.sort().map(quote).join(" | ")
      : "never";
    return [
      `  ${quote(url)}: {`,
      nodeLines.length
        ? `    nodes: {\n${nodeLines.join("\n")}\n    };`
        : "    nodes: Record<never, never>;",
      `    materials: ${materialLine};`,
      "  };",
    ].join("\n");
  });
  const text = [
    "/**",
    " * Every 3D model's node and material names, as three's GLTFLoader names",
    " * them (`npm run models:types`, `scripts/model-types.ts`). Do not edit.",
    " */",
    'import type { Bone, Group, Mesh, Object3D, SkinnedMesh } from "three";',
    "",
    "export type ModelNames = {",
    ...entries,
    "};",
    "",
  ].join("\n");
  const options = await resolveConfig(MODEL_TYPES_FILE);
  return format(text, { ...options, filepath: MODEL_TYPES_FILE });
}
