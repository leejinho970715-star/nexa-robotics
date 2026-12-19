import * as THREE from "three";
import { box, floorMarker, group, makeArm, makeDog, makePart, palette as p } from "./simulation-models.js";
import { makeAMR, makeDrone, makeHumanoid } from "./mobile-robots.js";
import { mobileState } from "./mobile-tasks.js";
import { factory, table } from "./simulation-scenes.js";
import { addTravelObstacle } from "./travel-space.js";
import { fleetTraffic } from "./fleet-traffic.js";

const angleGap = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));
const v = (x, y, z) => new THREE.Vector3(x, y, z);
const cruiseHeight = 2.06;
const parkedReach = .94;
const parkedHeight = 2.64;

export function armWorker(scene, x, z, name) {
  const pivot = group(scene, x, 0, z);
  const arm = makeArm(pivot);
  const startPose = retractedPose(Math.PI / 2);
  arm.pose(startPose.reach, startPose.y, startPose.yaw, false);
  const base = addTravelObstacle(scene, x, z, 1.22, 1.22, 0, 1.08);
  return { pivot, arm, base, name, type: "arm", pose: startPose, job: null, status: "작업 대기" };
}

export function localPose(worker, position, height = position.y) {
  const { x, y, z } = worker.pivot.worldToLocal(new THREE.Vector3(position.x, height, position.z));
  return { reach: Math.hypot(x, z), y, yaw: Math.atan2(-z, x) };
}

export function worldTool(worker, target) {
  return worker.pivot.localToWorld(target.copy(worker.arm.tool));
}

export function retractedPose(yaw) {
  return { reach: parkedReach, y: parkedHeight, yaw };
}

function transfer(worker, part, target, verb, finish, inspect, clearSource) {
  const source = part.position.clone();
  const aboveSource = localPose(worker, source, cruiseHeight);
  const aboveTarget = localPose(worker, target, cruiseHeight);
  const actions = [
    { time: .44, pose: retractedPose(aboveSource.yaw) },
    { time: .66, pose: aboveSource }, { time: .54, pose: localPose(worker, source) },
    { time: .24, pick: true }, { time: .55, pose: aboveSource },
    { time: .42, pose: retractedPose(aboveSource.yaw), clearSource }
  ];
  if (inspect) actions.push({ time: .56 });
  actions.push({ time: .52, pose: retractedPose(aboveTarget.yaw) },
    { time: .56, pose: aboveTarget }, { time: .57, pose: localPose(worker, target) },
    { time: .25, drop: true }, { time: .50, pose: aboveTarget }, { time: .39, pose: retractedPose(aboveTarget.yaw) });
  startArmMotion(worker, { part, target, actions, finish, holding: false }, verb);
}

export function startArmMotion(worker, job, status) {
  worker.job = { ...job, status, index: 0, elapsed: 0, from: { ...worker.pose } };
  worker.status = status;
}

export function updateTransfer(worker, dt, traffic) {
  if (!worker.job) return false;
  const { job } = worker;
  const action = job.actions[job.index];
  const elapsed = Math.min(action.time, job.elapsed + dt);
  const t = elapsed / action.time;
  if (action.pose) {
    const samples = Math.max(1, Math.ceil((elapsed - job.elapsed) / .025));
    let pose;
    // Check intermediate poses before committing the arm movement for this frame.
    for (let i = 1; i <= samples; i++) {
      const u = (job.elapsed + (elapsed - job.elapsed) * i / samples) / action.time;
      const s = u ** 3 * (10 + u * (-15 + u * 6));
      pose = {
        reach: THREE.MathUtils.lerp(job.from.reach, action.pose.reach, s),
        y: THREE.MathUtils.lerp(job.from.y, action.pose.y, s),
        yaw: job.from.yaw + angleGap(action.pose.yaw, job.from.yaw) * s
      };
      if (!traffic.armClear(worker, pose)) {
        worker.status = "작업 공간 · 양보 대기";
        return false;
      }
    }
    worker.pose = pose;
    traffic.refresh(worker);
  }
  worker.status = job.status;
  job.elapsed = elapsed;
  const { reach, y, yaw } = worker.pose;
  worker.arm.pose(reach, y, yaw, action.pick || (job.holding && !action.drop), dt);
  if (job.holding) {
    worldTool(worker, job.part.position);
    job.part.rotation.y = yaw + worker.pivot.rotation.y;
  }
  if (t < 1) return true;
  if (action.pick) job.holding = true;
  action.clearSource?.();
  if (action.drop) {
    job.holding = false;
    job.part.position.copy(job.target);
    job.part.rotation.y = 0;
  }
  job.index++;
  job.elapsed = 0;
  job.from = { ...worker.pose };
  if (job.index === job.actions.length) {
    worker.job = null;
    worker.status = "작업 대기";
    job.finish();
  }
  return true;
}

function pad(scene, x, z, width, depth, color) {
  table(scene, x, z, width, depth);
  box(scene, color, width - .09, .038, depth - .09, x, 1.012, z);
}

export function productionLine(scene) {
  factory(scene, true);
  const workers = [
    armWorker(scene, -4.25, 0, "C6 · 공급"),
    armWorker(scene, 0, 0, "C6 · 검사"),
    armWorker(scene, 4.25, 0, "C6 · 포장")
  ];
  const traffic = fleetTraffic(scene, workers);
  const heights = 1.146;
  const sockets = [v(-2.12, heights, .50), v(2.12, heights, .50)];
  pad(scene, -5.92, .99, 1.08, 1.76, p.blue);
  pad(scene, -2.12, .50, .77, .72, p.orange);
  pad(scene, 2.12, .50, .77, .72, p.orange);
  pad(scene, 5.92, .99, 1.08, 1.76, p.blue);
  const zones = sockets.map(({ x, z }) => floorMarker(scene, x, 1.025, z, 0xffa25f, .31));
  const items = Array.from({ length: 4 }, (_, index) => {
    const part = makePart(scene, "sort", index % 2 !== 0);
    part.position.set(-5.92, heights, .27 + .477 * index);
    return { part, index };
  });
  const incoming = items.slice();
  const buffers = [null, null];
  const reserved = [false, false];
  let total = 0, signal = 0;
  let event = "공급 → 검사 → 포장 순서로 부품이 이동합니다.";

  function launch(index) {
    const worker = workers[index];
    const item = index === 0 ? incoming[0] : buffers[index - 1];
    const hasSpace = index === 2 || (!buffers[index] && !reserved[index]);
    if (worker.job || !item || !hasSpace) {
      if (!worker.job) worker.status = !item ? "부품 도착 대기" : "버퍼 비우기 대기";
      return;
    }
    if (index === 0) incoming.shift();
    else {
      buffers[index - 1] = null;
      reserved[index - 1] = true;
    }
    if (index < 2) reserved[index] = true;
    const target = index === 2 ? v(5.92, heights, .27 + .477 * item.index) : sockets[index];
    transfer(worker, item.part, target, ["부품 공급 중", "비전 검사 중", "제품 포장 중"][index], () => {
      if (index < 2) {
        reserved[index] = false;
        buffers[index] = item;
      } else total++;
      signal++;
      event = (item.index + 1) + "번 부품 · " + ["공급 완료", "검사 완료", "포장 완료"][index];
    }, index === 1, () => { if (index > 0) reserved[index - 1] = false; });
  }
  return {
    workers,
    get complete() { return total; },
    get signal() { return signal; },
    get event() { return event; },
    update(dt) {
      for (const worker of workers) updateTransfer(worker, dt, traffic);
      for (const index of [2, 1, 0]) launch(index);
      zones.forEach((zone, index) => zone.material.color.set(buffers[index] ? 0x66e8b1 : 0xffa25f));
    }
  };
}

function mobileWorker(model, state, name, route, statuses) {
  return { model, state, name, route, statuses, index: 0, status: "작업 대기" };
}

function advance(worker, dt, topSpeed, traffic) {
  const next = worker.route[worker.index];
  if (!next) return true;
  worker.status = worker.statuses[worker.index];
  if (traffic.step(worker, next, dt, 6.0, topSpeed)) worker.index++;
  worker.status = worker.trafficStatus || worker.status;
  worker.model.pose(worker.state, dt);
  return worker.index === worker.route.length;
}

export function mixedFleet(scene) {
  factory(scene, false);
  const arm = armWorker(scene, -.12, .30, "C6 · 하역");
  const amr = makeAMR(scene);
  const humanoid = makeHumanoid(scene);
  const drone = makeDrone(scene);
  const dog = makeDog(scene, () => 0);
  const amrWorker = mobileWorker(amr, mobileState(-5.02, 2.48), "M1 · 운반",
    [{ x: -2.18, z: .75 }], ["하역 셀로 자재 운반"]);
  const droneWorker = mobileWorker(drone, mobileState(4.12, -3.82, .36), "A4 · 고소 점검",
    [{ x: 4.12, z: -3.2, height: 2.4 }, { x: 4.38, z: .30, height: 3.3 }, { x: 4.15, z: -3.6, height: .36 }],
    ["이륙 및 센서 접근", "고소 설비 촬영", "착륙장 복귀"]);
  const humanWorker = mobileWorker(humanoid, mobileState(1.87, 3.65), "H1 · 인수",
    [{ x: 1.88, z: 2.16 }, { x: 3.45, z: 2.8 }, { x: 4.68, z: 2.95 }],
    ["인수대 접근", "자재 및 기록 운반", "작업대 전달"]);
  const dogAdapter = {
    pose(state, dt) { dog.pose(state.x, state.z, state.yaw, state.velocity, state.turning, dt); }
  };
  const dogWorker = mobileWorker(dogAdapter, mobileState(-2.74, 3.75), "Q4 · 순회",
    [{ x: -2.74, z: -2.62 }, { x: -.12, z: -2.83 }, { x: 1.82, z: -2.63 }],
    ["안전 구역 접근", "바닥·설비 순회", "점검 구역 통과"]);
  const workers = [amrWorker, arm, humanWorker, droneWorker, dogWorker];
  for (const worker of [amrWorker, humanWorker, droneWorker, dogWorker]) worker.model.pose(worker.state, 0);
  const part = makePart(scene, "sort", false);
  const target = v(1.88, 1.146, 1.05);
  pad(scene, 1.88, 1.05, .89, .68, p.orange);
  pad(scene, 4.8, 4.05, .8, .68, p.blue);
  for (const [worker, type] of [[amrWorker, "amr"], [humanWorker, "humanoid"], [droneWorker, "drone"], [dogWorker, "dog"]]) {
    worker.type = type;
  }
  const traffic = fleetTraffic(scene, workers);
  for (const [x, z] of [[-2.18, .75], [4.15, -3.6], [-.12, -2.83], [4.68, 2.95]]) floorMarker(scene, x, .008, z, 0xff873a, .43);
  const finished = new Set();
  let canUnload = false;
  let tookPart = false;
  let retreat = false;
  let returned = false;
  const parking = { x: -5.05, z: .55 };
  let message = "운반 로봇이 도착하면 하역 셀이 작동합니다.";
  const done = (name, worker, status, text) => {
    finished.add(name);
    worker.status = status;
    message = text;
  };
  const attachPart = () => {
    amr.root.updateMatrixWorld(true);
    part.position.copy(amr.root.localToWorld(amr.mount.clone()));
  };
  attachPart();

  return {
    workers,
    get complete() { return finished.size === 5 && !returned ? 4 : finished.size; },
    get signal() { return finished.size + Number(returned); },
    get event() { return message; },
    update(dt) {
      traffic.prepare((worker) => {
        if (worker === humanWorker && !finished.has("unload")) return null;
        if (worker === amrWorker && finished.has("delivery")) return retreat && !returned ? parking : null;
        return worker.route[worker.index];
      });
      if (!finished.has("delivery")) {
        if (advance(amrWorker, dt, 1.48, traffic)) {
          attachPart();
          canUnload = true;
          done("delivery", amrWorker, "도킹 · 하역 대기", "자율이동로봇이 도착했습니다. 협동로봇에 하역 허가를 보냈습니다.");
        } else attachPart();
      }
      if (canUnload && !arm.job && !finished.has("unload")) {
        transfer(arm, part, target, "부품 하역 및 인계", () => {
          done("unload", arm, "하역 완료", "부품이 인수대에 놓였습니다. 휴머노이드가 인계 위치로 이동합니다.");
          retreat = true;
        });
      }
      updateTransfer(arm, dt, traffic);
      if (retreat && !returned) {
        returned = traffic.step(amrWorker, parking, dt, 6, 1.08);
        amrWorker.status = returned ? "복귀 완료" : amrWorker.trafficStatus || "빈 차량 복귀";
        if (returned) message = "빈 자율이동로봇이 대기 위치로 복귀했습니다.";
        amr.pose(amrWorker.state, dt);
      }
      if (finished.has("unload") && !finished.has("handover")) {
        const complete = advance(humanWorker, dt, 1.20, traffic);
        if (humanWorker.index > 0 && !tookPart) {
          tookPart = true;
          humanoid.cargo.visible = true;
          part.visible = false;
        }
        if (complete) {
          humanoid.cargo.visible = false;
          part.visible = true;
          part.position.set(4.80, 1.143, 4.05);
          done("handover", humanWorker, "인계 완료", "휴머노이드가 작업대에 부품을 전달했습니다.");
        }
      }
      if (!finished.has("air") && advance(droneWorker, dt, 1.75, traffic)) done("air", droneWorker, "촬영·착륙 완료", "드론이 고소 설비 촬영을 마치고 착륙했습니다.");
      if (!finished.has("patrol") && advance(dogWorker, dt, 1.42, traffic)) {
        traffic.stop(dogWorker, dt, 6);
        dogAdapter.pose(dogWorker.state, dt);
        done("patrol", dogWorker, "순회 완료", "사족보행 로봇이 설비 순회 점검을 마쳤습니다.");
      }
    }
  };
}
