/**
 * What a car on the board hands the code that moves it, for the cars still
 * built outside JSX (`carFromGltf` in `car-glb.ts`, which the lesson scenes
 * use): a group with its nose down -z and its wheels on y = 0, whose
 * `userData` holds the tail lamps to light, the wheels to roll and the front
 * hubs to steer. The board's own cars are JSX (`table/board-car.tsx`,
 * `table/car-from-code.tsx`) and hand over the same parts (`table/car-parts.ts`).
 */
import type * as THREE from "three";

export type CarModel = THREE.Group & {
  userData: {
    /** The tail lamps, so the scene can light them when the car brakes. */
    tail: THREE.MeshStandardMaterial;
    /**
     * All four wheels. Turn each about its `x` to roll it. A wheel with a
     * radius of its own carries it as `userData.radius`.
     */
    wheels: THREE.Group[];
    /** The front pair. Turn each about its `y` to steer it. */
    steering: THREE.Group[];
    /** The wheels' radius in metres, when it is not `WHEEL_RADIUS`. */
    wheelRadius?: number;
    /**
     * How many times a wheel's pattern repeats in one turn, when the model
     * says: the board limits each frame's roll by it.
     */
    spokes?: number;
    /** Where a school's name board stands on the roof (`top-board.ts`). */
    roof?: { y: number; z: number };
    /**
     * The bodywork's material, on a downloaded model whose bodywork can take
     * a school's paint (see `~/lib/board/school-catalog`).
     */
    paintwork?: THREE.MeshStandardMaterial;
  };
};

export { WHEEL_RADIUS } from "./table/car-parts";
