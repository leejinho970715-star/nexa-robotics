import { clearMobileRoute, driveMobile, navigateMobile } from "./mobile-tasks.js";
import { boxesOverlap, robotBounds, travelSpace } from "./travel-space.js";

const lookAhead = 2.65;
const yieldDelay = .55;
const gap = (from, to) => Math.hypot(to.x - from.x, to.z - from.z);

function armVolumes(worker, pose) {
  const joints = worker.arm.links(pose.reach, pose.y);
  const yaw = worker.pivot.rotation.y + pose.yaw;
  const { x, z } = worker.base;
  const c = Math.cos(yaw), s = Math.sin(yaw);
  const volumes = [];
  for (let i = 1; i < joints.length; i++) {
    const [r, y] = joints[i - 1], [nextR, nextY] = joints[i];
    const pieces = Math.ceil(Math.hypot(nextR - r, nextY - y) / .17);
    const radius = [.36, .30, .23][i - 1];
    for (let j = 0; j < pieces; j++) {
      const progress = (j + .5) / pieces;
      const reach = r + (nextR - r) * progress;
      const height = y + (nextY - y) * progress;
      const vertical = i === 3 ? .12 : radius;
      volumes.push({ x: x + c * reach, z: z - s * reach, w: radius, d: radius,
        bottom: height - vertical, top: height + vertical });
    }
  }
  return [{ ...worker.base }, ...volumes];
}

function bodyOf(worker, state = worker.state) {
  const box = robotBounds(worker.type, state);
  // The gripper can reach a part on the AMR's deck without entering its chassis.
  if (worker.type === "amr" && !worker.model.cargo?.visible && !worker.carrying) box.top = .56;
  if (worker.type === "humanoid") {
    box.w = .55;
    box.d = worker.model.cargo?.visible || worker.carrying || worker.state.working ? .69 : .62;
  }
  if (worker.type === "drone" && state.height > .39) {
    box.bottom -= .18;
    box.top += .22;
  }
  return box;
}

function laneOf(worker, target) {
  const { state } = worker;
  const distance = gap(state, target);
  if (distance < .25 || Math.abs((target.height ?? state.height) - state.height) > .18) return null;
  const dx = (target.x - state.x) / distance, dz = (target.z - state.z) / distance;
  const length = Math.min(lookAhead, distance);
  const lane = bodyOf(worker, {
    x: state.x + dx * length / 2, z: state.z + dz * length / 2,
    height: state.height, yaw: Math.atan2(dx, dz)
  });
  lane.w += .09;
  lane.d += length / 2 + .09;
  return lane;
}

function openTurn(point, fromYaw, toYaw, clear, height) {
  const turn = Math.atan2(Math.sin(toYaw - fromYaw), Math.cos(toYaw - fromYaw));
  const steps = Math.ceil(Math.abs(turn) / .12);
  for (let i = 1; i <= steps; i++) {
    if (!clear(point.x, point.z, fromYaw + turn * i / steps, height)) return false;
  }
  return true;
}

function findTurningRoom(state, target, space, limit) {
  for (const direction of [-1, 1]) {
    for (let distance = .10; distance <= 2.2; distance += .10) {
      const x = state.x + Math.sin(state.yaw) * distance * direction;
      const z = state.z + Math.cos(state.yaw) * distance * direction;
      if (Math.abs(x) >= limit || Math.abs(z) >= limit || !space.clear(x, z, state.yaw, state.height)) break;
      const point = { x, z };
      if (distance < .18) continue;
      const route = space.path(point, target, state.height, limit);
      if (!route) continue;
      const heading = Math.atan2(route[0].x - x, route[0].z - z);
      if (openTurn(point, state.yaw, heading, space.clear, state.height)) return { ...point, direction };
    }
  }
  return null;
}

export function fleetTraffic(scene, workers) {
  const mobile = workers.filter((worker) => worker.state);
  const bodies = new Map();
  const intents = new Map();
  const entries = new Map();
  let ticket = 0;

  function refresh(worker) {
    bodies.set(worker, worker.arm ? armVolumes(worker, worker.pose) : [bodyOf(worker)]);
  }

  function overlap(worker, boxes) {
    for (const other of workers) {
      if (worker === other) continue;
      if (boxes.some((box) => bodies.get(other).some((occupied) => boxesOverlap(box, occupied)))) return other;
    }
    return null;
  }

  workers.forEach((worker) => {
    worker.space ??= travelSpace(scene, worker.type, worker.base);
    refresh(worker);
  });
  for (const worker of mobile) {
    const space = {
      clear(x, z, yaw, height) {
        return worker.space.clear(x, z, yaw, height) && !overlap(worker, [bodyOf(worker, { x, z, yaw, height })]);
      },
      path(from, to, height, limit) {
        return worker.space.path(from, to, height, limit);
      }
    };
    const detour = {
      ...space,
      path(from, to, height, limit) {
        const moving = mobile.filter((other) => other !== worker).map((other) => bodies.get(other)[0]);
        return worker.space.path(from, to, height, limit, moving);
      }
    };
    entries.set(worker, { space, detour, waited: 0, blocked: 0 });
  }

  function prepare(targetFor) {
    for (const worker of mobile) {
      const target = targetFor(worker), previous = intents.get(worker);
      if (!target) intents.delete(worker);
      else {
        if (previous?.target !== target) {
          Object.assign(entries.get(worker), {
            waited: 0, blocked: 0, pullout: null, yieldTo: null, avoiding: false, escape: null, retryAt: 0
          });
        }
        // Keep priority until this leg finishes so two approaching robots cannot trade priority every frame.
        intents.set(worker, { target, lane: laneOf(worker, target), priority: previous?.target === target ? previous.priority : ticket++ });
      }
    }
  }

  function wait(worker, dt, space, limit) {
    const state = worker.state;
    driveMobile(state, 0, 0, state.height, dt, limit, space.clear);
    worker.trafficStatus = "교차 통로 · 양보 대기";
  }

  function pullAside(worker, lane, limit, space) {
    const { state } = worker;
    const sideX = Math.cos(lane.yaw), sideZ = -Math.sin(lane.yaw);
    for (const distance of [1.35, 2.15, 2.85]) for (const side of [1, -1]) {
      const x = state.x + sideX * distance * side;
      const z = state.z + sideZ * distance * side;
      if (Math.abs(x) >= limit || Math.abs(z) >= limit) continue;
      const yaw = Math.atan2(x - state.x, z - state.z);
      if (!space.clear(x, z, yaw, state.height)) continue;
      const parked = bodyOf(worker, { ...state, x, z, yaw });
      if (!boxesOverlap(parked, lane, .27) &&
          space.path(state, { x, z }, state.height, limit)) return { x, z, height: state.height };
    }
    return null;
  }

  function step(worker, target, dt, limit, speed) {
    const state = worker.state;
    const entry = entries.get(worker);
    const { space, detour } = entry;
    const intent = intents.get(worker);
    const leader = intent?.lane && [...intents].find(([other, next]) =>
      next.priority < intent.priority && next.lane && boxesOverlap(intent.lane, next.lane, .08));
    const occupied = bodyOf(worker);
    const contested = leader && boxesOverlap(occupied, leader[1].lane, .05);
    worker.trafficStatus = "";
    if (leader) {
      entry.escape = null;
      entry.waited += dt;
      if (entry.yieldTo !== leader[0]) entry.pullout = null;
      entry.yieldTo = leader[0];
      // A robot already across the leader's path must clear it. Other robots can wait at the approach.
      if (contested && !entry.pullout && entry.waited > yieldDelay) {
        entry.pullout = pullAside(worker, leader[1].lane, limit, detour);
      }
      if (entry.pullout && gap(state, entry.pullout) > .19) {
        navigateMobile(state, entry.pullout, dt, limit, Math.min(speed, 1.15), detour);
        worker.trafficStatus = "교차 통로 · 우회 이동";
      } else if (contested && !entry.pullout && entry.waited > 1.15) {
        const heading = Math.atan2(target.x - state.x, target.z - state.z);
        if (Math.cos(heading - state.yaw) > .7) {
          driveMobile(state, -.63, 0, state.height, dt, limit, space.clear);
          worker.trafficStatus = "교차 통로 · 후진 양보";
        } else wait(worker, dt, space, limit);
      } else wait(worker, dt, space, limit);
      refresh(worker);
      return false;
    }
    entry.waited = 0;
    entry.pullout = null;
    entry.yieldTo = null;
    const parkedAhead = intent?.lane && mobile.some((other) =>
      worker !== other && !intents.has(other) && boxesOverlap(intent.lane, bodies.get(other)[0], .16));
    entry.avoiding ||= parkedAhead || entry.blocked > yieldDelay;
    if (entry.blocked > .95 && state.clock >= entry.retryAt && !entry.escape) {
      entry.escape = findTurningRoom(state, target, detour, limit);
      entry.retryAt = state.clock + .6;
    }
    if (entry.escape) {
      const remaining = gap(state, entry.escape);
      if (remaining > .08) {
        driveMobile(state, entry.escape.direction * Math.min(.68, remaining * 3), 0, state.height, dt, limit, space.clear);
        worker.trafficStatus = "이동 경로 · 회전 공간 확보";
        if (state.blocked) entry.escape = null;
        refresh(worker);
        return false;
      }
      clearMobileRoute(state);
      entry.escape = null;
      entry.blocked = 0;
    }
    const arrived = navigateMobile(state, target, dt, limit, speed, entry.avoiding ? detour : space);
    if (state.blocked) {
      entry.blocked += dt;
      worker.trafficStatus = "이동 경로 · 대기";
    } else if (entry.avoiding && !arrived) {
      entry.blocked = 0;
      worker.trafficStatus = "이동 경로 · 우회 이동";
    }
    if (arrived) entry.blocked = 0;
    refresh(worker);
    return arrived;
  }

  return {
    prepare,
    step,
    stop(worker, dt, limit) {
      worker.trafficStatus = "";
      driveMobile(worker.state, 0, 0, worker.state.height, dt, limit, entries.get(worker).space.clear);
      refresh(worker);
    },
    robotAt(worker, state) { return overlap(worker, [bodyOf(worker, state)]); },
    armClear(worker, pose) { return !overlap(worker, armVolumes(worker, pose)); },
    refresh,
    placementConflict(worker) {
      workers.forEach((other) => refresh(other));
      return overlap(worker, bodies.get(worker));
    }
  };
}
