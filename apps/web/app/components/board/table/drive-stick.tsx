/**
 * The joystick, in 3D: a rubber base, a glossy graphite knob ringed in the
 * site's one accent (`--rush`) and a small red arrow on the rim showing
 * which way the car faces. Push it toward where you want the car
 * to go on the screen, further to go faster, and let go to stop. Up is
 * always away from you, whichever side of the table you stand at
 * (`joystick.ts` turns it into steering and pedals).
 *
 * It floats: a thumb that lands anywhere in the band along the bottom of the
 * screen gets a stick right under it, so it never has to find the middle of
 * a drawn pad. While nobody is touching it, the stick is drawn at rest in
 * the middle of the band, to show where to put a thumb (the page keeps that
 * room and says where: `stick-hud.ts`). Above the band, drags and pinches
 * still move the view.
 *
 * Drawn in a drei `<Hud>` over the table with its own orthographic camera
 * (one unit = one CSS pixel), only while the learner drives. The knob moves
 * with drei `DragControls` (`autoTransform` off, clamped to the base's
 * circle in `onDrag`) and writes `runtime.ts`'s `stick` directly, never
 * React state. A full push is the knob at the rim (72 px from where the
 * thumb landed), so what the knob shows is what the car does.
 *
 * With `nudge` on (the first drive), a stick nobody has pushed shows how:
 * the resting knob slides the way the car faces and back, with a ring
 * round it. Most learners who left the first drive had never moved the car.
 *
 * The lighter picture gets a flat-shaded knob.
 */
import { DragControls, Hud, OrthographicCamera } from "@react-three/drei";
import { type ThreeEvent, useFrame, useThree } from "@react-three/fiber";
import * as React from "react";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

import { keyStick, STICK_DEADZONE } from "~/lib/board/joystick";
import { car, drive, stick } from "~/lib/board/runtime";
import {
  markPushed,
  startNudge,
  touch,
  useStickHud,
} from "~/lib/board/stick-hud";

/** A full push: the knob this far from where the thumb landed, pixels. */
export const STICK_REACH = 72;
const KNOB = 32;
/** How far the knob slides when it shows how to push, as a share of its travel. */
const NUDGE_REACH = 0.7;
/** One slide out and back, seconds (the old CSS animation's). */
const NUDGE_CYCLE = 1.8;

/** `--rush` (app.css) and graphite: three.js takes a colour, not a token. */
const ACCENT = "#e5243b";
const RAISED = "#2b2d33";
const WELL = "#17181b";

/** Where on the stick's base a drag landed, and the knob from there. */
const drag = { x: 0, y: 0, dx: 0, dy: 0 };
const moved = new THREE.Vector3();

/** The knob clamped to the base's rim, as the stick reads it (-1 to 1). */
export function stickFromDrag(dx: number, dyUp: number) {
  const reach = Math.hypot(dx, dyUp);
  const k = reach > STICK_REACH ? STICK_REACH / reach : 1;
  return {
    // The stick counts down the screen as positive; the Hud counts up.
    x: (dx * k) / STICK_REACH,
    y: (-dyUp * k) / STICK_REACH,
  };
}

/**
 * DragControls' `onDrag`: the thumb has moved this far (the matrix's
 * translation, pixels, up positive) from where it landed. Written straight
 * into the drive's stick.
 */
export function pushFromDrag(local: THREE.Matrix4): void {
  moved.setFromMatrixPosition(local);
  drag.dx = moved.x;
  drag.dy = moved.y;
  const next = stickFromDrag(moved.x, moved.y);
  stick.x = next.x;
  stick.y = next.y;
  if (Math.hypot(next.x, next.y) > STICK_DEADZONE) markPushed("touch");
}

/** How the knob slides out and back while it shows how to push (0 to 1). */
function nudgeAt(t: number): number {
  const k = (t % NUDGE_CYCLE) / NUDGE_CYCLE;
  const smooth = (a: number, b: number, x: number) => {
    const u = Math.min(1, Math.max(0, (x - a) / (b - a)));
    return u * u * (3 - 2 * u);
  };
  if (k < 0.45) return smooth(0.15, 0.45, k);
  if (k < 0.65) return 1;
  return 1 - smooth(0.65, 0.9, k);
}

/** The four ticks round the base, one shape: one draw. */
const TICKS = (() => {
  const shapes = [0, 1, 2, 3].map((i) => {
    const turn = (i * Math.PI) / 2;
    const tip = new THREE.CircleGeometry(5, 3);
    tip.rotateZ(turn);
    tip.translate(
      Math.cos(turn) * (STICK_REACH - 14),
      Math.sin(turn) * (STICK_REACH - 14),
      0,
    );
    return tip;
  });
  const merged = mergeGeometries(shapes);
  for (const one of shapes) one.dispose();
  return merged;
})();

type Look = { simple: boolean; calm: boolean };

export function StickPad({
  simple,
  calm,
  onGrab,
}: Look & { onGrab: (held: boolean) => void }) {
  const size = useThree((s) => s.size);
  const layout = useStickHud((s) => s.layout);
  const nudging = useStickHud((s) => s.nudging);
  const base = React.useRef<THREE.Group>(null!);
  const knob = React.useRef<THREE.Group>(null!);
  const arrow = React.useRef<THREE.Group>(null!);
  const ring = React.useRef<THREE.Mesh>(null!);
  const ringMaterial = React.useRef<THREE.MeshBasicMaterial>(null!);
  const clock = React.useRef(0);

  // The page's room for the stick, in the Hud's units (centre origin, y up).
  const toHud = (x: number, y: number) => ({
    x: x - size.left - size.width / 2,
    y: size.height / 2 - (y - size.top),
  });
  const band = layout
    ? {
        a: toHud(layout.band.x0, layout.band.y1),
        b: toHud(layout.band.x1, layout.band.y0),
      }
    : {
        a: { x: -size.width / 2, y: -size.height / 2 },
        b: { x: size.width / 2, y: -size.height / 2 + 240 },
      };
  const rest = layout
    ? toHud(layout.rest.x, layout.rest.y)
    : { x: 0, y: -size.height / 2 + 112 };
  const bandW = Math.max(1, band.b.x - band.a.x);
  const bandH = Math.max(1, band.b.y - band.a.y);

  const release = React.useCallback(() => {
    if (!touch.dragging) return;
    touch.dragging = false;
    stick.x = 0;
    stick.y = 0;
    useStickHud.setState({ held: false });
    onGrab(false);
  }, [onGrab]);
  // Gone mid-push (the drive ended): nothing is left held.
  React.useEffect(() => release, [release]);

  useFrame((_, delta) => {
    clock.current += Math.min(delta, 0.1);
    // Where the stick stands: under the thumb while held, else at rest.
    const at = touch.dragging ? { x: drag.x, y: drag.y } : rest;
    base.current.position.set(at.x, at.y, 0);
    // The knob shows the stick: the thumb's push, or the keys'.
    let kx = stick.x * STICK_REACH;
    let ky = -stick.y * STICK_REACH;
    // The way the car faces on screen: what the up key would push.
    const facing = keyStick(
      { up: true, down: false, left: false, right: false },
      car,
      drive.seat,
      1,
    );
    arrow.current.rotation.z = Math.atan2(-facing.y, facing.x) - Math.PI / 2;
    if (nudging && !touch.dragging && Math.hypot(kx, ky) < 1) {
      const out = calm ? 0 : nudgeAt(clock.current) * NUDGE_REACH;
      kx = facing.x * STICK_REACH * out;
      ky = -facing.y * STICK_REACH * out;
      const k = calm ? 0 : (clock.current % NUDGE_CYCLE) / NUDGE_CYCLE;
      ring.current.scale.setScalar(1 + 0.3 * k);
      ringMaterial.current.opacity = calm ? 1 : 0.9 * (1 - k);
    }
    knob.current.position.set(kx, ky, 0);
    ring.current.visible = nudging;
  }, -0.5);

  const grab = (event: ThreeEvent<PointerEvent>) => {
    // The thumb is the stick's, not the view's: the camera controls let go
    // before they see it (the table's own handlers run first).
    onGrab(true);
    touch.dragging = true;
    drag.x = event.point.x;
    drag.y = event.point.y;
    drag.dx = 0;
    drag.dy = 0;
    useStickHud.setState({ held: true });
    // the thumb takes over from any key held
    drive.follow = drive.keyExit = false;
    drive.keyChange = 0;
  };

  return (
    <>
      <ambientLight intensity={1.1} />
      <directionalLight position={[-120, 160, 300]} intensity={2.2} />

      {/* Anywhere in this band, a thumb gets a stick right under it. */}
      <DragControls
        autoTransform={false}
        onDrag={pushFromDrag}
        onDragEnd={release}
      >
        <mesh
          position={[(band.a.x + band.b.x) / 2, (band.a.y + band.b.y) / 2, -10]}
          onPointerDown={grab}
          onPointerUp={() => {
            release();
            // A tap that pushed nothing: show how (the first drive).
            startNudge();
          }}
        >
          <planeGeometry args={[bandW, bandH]} />
          <meshBasicMaterial visible={false} />
        </mesh>
      </DragControls>

      <group ref={base}>
        {/* The rubber base: a dark well with a faint rim. */}
        <mesh rotation-x={Math.PI / 2} position-z={-4}>
          <cylinderGeometry args={[STICK_REACH, STICK_REACH + 2, 8, 48]} />
          <meshStandardMaterial
            color={WELL}
            roughness={0.95}
            transparent
            opacity={0.8}
            flatShading={simple}
          />
        </mesh>
        <mesh position-z={1}>
          <ringGeometry args={[STICK_REACH - 2, STICK_REACH, 48]} />
          <meshBasicMaterial color="#ffffff" transparent opacity={0.3} />
        </mesh>
        {/* Four ticks: the knob points at the screen, not at the car. */}
        <mesh geometry={TICKS} position-z={1} dispose={null}>
          <meshBasicMaterial color="#ffffff" transparent opacity={0.45} />
        </mesh>
        {/* The way the car faces, on the rim. */}
        <group ref={arrow}>
          <mesh position={[0, STICK_REACH + 9, 2]} rotation-z={Math.PI / 2}>
            <circleGeometry args={[7, 3]} />
            <meshBasicMaterial color={ACCENT} />
          </mesh>
        </group>
        {/* The nudge's ring, breathing round the stick. */}
        <mesh ref={ring} visible={false} position-z={2}>
          <ringGeometry args={[STICK_REACH + 3, STICK_REACH + 6, 48]} />
          <meshBasicMaterial
            ref={ringMaterial}
            color={ACCENT}
            transparent
            opacity={0.9}
          />
        </mesh>

        <group ref={knob}>
          {/* Its shadow, a little under it (the lighter picture goes without). */}
          {!simple && (
            <mesh position={[0, -4, 3]}>
              <circleGeometry args={[KNOB, 32]} />
              <meshBasicMaterial color="#000000" transparent opacity={0.5} />
            </mesh>
          )}
          {/* The knob: a domed cap, ringed in the accent. */}
          <mesh position-z={8} scale={[1, 1, 0.45]}>
            <sphereGeometry
              args={[KNOB - 2, simple ? 12 : 32, simple ? 8 : 16]}
            />
            {simple ? (
              <meshLambertMaterial color={RAISED} flatShading />
            ) : (
              <meshPhysicalMaterial
                color={RAISED}
                roughness={0.35}
                clearcoat={1}
                clearcoatRoughness={0.15}
              />
            )}
          </mesh>
          <mesh position-z={9}>
            <torusGeometry args={[KNOB - 1, 2, 8, 40]} />
            <meshStandardMaterial
              color={ACCENT}
              metalness={simple ? 0 : 0.4}
              roughness={0.4}
              flatShading={simple}
            />
          </mesh>
        </group>
      </group>
    </>
  );
}

/**
 * The drive's heads-up layer over the table: the stick, and while backing
 * up, the mirror (`children`). Drawn only while the learner drives.
 */
export function DriveHud({
  simple,
  calm,
  onGrab,
  children,
}: Look & {
  onGrab: (held: boolean) => void;
  children?: React.ReactNode;
}) {
  const active = useStickHud((s) => s.active);
  if (!active) return null;
  return (
    <Hud renderPriority={1}>
      <OrthographicCamera
        makeDefault
        position={[0, 0, 100]}
        near={0.1}
        far={1000}
      />
      <StickPad simple={simple} calm={calm} onGrab={onGrab} />
      {children}
    </Hud>
  );
}
