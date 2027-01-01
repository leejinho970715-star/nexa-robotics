import * as THREE from "three";
import { OrbitControls } from "./vendor/three/OrbitControls.js";
import { armCell, dogCourse, scenarios as originalScenarios } from "./simulation-scenes.js";
import { disposeMarkers } from "./simulation-models.js";
import { mobileRobots } from "./mobile-robots.js";
import { driveMobile, fleetScenarios, makeMobileTask, mobileScenarios, mobileState, navigateMobile } from "./mobile-tasks.js";
import { simulationAudio } from "./simulation-audio.js";
import { mixedFleet, productionLine } from "./fleet-simulation.js";
import { createCustomRoutine } from "./custom-routine.js";
import { customScenario, headingOf, workerName } from "./routine-config.js";
import { openRoutineEditor, savedRoutine } from "./routine-editor.js";
import { enablePlacement } from "./placement-interaction.js";

const $ = (selector) => document.querySelector(selector);
const $$ = (selector) => [...document.querySelectorAll(selector)];
const radians = Math.PI / 180;
const tau = 2 * Math.PI;
const driveKeys = { w: "forward", arrowup: "forward", s: "back", arrowdown: "back", a: "left", arrowleft: "left", d: "right", arrowright: "right" };
const homePose = { reach: 2.03, y: 2.65, yaw: -2.5 };
const liftHeight = 2.05;
const damp = THREE.MathUtils.damp;
const angleDifference = (to, from) => Math.atan2(Math.sin(to - from), Math.cos(to - from));
const point = (vector, y = vector.y) => ({ reach: Math.hypot(vector.x, vector.z), y, yaw: Math.atan2(-vector.z, vector.x) });
const ease = (t) => t * t * t * (10 + t * (-15 + t * 6));

const canvas = $("#scene-canvas");
const viewport = $("#viewport");
const workspace = $("#lab-workspace");
const select = $("#scenario");
const runButton = $("#run");
const runLabel = runButton.querySelector("span");
const runIcon = runButton.querySelector("use");
const controlsPanel = $("#simulation-controls");
const altitude = $("#altitude");
const audio = simulationAudio($("#simulator-sound"));
const mobileLayout = matchMedia("(max-width: 600px), (pointer: coarse) and (max-width: 1024px)");
const touchControls = matchMedia("(pointer: coarse)");
const speed = $("#speed");
const jog = { yaw: $("#jog-yaw"), reach: $("#jog-reach"), y: $("#jog-lift") };
const driveInputs = new Map();
const scenarios = { ...originalScenarios, ...mobileScenarios, ...fleetScenarios, custom: customScenario };
const defaults = { arm: "sort", dog: "patrol", humanoid: "handling", amr: "delivery", drone: "aerial", rover: "undercarriage", fleet: "line" };
const params = new URLSearchParams(location.search);
const requestedRobot = params.get("robot");
const requestedScenario = params.get("scenario");
const cameraPoints = {
  arm: { orbit: [6.2, 4.85, 7.0], top: [0, 10, .12], focus: [0, 1.05, .45] },
  dog: { orbit: [6.1, 5.0, 7.8], top: [0, 12.4, .14], focus: [0, .34, -.15] },
  fleet: { orbit: [5.1, 7.7, 12.6], top: [0, 15, .14], focus: [0, .65, .25] }
};

let renderer, orbit, world, kit;
let robot = Object.hasOwn(defaults, requestedRobot) ? requestedRobot : "arm";
let id = scenarios[requestedScenario]?.robot === robot ? requestedScenario : defaults[robot];
let mode = "auto", view = "orbit", running = false, oneStep = false;
let elapsed = 0, complete = 0, stage = 0, stageTime = 0;
let plan = [], firstPose, pose, requestPose, gripping = false, payload = null;
let dogState, checked = new Set();
let lastTimestamp, lastReadout = "";
let fleetEntries = [], lastFleetEvent = "", mobileWorkTime = 0;
let appliedRoutine = savedRoutine();
let editor, placement;
let viewerVisible = false;
let customPreview = id === "custom", placementEditing = customPreview, placementTool = "move";

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x323c45);
scene.fog = new THREE.Fog(0x323c45, 15, 30);
const camera = new THREE.PerspectiveCamera(40, 1, .08, 65);

function announce(message) {
  $("#event").textContent = message;
}

function fullscreenActive() {
  return document.fullscreenElement === workspace || workspace.classList.contains("is-expanded");
}

function enableFullscreen() {
  const button = $("#fullscreen");
  function syncFullscreen() {
    button.setAttribute("aria-pressed", fullscreenActive());
    button.querySelector("span").textContent = fullscreenActive() ? "전체보기 닫기" : "전체보기";
    syncMobileControls();
  }
  document.addEventListener("fullscreenchange", syncFullscreen);
  button.addEventListener("click", async () => {
    if (document.fullscreenElement === workspace) {
      await document.exitFullscreen();
    } else if (workspace.classList.contains("is-expanded")) {
      workspace.classList.remove("is-expanded");
    } else {
      try {
        if (!workspace.requestFullscreen) throw new Error("Fullscreen API unavailable");
        await workspace.requestFullscreen();
      } catch {
        workspace.classList.add("is-expanded");
      }
    }
    syncFullscreen();
  });
  document.addEventListener("keydown", (event) => {
    if (event.key !== "Escape" || !workspace.classList.contains("is-expanded")) return;
    workspace.classList.remove("is-expanded");
    syncFullscreen();
    button.focus();
  });
}

function initialize() {
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false });
  } catch {
    $("#scene-error").textContent = "이 브라우저에서 WebGL 2를 사용할 수 없습니다. 그래픽 가속이 켜진 브라우저에서 다시 열어 주세요.";
    return false;
  }
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.65));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;
  scene.add(new THREE.HemisphereLight(0xeaf5ff, 0x555044, 2.65));
  const key = new THREE.DirectionalLight(0xfff1de, 3);
  key.position.set(2, 8, 4);
  key.castShadow = true;
  key.shadow.mapSize.set(1536, 1536);
  Object.assign(key.shadow.camera, { left: -7, right: 7, top: 7, bottom: -7, near: .3, far: 22 });
  key.shadow.normalBias = .024;
  key.shadow.bias = -.00025;
  scene.add(key);
  const rim = new THREE.DirectionalLight(0xc6dfff, 1.7);
  rim.position.set(-7, 4, -4);
  scene.add(rim);

  orbit = new OrbitControls(camera, canvas);
  orbit.enableDamping = true;
  orbit.dampingFactor = .11;
  orbit.minDistance = 3.7;
  orbit.maxDistance = 19;
  orbit.maxPolarAngle = Math.PI * .485;
  orbit.enablePan = false;
  new ResizeObserver(() => {
    const { clientWidth, clientHeight } = viewport;
    camera.aspect = clientWidth / Math.max(1, clientHeight);
    camera.updateProjectionMatrix();
    renderer.setSize(clientWidth, clientHeight, false);
  }).observe(viewport);
  controlsPanel.disabled = false;
  speed.disabled = false;
  $("#scene-error").hidden = true;
  $("#scene-help").hidden = false;
  return true;
}

function useView(nextView) {
  view = nextView === "follow" && !drivable() ? "orbit" : nextView;
  const preset = cameraPoints[robot] ?? cameraPoints.dog;
  if (view === "follow") {
    trackPosition(orbit.target);
    camera.position.copy(orbit.target).add(new THREE.Vector3(3.35, 2.10, 3.45));
  } else {
    orbit.target.set(...preset.focus);
    camera.position.set(...preset[view]);
  }
  if (viewport.clientWidth < 560 && view === "orbit") camera.position.sub(orbit.target).multiplyScalar(robot === "fleet" ? 1.34 : 1.2).add(orbit.target);
  orbit.update();
  $$("[data-view]").forEach((button) => button.setAttribute("aria-pressed", button.dataset.view === view));
}

function drivable() {
  return robot === "dog" || mobileRobots.includes(robot);
}

function trackPosition(target) {
  if (robot === "dog") target.set(dogState.x, kit.ground(dogState.x, dogState.z) + .73, dogState.z);
  else target.set(kit.state.x, kit.state.height + .70, kit.state.z);
}

function syncMobileControls() {
  const docked = !controlsPanel.disabled && mobileLayout.matches && (viewerVisible || fullscreenActive());
  workspace.classList.toggle("has-control-dock", docked);
  if (docked) workspace.style.setProperty("--control-dock-height", controlsPanel.offsetHeight + "px");
}

function enableMobileControls() {
  new IntersectionObserver(([entry]) => {
    viewerVisible = viewerVisible ? entry.intersectionRatio > .10 : entry.intersectionRatio >= .23;
    syncMobileControls();
  }, { rootMargin: "0px 0px -76px 0px", threshold: [.10, .23] }).observe(viewport);
  new ResizeObserver(syncMobileControls).observe(controlsPanel);
  mobileLayout.addEventListener("change", () => { clearDrive(); syncMobileControls(); });
}

function showMobileScene() {
  if (!mobileLayout.matches || fullscreenActive()) return;
  const viewer = viewport.getBoundingClientRect();
  const status = $(".readouts").getBoundingClientRect();
  const docked = workspace.classList.contains("has-control-dock");
  if (viewer.top < 0 || status.bottom > innerHeight - (docked ? controlsPanel.offsetHeight : 100)) {
    workspace.scrollIntoView({ block: "start", behavior: "instant" });
  }
}

function syncJog() {
  jog.yaw.value = Math.round((THREE.MathUtils.euclideanModulo(requestPose.yaw + Math.PI, tau) - Math.PI) / radians);
  jog.reach.value = requestPose.reach;
  jog.y.value = requestPose.y;
  updateJogLabels();
}

function updateJogLabels() {
  $("#yaw-value").value = jog.yaw.value + "°";
  $("#reach-value").value = (+jog.reach.value).toFixed(2) + " m";
  $("#lift-value").value = (+jog.y.value).toFixed(2) + " m";
}

function syncControls() {
  $$("[data-robot]").forEach((button) => button.setAttribute("aria-pressed", button.dataset.robot === robot));
  $$("[data-mode]").forEach((button) => button.setAttribute("aria-pressed", button.dataset.mode === mode));
  const manual = mode === "manual";
  $("#auto-controls").hidden = manual;
  $("#speed-controls").hidden = manual;
  $("#mode-picker").hidden = robot === "fleet";
  $("#arm-controls").hidden = !manual || robot !== "arm";
  $("#drive-controls").hidden = !manual || !drivable();
  $("#altitude-control").hidden = robot !== "drone";
  $('[data-view="follow"]').hidden = !drivable();
  $("#fleet-board").hidden = robot !== "fleet";
  $("#edit-routine-link").hidden = robot !== "fleet";
  editor?.show(id === "custom");
  syncPlacement();
  $("#scan span").textContent = ["arm", "dog", "rover"].includes(robot) ? "가까운 설비 점검" : "현재 지점 작업 실행";
  $("#manual-hint").hidden = !manual;
  $("#manual-hint").textContent = robot === "arm"
    ? "부품 위로 이동한 뒤 툴을 내려 집으세요. 부품을 잡은 상태에서 다시 누르면 목표 지그 위로 이동합니다."
    : "W/A/S/D, 방향키 또는 화면 방향 버튼으로 이동하세요. 표시 지점에서 작업을 실행하세요."
      + (robot === "drone" ? " 비행 높이도 조절할 수 있습니다." : "");
  $("#scenario-title").textContent = scenarios[id].title;
  $("#scenario-description").textContent = scenarios[id].description;
  $("#stage-title").textContent = scenarios[id].stage;
  syncGrip();
  updateReadouts();
}

function refreshPlacement() {
  if (!editor || !placement) return;
  placement.refresh();
  if (!placementEditing) return;
  const worker = editor.selected();
  $("#placement-selection").textContent = workerName(worker, editor.current()) + " · "
    + worker.x.toFixed(1) + ", " + worker.z.toFixed(1) + " m · " + headingOf(worker) + "°";
}

function syncPlacement() {
  const isCustom = id === "custom";
  const editable = Boolean(isCustom && placementEditing && kit?.roots && editor);
  $("#placement-bar").hidden = !isCustom;
  $("#placement-tools").hidden = !editable;
  $("#placement-selection").hidden = !editable;
  $("#toggle-placement").setAttribute("aria-pressed", editable);
  viewport.classList.toggle("is-placing", editable);
  $("#scene-help").textContent = editable
    ? placementTool === "move" ? "로봇을 드래그하여 이동 · 빈 공간을 드래그하여 시점 회전" : "로봇을 좌우로 드래그하여 방향 조절"
    : touchControls.matches ? "한 손가락으로 회전 · 두 손가락으로 확대" : "드래그로 회전 · 휠로 확대";
  placement?.bind(editable ? kit.roots : []);
  refreshPlacement();
}

function editPlacement(forceReload = false) {
  placementEditing = true;
  if (!customPreview || forceReload) {
    customPreview = true;
    reset();
  } else syncPlacement();
}

function syncGrip() {
  const grip = $("#grip");
  grip.textContent = gripping ? "그리퍼 열기" : "그리퍼 닫기";
  grip.setAttribute("aria-pressed", gripping);
  $("#align").textContent = payload ? "목표 위로 이동" : "부품 위로 이동";
}

function loadScenarios() {
  select.replaceChildren(...Object.entries(scenarios)
    .filter(([, scenario]) => scenario.robot === robot)
    .map(([key, scenario]) => new Option(scenario.title, key, false, id === key)));
}

function reset(resetCamera = false) {
  if (!renderer) return;
  if (world) {
    scene.remove(world);
    disposeMarkers(world);
  }
  world = new THREE.Group();
  scene.add(world);
  running = false;
  oneStep = false;
  complete = 0;
  elapsed = 0;
  stage = 0;
  stageTime = 0;
  mobileWorkTime = 0;
  payload = null;
  gripping = false;
  clearDrive();
  if (robot === "arm") {
    kit = armCell(world, id);
    pose = { ...homePose };
    requestPose = { ...pose };
    kit.arm.pose(pose.reach, pose.y, pose.yaw, false);
    syncJog();
    buildArmPlan();
  } else if (robot === "dog") {
    kit = dogCourse(world, id);
    checked = new Set();
    dogState = { ...mobileState(...kit.home), scanning: false, scanTime: 0 };
    kit.dog.pose(dogState.x, dogState.z, 0, 0, 0, 0);
  } else if (robot === "fleet") {
    const routine = customPreview && editor ? editor.config() : appliedRoutine;
    kit = id === "custom" ? createCustomRoutine(world, routine)
      : id === "line" ? productionLine(world) : mixedFleet(world);
    prepareBoard();
  } else {
    kit = makeMobileTask(world, robot);
    altitude.value = ".36";
    $("#altitude-value").value = "0.36 m";
  }
  if (resetCamera) useView(view);
  syncControls();
  announce(placementEditing ? "3D 화면에서 로봇을 드래그해 배치하세요."
    : mode === "auto" ? "시작을 누르면 시나리오를 실행합니다." : "직접 조작할 준비가 되었습니다.");
}

function prepareBoard() {
  lastFleetEvent = kit.event;
  fleetEntries = kit.workers.map(({ name }) => {
    const cell = document.createElement("div");
    const title = document.createElement("span");
    const state = document.createElement("strong");
    title.textContent = name;
    cell.append(title, state);
    return { cell, state };
  });
  $("#fleet-board").replaceChildren(...fleetEntries.map(({ cell }) => cell));
  updateFleetBoard();
}

function updateFleetBoard() {
  kit.workers.forEach(({ status }, index) => {
    if (fleetEntries[index].state.textContent !== status) fleetEntries[index].state.textContent = status;
  });
}

function updateFleet(dt) {
  if (!running) return;
  const previousSignal = kit.signal;
  kit.update(dt);
  complete = kit.complete;
  updateFleetBoard();
  if (lastFleetEvent !== kit.event) {
    lastFleetEvent = kit.event;
    if (kit.signal !== previousSignal) audio.work(/점검|촬영|검사/.test(kit.event) ? "inspect" : "transfer");
    announce(complete === goalCount() ? kit.event + " 전체 루틴을 완료했습니다." : kit.event);
  }
  if (kit.stalled) {
    running = false;
    oneStep = false;
    return;
  }
  if (kit.signal !== previousSignal) stopAtStep();
}

function buildArmPlan() {
  const item = kit.items[complete];
  if (!item) return;
  plan = [
    { label: "부품 위로 이동", pose: point(item.source, liftHeight), time: .8 },
    { label: "부품에 접근", pose: point(item.source), time: .65 },
    { label: "그리퍼 닫기", time: .30, begin: () => { gripping = true; }, finish: () => { payload = item; } },
    { label: "부품 들어 올리기", pose: point(item.source, liftHeight), time: .66 }
  ];
  if (id === "vision") {
    const sensor = new THREE.Vector3(0, 1.49, -2.04);
    plan.push(
      { label: "검사 위치로 이동", pose: point(sensor, liftHeight), time: .88 },
      { label: "비전 판독", pose: point(sensor), time: .75, begin: () => { kit.scanner.visible = true; }, finish: () => {
        kit.scanner.visible = false;
        announce(item.rejected ? "비전 검사 결과 · 불합격, 분리 트레이로 이송합니다." : "비전 검사 결과 · 합격.");
      } },
      { label: "검사 셀에서 상승", pose: point(sensor, liftHeight), time: .56 }
    );
  }
  plan.push(
    { label: "목표 위치로 이송", pose: point(item.target, liftHeight), time: 1.12 },
    { label: id === "assembly" ? "축 정렬 및 삽입" : "트레이로 하강", pose: point(item.target), time: id === "assembly" ? 1.10 : .64 },
    { label: "그리퍼 열기", time: .31, finish: () => release(true) },
    { label: "안전 높이로 복귀", pose: point(item.target, liftHeight), time: .68 }
  );
  beginArmStage();
}

function beginArmStage() {
  stageTime = 0;
  firstPose = { ...pose };
}

function release(automatic) {
  gripping = false;
  if (!payload) return;
  const item = payload;
  payload = null;
  audio.work();
  if (automatic || kit.arm.tool.distanceTo(item.target) < .23) {
    item.part.position.copy(item.target);
    item.part.rotation.y = 0;
    item.complete = true;
    if (!automatic) complete++;
    announce(id === "assembly" ? "부품이 목표 지그에 장착되었습니다." : "부품을 목표 위치에 놓았습니다.");
  } else {
    item.falling = true;
    announce("부품이 목표 표시 밖에 놓였습니다. 다시 집어서 옮길 수 있습니다.");
  }
  syncGrip();
}

function runArm(dt) {
  if (!running || !dt) return;
  const action = plan[stage];
  if (stageTime === 0) {
    action.begin?.();
    if (action.label === "그리퍼 닫기") audio.work();
    if (action.label === "비전 판독") audio.work("inspect");
  }
  stageTime += dt;
  if (action.pose) {
    const t = ease(Math.min(1, stageTime / action.time));
    pose.reach = THREE.MathUtils.lerp(firstPose.reach, action.pose.reach, t);
    pose.y = THREE.MathUtils.lerp(firstPose.y, action.pose.y, t);
    pose.yaw = firstPose.yaw + angleDifference(action.pose.yaw, firstPose.yaw) * t;
  }
  if (stageTime < action.time) return;
  action.finish?.();
  stage++;
  if (stage === plan.length) {
    complete++;
    stage = 0;
    if (complete === kit.items.length) announce("공정 시나리오를 완료했습니다.");
    else buildArmPlan();
  } else beginArmStage();
  stopAtStep();
}

function updateArm(dt) {
  if (mode === "auto") runArm(dt);
  else {
    pose.yaw += angleDifference(requestPose.yaw, pose.yaw) * (1 - Math.exp(-dt * 5));
    pose.reach = damp(pose.reach, requestPose.reach, 5.8, dt);
    pose.y = damp(pose.y, requestPose.y, 5.8, dt);
  }
  kit.arm.pose(pose.reach, pose.y, pose.yaw, gripping, dt);
  if (payload) {
    payload.part.position.copy(kit.arm.tool);
    payload.part.rotation.y = pose.yaw;
  }
  for (const item of kit.items) {
    if (!item.falling) continue;
    const inTable = Math.abs(Math.abs(item.part.position.x) - 2.11) < .57 && item.part.position.z >= -.20 && item.part.position.z <= 1.85;
    const floor = inTable ? 1.13 : .11;
    item.part.position.y = Math.max(floor, item.part.position.y - dt * 3.2);
    if (item.part.position.y === floor) {
      item.falling = false;
      if (!inTable) {
        item.part.position.copy(item.source);
        item.part.rotation.y = 0;
        announce("작업대 밖으로 떨어진 부품을 공급 위치에 다시 배치했습니다.");
      }
    }
  }
}

function stopAtStep() {
  if (oneStep || complete >= goalCount()) {
    running = false;
    oneStep = false;
  }
}

function goalCount() {
  return scenarios[id].goals ?? kit?.total ?? 0;
}

function dogScan(index) {
  if (index < 0 || checked.has(index)) return;
  checked.add(index);
  complete = checked.size;
  kit.markers[index].material.color.set(0x64dfb0);
  audio.work("inspect");
  const result = id === "thermal"
    ? ["표면 37°C · 정상", "표면 68°C · 확인 필요", "표면 42°C · 정상"][index]
    : id === "terrain" ? "구간 통과" : "가상 시각 점검 완료";
  announce(String(index + 1) + "번 지점 · " + result + (complete === scenarios[id].goals ? " · 임무 완료" : ""));
  stopAtStep();
}

function driverCommand(speedFactor = 1) {
  const inputs = [...driveInputs.values()];
  const velocity = (Number(inputs.includes("forward")) - Number(inputs.includes("back")) * .7) * speedFactor;
  const turning = (Number(inputs.includes("left")) - Number(inputs.includes("right"))) * 1.85;
  return { velocity, turning };
}

function updateDog(dt) {
  const state = dogState;
  const limit = 3.75;
  if (mode === "manual") {
    const { velocity, turning } = driverCommand();
    driveMobile(state, velocity, turning, 0, dt, limit, (x, z, yaw) =>
      kit.space.clear(x, z, yaw) && Math.abs(kit.ground(x, z) - kit.ground(state.x, state.z)) < .18);
  } else if (running) {
    const [x, z] = kit.stations[complete];
    if (navigateMobile(state, { x, z }, dt, limit, 1.36, kit.space)) {
      state.scanning = true;
      state.scanTime += dt;
      kit.markers[complete].material.opacity = .56 + Math.sin(state.scanTime * 9) * .28;
      if (state.scanTime >= (id === "thermal" ? 1.55 : .85)) {
        kit.markers[complete].material.opacity = .8;
        dogScan(complete);
        state.scanTime = 0;
        state.scanning = false;
      }
    }
  } else {
    return;
  }
  kit.dog.pose(state.x, state.z, state.yaw, state.velocity, state.turning, dt);
}

function finishMobile() {
  audio.work(kit.steps[complete].cargo === undefined ? "inspect" : "transfer");
  announce(kit.finish(complete) + (complete + 1 >= kit.steps.length ? " 전체 작업을 완료했습니다." : ""));
  complete++;
  mobileWorkTime = 0;
  kit.state.working = false;
  stopAtStep();
}

function updateMobile(dt) {
  const { state, steps, model } = kit;
  if (mode === "manual") {
    const { velocity, turning } = driverCommand(robot === "drone" ? 1.48 : robot === "amr" ? 1.24 : .98);
    const height = robot === "drone" ? Number(altitude.value) : 0;
    const flying = robot !== "drone" || height > .42 || state.height > .45;
    driveMobile(state, flying ? velocity : 0, turning, height, dt, 4.55, kit.space.clear);
    if (mobileWorkTime > 0) {
      mobileWorkTime = Math.max(0, mobileWorkTime - dt);
      state.working = mobileWorkTime > 0;
    }
  } else if (running) {
    const step = steps[complete];
    if (navigateMobile(state, step, dt, 4.55, robot === "drone" ? 1.7 : 1.22, kit.space)) {
      state.working = true;
      mobileWorkTime += dt;
      kit.markers[complete].material.opacity = .68 + Math.sin(mobileWorkTime * 9) * .19;
      if (mobileWorkTime > .73) {
        kit.markers[complete].material.opacity = .8;
        finishMobile();
      }
    }
  }
  model.pose(state, dt);
}

function manualMobileWork() {
  const step = kit.steps[complete];
  if (!step) return;
  const { state } = kit;
  if (Math.hypot(step.x - state.x, step.z - state.z) > .74 || Math.abs((step.height ?? 0) - state.height) > .36 ||
      Math.abs(state.velocity) > .3) {
    announce("주황색 지점에 멈춘 뒤 작업을 실행하세요." + (robot === "drone" ? " 표시 높이 " + step.height.toFixed(2) + " m에 맞춰 주세요." : ""));
    return;
  }
  finishMobile();
  mobileWorkTime = .64;
  state.working = true;
}

function clearDrive() {
  driveInputs.clear();
  $$("[data-drive]").forEach((button) => button.classList.remove("is-held"));
}

function updateReadouts() {
  const goal = goalCount();
  const finished = goal > 0 && complete >= goal;
  const stalled = id === "custom" && kit?.stalled;
  let stageText = "대기";
  const transport = robot === "dog" ? dogState : mobileRobots.includes(robot) ? kit?.state : null;
  if (finished) stageText = "완료";
  else if (stalled) stageText = "작업 순서 확인";
  else if (transport?.blocked && mode === "manual") stageText = "장애물 · 정지";
  else if (mode === "manual") stageText = "직접 조작";
  else if (robot === "arm" && (running || elapsed)) stageText = plan[stage]?.label ?? "대기";
  else if (robot === "dog" && (running || elapsed)) stageText = dogState?.scanning ? "센서 판독" : "점검 지점으로 이동";
  else if (robot === "fleet" && (running || elapsed)) stageText = "협업 공정 진행";
  else if (mobileRobots.includes(robot) && (running || elapsed)) stageText = kit?.steps[complete]?.label ?? "대기";
  if (!running && elapsed && mode === "auto" && !finished && !stalled) stageText = "정지 · " + stageText;
  const minutes = String(Math.floor(elapsed / 60)).padStart(2, "0");
  const seconds = String(Math.floor(elapsed % 60)).padStart(2, "0");
  const progress = complete + " / " + (goal || "–");
  const snapshot = [stageText, minutes, seconds, progress, mode, running].join("|");
  if (snapshot === lastReadout) return;
  lastReadout = snapshot;
  $("#phase").textContent = stageText;
  $("#elapsed").textContent = minutes + ":" + seconds;
  $("#progress").textContent = progress;
  const label = running ? "일시정지" : elapsed ? "계속" : "시작";
  if (runLabel.textContent !== label) {
    runLabel.textContent = label;
    runIcon.setAttribute("href", running ? "#i-pause" : "#i-play");
  }
  runButton.disabled = finished || Boolean(stalled);
  $("#step").disabled = running || finished || Boolean(stalled);
}

function movementLevel(type, state) {
  if (!state) return 0;
  const speed = Math.abs(state.velocity) * .65 + Math.abs(state.turning) * .23;
  return type === "drone" && state.height > .41 ? Math.max(.52, speed) : speed;
}

function updateAudio(beforeArm, dt) {
  if (!running && mode !== "manual") { audio.update([]); return; }
  if (robot === "fleet") {
    audio.update(kit.workers.map((worker) => ({
      type: worker.type,
      amount: worker.type === "arm" ? (worker.job?.actions?.[worker.job.index]?.pose && !worker.status.includes("대기") ? .62 : 0)
        : !worker.status.includes("완료") && worker.status !== "작업 대기" ? movementLevel(worker.type, worker.state) : 0
    })));
  } else if (robot === "arm") {
    const distance = Math.abs(pose.reach - beforeArm.reach) + Math.abs(pose.y - beforeArm.y) + Math.abs(angleDifference(pose.yaw, beforeArm.yaw));
    audio.update([{ type: "arm", amount: distance / Math.max(dt, .001) * .43 }]);
  } else audio.update([{ type: robot, amount: movementLevel(robot, robot === "dog" ? dogState : kit.state) }]);
}

function tick(timestamp) {
  const dt = Math.min((timestamp - (lastTimestamp ?? timestamp)) / 1000, .05);
  lastTimestamp = timestamp;
  const time = dt * (mode === "auto" ? Number(speed.value) : 1);
  const manualMoving = mode === "manual" && (robot === "arm"
    ? Math.abs(pose.reach - requestPose.reach) + Math.abs(pose.y - requestPose.y) + Math.abs(angleDifference(pose.yaw, requestPose.yaw)) > .015
    : driveInputs.size > 0 || (robot === "drone" && Math.abs(kit.state.height - Number(altitude.value)) > .033));
  if (running || manualMoving) elapsed += time;
  const previousArm = robot === "arm" ? { ...pose } : null;
  if (robot === "arm") updateArm(time);
  else if (robot === "dog") updateDog(time);
  else if (robot === "fleet") updateFleet(time);
  else updateMobile(time);
  updateAudio(previousArm, dt);
  if (view === "follow") {
    const desired = new THREE.Vector3();
    trackPosition(desired);
    const offset = desired.sub(orbit.target).multiplyScalar(1 - Math.exp(-dt * 5));
    camera.position.add(offset);
    orbit.target.add(offset);
  }
  updateReadouts();
  orbit.update();
  renderer.render(scene, camera);
}

function start(advanceOnce) {
  audio.unlock();
  const layoutError = id === "custom" && !running && elapsed === 0 && kit.placementError();
  if (layoutError && !customPreview) {
    editPlacement(true);
    editor.commit();
    announce(layoutError);
    return;
  }
  if (id === "custom" && customPreview) {
    const routine = editor.save();
    if (!routine) {
      announce("루틴 편집 화면에 표시된 배치 또는 작업 오류를 확인하세요.");
      return;
    }
    appliedRoutine = routine;
    customPreview = false;
    placementEditing = false;
    reset();
  }
  running = advanceOnce || !running;
  oneStep = advanceOnce;
  if (running) {
    announce(advanceOnce ? "다음 작업 단계까지 실행합니다." : "시나리오 실행 중입니다.");
    showMobileScene();
  }
  else announce("시뮬레이션을 일시정지했습니다.");
  updateReadouts();
}

const inquiryLink=document.createElement('a')
inquiryLink.className='tab-button'
inquiryLink.textContent='문의하기'
document.querySelector('.lab-back').after(inquiryLink)
function syncInquiry(){
 inquiryLink.href='./index.html?inquiry='+encodeURIComponent(robot)+'#contact'
}
syncInquiry()
function saveSelection() {
  syncInquiry()
  const url = new URL(location.href);
  url.searchParams.set("robot", robot);
  if (id === defaults[robot]) url.searchParams.delete("scenario");
  else url.searchParams.set("scenario", id);
  history.replaceState(null, "", url);
}

loadScenarios();
syncControls();
enableFullscreen();
if (initialize()) {
  enableMobileControls();
  workspace.addEventListener("pointerup", audio.unlock);
  editor = openRoutineEditor(appliedRoutine, {
    apply(routine, run) {
      appliedRoutine = routine;
      customPreview = !run;
      placementEditing = !run;
      reset();
      if (run) {
        start(false);
        workspace.scrollIntoView({ block: "start" });
        runButton.focus({ preventScroll: true });
      }
    },
    layoutError: () => id === "custom" ? kit.placementError() : "",
    selection: refreshPlacement,
    placement(index, worker) {
      if (!customPreview) editPlacement(true);
      else {
        kit.place(index, worker);
        refreshPlacement();
      }
    },
    structure() {
      editPlacement(true);
    }
  });
  placement = enablePlacement({
    scene, canvas, camera, orbit,
    selected: editor.selected, select: editor.select, change: editor.place, commit: editor.commit
  });
  reset(true);
  renderer.setAnimationLoop(tick);
  $$("[data-robot]").forEach((button) => button.addEventListener("click", () => {
    if (robot === button.dataset.robot) return;
    robot = button.dataset.robot;
    id = defaults[robot];
    customPreview = false;
    placementEditing = false;
    if (robot === "fleet") mode = "auto";
    saveSelection();
    loadScenarios();
    reset(true);
  }));
  $$("[data-mode]").forEach((button) => button.addEventListener("click", () => {
    if (mode === button.dataset.mode) return;
    mode = button.dataset.mode;
    reset();
    showMobileScene();
  }));
  $$("[data-view]").forEach((button) => button.addEventListener("click", () => useView(button.dataset.view)));
  select.addEventListener("change", () => {
    id = select.value;
    customPreview = id === "custom";
    placementEditing = customPreview;
    saveSelection();
    reset();
  });
  $("#edit-routine-link").addEventListener("click", () => {
    if (id !== "custom") {
      id = "custom";
      select.value = id;
      saveSelection();
      editPlacement(true);
    } else {
      editPlacement();
    }
    $("#toggle-placement").focus({ preventScroll: true });
  });
  $("#edit-in-scene").addEventListener("click", () => {
    editPlacement();
    $("#toggle-placement").focus({ preventScroll: true });
  });
  $("#toggle-placement").addEventListener("click", () => {
    if (placementEditing) {
      placementEditing = false;
      syncPlacement();
    } else editPlacement();
  });
  $$("[data-placement]").forEach((button) => button.addEventListener("click", () => {
    placementTool = button.dataset.placement;
    placement.tool(placementTool);
    $$("[data-placement]").forEach((item) => item.setAttribute("aria-pressed", item === button));
    syncPlacement();
  }));
  $("#reset").addEventListener("click", () => {
    if (id === "custom") editPlacement(true);
    else reset();
  });
  $("#run").addEventListener("click", () => start(false));
  $("#step").addEventListener("click", () => start(true));
  speed.addEventListener("input", () => { $("#speed-value").value = Number(speed.value).toFixed(2).replace(/0$/, "") + "×"; });
  altitude.addEventListener("input", () => { $("#altitude-value").value = Number(altitude.value).toFixed(2) + " m"; });
  for (const slider of Object.values(jog)) slider.addEventListener("input", () => {
    requestPose = { yaw: Number(jog.yaw.value) * radians, reach: Number(jog.reach.value), y: Number(jog.y.value) };
    updateJogLabels();
  });
  $("#align").addEventListener("click", () => {
    const item = payload || kit.items.find((part) => !part.complete);
    if (!item) return;
    requestPose = point(payload ? item.target : item.part.position, liftHeight);
    syncJog();
  });
  $("#grip").addEventListener("click", () => {
    if (gripping) release(false);
    else {
      gripping = true;
      audio.work();
      payload = kit.items.find((item) => !item.complete && !item.falling && kit.arm.tool.distanceTo(item.part.position) < .22) ?? null;
      announce(payload ? "부품을 잡았습니다." : "그리퍼 가까이에 부품이 없습니다.");
    }
    syncGrip();
  });
  $("#scan").addEventListener("click", () => {
    if (robot !== "dog") {
      manualMobileWork();
      return;
    }
    const index = kit.stations.findIndex(([x, z], i) => !checked.has(i) && Math.hypot(x - dogState.x, z - dogState.z) < .84);
    if (index < 0) announce("아직 점검하지 않은 표시 지점 가까이로 이동하세요.");
    else dogScan(index);
  });
  $$("[data-drive]").forEach((button) => {
    button.addEventListener("pointerdown", (event) => {
      audio.unlock();
      button.setPointerCapture(event.pointerId);
      driveInputs.set(event.pointerId, button.dataset.drive);
      button.classList.add("is-held");
    });
    button.addEventListener("click", (event) => {
      if (event.detail !== 0) return;
      const key = "button-" + button.dataset.drive;
      driveInputs.set(key, button.dataset.drive);
      setTimeout(() => driveInputs.delete(key), 270);
    });
    for (const type of ["pointerup", "pointercancel", "lostpointercapture"]) button.addEventListener(type, (event) => {
      driveInputs.delete(event.pointerId);
      button.classList.remove("is-held");
    });
  });
  addEventListener("keydown", (event) => {
    const key = event.key.toLowerCase();
    if (!drivable() || mode !== "manual" || !Object.hasOwn(driveKeys, key) || event.altKey || event.ctrlKey || event.metaKey ||
        event.target.matches("input, select, textarea, [contenteditable]")) return;
    event.preventDefault();
    audio.unlock();
    driveInputs.set(key, driveKeys[key]);
  });
  addEventListener("keyup", (event) => driveInputs.delete(event.key.toLowerCase()));
  addEventListener("blur", clearDrive);
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) {
      clearDrive();
      audio.update([]);
    }
    lastTimestamp = undefined;
  });
}
