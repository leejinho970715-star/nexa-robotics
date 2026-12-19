import * as THREE from "three";
import { headingOf, mapLimits } from "./routine-config.js";

const { clamp, euclideanModulo } = THREE.MathUtils;
const angle = (heading) => euclideanModulo(Math.round(heading) + 180, 360) - 180;
const coordinate = (value, limit) => Math.round(clamp(value, -limit, limit) * 10) / 10;

export function enablePlacement({ scene, canvas, camera, orbit, selected, select, change, commit }) {
  const floor = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  const ray = new THREE.Raycaster();
  const cursor = new THREE.Vector2();
  const hit = new THREE.Vector3();
  const marker = new THREE.Group();
  const ring = new THREE.Mesh(new THREE.RingGeometry(.76, .81, 48), new THREE.MeshBasicMaterial({
    color: 0xff9255, side: THREE.DoubleSide, depthWrite: false
  }));
  ring.rotation.x = -Math.PI / 2;
  const direction = new THREE.ArrowHelper(new THREE.Vector3(0, 0, 1), new THREE.Vector3(0, 0, .67), .72, 0xff9255, .23, .22);
  marker.add(ring, direction);
  marker.visible = false;
  scene.add(marker);

  let workers = [];
  let mode = "move";
  let drag;

  function pointRay(event) {
    const rect = canvas.getBoundingClientRect();
    cursor.set((event.clientX - rect.left) / rect.width * 2 - 1, 1 - (event.clientY - rect.top) / rect.height * 2);
    ray.setFromCamera(cursor, camera);
  }

  function readWorker(event) {
    pointRay(event);
    const intersection = ray.intersectObjects(workers, true)[0];
    if (!intersection) return -1;
    let root = intersection.object;
    while (root && !workers.includes(root)) root = root.parent;
    return workers.indexOf(root);
  }

  function finish(event) {
    if (!drag || (event && event.pointerId !== drag.id)) return;
    const { id, index, moved } = drag;
    drag = undefined;
    orbit.enabled = true;
    canvas.classList.remove("is-dragging");
    if (canvas.hasPointerCapture(id)) canvas.releasePointerCapture(id);
    if (moved) commit(index);
  }

  canvas.addEventListener("pointerdown", (event) => {
    if (!workers.length || drag || !event.isPrimary || event.button !== 0) return;
    const index = readWorker(event);
    if (index < 0) return;
    const rotating = mode === "rotate" || event.shiftKey;
    const start = ray.ray.intersectPlane(floor, hit);
    if (!rotating && !start) return;
    const worker = select(index);
    drag = {
      id: event.pointerId, index, x: event.clientX, y: event.clientY, rotating,
      heading: headingOf(worker), dx: worker.x - hit.x, dz: worker.z - hit.z, moved: false
    };
    orbit.enabled = false;
    canvas.setPointerCapture(event.pointerId);
    canvas.classList.add("is-dragging");
    event.stopImmediatePropagation();
    event.preventDefault();
  }, true);

  canvas.addEventListener("pointermove", (event) => {
    if (!drag || event.pointerId !== drag.id) return;
    event.stopImmediatePropagation();
    if (!drag.moved && Math.hypot(event.clientX - drag.x, event.clientY - drag.y) < 4) return;
    if (drag.rotating) {
      change(drag.index, { heading: angle(drag.heading + (event.clientX - drag.x) * .8) });
    } else {
      pointRay(event);
      if (!ray.ray.intersectPlane(floor, hit)) return;
      change(drag.index, { x: coordinate(hit.x + drag.dx, mapLimits.x), z: coordinate(hit.z + drag.dz, mapLimits.z) });
    }
    drag.moved = true;
  }, true);

  for (const type of ["pointerup", "pointercancel", "lostpointercapture"]) canvas.addEventListener(type, finish, true);

  return {
    bind(roots) {
      if (roots.length !== workers.length || roots.some((root, index) => root !== workers[index])) finish();
      workers = roots;
      this.refresh();
    },
    tool(next) { mode = next; },
    refresh() {
      const worker = workers.length ? selected() : null;
      marker.visible = Boolean(worker);
      if (!worker) return;
      marker.position.set(worker.x, .028, worker.z);
      marker.rotation.y = headingOf(worker) * Math.PI / 180;
    }
  };
}
