/**
 * Other people on the board (docs/live/live-together.md): the instructor's
 * cursor with their name and the line they are saying, the laser with its
 * trail, and pings pulsing where someone tapped. Each in the person's own
 * colour (`colourOf`). Positions come a few times a second and are eased
 * every frame, so a cursor glides on a slow phone. This screen's own
 * cursor is the system's, never drawn here.
 */
import { Html } from "@react-three/drei";
import { useFrame, useThree } from "@react-three/fiber";
import type { Cursor, Ping } from "@workspace/live-protocol/room";
import { PING_MS } from "@workspace/live-protocol/room";
import { cn } from "@workspace/ui/lib/utils";
import { memo, useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";

import { colourOf, shortName } from "~/lib/class/presence";
import { type LivePing, useClass } from "~/lib/class/store";

import type { ViewRefs } from "./table-3d";

/** A still cursor fades to this after a few seconds. */
const IDLE_MS = 3000;
const LASER = "#e5243b";
const TRAIL = 12;
/** Less room than this (px) right of a cursor: its tag goes to the left. */
const FLIP_UNDER = 240;

const DISC = new THREE.CircleGeometry(1, 32);
const RING = new THREE.RingGeometry(0.82, 1, 48);
const HALO = new THREE.RingGeometry(1.3, 2.4, 40);

/** How big a board mark should be for the camera's span to read it. */
const markScale = (view: ViewRefs) =>
  Math.max(view.cam.current.w, view.cam.current.h) / 110;

export function Presence({ view }: { view: ViewRefs }) {
  const me = useClass((s) => s.me);
  const cursors = useClass((s) => s.room.cursors);
  const pings = useClass((s) => s.livePings);
  const room = useClass((s) => s.room);
  const others = Object.entries(cursors).filter(([id]) => id !== me);
  return (
    <>
      {others.map(([id, cursor]) => (
        <PersonCursor
          key={id}
          view={view}
          cursor={cursor}
          name={shortName(room.people[id]?.name ?? "Instructor")}
          colour={colourOf(room, id)}
        />
      ))}
      {pings.map((p) => (
        <PingMark
          key={p.ping.id}
          view={view}
          live={p}
          colour={colourOf(room, p.ping.by)}
        />
      ))}
    </>
  );
}

const PersonCursor = memo(function PersonCursor({
  view,
  cursor,
  name,
  colour,
}: {
  view: ViewRefs;
  cursor: Cursor;
  name: string;
  colour: string;
}) {
  const group = useRef<THREE.Group>(null);
  const laser = useRef<THREE.Group>(null);
  const trail = useRef<(THREE.Mesh | null)[]>([]);
  const history = useRef<THREE.Vector3[]>([]);
  const placed = useRef(false);
  const invalidate = useThree((s) => s.invalidate);
  const camera = useThree((s) => s.camera);
  const size = useThree((s) => s.size);
  const [idle, setIdle] = useState(false);
  // Near the board's right edge the name and line go to the cursor's left.
  const [flip, setFlip] = useState(false);
  const onScreen = useRef(new THREE.Vector3());

  useEffect(() => {
    setIdle(false);
    invalidate();
    const t = window.setTimeout(() => setIdle(true), IDLE_MS);
    return () => window.clearTimeout(t);
  }, [cursor.x, cursor.z, cursor.say, invalidate]);

  const trailPaint = useMemo(
    () =>
      Array.from(
        { length: TRAIL },
        (_, i) =>
          new THREE.MeshBasicMaterial({
            color: LASER,
            transparent: true,
            opacity: 0.45 * (1 - i / TRAIL),
            depthWrite: false,
            toneMapped: false,
          }),
      ),
    [],
  );
  useEffect(() => () => trailPaint.forEach((m) => m.dispose()), [trailPaint]);

  useFrame((_, dt) => {
    const g = group.current;
    if (!g) return;
    if (!placed.current) {
      g.position.set(cursor.x, 0.15, cursor.z);
      placed.current = true;
    }
    const k = 1 - Math.exp(-dt * 16);
    const dx = cursor.x - g.position.x;
    const dz = cursor.z - g.position.z;
    g.position.x += dx * k;
    g.position.z += dz * k;
    const moving = Math.hypot(dx, dz) > 0.02;
    // Room left of the board's width, in pixels, for the name and line.
    const across = onScreen.current.copy(g.position).project(camera).x;
    const room = ((1 - across) / 2) * size.width;
    if (!flip && room < FLIP_UNDER) setFlip(true);
    else if (flip && room > FLIP_UNDER + 60) setFlip(false);
    const scale = markScale(view);
    if (laser.current) laser.current.scale.setScalar(scale);
    // The laser's trail: where it was, fading behind it.
    const h = history.current;
    if (cursor.laser) {
      h.unshift(g.position.clone());
      if (h.length > TRAIL) h.length = TRAIL;
    } else if (h.length) {
      h.pop();
    }
    trail.current.forEach((m, i) => {
      if (!m) return;
      const at = h[i];
      m.visible = Boolean(at) && cursor.laser;
      if (at) {
        m.position.set(at.x, 0.12, at.z);
        m.scale.setScalar(scale * 0.9 * (1 - i / (TRAIL * 1.4)));
      }
    });
    if (moving || (cursor.laser && h.length > 1)) invalidate();
  });

  return (
    <>
      {cursor.laser
        ? Array.from({ length: TRAIL }, (_, i) => (
            <mesh
              key={i}
              ref={(m) => {
                trail.current[i] = m;
              }}
              geometry={DISC}
              material={trailPaint[i]}
              rotation-x={-Math.PI / 2}
              renderOrder={7}
              dispose={null}
            />
          ))
        : null}
      <group ref={group}>
        {cursor.laser ? (
          <group ref={laser}>
            <mesh
              geometry={HALO}
              rotation-x={-Math.PI / 2}
              renderOrder={7}
              dispose={null}
            >
              <meshBasicMaterial
                color={LASER}
                transparent
                opacity={0.3}
                depthWrite={false}
                toneMapped={false}
              />
            </mesh>
            <mesh
              geometry={DISC}
              rotation-x={-Math.PI / 2}
              renderOrder={8}
              dispose={null}
            >
              <meshBasicMaterial
                color={LASER}
                depthWrite={false}
                toneMapped={false}
              />
            </mesh>
          </group>
        ) : null}
        <Html
          zIndexRange={[30, 0]}
          style={{ pointerEvents: "none" }}
          className="ph-no-capture"
        >
          <div
            className={cn(
              "flex w-max items-start transition-opacity duration-500",
              flip && "flex-row-reverse",
            )}
            style={{
              opacity: idle && !cursor.say && !cursor.laser ? 0.45 : 1,
              // Flipped, the arrow's tip stays on the point.
              transform: flip ? "translateX(calc(-100% + 20px))" : undefined,
            }}
          >
            {cursor.laser ? null : (
              <svg
                width="20"
                height="22"
                viewBox="0 0 20 22"
                aria-hidden
                className={cn(
                  "-mt-px -ml-px shrink-0 drop-shadow-[0_1px_2px_rgba(0,0,0,0.6)]",
                  flip && "-scale-x-100",
                )}
              >
                <path
                  d="M1.5 1.5 L1.5 18 L6 13.6 L9.2 20.5 L12.2 19.2 L9 12.4 L15.5 12.4 Z"
                  fill={colour}
                  stroke="#0d0f13"
                  strokeWidth="1.4"
                  strokeLinejoin="round"
                />
              </svg>
            )}
            <div
              className={cn(
                "mt-4 flex w-max max-w-[min(16rem,60vw)] flex-col gap-1",
                flip ? "items-end" : "items-start",
              )}
              style={
                flip
                  ? { marginRight: cursor.laser ? 12 : -2 }
                  : { marginLeft: cursor.laser ? 12 : -2 }
              }
            >
              <span
                className="rounded-[4px] px-1.5 py-0.5 text-[11px] leading-tight font-bold whitespace-nowrap text-[#0d0f13] shadow-md"
                style={{ background: cursor.laser ? LASER : colour }}
              >
                {name}
              </span>
              {cursor.say ? (
                <span
                  className={cn(
                    "dark rounded-[6px] bg-[#0d0f13]/95 px-2.5 py-1.5 text-sm leading-snug font-semibold text-ink shadow-lg ring-1",
                    flip ? "rounded-tr-none" : "rounded-tl-none",
                  )}
                  style={{ ["--tw-ring-color" as string]: colour }}
                >
                  {cursor.say}
                </span>
              ) : null}
            </div>
          </div>
        </Html>
      </group>
    </>
  );
});

/** A ring that pulses three times where someone tapped, with its label. */
function PingMark({
  view,
  live,
  colour,
}: {
  view: ViewRefs;
  live: LivePing;
  colour: string;
}) {
  const ping: Ping = live.ping;
  const rings = useRef<(THREE.Mesh | null)[]>([]);
  const dot = useRef<THREE.Mesh>(null);
  const invalidate = useThree((s) => s.invalidate);
  const paint = useMemo(
    () =>
      [0, 1, 2].map(
        () =>
          new THREE.MeshBasicMaterial({
            color: colour,
            transparent: true,
            depthWrite: false,
            toneMapped: false,
          }),
      ),
    [colour],
  );
  useEffect(() => () => paint.forEach((m) => m.dispose()), [paint]);
  useFrame(() => {
    const age = performance.now() - live.seen;
    const scale = markScale(view);
    const life = Math.min(1, age / PING_MS);
    rings.current.forEach((m, i) => {
      if (!m) return;
      // Three pulses, one after another, each growing and fading.
      const t = (age / 900 - i * 0.35) % 1.2;
      const on = t >= 0 && t <= 1 && age < PING_MS - 300;
      m.visible = on;
      m.scale.setScalar(scale * (1.2 + t * 4.5));
      paint[i]!.opacity = on ? (1 - t) * 0.9 : 0;
    });
    if (dot.current) dot.current.scale.setScalar(scale * (1 - life * 0.3));
    if (age < PING_MS) invalidate();
  });
  return (
    <group position={[ping.x, 0.14, ping.z]}>
      {[0, 1, 2].map((i) => (
        <mesh
          key={i}
          ref={(m) => {
            rings.current[i] = m;
          }}
          geometry={RING}
          material={paint[i]}
          rotation-x={-Math.PI / 2}
          renderOrder={8}
          dispose={null}
        />
      ))}
      <mesh
        ref={dot}
        geometry={DISC}
        rotation-x={-Math.PI / 2}
        renderOrder={9}
        dispose={null}
      >
        <meshBasicMaterial
          color={colour}
          depthWrite={false}
          toneMapped={false}
        />
      </mesh>
      {ping.label ? (
        <Html
          center
          position={[0, 0, 0]}
          zIndexRange={[30, 0]}
          style={{ pointerEvents: "none" }}
        >
          <span
            className="block -translate-y-8 rounded-[4px] px-2 py-1 text-xs font-bold whitespace-nowrap text-[#0d0f13] shadow-lg"
            style={{ background: colour }}
          >
            {ping.label}
          </span>
        </Html>
      ) : null}
    </group>
  );
}
