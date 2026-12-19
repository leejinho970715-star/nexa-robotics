import * as THREE from "three";
import { box, floorMarker, palette as p } from "./simulation-models.js";
import { factory, table } from "./simulation-scenes.js";
import { mobileModels } from "./mobile-robots.js";
import { addTravelObstacle, travelSpace } from "./travel-space.js";

export const mobileScenarios = {
  handling: { robot: "humanoid", title: "작업대 간 자재 운반", stage: "작업자 보조 셀", goals: 3, description: "이족보행으로 공급대에 접근해 자재를 받고, 작업대까지 운반한 뒤 검수 지점으로 이동합니다." },
  delivery: { robot: "amr", title: "공정 간 자재 배송", stage: "자재 이송 구역", goals: 3, description: "적재 구역에서 상자를 싣고 출고 구역에서 내려놓습니다. 작업을 마치면 주차 지점으로 돌아갑니다." },
  aerial: { robot: "drone", title: "외벽 센서 순회", stage: "고소 설비 점검 구역", goals: 4, description: "이륙한 뒤 서로 다른 높이의 외벽 센서를 촬영하고 착륙장으로 돌아갑니다." },
  undercarriage: { robot: "rover", title: "협소 구간 원격 점검", stage: "배관·설비 점검 구역", goals: 3, description: "낮은 배관 아래를 지나 궤도형 로버의 카메라로 밸브와 설비 하부를 차례로 점검합니다." }
};

export const fleetScenarios = {
  line: { robot: "fleet", title: "협동로봇 3대 생산 라인", stage: "다중 로봇 생산 라인", goals: 4, description: "공급·검사·포장 로봇이 버퍼를 공유합니다. 부품이 도착하면 다음 로봇이 집어 가고, 버퍼가 차면 이전 단계가 대기합니다." },
  mixed: { robot: "fleet", title: "이기종 로봇 공정 협업", stage: "이기종 로봇 운영 구역", goals: 5, description: "운반 로봇과 사족보행 로봇이 공유 통로에서 차례로 이동합니다. 협동로봇과 휴머노이드는 부품을 인계하고, 드론은 고소 설비를 점검합니다." }
};

const damp = THREE.MathUtils.damp;
const clamp = THREE.MathUtils.clamp;
const angleGap = (to, from) => Math.atan2(Math.sin(to - from), Math.cos(to - from));
const routesByState = new WeakMap();
const openSpace = () => true;

export function clearMobileRoute(state) {
  routesByState.delete(state);
}

export function mobileState(x, z, height = 0) {
  return { x, z, height, yaw: 0, velocity: 0, turning: 0, working: false, clock: 0 };
}

export function navigateMobile(state, target, dt, limit, topSpeed = 1.45, space) {
  const height = target.height ?? state.height;
  const distanceToTarget = Math.hypot(target.x - state.x, target.z - state.z);
  const clear = space?.clear;
  if (height - state.height > .09) {
    driveMobile(state, 0, 0, height, dt, limit, clear);
    return false;
  }
  const requestedHeight = distanceToTarget > .19 ? Math.max(height, state.height) : height;
  let waypoint = target;
  let detouring = false;
  if (space && distanceToTarget > .18) {
    const key = [target.x, target.z, height].join("/");
    let route = routesByState.get(state);
    if (route?.key !== key || route.space !== space || route.retry > .5) {
      route = { key, space, points: space.path(state, target, requestedHeight, limit), retry: 0 };
      routesByState.set(state, route);
    }
    if (route.points?.length > 1 && Math.hypot(route.points[0].x - state.x, route.points[0].z - state.z) < .09) route.points.shift();
    if (!route.points) {
      driveMobile(state, 0, 0, requestedHeight, dt, limit, clear);
      state.blocked = true;
      route.retry += dt;
      return false;
    }
    waypoint = route.points[0];
    detouring = route.points.length > 1;
    route.retry = state.blocked ? route.retry + dt : 0;
  }
  const dx = waypoint.x - state.x, dz = waypoint.z - state.z;
  const distance = Math.hypot(dx, dz);
  const enoughDistance = distance > (detouring ? .07 : .13);
  const heading = enoughDistance ? angleGap(Math.atan2(dx, dz), state.yaw) : 0;
  const velocity = enoughDistance && Math.abs(heading) < .62 ? Math.min(topSpeed, distance * 3.4) * Math.cos(heading) : 0;
  driveMobile(state, velocity, clamp(heading * 3.9, -2.7, 2.7), requestedHeight, dt, limit, clear);
  return distanceToTarget < .19 && Math.abs(state.height - height) < .13 && Math.abs(state.velocity) < .43;
}

export function driveMobile(state, velocity, turning, height, dt, limit = 4.6, clear = openSpace) {
  state.clock += dt;
  state.velocity = damp(state.velocity, velocity, 7, dt);
  state.turning = damp(state.turning, turning, 10, dt);
  state.blocked = false;
  const climb = damp(state.height, height, 3.2, dt) - state.height;
  const steps = Math.max(1, Math.ceil(Math.max(Math.abs(climb) / .055, Math.abs(state.velocity) * dt / .045, Math.abs(state.turning) * dt / .055)));
  for (let i = 0; i < steps; i++) {
    const altitude = state.height + climb / steps;
    if (clear(state.x, state.z, state.yaw, altitude)) state.height = altitude;
    else if (Math.abs(climb) > .001) state.blocked = true;
    const yaw = state.yaw + state.turning * dt / steps;
    if (clear(state.x, state.z, yaw, state.height)) state.yaw = yaw;
    else { state.turning = 0; state.blocked = true; }
    const travel = state.velocity * dt / steps;
    if (Math.abs(travel) < 1e-8) continue;
    const x = clamp(state.x + Math.sin(state.yaw) * travel, -limit, limit);
    const z = clamp(state.z + Math.cos(state.yaw) * travel, -limit, limit);
    if (Math.hypot(x - state.x, z - state.z) >= Math.abs(travel) * .5 && clear(x, z, state.yaw, state.height)) {
      state.x = x;
      state.z = z;
    } else {
      state.velocity = 0;
      state.blocked = true;
    }
  }
}

const task = (x, z, label, result, options = {}) => ({ x, z, label, result, ...options });
const routes = {
  humanoid: [
    task(-2.7, -.65, "공급대 인수", "휴머노이드가 자재를 인수했습니다.", { cargo: true }),
    task(2.05, 1.45, "조립대 전달", "자재를 조립대에 전달했습니다.", { cargo: false }),
    task(2.25, -.7, "검수 확인", "작업 종료 신호를 확인했습니다.")
  ],
  amr: [
    task(-2.65, -.6, "자재 적재", "적재 확인 · 상자가 차량에 실렸습니다.", { cargo: true }),
    task(2.55, 1.52, "출고 도착", "출고 완료 · 상자가 내려졌습니다.", { cargo: false }),
    task(-2.4, 2.85, "주차 위치 복귀", "자재 이송을 마치고 주차했습니다.")
  ],
  drone: [
    task(-2.4, -.35, "저층 센서 촬영", "저층 센서 촬영을 완료했습니다.", { height: 1.65 }),
    task(.05, -1.35, "중층 센서 촬영", "중층 센서 촬영을 완료했습니다.", { height: 2.72 }),
    task(2.4, -.7, "상부 설비 촬영", "상부 설비 촬영을 완료했습니다.", { height: 3.62 }),
    task(2.56, 2.9, "착륙", "지정 위치에 착륙했습니다.", { height: .36 })
  ],
  rover: [
    task(-2.55, -1.35, "하부 배관 통과", "하부 배관의 시야를 확보했습니다."),
    task(-2.55, .55, "중앙 밸브 확인", "중앙 밸브를 촬영했습니다."),
    task(-2.55, 2.45, "반대편 설비 확인", "마지막 설비 점검을 완료했습니다.")
  ]
};

const homes = { humanoid: [-2.9, -2.85, 0], amr: [-2.82, -3.18, 0], drone: [-2.65, 2.72, .36], rover: [-2.7, -3.34, 0] };

export function makeMobileTask(scene, robot) {
  factory(scene, false);
  const model = mobileModels[robot](scene);
  const state = mobileState(...homes[robot]);
  const steps = routes[robot];
  const markers = steps.map(({ x, z, height }) => {
    const marker = floorMarker(scene, x, .012, z, 0xff873a, .45);
    if (height > .4) {
      floorMarker(scene, x, height, z, 0xffa35e, .43);
      box(scene, p.steel, .10, height, .10, x, height / 2, z - 1.92);
      addTravelObstacle(scene, x, z - 1.92, .10, .10, 0, height);
    }
    return marker;
  });
  const crates = [];
  if (robot === "humanoid" || robot === "amr") {
    for (const [index, position] of steps.slice(0, 2).entries()) {
      const x = position.x + (index ? 1.86 : -1.86), z = position.z;
      table(scene, x, z, 1.16, .64);
      crates.push(box(scene, p.blue, .43, .24, .42, x, 1.14, z));
      crates[index].visible = index === 0;
      box(scene, p.orange, .87, .038, .033, x, .94, z + .309);
    }
    if (robot === "amr") {
      box(scene, p.dark, .84, .83, 1.28, -.38, .415, .17);
      box(scene, p.orange, .87, .055, 1.30, -.38, .852, .17);
      addTravelObstacle(scene, -.38, .17, .87, 1.30, 0, .88);
    }
  } else if (robot === "rover") {
    for (const { x, z } of steps) {
      for (const side of [-1, 1]) {
        const post = x + side * 1.24;
        box(scene, p.steel, .15, 1.53, .19, post, .765, z);
        addTravelObstacle(scene, post, z, .15, .19, 0, 1.53);
      }
      box(scene, p.metal, 2.63, .19, .31, x, 1.54, z);
      addTravelObstacle(scene, x, z, 2.63, .31, 1.445, 1.635);
      box(scene, p.orange, .43, .035, .067, x, 1.65, z);
    }
  }
  model.pose(state, 0);
  return {
    model, state, steps, markers,
    space: travelSpace(scene, robot),
    finish(index) {
      const step = steps[index];
      markers[index].material.color.set(0x64dfb0);
      if (step.cargo !== undefined) {
        model.cargo.visible = step.cargo;
        crates[index].visible = !step.cargo;
      }
      return step.result;
    }
  };
}
