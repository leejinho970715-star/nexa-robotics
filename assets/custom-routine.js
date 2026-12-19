import * as THREE from "three";
import { actions, headingOf, mapLimits, stationSpecs, workerName } from "./routine-config.js";
import { armWorker, localPose, startArmMotion, updateTransfer, worldTool } from "./fleet-simulation.js";
import { makeDog, makePart, floorMarker, box, palette as p } from "./simulation-models.js";
import { mobileModels } from "./mobile-robots.js";
import { driveMobile, mobileState, navigateMobile } from "./mobile-tasks.js";
import { factory, table } from "./simulation-scenes.js";
import { addTravelObstacle, travelSpace } from "./travel-space.js";

const deck = 1.147;
const travelHeight = 2.04;
const homeAltitude = .36;

function makeStations(scene) {
  return Object.fromEntries(Object.entries(stationSpecs).map(([key, spec]) => {
    const { x, z, capacity, parts } = spec;
    const isTable = Boolean(capacity);
    const location = new THREE.Vector3(x, isTable ? deck : 1.05, z);
    const stock = [];
    if (isTable) {
      table(scene, x, z, .76, .72);
      box(scene, key === "buffer" ? p.orange : p.blue, .69, .03, .64, x, 1.012, z);
      for (let index = 0; index < parts; index++) {
        const part = makePart(scene, "sort", index === 1);
        part.position.copy(location);
        part.visible = index === 0;
        stock.push(part);
      }
    } else {
      box(scene, p.dark, .68, 1.12, .44, x, .56, z);
      box(scene, p.lamp, .22, .055, .025, x, .88, z + .235);
      addTravelObstacle(scene, x, z, .68, .50, 0, 1.12);
    }
    const dock = { x, z: z + (z < 1.9 ? 1.63 : -1.63) };
    const ring = floorMarker(scene, dock.x, .012, dock.z, 0xff8d52, .38);
    return [key, { ...spec, location, stock, owner: null, dock, ring }];
  }));
}

function makeWorker(scene, config, index) {
  const { x, z, type } = config;
  const name = workerName(config, index);
  const worker = { name, type, tasks: config.tasks, index: 0, status: "작업 대기", carrying: null, job: null };
  if (type === "arm") {
    Object.assign(worker, armWorker(scene, x, z, name));
    worker.pose.yaw = -Math.PI / 2;
    placeWorker(worker, config);
    return worker;
  }
  let model;
  if (type === "dog") {
    const dog = makeDog(scene, () => 0);
    model = { root: dog.root, pose(state, dt) { dog.pose(state.x, state.z, state.yaw, state.velocity, state.turning, dt); } };
  } else model = mobileModels[type](scene);
  const state = mobileState(x, z, type === "drone" ? homeAltitude : 0);
  Object.assign(worker, { model, state });
  placeWorker(worker, config);
  return worker;
}

function placeWorker(worker, config) {
  const yaw = THREE.MathUtils.degToRad(headingOf(config));
  if (worker.pivot) {
    worker.pivot.position.set(config.x, 0, config.z);
    worker.pivot.rotation.y = yaw;
    Object.assign(worker.base, { x: config.x, z: config.z });
    const { reach, y, yaw: jointYaw } = worker.pose;
    worker.arm.pose(reach, y, jointYaw, false);
  } else {
    Object.assign(worker.state, { x: config.x, z: config.z, yaw });
    worker.model.pose(worker.state, 0);
  }
}

function blockedBy(worker, step, station) {
  if (step.action === "wait") return "";
  if (step.action === "pick" && worker.carrying) return "먼저 들고 있는 부품을 전달해야 합니다";
  if (step.action === "place" && !worker.carrying) return "먼저 부품을 인수해야 합니다";
  if (station.owner) return station.name + " 사용 대기";
  if (step.action === "pick" && !station.stock.length) return station.name + " 부품 대기";
  if (step.action === "place" && station.stock.length >= station.capacity) return station.name + " 비우기 대기";
  return "";
}

function loadOnStation(part, station) {
  part.position.copy(station.location);
  part.rotation.y = 0;
  part.visible = station.stock.length === 0;
  station.stock.push(part);
}

function carryLocation(worker) {
  worker.model.root.updateMatrixWorld(true);
  return worker.model.root.localToWorld(worker.model.mount?.clone() ?? new THREE.Vector3(0, .94, .55));
}

function attachPayload(worker) {
  if (!worker.carrying) return;
  if (worker.arm) worldTool(worker, worker.carrying.position);
  else worker.carrying.position.copy(carryLocation(worker));
}

function armAction(worker, step, station, finish) {
  const above = localPose(worker, station.location, travelHeight);
  const atStation = localPose(worker, station.location, step.action === "inspect" ? 1.48 : station.location.y);
  const armSteps = [{ time: .74, pose: above }, { time: .53, pose: atStation }];
  const carry = worker.carrying;
  if (step.action === "pick") armSteps.push({ time: .25, pick: true });
  else if (step.action === "place") armSteps.push({ time: .27, drop: true });
  else armSteps.push({ time: .65 });
  armSteps.push({ time: .63, pose: above });
  startArmMotion(worker, {
    part: step.action === "pick" ? station.stock[0] : carry,
    target: station.location, holding: Boolean(carry),
    actions: armSteps, finish
  }, worker.status);
}

export function createCustomRoutine(scene, routine) {
  factory(scene, false);
  const stations = makeStations(scene);
  const workers = routine.workers.map((config, index) => makeWorker(scene, config, index));
  for (const worker of workers) worker.space = travelSpace(scene, worker.type, worker.base);
  let complete = 0;
  let event = "각 로봇이 설정한 순서대로 작업할 준비가 되었습니다.";
  let stalled = false;
  const total = workers.reduce((sum, worker) => sum + worker.tasks.length, 0);

  function release(worker, step, station) {
    if (station) {
      station.owner = null;
      station.ring.material.color.set(0xff8d52);
    }
    if (step.action === "pick") {
      worker.carrying = station.stock.shift();
      worker.carrying.visible = true;
      if (station.stock[0]) station.stock[0].visible = true;
      attachPayload(worker);
    } else if (step.action === "place") {
      loadOnStation(worker.carrying, station);
      worker.carrying = null;
    }
    worker.index++;
    worker.job = null;
    if (worker.state) worker.state.working = false;
    worker.status = worker.index === worker.tasks.length ? "작업 완료" : "다음 작업 준비";
    complete++;
    event = worker.name + " · " + actions[step.action] + " 완료" + (station ? " · " + station.name : "");
  }

  function launch(worker) {
    if (worker.job) return;
    const step = worker.tasks[worker.index];
    if (!step) { worker.status = "작업 완료"; return; }
    const station = step.action !== "wait" ? stations[step.station] : null;
    const reason = blockedBy(worker, step, station);
    if (reason) { worker.status = reason; return; }
    let target;
    if (station && worker.state) {
      const flying = worker.type === "drone";
      const docks = flying ? [station.dock] : [0, -1.11, 1.11].map((offset) =>
        ({ x: station.dock.x + offset, z: station.dock.z }));
      const height = flying ? step.altitude : 0;
      target = docks.find(({ x, z }) => Math.abs(x) <= mapLimits.x &&
        worker.space.clear(x, z, Math.atan2(x - worker.state.x, z - worker.state.z), height) && (flying || workers.every((other) =>
        other === worker || !other.state || other.type === "drone" || Math.hypot(other.state.x - x, other.state.z - z) >= 1.0)));
      if (!target) { worker.status = station.name + " 도킹 공간 대기"; return; }
      target = { ...target, height };
    }
    if (station) {
      station.owner = worker;
      station.ring.material.color.set(0x69dfb1);
    }
    worker.status = actions[step.action] + (station ? " · " + station.name : "");
    if (worker.arm && station) armAction(worker, step, station, () => release(worker, step, station));
    else worker.job = { step, station, target, elapsed: 0 };
  }

  function runSimple(worker, dt) {
    const { job, state, model } = worker;
    const { step, station, target } = job;
    const isWait = step.action === "wait";
    if (state) {
      const arrived = !target || navigateMobile(state, target, dt, mapLimits.x, worker.type === "drone" ? 1.65 : 1.23, worker.space);
      if (!arrived) {
        worker.status = station.name + "으로 이동";
        job.blockedTime = state.blocked ? (job.blockedTime ?? 0) + dt : 0;
        if (job.blockedTime > 4) {
          stalled = true;
          worker.status = "통로 차단";
          event = worker.name + "의 이동 경로가 막혔습니다. 시작 위치와 작업장 통로를 확인하세요.";
        }
        model.pose(state, dt);
        attachPayload(worker);
        return;
      }
      worker.status = actions[step.action] + (station ? " · " + station.name : "");
      state.working = step.action !== "wait" && step.action !== "move";
      driveMobile(state, 0, 0, state.height, dt, mapLimits.x, worker.space.clear);
      model.pose(state, dt);
      attachPayload(worker);
      if (step.action === "pick" || step.action === "place") {
        const placing = step.action === "place";
        const part = placing ? worker.carrying : station.stock[0];
        const dock = carryLocation(worker);
        const blend = Math.min(1, (job.elapsed + dt) / .87);
        const from = placing ? dock : station.location;
        const to = placing ? station.location : dock;
        part.position.lerpVectors(from, to, blend);
        part.position.y += Math.sin(blend * Math.PI) * .17;
      }
    }
    job.elapsed += dt;
    if (job.elapsed >= (isWait ? step.seconds : .87)) release(worker, step, station);
  }

  return {
    workers,
    roots: workers.map((worker) => worker.pivot ?? worker.model.root),
    place(index, config) { placeWorker(workers[index], config); },
    placementError() {
      for (const worker of workers) {
        const { x, z, yaw = 0, height = 0 } = worker.state ?? worker.base;
        if (!worker.space.clear(x, z, yaw, height)) return worker.name + "의 시작 위치가 설비와 겹칩니다. 3D 화면에서 위치나 방향을 조정하세요.";
      }
      return "";
    },
    total,
    get complete() { return complete; },
    get signal() { return complete; },
    get event() { return event; },
    get stalled() { return stalled; },
    update(dt) {
      workers.forEach(launch);
      if (complete < total && !workers.some((worker) => worker.job)) {
        stalled = true;
        event = "진행 가능한 작업이 없습니다. 로봇별 대기 이유를 확인하고 부품 인수·전달 순서를 조정하세요.";
        return;
      }
      for (const worker of workers) {
        if (!worker.job) continue;
        if (worker.job.actions) updateTransfer(worker, dt);
        else runSimple(worker, dt);
      }
    }
  };
}
