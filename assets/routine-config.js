export const routineRobots = {
  arm: { name: "협동로봇", model: "C6", actions: ["pick", "place", "inspect", "wait"] },
  dog: { name: "사족보행 로봇", model: "Q4", actions: ["move", "inspect", "wait"] },
  humanoid: { name: "휴머노이드", model: "H1", actions: ["move", "pick", "place", "inspect", "wait"] },
  amr: { name: "자율이동로봇", model: "M1", actions: ["move", "pick", "place", "wait"] },
  drone: { name: "산업용 드론", model: "A4", actions: ["move", "inspect", "wait"] },
  rover: { name: "궤도형 점검 로버", model: "T2", actions: ["move", "inspect", "wait"] }
};

export const actions = { move: "이동", pick: "부품 인수", place: "부품 전달", inspect: "설비 점검", wait: "대기" };
export const stationSpecs = {
  supply: { name: "공급대", x: -2.85, z: -.9, parts: 3, capacity: 3 },
  buffer: { name: "공용 버퍼", x: -.45, z: .24, parts: 0, capacity: 1 },
  output: { name: "출고대", x: 2.35, z: .48, parts: 0, capacity: 3 },
  north: { name: "설비 A", x: 3.55, z: -2.65 },
  south: { name: "설비 B", x: -3.55, z: 3.12 }
};
export const mapLimits = { x: 5.5, z: 4 };
export const headingOf = (worker) => worker.heading ?? 0;
export const customScenario = {
  robot: "fleet", title: "나만의 공정", stage: "사용자 설정 작업장",
  description: "3D 화면에서 시작 위치와 방향을 바꾸고, 로봇별 작업 순서를 편집해 실행하세요."
};

const task = (action, station = "buffer", seconds = 1, altitude = 1.6) => ({ action, station, seconds, altitude });

export function exampleRoutine() {
  return {
    workers: [
      { type: "amr", x: -4.2, z: -.42, tasks: [task("pick", "supply"), task("place", "buffer"), task("move", "north")] },
      { type: "arm", x: .95, z: -.78, tasks: [task("pick", "buffer"), task("place", "output")] },
      { type: "dog", x: -4.85, z: 2.05, tasks: [task("inspect", "south"), task("wait", "south", 2)] }
    ]
  };
}

export function newTask(type) {
  return type === "arm" ? task("wait") : task("move", "north");
}

export function workerName(worker, index) {
  return (index + 1) + " · " + routineRobots[worker.type].name;
}

export function usesStation(action) {
  return action !== "wait";
}

export function eligibleStations(action) {
  return Object.entries(stationSpecs).filter(([, spec]) => !["pick", "place"].includes(action) || spec.capacity);
}

export function initialPosition(workers) {
  const spots = [[-4.4, -2.6], [0, -2.7], [4.15, 2.75], [-1.9, 2.7], [4.55, -.26], [2.6, -1.7], [1.15, 3.1], [-4.75, .62]];
  return spots.find(([x, z]) => workers.every((worker) => Math.hypot(x - worker.x, z - worker.z) > 1.12)) ?? spots[0];
}

export function validateRoutine(routine) {
  if (!Array.isArray(routine?.workers) || routine.workers.length < 1 || routine.workers.length > 8) return "로봇을 1대에서 8대까지 배치할 수 있습니다.";
  for (const [index, worker] of routine.workers.entries()) {
    const product = routineRobots[worker?.type];
    if (!Object.hasOwn(routineRobots, worker?.type) || !Array.isArray(worker.tasks) || worker.tasks.length > 12) return "로봇 종류 또는 작업 목록을 확인하세요.";
    const label = workerName(worker, index);
    if (![worker.x, worker.z].every(Number.isFinite) || Math.abs(worker.x) > mapLimits.x || Math.abs(worker.z) > mapLimits.z) {
      return label + "의 시작 좌표가 작업장을 벗어났습니다.";
    }
    if (!Number.isFinite(headingOf(worker)) || Math.abs(headingOf(worker)) > 180) return label + "의 방향은 -180°에서 180° 사이로 입력하세요.";
    if (routine.workers.slice(0, index).some((other) => Math.hypot(worker.x - other.x, worker.z - other.z) < 1.05)) {
      return label + "이 다른 로봇과 겹칩니다. 시작 위치를 옮겨 주세요.";
    }
    if (Object.values(stationSpecs).some((station) => Math.hypot(worker.x - station.x, worker.z - station.z) < .64)) {
      return label + "이 작업대와 겹칩니다. 시작 위치를 옮겨 주세요.";
    }
    for (const [stepIndex, step] of worker.tasks.entries()) {
      if (!step || !product.actions.includes(step.action)) return label + "의 작업 유형을 확인하세요.";
      if (step.action === "wait") {
        if (!Number.isFinite(step.seconds) || step.seconds < .25 || step.seconds > 30) return label + "의 대기 시간은 0.25초에서 30초로 입력하세요.";
        continue;
      }
      const station = Object.hasOwn(stationSpecs, step.station) && stationSpecs[step.station];
      if (!station || (["pick", "place"].includes(step.action) && !station.capacity)) return label + "의 대상 작업대를 확인하세요.";
      if (worker.type === "arm") {
        const distance = Math.hypot(worker.x - station.x, worker.z - station.z);
        if (distance < .73 || distance > 2.85) return label + "의 " + (stepIndex + 1) + "번 작업 대상이 팔의 작업 범위를 벗어났습니다.";
      }
      if (worker.type === "drone" && (!Number.isFinite(step.altitude) || step.altitude < .5 || step.altitude > 4.2)) {
        return label + "의 비행 높이는 0.5m에서 4.2m로 입력하세요.";
      }
    }
  }
  if (routine.workers.every((worker) => worker.tasks.length === 0)) return "실행할 작업을 하나 이상 추가하세요.";
  return "";
}
