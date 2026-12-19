import * as THREE from "three";

export const palette = {
  white: new THREE.MeshStandardMaterial({ color: 0xe5dfd2, roughness: .31, metalness: .28 }),
  dark: new THREE.MeshStandardMaterial({ color: 0x262c32, roughness: .42, metalness: .37 }),
  metal: new THREE.MeshStandardMaterial({ color: 0x83949c, roughness: .3, metalness: .63 }),
  rubber: new THREE.MeshStandardMaterial({ color: 0x14181b, roughness: .81 }),
  orange: new THREE.MeshStandardMaterial({ color: 0xff6632, roughness: .4, metalness: .18 }),
  blue: new THREE.MeshStandardMaterial({ color: 0x526a7d, roughness: .42, metalness: .4 }),
  glass: new THREE.MeshStandardMaterial({ color: 0x172b3a, roughness: .14, metalness: .55 }),
  lamp: new THREE.MeshStandardMaterial({ color: 0xff974d, emissive: 0xff4e0b, emissiveIntensity: .7, roughness: .35 }),
  steel: new THREE.MeshStandardMaterial({ color: 0x454e53, roughness: .51, metalness: .47 })
};

const blockGeometry = new THREE.BoxGeometry(1, 1, 1);
const cylinders = new Map();
const plates = new Map();
const cableRuns = new Map();
const up = new THREE.Vector3(0, 1, 0);

function mesh(parent, geometry, material, x, y, z) {
  const object = new THREE.Mesh(geometry, material);
  object.position.set(x, y, z);
  object.castShadow = true;
  object.receiveShadow = true;
  parent.add(object);
  return object;
}

export function box(parent, material, w, h, d, x = 0, y = 0, z = 0) {
  const object = mesh(parent, blockGeometry, material, x, y, z);
  object.scale.set(w, h, d);
  return object;
}

export function cylinder(parent, material, radius, length, x = 0, y = 0, z = 0, segments = 32) {
  if (!cylinders.has(segments)) cylinders.set(segments, new THREE.CylinderGeometry(1, 1, 1, segments));
  const object = mesh(parent, cylinders.get(segments), material, x, y, z);
  object.scale.set(radius, length, radius);
  return object;
}

export function panel(parent, material, w, h, depth, x = 0, y = 0, z = 0) {
  const key = [w, h, depth].join(",");
  if (!plates.has(key)) {
    const cut = Math.min(w, h, depth) * .16;
    const a = w / 2 - cut, b = h / 2 - cut;
    const shape = new THREE.Shape().moveTo(-a, -b).lineTo(a, -b).lineTo(a, b).lineTo(-a, b).closePath();
    const geometry = new THREE.ExtrudeGeometry(shape, {
      depth: depth - 2 * cut, bevelEnabled: true, bevelSegments: 2,
      bevelSize: cut, bevelThickness: cut, steps: 1
    });
    geometry.center();
    plates.set(key, geometry);
  }
  return mesh(parent, plates.get(key), material, x, y, z);
}

export function group(parent, x = 0, y = 0, z = 0) {
  const object = new THREE.Group();
  object.position.set(x, y, z);
  parent.add(object);
  return object;
}

function pin(parent, radius, width, x, y, z) {
  const motor = cylinder(parent, palette.dark, radius, width, x, y, z);
  motor.rotation.x = Math.PI / 2;
  for (const sign of [-1, 1]) {
    const rim = cylinder(parent, palette.metal, radius * .78, .037, x, y, z + sign * width * .52);
    rim.rotation.x = Math.PI / 2;
    const cap = cylinder(parent, palette.blue, radius * .5, .045, x, y, z + sign * (width * .52 + .027), 18);
    cap.rotation.x = Math.PI / 2;
    for (let index = 0; index < 6; index++) {
      const angle = index * Math.PI / 3;
      const screw = cylinder(parent, palette.dark, radius * .07, .026, x + Math.cos(angle) * radius * .62,
        y + Math.sin(angle) * radius * .62, z + sign * (width * .52 + .026), 6);
      screw.rotation.x = Math.PI / 2;
    }
  }
}

function cable(parent, name, positions) {
  if (!cableRuns.has(name)) {
    const curve = new THREE.CatmullRomCurve3(positions.map((position) => new THREE.Vector3(...position)));
    cableRuns.set(name, new THREE.TubeGeometry(curve, 22, .043, 8, false));
  }
  return mesh(parent, cableRuns.get(name), palette.rubber, 0, 0, 0);
}

export function makeArm(parent) {
  const first = 1.73, second = 1.60, shoulderY = 1.05, toolLength = .43;
  cylinder(parent, palette.steel, .61, .17, 0, .09, 0, 12);
  cylinder(parent, palette.dark, .48, .56, 0, .40);
  cylinder(parent, palette.metal, .45, .1, 0, .64);
  for (let i = 0; i < 8; i++) {
    const angle = 2 * Math.PI * i / 8;
    cylinder(parent, palette.metal, .046, .044, Math.cos(angle) * .53, .188, Math.sin(angle) * .53, 6);
  }
  const base = group(parent, 0, shoulderY, 0);
  cylinder(base, palette.orange, .42, .08, 0, -.35);
  panel(base, palette.white, .8, .53, .81, 0, -.15);
  const shoulder = group(base);
  pin(shoulder, .36, .64, 0, 0, 0);
  panel(shoulder, palette.white, first - .32, .47, .56, first * .5);
  panel(shoulder, palette.dark, first * .61, .07, .39, first * .50, .243);
  box(shoulder, palette.orange, .42, .03, .25, first * .50, .282);
  cable(shoulder, "arm-upper", [[.12, -.19, .28], [.32, -.36, .32], [.64, -.31, .32], [1.19, -.31, .32], [1.46, -.22, .31], [1.64, -.09, .31]]);
  for (const x of [.50, .66, .82]) box(shoulder, palette.steel, .03, .053, .03, x, -.05, .285);
  const elbow = group(shoulder, first);
  pin(elbow, .275, .59, 0, 0, 0);
  panel(elbow, palette.white, second - .26, .35, .48, second * .5);
  panel(elbow, palette.blue, second * .58, .07, .32, second * .51, .178);
  cable(elbow, "arm-forearm", [[.10, .15, -.26], [.28, .25, -.25], [.88, .25, -.25], [1.29, .23, -.25], [1.51, .11, -.22]]);
  box(elbow, palette.lamp, .17, .034, .11, .43, .225);
  const wrist = group(elbow, second);
  pin(wrist, .18, .39, 0, 0, 0);
  cylinder(wrist, palette.metal, .16, .15, 0, -.14);
  panel(wrist, palette.dark, .46, .16, .34, 0, -.25);
  const fingers = [-1, 1].map((sign) => {
    const finger = group(wrist, sign * .23, -.32);
    panel(finger, palette.metal, .073, .20, .13, 0, -.047);
    box(finger, palette.rubber, .07, .075, .16, -sign * .035, -.115);
    return finger;
  });
  let opening = .245;
  const tool = new THREE.Vector3();

  function joints(reach, y) {
    const vertical = y + toolLength - shoulderY;
    const distance = Math.hypot(reach, vertical);
    const limited = Math.min(distance, first + second - .012);
    const r = reach * limited / distance, v = vertical * limited / distance;
    const bend = -Math.acos(THREE.MathUtils.clamp((r * r + v * v - first ** 2 - second ** 2) / (2 * first * second), -1, 1));
    const lift = Math.atan2(v, r) - Math.atan2(second * Math.sin(bend), first + second * Math.cos(bend));
    return { r, v, bend, lift };
  }

  return {
    tool,
    links(reach, y) {
      const { r, v, lift } = joints(reach, y);
      return [
        [0, shoulderY],
        [first * Math.cos(lift), shoulderY + first * Math.sin(lift)],
        [r, shoulderY + v],
        [r, shoulderY + v - toolLength]
      ];
    },
    pose(reach, y, yaw, gripping, dt = 0) {
      const { r, v, bend, lift } = joints(reach, y);
      base.rotation.y = yaw;
      shoulder.rotation.z = lift;
      elbow.rotation.z = bend;
      wrist.rotation.z = -lift - bend;
      opening = dt ? THREE.MathUtils.damp(opening, gripping ? .179 : .245, 21, dt) : gripping ? .179 : .245;
      fingers.forEach((finger, index) => { finger.position.x = index ? opening : -opening; });
      tool.set(r * Math.cos(yaw), shoulderY + v - toolLength, -r * Math.sin(yaw));
    }
  };
}

export function fitLink(object, start, end) {
  object.position.addVectors(start, end).multiplyScalar(.5);
  const direction = new THREE.Vector3().subVectors(end, start);
  object.scale.y = direction.length();
  object.quaternion.setFromUnitVectors(up, direction.normalize());
}

export function makeDog(parent, groundHeight) {
  const root = group(parent);
  const body = group(root);
  panel(body, palette.dark, .99, .32, 1.79, 0, 0, .01);
  panel(body, palette.white, .89, .25, 1.63, 0, .17);
  panel(body, palette.steel, .66, .13, .63, 0, .31, -.17);
  for (let index = 0; index < 6; index++) box(body, palette.rubber, .04, .02, .42, (index - 2.5) * .089, .382, -.16);
  box(body, palette.orange, .85, .045, 1.39, 0, .062);
  const head = group(body, 0, .07, .91);
  panel(head, palette.white, .67, .29, .35);
  panel(head, palette.glass, .54, .16, .075, 0, -.02, .182);
  for (const x of [-.17, 0, .17]) {
    const sensor = cylinder(head, palette.metal, .045, .018, x, -.018, .226, 20);
    sensor.rotation.x = Math.PI / 2;
    const lens = cylinder(head, palette.glass, .033, .023, x, -.018, .23, 20);
    lens.rotation.x = Math.PI / 2;
  }
  box(head, palette.lamp, .41, .025, .035, 0, .085, .19);
  cylinder(body, palette.dark, .145, .095, 0, .34, .50);
  cylinder(body, palette.metal, .14, .045, 0, .409, .50);
  const legs = [];
  for (const z of [.63, -.63]) {
    for (const x of [-.49, .49]) {
      const calf = box(root, palette.dark, .092, 1, .13);
      const shin = box(root, palette.metal, .058, 1, .095);
      const thigh = box(root, palette.white, .17, 1, .22);
      const hip = panel(root, palette.dark, .24, .3, .29);
      const knee = panel(root, palette.orange, .145, .18, .17);
      const foot = panel(root, palette.rubber, .15, .11, .2);
      legs.push({ x, z, hip, thigh, knee, calf, shin, foot, offset: x * z > 0 ? .5 : 0 });
    }
  }
  const footSpace = new THREE.Vector3(), hipSpace = new THREE.Vector3(), kneeSpace = new THREE.Vector3();
  let cycle = 0, movement = 0, walkingX = 0, walkingZ = 0;
  return {
    root,
    pose(x, z, yaw, velocity, turning, dt) {
      const moving = Math.min(1, Math.abs(velocity) * .9 + Math.abs(turning) * .45);
      movement = dt ? THREE.MathUtils.damp(movement, moving, 10, dt) : moving;
      cycle = (cycle + dt * (1.25 + movement * 1.1) * Math.min(movement * 2, 1)) % 1;
      walkingZ = dt ? THREE.MathUtils.damp(walkingZ, velocity, 10, dt) : velocity;
      walkingX = dt ? THREE.MathUtils.damp(walkingX, turning, 10, dt) : turning;
      root.position.set(x, 0, z);
      root.rotation.y = yaw;
      const front = groundHeight(x + Math.sin(yaw) * .59, z + Math.cos(yaw) * .59);
      const back = groundHeight(x - Math.sin(yaw) * .59, z - Math.cos(yaw) * .59);
      body.position.y = (front + back) / 2 + .97 + Math.sin(cycle * 4 * Math.PI) * .022 * movement;
      body.rotation.x = -Math.atan2(front - back, 1.18);
      body.rotation.z = Math.sin(cycle * Math.PI * 2) * .05 * movement;
      head.rotation.x = -.12 - body.rotation.x * .57;
      for (const leg of legs) {
        const phase = (cycle + leg.offset) % 1;
        const stance = .62;
        const swing = Math.max(0, (phase - stance) / (1 - stance));
        const stride = phase < stance ? .5 - phase / stance : -.5 + swing * swing * (3 - 2 * swing);
        const dz = stride * (walkingZ * .54 - walkingX * leg.x * .35);
        const dx = stride * walkingX * leg.z * .4;
        footSpace.set(leg.x + dx, 0, leg.z + dz);
        const cosine = Math.cos(yaw), sine = Math.sin(yaw);
        const worldX = x + footSpace.x * cosine + footSpace.z * sine;
        const worldZ = z - footSpace.x * sine + footSpace.z * cosine;
        footSpace.y = groundHeight(worldX, worldZ) + .063 + Math.sin(swing * Math.PI) * .24 * movement;
        hipSpace.set(leg.x, -.04, leg.z).applyEuler(body.rotation).add(body.position);
        const mid = kneeSpace.addVectors(hipSpace, footSpace).multiplyScalar(.5);
        const length = hipSpace.distanceTo(footSpace) / 2;
        mid.z += Math.sign(-leg.z) * Math.sqrt(Math.max(.036, .551 ** 2 - length ** 2));
        leg.hip.position.copy(hipSpace);
        leg.knee.position.copy(mid);
        leg.foot.position.copy(footSpace);
        fitLink(leg.thigh, hipSpace, mid);
        fitLink(leg.calf, mid, footSpace);
        fitLink(leg.shin, mid.clone().add(new THREE.Vector3(.058, 0, 0)), footSpace.clone().add(new THREE.Vector3(.058, 0, 0)));
      }
    }
  };
}

export function makePart(parent, type, isReject) {
  const part = group(parent);
  const material = isReject ? palette.orange : palette.blue;
  if (type === "assembly") {
    cylinder(part, palette.metal, .182, .21, 0, 0);
    cylinder(part, material, .235, .09, 0, .065, 0, 12);
    cylinder(part, palette.dark, .081, .023, 0, .12);
  } else {
    panel(part, palette.metal, .4, .19, .39);
    box(part, material, .26, .028, .245, 0, .107);
    for (const x of [-.14, .14]) for (const z of [-.133, .133]) cylinder(part, palette.dark, .027, .019, x, .101, z, 12);
  }
  return part;
}

export function floorMarker(parent, x, y, z, color = 0xff7435, radius = .31) {
  const geometry = new THREE.RingGeometry(radius * .86, radius, 32);
  const material = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: .8, side: THREE.DoubleSide });
  const marker = mesh(parent, geometry, material, x, y + .016, z);
  marker.rotation.x = -Math.PI / 2;
  marker.castShadow = false;
  marker.receiveShadow = false;
  return marker;
}

export function disposeMarkers(scene) {
  scene.traverse((object) => {
    if (object.geometry?.type === "RingGeometry") {
      object.geometry.dispose();
      object.material.dispose();
    }
  });
}
