/**
 * Posing a Rocketbox person's arms for the drill's arm-signal cards
 * (`arm-signal-stage.tsx`), and moving them on springs.
 *
 * A pose says where each part of an arm points, in the person's own body
 * frame (forward, up, their right), and which way the palm faces. The rig
 * turns that into bone rotations by aiming each bone at its child in world
 * space, so it never depends on how the rig's bones are oriented (3ds Max
 * Biped axes, in Rocketbox's case), then twists the hand about its own
 * length until the palm faces the way asked.
 *
 * The bones never jump to a pose: each one is a damped spring (a little
 * under critical, so an arm thrown up overshoots and settles the way a real
 * one does) pulled toward its target every frame. This is the motion of a
 * limb, not rigid bodies, so it lives here rather than in Rapier
 * (`docs/3d.md`, rule 7, is about things that collide).
 *
 * Nothing is allocated per frame: scratch maths objects live in the module.
 */
import * as THREE from "three";

/** A direction in the body frame: [forward, up, right]. */
export type BodyDir = readonly [f: number, u: number, r: number];

export type ArmPose = {
  upper: BodyDir;
  fore: BodyDir;
  hand: BodyDir;
  /** Which way the palm faces. */
  palm: BodyDir;
  /** How closed the fingers are: 0 open and flat, 1 a fist round a pole. */
  grip?: number;
};

/**
 * The trunk and head, in radians: a person gives a signal with the whole
 * body, turning to the traffic they speak to and looking where they mean.
 * Yaw is towards their right, pitch is up, lean is forward.
 */
export type Look = {
  twist?: number;
  lean?: number;
  headYaw?: number;
  headPitch?: number;
  headTilt?: number;
};

/** Where a leg's parts point (body frame), from motion capture. */
export type LegPose = { thigh: BodyDir; calf: BodyDir; foot: BodyDir };

export type BodyPose = {
  R: ArmPose;
  L: ArmPose;
  look?: Look;
  legs?: { R: LegPose; L: LegPose };
};

type Side = "R" | "L";
type Arm = {
  upper: THREE.Bone;
  fore: THREE.Bone;
  hand: THREE.Bone;
  /** The middle finger's first bone: the way the hand points. */
  finger: THREE.Bone;
  thumb: THREE.Bone;
  /** Each finger's bones, base first (the thumb left out). */
  fingers: THREE.Bone[][];
  /** Turns the hand's own measure of its palm into the palm's real side. */
  palmSign: number;
};

type Spring = { q: THREE.Quaternion; w: THREE.Vector3 };

const STIFFNESS = 140;
/** Damping ratio a little under 1: a small, quick overshoot. */
const DAMPING = 2 * Math.sqrt(STIFFNESS) * 0.62;
const STEP = 1 / 120;

const V1 = new THREE.Vector3();
const V2 = new THREE.Vector3();
const V3 = new THREE.Vector3();
const AXIS = new THREE.Vector3();
const TARGET = new THREE.Vector3();
const Q1 = new THREE.Quaternion();
const Q2 = new THREE.Quaternion();
const Q3 = new THREE.Quaternion();
const UP = new THREE.Vector3(0, 1, 0);

function boneNamed(root: THREE.Object3D, name: string): THREE.Bone {
  // three's GLTFLoader turns the rig's spaces into underscores.
  const found = root.getObjectByName(name.replaceAll(" ", "_"));
  if (!(found instanceof THREE.Bone)) throw new Error(`No bone ${name}`);
  return found;
}

/** Turns a bone so that, in world space, `qd` is applied on top of it. */
function turnInWorld(bone: THREE.Object3D, qd: THREE.Quaternion) {
  bone.getWorldQuaternion(Q2).premultiply(qd);
  bone.parent!.getWorldQuaternion(Q3).invert();
  bone.quaternion.copy(Q3.multiply(Q2));
  bone.updateMatrixWorld(true);
}

/** Points a bone so its child lies along `dir` (world). */
function aim(bone: THREE.Bone, child: THREE.Object3D, dir: THREE.Vector3) {
  bone.updateWorldMatrix(true, true);
  bone.getWorldPosition(V1);
  child.getWorldPosition(V2);
  V2.sub(V1).normalize();
  Q1.setFromUnitVectors(V2, dir);
  turnInWorld(bone, Q1);
}

/** The hand's own measure of its palm's side (before `palmSign`). */
function rawPalm(arm: Arm, out: THREE.Vector3): THREE.Vector3 {
  arm.hand.getWorldPosition(V1);
  arm.finger.getWorldPosition(V2);
  arm.thumb.getWorldPosition(V3);
  const along = V2.sub(V1).normalize();
  V3.sub(V1);
  V3.addScaledVector(along, -V3.dot(along)).normalize();
  return out.crossVectors(along, V3);
}

export class ArmRig {
  private readonly arms: Record<Side, Arm>;
  private readonly spine: THREE.Bone;
  private readonly neck: THREE.Bone;
  private readonly head: THREE.Bone;
  private readonly legs: Record<
    Side,
    { thigh: THREE.Bone; calf: THREE.Bone; foot: THREE.Bone; toe: THREE.Bone }
  >;
  private readonly rest = new Map<THREE.Bone, THREE.Quaternion>();
  private readonly springs = new Map<THREE.Bone, Spring>();
  private readonly targets = new Map<THREE.Bone, THREE.Quaternion>();
  /** The body frame in world space, measured once at rest. */
  readonly forward = new THREE.Vector3();
  readonly right = new THREE.Vector3();
  private left = 0;

  constructor(readonly root: THREE.Object3D) {
    const arm = (s: Side): Arm => {
      const b = (n: string) => boneNamed(root, `Bip01 ${s} ${n}`);
      return {
        upper: b("UpperArm"),
        fore: b("Forearm"),
        hand: b("Hand"),
        finger: b("Finger2"),
        thumb: b("Finger0"),
        fingers: [1, 2, 3, 4].map((i) => [
          b(`Finger${i}`),
          b(`Finger${i}1`),
          b(`Finger${i}2`),
        ]),
        palmSign: 1,
      };
    };
    this.arms = { R: arm("R"), L: arm("L") };
    this.spine = boneNamed(root, "Bip01 Spine");
    this.neck = boneNamed(root, "Bip01 Neck");
    this.head = boneNamed(root, "Bip01 Head");
    const leg = (s: Side) => ({
      thigh: boneNamed(root, `Bip01 ${s} Thigh`),
      calf: boneNamed(root, `Bip01 ${s} Calf`),
      foot: boneNamed(root, `Bip01 ${s} Foot`),
      toe: boneNamed(root, `Bip01 ${s} Toe0`),
    });
    this.legs = { R: leg("R"), L: leg("L") };
    for (const l of Object.values(this.legs)) {
      for (const bone of [l.thigh, l.calf, l.foot]) {
        this.rest.set(bone, bone.quaternion.clone());
        this.springs.set(bone, {
          q: bone.quaternion.clone(),
          w: new THREE.Vector3(),
        });
        this.targets.set(bone, bone.quaternion.clone());
      }
    }
    for (const bone of [this.spine, this.neck, this.head]) {
      this.rest.set(bone, bone.quaternion.clone());
      this.springs.set(bone, {
        q: bone.quaternion.clone(),
        w: new THREE.Vector3(),
      });
      this.targets.set(bone, bone.quaternion.clone());
    }
    for (const a of Object.values(this.arms)) {
      for (const bone of [a.upper, a.fore, a.hand, ...a.fingers.flat()]) {
        this.rest.set(bone, bone.quaternion.clone());
      }
      for (const bone of [a.upper, a.fore, a.hand]) {
        this.springs.set(bone, {
          q: bone.quaternion.clone(),
          w: new THREE.Vector3(),
        });
        this.targets.set(bone, bone.quaternion.clone());
      }
    }
    this.measure();
  }

  /** The body frame and each hand's palm side, from the rest pose. */
  measure() {
    this.root.updateWorldMatrix(true, true);
    const { R, L } = this.arms;
    R.upper.getWorldPosition(V1);
    L.upper.getWorldPosition(V2);
    this.right.subVectors(V1, V2).setY(0).normalize();
    this.forward.crossVectors(UP, this.right).normalize();
    // Rocketbox stands in a T: arms out, palms down.
    for (const a of [R, L]) {
      a.palmSign = rawPalm(a, AXIS).dot(UP) < 0 ? 1 : -1;
    }
  }

  private world(d: BodyDir, out: THREE.Vector3): THREE.Vector3 {
    return out
      .set(0, 0, 0)
      .addScaledVector(this.forward, d[0])
      .addScaledVector(UP, d[1])
      .addScaledVector(this.right, d[2])
      .normalize();
  }

  /** Works out the bone rotations for a pose (the springs then chase them). */
  setPose(pose: BodyPose) {
    // Solve from rest, on the real skeleton, then put the springs back.
    for (const [bone, q] of this.rest) bone.quaternion.copy(q);
    this.root.updateWorldMatrix(true, true);
    // The trunk first: the arms are aimed in the world, wherever it turned.
    const look = pose.look ?? {};
    const turn = (bone: THREE.Bone, yaw: number, pitch: number, roll = 0) => {
      // A turn about the vertical by +a swings forward towards the left.
      Q1.setFromAxisAngle(UP, -yaw);
      if (pitch) Q1.multiply(Q2.setFromAxisAngle(this.right, pitch));
      if (roll) Q1.multiply(Q2.setFromAxisAngle(this.forward, roll));
      turnInWorld(bone, Q1);
    };
    turn(this.spine, look.twist ?? 0, -(look.lean ?? 0));
    turn(this.neck, (look.headYaw ?? 0) * 0.4, (look.headPitch ?? 0) * 0.4);
    turn(
      this.head,
      (look.headYaw ?? 0) * 0.6,
      (look.headPitch ?? 0) * 0.6,
      look.headTilt ?? 0,
    );
    for (const bone of [this.spine, this.neck, this.head]) {
      this.targets.get(bone)!.copy(bone.quaternion);
    }
    // Legs, when the pose has them (motion capture): else they stand at rest.
    for (const side of ["R", "L"] as const) {
      const l = this.legs[side];
      const p = pose.legs?.[side];
      if (p) {
        aim(l.thigh, l.calf, this.world(p.thigh, TARGET));
        aim(l.calf, l.foot, this.world(p.calf, TARGET));
        aim(l.foot, l.toe, this.world(p.foot, TARGET));
      }
      for (const bone of [l.thigh, l.calf, l.foot]) {
        this.targets.get(bone)!.copy(bone.quaternion);
      }
    }
    for (const side of ["R", "L"] as const) {
      const a = this.arms[side];
      const p = pose[side];
      aim(a.upper, a.fore, this.world(p.upper, TARGET));
      aim(a.fore, a.hand, this.world(p.fore, TARGET));
      aim(a.hand, a.finger, this.world(p.hand, TARGET));
      // Twist the hand about its length until the palm faces the way asked.
      a.hand.getWorldPosition(V1);
      a.finger.getWorldPosition(AXIS);
      AXIS.sub(V1).normalize();
      const palm = rawPalm(a, V3).multiplyScalar(a.palmSign);
      const want = this.world(p.palm, TARGET);
      want.addScaledVector(AXIS, -want.dot(AXIS));
      if (want.lengthSq() > 1e-6) {
        want.normalize();
        const angle = Math.atan2(
          V2.crossVectors(palm, want).dot(AXIS),
          palm.dot(want),
        );
        Q1.setFromAxisAngle(AXIS, angle);
        turnInWorld(a.hand, Q1);
      }
      for (const bone of [a.upper, a.fore, a.hand]) {
        this.targets.get(bone)!.copy(bone.quaternion);
      }
      this.grips[side] = p.grip ?? 0;
    }
    for (const [bone, s] of this.springs) bone.quaternion.copy(s.q);
  }

  private grips: Record<Side, number> = { R: 0, L: 0 };

  /** Snaps to the targets (a card's first pose, with no swing into it). */
  settle() {
    for (const [bone, s] of this.springs) {
      s.q.copy(this.targets.get(bone)!);
      s.w.set(0, 0, 0);
      bone.quaternion.copy(s.q);
    }
  }

  /** Moves every spring `dt` seconds on, then closes the fingers. */
  step(dt: number) {
    this.left += Math.min(dt, 0.1);
    while (this.left >= STEP) {
      this.left -= STEP;
      for (const [bone, s] of this.springs) {
        const target = this.targets.get(bone)!;
        // The error as a rotation vector: target times the inverse of now.
        Q1.copy(s.q).invert().premultiply(target);
        if (Q1.w < 0) Q1.set(-Q1.x, -Q1.y, -Q1.z, -Q1.w);
        const angle = 2 * Math.acos(Math.min(1, Q1.w));
        const sin = Math.sqrt(1 - Q1.w * Q1.w);
        if (sin > 1e-6) AXIS.set(Q1.x / sin, Q1.y / sin, Q1.z / sin);
        else AXIS.set(0, 0, 0);
        AXIS.multiplyScalar(angle);
        s.w.addScaledVector(AXIS, STIFFNESS * STEP);
        s.w.multiplyScalar(Math.max(0, 1 - DAMPING * STEP));
        const speed = s.w.length();
        if (speed > 1e-6) {
          Q1.setFromAxisAngle(V1.copy(s.w).divideScalar(speed), speed * STEP);
          s.q.premultiply(Q1).normalize();
        }
        bone.quaternion.copy(s.q);
      }
    }
    this.root.updateWorldMatrix(true, true);
    for (const side of ["R", "L"] as const) this.closeFingers(side);
  }

  /** Curls each finger toward the palm by the pose's grip. */
  private closeFingers(side: Side) {
    const a = this.arms[side];
    const grip = this.grips[side];
    for (const chain of a.fingers) {
      for (const bone of chain) bone.quaternion.copy(this.rest.get(bone)!);
    }
    if (grip <= 0) return;
    a.hand.updateWorldMatrix(true, true);
    a.hand.getWorldPosition(V1);
    a.finger.getWorldPosition(V2);
    const along = V2.sub(V1).normalize();
    const palm = rawPalm(a, V3).multiplyScalar(a.palmSign);
    // Curling turns each joint about the line across the knuckles.
    const across = AXIS.crossVectors(palm, along).normalize();
    for (const chain of a.fingers) {
      for (const bone of chain) {
        Q1.setFromAxisAngle(across, grip * 1.25);
        turnInWorld(bone, Q1);
      }
    }
  }

  /** Where a hand is, in world space (a held sign's pole starts there). */
  handPosition(side: Side, out: THREE.Vector3): THREE.Vector3 {
    return this.arms[side].hand.getWorldPosition(out);
  }

  /** The direction a pose's body-frame vector points in the world. */
  toWorld(d: BodyDir, out: THREE.Vector3): THREE.Vector3 {
    return this.world(d, out);
  }

  /** How far a bone's real direction is from where it was told to point. */
  aimError(side: Side, part: "upper" | "fore", d: BodyDir): number {
    const a = this.arms[side];
    const [bone, child] =
      part === "upper" ? [a.upper, a.fore] : [a.fore, a.hand];
    this.root.updateWorldMatrix(true, true);
    bone.getWorldPosition(V1);
    child.getWorldPosition(V2);
    return V2.sub(V1).normalize().angleTo(this.world(d, TARGET));
  }

  /** The palm's side now, in world space. */
  palmNow(side: Side, out: THREE.Vector3): THREE.Vector3 {
    this.root.updateWorldMatrix(true, true);
    return rawPalm(this.arms[side], out).multiplyScalar(
      this.arms[side].palmSign,
    );
  }
}
