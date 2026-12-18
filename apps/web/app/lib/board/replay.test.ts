/**
 * "Watch your drive": what is recorded is what plays back, smoothly between
 * frames, the oldest dropped once the buffer is full; and the broadcast's
 * cameras stay over the table.
 */
import { describe, expect, it } from "vitest";

import { onTable } from "./director";
import {
  broadcast,
  createReplay,
  emptyPose,
  poseAt,
  recordFrame,
  REPLAY_HZ,
  replaySeconds,
  sampleReplay,
} from "./replay";

const others = [{ x: 5, z: 5, heading: 0 }];

describe("the replay buffer", () => {
  it("plays back what was recorded", () => {
    const replay = createReplay(1);
    for (let i = 0; i < 90; i += 1) {
      recordFrame(
        replay,
        { x: i * 0.1, z: -i * 0.2, heading: i * 0.01, steer: 0.1, speed: 6 },
        [{ x: 5 + i * 0.05, z: 5, heading: 0 }],
      );
    }
    expect(replaySeconds(replay)).toBeCloseTo(89 / REPLAY_HZ);
    const pose = emptyPose(1);
    sampleReplay(replay, 30 / REPLAY_HZ, pose);
    expect(pose.car.x).toBeCloseTo(3);
    expect(pose.car.z).toBeCloseTo(-6);
    expect(pose.car.heading).toBeCloseTo(0.3);
    expect(pose.others[0]!.x).toBeCloseTo(6.5);
    // Halfway between two frames is halfway between their places.
    sampleReplay(replay, 30.5 / REPLAY_HZ, pose);
    expect(pose.car.x).toBeCloseTo(3.05);
    // Past the end it holds the last frame.
    sampleReplay(replay, 100, pose);
    expect(pose.car.x).toBeCloseTo(8.9, 4);
  });

  it("keeps the latest stretch once it is full", () => {
    const replay = createReplay(1, 1);
    for (let i = 0; i < REPLAY_HZ * 3; i += 1) {
      recordFrame(
        replay,
        { x: i, z: 0, heading: 0, steer: 0, speed: 1 },
        others,
      );
    }
    expect(replay.count).toBe(REPLAY_HZ);
    const pose = emptyPose(1);
    sampleReplay(replay, 0, pose);
    expect(pose.car.x).toBe(REPLAY_HZ * 2);
  });

  it("turns the short way round when the heading wraps", () => {
    const replay = createReplay(0);
    recordFrame(
      replay,
      { x: 0, z: 0, heading: Math.PI - 0.1, steer: 0, speed: 1 },
      [],
    );
    recordFrame(
      replay,
      { x: 0, z: 0, heading: -Math.PI + 0.1, steer: 0, speed: 1 },
      [],
    );
    const pose = emptyPose(0);
    sampleReplay(replay, 0.5 / REPLAY_HZ, pose);
    expect(Math.abs(Math.cos(pose.car.heading) + 1)).toBeLessThan(1e-3);
  });
});

describe("the broadcast", () => {
  it("cuts from the chase to the post cam to the diorama to the hero", () => {
    const replay = createReplay(0);
    for (let i = 0; i < REPLAY_HZ * 10; i += 1) {
      recordFrame(
        replay,
        { x: -12, z: 60 - i * 0.2, heading: 0, steer: 0, speed: 6 },
        [],
      );
    }
    const names: string[] = [];
    for (
      let shot = broadcast(replay) as
        ReturnType<typeof broadcast> | null | undefined;
      shot;
      shot = shot.then
    ) {
      names.push(shot.name);
    }
    expect(names).toEqual(["lowChase", "postCam", "diorama", "heroBanner"]);
  });

  it("keeps its low cameras over the table", () => {
    const replay = createReplay(0);
    for (let i = 0; i < REPLAY_HZ * 8; i += 1) {
      recordFrame(
        replay,
        { x: -12, z: 60 - i * 0.25, heading: 0, steer: 0, speed: 7 },
        [],
      );
    }
    const first = broadcast(replay);
    const car = { x: -12, z: 20, heading: 0 };
    expect(onTable(poseAt(first, car, 0).at)).toBe(true);
    const post = first.then!;
    expect(onTable(poseAt(post, car, 0).at)).toBe(true);
    let hero = post.then!;
    while (hero.then) hero = hero.then;
    const end = poseAt(hero, { x: -12, z: 0, heading: 0 }, 2);
    expect(onTable(end.at)).toBe(true);
    expect(end.at[1]).toBeLessThan(3);
  });
});
