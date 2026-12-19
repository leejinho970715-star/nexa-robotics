import { actions, eligibleStations, exampleRoutine, headingOf, initialPosition, newTask, routineRobots,
  stationSpecs, usesStation, validateRoutine, workerName } from "./routine-config.js";

const storageKey = "nexa.custom-routine.v1";
const get = (id) => document.getElementById(id);
const option = (label, value, active) => new Option(label, value, false, active === value);

export function savedRoutine() {
  try {
    const routine = JSON.parse(localStorage.getItem(storageKey));
    if (routine && !validateRoutine(routine)) return routine;
  } catch {
    // The editor can still run when browser storage is unavailable.
  }
  return exampleRoutine();
}

export function openRoutineEditor(initial, handlers) {
  let draft = structuredClone(initial);
  let current = 0;
  const panel = get("routine-editor");
  const roster = get("active-worker");
  const type = get("new-worker");
  const list = get("worker-tasks");
  const xInput = get("worker-x");
  const zInput = get("worker-z");
  const headingInput = get("worker-heading");
  const feedback = get("editor-feedback");

  function message(text, error = false) {
    feedback.textContent = text;
    feedback.classList.toggle("is-error", error);
  }

  function pending(check = false) {
    const error = check && (validateRoutine(draft) || handlers.layoutError());
    if (error) message(error, true);
    else message("현재 배치로 실행하거나 이 브라우저에 저장할 수 있습니다.");
  }

  function renderPosition() {
    const worker = draft.workers[current];
    xInput.value = worker.x;
    zInput.value = worker.z;
    headingInput.value = headingOf(worker);
  }

  function selectWorker(index) {
    if (current !== index) {
      current = index;
      roster.value = String(index);
      renderPosition();
      renderSteps();
    }
    handlers.selection();
    return draft.workers[current];
  }

  function updatePosition(index, delta) {
    const worker = draft.workers[index];
    Object.assign(worker, delta);
    if (index === current) renderPosition();
    handlers.placement(index, worker);
  }

  function taskRow(step, index, worker) {
    const row = document.createElement("li");
    const number = document.createElement("span");
    number.className = "task-index";
    number.textContent = String(index + 1);
    const action = document.createElement("select");
    action.className = "form-field";
    action.setAttribute("aria-label", (index + 1) + "번 작업 유형");
    action.replaceChildren(...routineRobots[worker.type].actions.map((key) => option(actions[key], key, step.action)));
    action.addEventListener("change", () => {
      step.action = action.value;
      if (!eligibleStations(step.action).some(([key]) => key === step.station)) step.station = "buffer";
      renderSteps(index, "select");
      pending();
    });
    const target = document.createElement("div");
    target.className = "task-target";
    const numeric = (name, value, min, max, increment, key) => {
      const label = document.createElement("label");
      label.textContent = name + " ";
      const input = document.createElement("input");
      input.className = "form-field";
      input.type = "number";
      input.min = min;
      input.max = max;
      input.step = increment;
      input.value = value;
      input.setAttribute("aria-label", (index + 1) + "번 " + name);
      input.addEventListener("input", () => { step[key] = input.valueAsNumber; pending(); });
      label.append(input);
      return label;
    };
    if (usesStation(step.action)) {
      const station = document.createElement("select");
      station.className = "form-field";
      station.setAttribute("aria-label", (index + 1) + "번 대상 위치");
      station.replaceChildren(...eligibleStations(step.action).map(([key, spec]) => option(spec.name, key, step.station)));
      station.addEventListener("change", () => { step.station = station.value; pending(); });
      target.append(station);
      if (worker.type === "drone") target.append(numeric("고도 (m)", step.altitude, .5, 4.2, .1, "altitude"));
    } else target.append(numeric("대기 (초)", step.seconds, .25, 30, .25, "seconds"));
    const rowActions = document.createElement("div");
    rowActions.className = "task-actions";
    for (const [symbol, label, offset] of [["↑", "위로 이동", -1], ["↓", "아래로 이동", 1], ["×", "삭제", 0]]) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "control-button";
      button.textContent = symbol;
      button.setAttribute("aria-label", (index + 1) + "번 작업 " + label);
      const destination = index + offset;
      button.disabled = destination < 0 || destination >= worker.tasks.length;
      button.addEventListener("click", () => {
        const [item] = worker.tasks.splice(index, 1);
        if (offset) worker.tasks.splice(destination, 0, item);
        renderSteps(Math.min(destination, worker.tasks.length - 1), "select");
        if (worker.tasks.length === 0) get("add-task").focus();
        pending();
      });
      rowActions.append(button);
    }
    row.append(number, action, target, rowActions);
    return row;
  }

  function renderSteps(focusIndex, selector) {
    const worker = draft.workers[current];
    list.replaceChildren(...worker.tasks.map((step, index) => taskRow(step, index, worker)));
    get("add-task").disabled = worker.tasks.length >= 12;
    if (focusIndex >= 0) list.children[focusIndex]?.querySelector(selector)?.focus();
  }

  function render() {
    roster.replaceChildren(...draft.workers.map((item, index) => option(workerName(item, index), String(index), String(current))));
    renderPosition();
    get("add-worker").disabled = draft.workers.length >= 8;
    get("remove-worker").disabled = draft.workers.length < 2;
    renderSteps();
  }

  type.replaceChildren(...Object.entries(routineRobots).map(([key, spec]) => option(spec.name, key, "arm")));
  get("editor-stations").replaceChildren(...Object.values(stationSpecs).map((spec) => {
    const item = document.createElement("li");
    item.textContent = spec.name + " (" + spec.x + ", " + spec.z + ")";
    return item;
  }));
  roster.addEventListener("change", () => selectWorker(Number(roster.value)));
  for (const [input, key] of [[xInput, "x"], [zInput, "z"], [headingInput, "heading"]]) input.addEventListener("change", () => {
    const value = input.valueAsNumber;
    if (!Number.isFinite(value) || value < Number(input.min) || value > Number(input.max)) {
      renderPosition();
      message("좌표와 방향은 입력란에 표시된 범위 안에서 입력하세요.", true);
      return;
    }
    updatePosition(current, { [key]: value });
    pending(true);
  });
  get("add-worker").addEventListener("click", () => {
    const [x, z] = initialPosition(draft.workers);
    current = draft.workers.length;
    draft.workers.push({ type: type.value, x, z, tasks: [newTask(type.value)] });
    render();
    handlers.structure();
    roster.focus();
    pending();
  });
  get("remove-worker").addEventListener("click", () => {
    draft.workers.splice(current, 1);
    current = Math.min(current, draft.workers.length - 1);
    render();
    handlers.structure();
    roster.focus();
    pending();
  });
  get("add-task").addEventListener("click", () => {
    const { type: product, tasks } = draft.workers[current];
    tasks.push(newTask(product));
    renderSteps(tasks.length - 1, "select");
    pending();
  });
  get("restore-template").addEventListener("click", () => {
    draft = exampleRoutine();
    current = 0;
    render();
    handlers.structure();
    pending();
  });

  function save() {
    const error = validateRoutine(draft) || handlers.layoutError();
    if (error) { message(error, true); return null; }
    const routine = structuredClone(draft);
    let saved = true;
    try { localStorage.setItem(storageKey, JSON.stringify(routine)); }
    catch { saved = false; }
    message(saved ? "배치와 작업 순서를 이 브라우저에 저장했습니다." : "이 브라우저에서 배치를 저장할 공간을 사용할 수 없습니다.");
    return routine;
  }

  for (const [button, run] of [[get("preview-routine"), false], [get("run-routine"), true]]) button.addEventListener("click", () => {
    const routine = save();
    if (routine) handlers.apply(routine, run);
  });
  render();
  message("예제 또는 이 브라우저에 저장된 배치를 편집할 수 있습니다.");
  return {
    config: () => draft,
    current: () => current,
    selected: () => draft.workers[current],
    select: selectWorker,
    place: updatePosition,
    commit: () => pending(true),
    save,
    show(open) { panel.hidden = !open; }
  };
}
