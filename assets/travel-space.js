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

export function addTravelObstacle(world, x, z, width, depth, bottom, top) {
  if (!byWorld.has(world)) byWorld.set(world, []);
  const obstacle = { x, z, w: width / 2, d: depth / 2, bottom, top };
  byWorld.get(world).push(obstacle);
  return obstacle;
}

function facingBox(x, z, yaw, a, b, obstacle) {
  const c = Math.cos(yaw), s = Math.sin(yaw);
  const ac = Math.abs(c), as = Math.abs(s);
  const dx = obstacle.x - x, dz = obstacle.z - z;
  const w = obstacle.w + clearance, d = obstacle.d + clearance;
  // Separating axes of the stationary obstacle and of the rotating chassis.
  return Math.abs(dx) < w + a * ac + b * as &&
    Math.abs(dz) < d + a * as + b * ac &&
    Math.abs(dx * c - dz * s) < a + w * ac + d * as &&
    Math.abs(dx * s + dz * c) < b + w * as + d * ac;
}

function segmentHitsBox(from, to, obstacle, c, s, a, b) {
  const w = obstacle.w + .055, d = obstacle.d + .055;
  const ac = Math.abs(c), as = Math.abs(s);
  const axes = [
    [1, 0, w + a * ac + b * as],
    [0, 1, d + a * as + b * ac],
    [c, -s, a + w * ac + d * as],
    [s, c, b + w * as + d * ac]
  ];
  let near = 0, far = 1;
  for (const [x, z, halfWidth] of axes) {
    const start = (from.x - obstacle.x) * x + (from.z - obstacle.z) * z;
    const delta = (to.x - from.x) * x + (to.z - from.z) * z;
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
    return !obstacles.some((obstacle) => coversHeight(obstacle, height) && facingBox(x, z, yaw, a, b, obstacle));
  }

  function path(from, target, height, limit) {
    const blockers = obstacles.filter((obstacle) => coversHeight(obstacle, height));
    const straight = (start, end) => {
      const yaw = Math.atan2(end.x - start.x, end.z - start.z);
      const c = Math.cos(yaw), s = Math.sin(yaw);
      return !blockers.some((obstacle) => segmentHitsBox(start, end, obstacle, c, s, a, b));
    };
    if (straight(from, target)) return [target];

    // Corners around an inflated obstacle leave space for a turn at the waypoint.
    const nodes = [from, target];
    const offset = radius + .22;
    for (const obstacle of blockers) {
      for (const dx of [-1, 1]) for (const dz of [-1, 1]) {
        const x = obstacle.x + dx * (obstacle.w + offset);
        const z = obstacle.z + dz * (obstacle.d + offset);
        const insideAnother = blockers.some((item) => Math.abs(item.x - x) < item.w + radius + .055 && Math.abs(item.z - z) < item.d + radius + .055);
        if (Math.abs(x) < limit && Math.abs(z) < limit && !insideAnother) nodes.push({ x, z });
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
