// Clearance envelopes are measured in the units used by the visible robot models.
const footprints = {
  arm: [.63, .63, 0, 1.05],
  amr: [.67, .84, 0, .87],
  rover: [.80, .78, 0, 1.23],
  dog: [.69, 1.09, 0, 1.39],
  humanoid: [.51, .36, 0, 1.99],
  drone: [1.03, 1.04, -.36, .24]
};
const byWorld = new WeakMap();
const clearance = .025;

export function robotBounds(type, { x, z, yaw = 0, height = 0 }) {
  const [w, d, bottom, top] = footprints[type];
  return { x, z, w, d, yaw, bottom: bottom + height, top: top + height };
}

export function addTravelObstacle(world, x, z, width, depth, bottom, top) {
  if (!byWorld.has(world)) byWorld.set(world, []);
  const obstacle = { x, z, w: width / 2, d: depth / 2, bottom, top };
  byWorld.get(world).push(obstacle);
  return obstacle;
}

export function boxesOverlap(first, second, margin = clearance) {
  if (first.top <= second.bottom || first.bottom >= second.top) return false;
  const angle = second.yaw ?? 0, c = Math.cos(angle), s = Math.sin(angle);
  const deltaX = first.x - second.x, deltaZ = first.z - second.z;
  const x = deltaX * c - deltaZ * s, z = deltaX * s + deltaZ * c;
  const relativeYaw = (first.yaw ?? 0) - angle;
  const rc = Math.cos(relativeYaw), rs = Math.sin(relativeYaw);
  const ac = Math.abs(rc), as = Math.abs(rs);
  const w = second.w + margin, d = second.d + margin;
  return Math.abs(x) < w + first.w * ac + first.d * as &&
    Math.abs(z) < d + first.w * as + first.d * ac &&
    Math.abs(x * rc - z * rs) < first.w + w * ac + d * as &&
    Math.abs(x * rs + z * rc) < first.d + w * as + d * ac;
}

function axisAligned(box) {
  if (!box.yaw) return box;
  const c = Math.abs(Math.cos(box.yaw)), s = Math.abs(Math.sin(box.yaw));
  return { ...box, w: box.w * c + box.d * s, d: box.w * s + box.d * c, yaw: 0 };
}

function segmentHitsBox(from, to, obstacle, yaw, a, b) {
  const angle = obstacle.yaw ?? 0, oc = Math.cos(angle), os = Math.sin(angle);
  const c = Math.cos(yaw - angle), s = Math.sin(yaw - angle);
  const w = obstacle.w + .055, d = obstacle.d + .055;
  const ac = Math.abs(c), as = Math.abs(s);
  const axes = [
    [1, 0, w + a * ac + b * as],
    [0, 1, d + a * as + b * ac],
    [c, -s, a + w * ac + d * as],
    [s, c, b + w * as + d * ac]
  ];
  const startX = from.x - obstacle.x, startZ = from.z - obstacle.z;
  const moveX = to.x - from.x, moveZ = to.z - from.z;
  const px = startX * oc - startZ * os, pz = startX * os + startZ * oc;
  const dx = moveX * oc - moveZ * os, dz = moveX * os + moveZ * oc;
  let near = 0, far = 1;
  for (const [x, z, halfWidth] of axes) {
    const start = px * x + pz * z;
    const delta = dx * x + dz * z;
    if (Math.abs(delta) < 1e-7) {
      if (Math.abs(start) > halfWidth) return false;
      continue;
    }
    const enter = (-halfWidth - start) / delta, exit = (halfWidth - start) / delta;
    near = Math.max(near, Math.min(enter, exit));
    far = Math.min(far, Math.max(enter, exit));
    if (near > far) return false;
  }
  return true;
}

function distance(from, to) {
  return Math.hypot(to.x - from.x, to.z - from.z);
}

export function travelSpace(world, robot, ownObstacle) {
  const obstacles = byWorld.get(world) ?? [];
  const [a, b, bottom, top] = footprints[robot];
  const radius = Math.hypot(a, b);
  const coversHeight = (obstacle, height) => obstacle !== ownObstacle && height + top > obstacle.bottom && height + bottom < obstacle.top;

  function clear(x, z, yaw, height = 0) {
    const body = robotBounds(robot, { x, z, yaw, height });
    return !obstacles.some((obstacle) => obstacle !== ownObstacle && boxesOverlap(body, obstacle));
  }

  function path(from, target, height, limit, extra = []) {
    const blockers = [...obstacles, ...extra].filter((obstacle) => coversHeight(obstacle, height));
    const straight = (start, end) => {
      const yaw = Math.atan2(end.x - start.x, end.z - start.z);
      return !blockers.some((obstacle) => segmentHitsBox(start, end, obstacle, yaw, a, b));
    };
    if (straight(from, target)) return [target];

    // Corners around an inflated obstacle leave space for a turn at the waypoint.
    const nodes = [from, target];
    const offset = radius + .22;
    const rectangles = blockers.map(axisAligned);
    function addCorner(x, z) {
      const insideAnother = rectangles.some((item) => Math.abs(item.x - x) < item.w + radius + .055 && Math.abs(item.z - z) < item.d + radius + .055);
      if (Math.abs(x) < limit && Math.abs(z) < limit && !insideAnother) nodes.push({ x, z });
    }
    for (const [index, obstacle] of rectangles.entries()) {
      for (const dx of [-1, 1]) for (const dz of [-1, 1]) {
        const x = obstacle.x + dx * (obstacle.w + offset);
        const z = obstacle.z + dz * (obstacle.d + offset);
        addCorner(x, z);
      }
      // Joined clearances also create corners where the edges of two keep-out areas meet.
      for (const other of rectangles.slice(0, index)) {
        for (const dx of [-1, 1]) for (const dz of [-1, 1]) {
          const x = obstacle.x + dx * (obstacle.w + offset), z = other.z + dz * (other.d + offset);
          if (Math.abs(x - other.x) < other.w + offset && Math.abs(z - obstacle.z) < obstacle.d + offset) addCorner(x, z);
          const otherX = other.x + dx * (other.w + offset), otherZ = obstacle.z + dz * (obstacle.d + offset);
          if (Math.abs(otherX - obstacle.x) < obstacle.w + offset && Math.abs(otherZ - other.z) < other.d + offset) addCorner(otherX, otherZ);
        }
      }
    }
    const cost = nodes.map(() => Infinity), previous = [], visited = new Set();
    cost[0] = 0;
    while (visited.size < nodes.length) {
      let index = -1;
      for (let i = 0; i < nodes.length; i++) {
        if (!visited.has(i) && cost[i] < (cost[index] ?? Infinity)) index = i;
      }
      if (index < 0) return null;
      if (index === 1) {
        const route = [];
        for (let i = index; i !== 0; i = previous[i]) route.unshift(nodes[i]);
        return route;
      }
      visited.add(index);
      for (let i = 1; i < nodes.length; i++) {
        if (i === index || visited.has(i)) continue;
        const next = cost[index] + distance(nodes[index], nodes[i]);
        if (next >= cost[i] || !straight(nodes[index], nodes[i])) continue;
        cost[i] = next;
        previous[i] = index;
      }
    }
    return null;
  }

  return { clear, path };
}
