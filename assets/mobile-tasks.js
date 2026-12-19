import * as THREE from "three";
import { box, floorMarker, group, palette as p } from "./simulation-models.js";
import { factory, table } from "./simulation-scenes.js";
import { mobileModels } from "./mobile-robots.js";

export const mobileScenarios = {
  handling: { robot: "humanoid", title: "작업대 간 자재 운반", stage: "작업자 보조 셀", goals: 3, description: "이족보행으로 공급대에 접근해 자재를 받고, 작업대까지 운반한 뒤 검수 지점으로 이동합니다." },
  delivery: { robot: "amr", title: "공정 간 자재 배송", stage: "자재 이송 구역", goals: 3, description: "적재 구역에서 상자를 싣고 출고 구역에서 내려놓습니다. 작업을 마치면 주차 지점으로 돌아갑니다." },
  aerial: { robot: "drone", title: "외벽 센서 순회", stage: "고소 설비 점검 구역", goals: 4, description: "이륙한 뒤 서로 다른 높이의 외벽 센서를 촬영하고 착륙장으로 돌아갑니다." },
  undercarriage: { robot: "rover", title: "협소 구간 원격 점검", stage: "배관·설비 점검 구역", goals: 3, description: "낮은 배관 아래를 지나 궤도형 로버의 카메라로 밸브와 설비 하부를 차례로 점검합니다." }
};

export const fleetScenarios = {
  line: { robot: "fleet", title: "협동로봇 3대 생산 라인", stage: "다중 로봇 생산 라인", goals: 4, description: "공급·검사·포장 로봇이 버퍼를 공유합니다. 부품이 도착하면 다음 로봇이 집어 가고, 버퍼가 차면 이전 단계가 대기합니다." },
  mixed: { robot: "fleet", title: "이기종 로봇 공정 협업", stage: "이기종 로봇 운영 구역", goals: 5, description: "자율이동로봇의 도착을 확인한 협동로봇 팔이 부품을 넘깁니다. 휴머노이드가 부품을 인수하는 동안 드론과 사족보행 로봇은 각자의 점검 경로를 수행합니다." }
};

const damp = THREE.MathUtils.damp;
const clamp = THREE.MathUtils.clamp;
const angleGap = (to, from) => Math.atan2(Math.sin(to - from), Math.cos(to - from));

export function mobileState(x, z, height = 0) {
  return { x, z, height, yaw: 0, velocity: 0, turning: 0, working: false, clock: 0 };
}

export function navigateMobile(state, target, dt, limit, topSpeed = 1.45, clear) {
  const dx = target.x - state.x, dz = target.z - state.z;
  const distance = Math.hypot(dx, dz);
  const heading = distance > .13 ? angleGap(Math.atan2(dx, dz), state.yaw) : 0;
  const velocity = distance > .13 && Math.abs(heading) < .76 ? Math.min(topSpeed, distance * 3.4) * Math.cos(heading) : 0;
  driveMobile(state, velocity, clamp(heading * 3.9, -2.7, 2.7), target.height ?? state.height, dt, limit, clear);
  return distance < .19 && Math.abs(state.height - (target.height ?? state.height)) < .13 && Math.abs(state.velocity) < .43;
}

export function driveMobile(state, velocity, turning, height, dt, limit = 4.6, clear = () => true) {
  state.clock += dt;
  state.velocity = damp(state.velocity, velocity, 7, dt);
  state.turning = damp(state.turning, turning, 10, dt);
  state.height = damp(state.height, height, 3.2, dt);
  state.yaw += state.turning * dt;
  const x = clamp(state.x + Math.sin(state.yaw) * state.velocity * dt, -limit, limit);
  const z = clamp(state.z + Math.cos(state.yaw) * state.velocity * dt, -limit, limit);
  if (clear(x, z)) {
    state.x = x;
    state.z = z;
  } else {
    state.velocity = 0;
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
    task(-2.55, -.65, "하부 배관 통과", "하부 배관의 시야를 확보했습니다."),
    task(.2, 1.0, "중앙 밸브 확인", "중앙 밸브를 촬영했습니다."),
    task(2.6, -.88, "반대편 설비 확인", "마지막 설비 점검을 완료했습니다.")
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
      box(scene, p.steel, .03, height, .03, x - .63, height / 2, z);
    }
    return marker;
  });
  const obstacles = [];
  const crates = [];
  if (robot === "humanoid" || robot === "amr") {
    for (const [index, position] of steps.slice(0, 2).entries()) {
      const x = position.x + (index ? 1.12 : -1.12), z = position.z;
      const station = group(scene, x, 0, z);
      table(station, 0, 0, 1.16, .64);
      crates.push(box(station, p.blue, .43, .24, .42, 0, 1.14, 0));
      crates[index].visible = index === 0;
      obstacles.push([x, z, .7, .43]);
      box(station, p.orange, .87, .038, .033, 0, .94, .309);
    }
  } else if (robot === "rover") {
    for (const [x, z] of [[-2.57, -.65], [.2, 1.0], [2.63, -.86]]) {
      box(scene, p.steel, .13, 1.45, .13, x - .68, .725, z);
      box(scene, p.steel, .13, 1.45, .13, x + .68, .725, z);
      box(scene, p.metal, 1.46, .16, .31, x, 1.47, z);
      box(scene, p.orange, .43, .035, .067, x, 1.56, z);
    }
  }
  model.pose(state, 0);
  return {
    model, state, steps, markers,
    free: (x, z) => !obstacles.some(([ox, oz, w, d]) => Math.abs(x - ox) < w && Math.abs(z - oz) < d),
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
