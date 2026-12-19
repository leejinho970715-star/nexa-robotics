import * as THREE from "three";
import { box, cylinder, floorMarker, makeArm, makeDog, makePart, palette } from "./simulation-models.js";
import { addTravelObstacle, travelSpace } from "./travel-space.js";

const surface = new THREE.MeshStandardMaterial({ color: 0x363e43, roughness: .75 });
const wall = new THREE.MeshStandardMaterial({ color: 0x4b5862, roughness: .75 });
const stripe = new THREE.MeshStandardMaterial({ color: 0xfa9b3b, roughness: .65 });
const conveyor = new THREE.MeshStandardMaterial({ color: 0x0d161d, roughness: .67 });
const blueLight = new THREE.MeshStandardMaterial({ color: 0x5fddff, emissive: 0x2eafff, emissiveIntensity: 1.1 });
const greenLight = new THREE.MeshStandardMaterial({ color: 0x59dda4, emissive: 0x2dd991, emissiveIntensity: .8 });

export const scenarios = {
  sort: { title: "부품 이송·분류", robot: "arm", description: "컨베이어에서 부품을 집어 색상에 따라 지정된 트레이에 옮깁니다.", stage: "생산 셀", goals: 4 },
  assembly: { title: "정밀 조립", robot: "arm", description: "금속 부품의 축을 지그에 맞춰 삽입합니다. 접근과 삽입의 속도 차이를 확인해 보세요.", stage: "조립 셀", goals: 3 },
  vision: { title: "비전 검사", robot: "arm", description: "검사 위치에서 가상 광학 센서로 부품을 판독한 뒤 합격품과 불합격품을 분리합니다.", stage: "검사 셀", goals: 4 },
  patrol: { title: "설비 순회 점검", robot: "dog", description: "작업장 통로를 걸으며 지정된 설비 앞에서 정지하고 카메라로 상태를 점검합니다.", stage: "설비 점검 구역", goals: 3 },
  terrain: { title: "경사로 주행", robot: "dog", description: "경사로를 올라 플랫폼을 지나고, 하강 구간에서 발 높이와 몸체 기울기의 변화를 확인하세요.", stage: "보행 시험 구역", goals: 3 },
  thermal: { title: "열화상 점검", robot: "dog", description: "설비 앞에서 가상 열화상 센서를 작동시켜 온도와 판정을 확인합니다.", stage: "열화상 점검 구역", goals: 3 }
};

export function factory(scene, isArm) {
  const ground = box(scene, surface, 23, .16, 23, 0, -.09, 0);
  ground.castShadow = false;
  const grid = new THREE.GridHelper(22, 22, 0x88949a, 0x5a6469);
  grid.material.transparent = true;
  grid.material.opacity = .28;
  grid.position.y = .004;
  scene.add(grid);
  for (const side of [-1, 1]) {
    for (let i = -4; i <= 4; i++) {
      box(scene, stripe, .055, .009, .54, side * (isArm ? 3.8 : 4.8), .011, i * .9);
      box(scene, stripe, .54, .009, .055, i * .9, .011, side * (isArm ? 2.9 : 4.3));
    }
  }
  for (let i = -3; i <= 3; i++) {
    const x = i * 2.5;
    box(scene, wall, 2.48, 3.6, .16, x, 1.79, -6.35);
    box(scene, palette.steel, .16, 3.7, .24, x - 1.23, 1.83, -6.23);
    box(scene, palette.blue, 2.07, .74, .025, x, 2.67, -6.25);
    box(scene, palette.steel, 2.26, .048, .22, x, 2.20, -6.20);
  }
  for (const x of [-4.4, 0, 4.4]) {
    box(scene, palette.dark, 1.43, .91, .63, x, .50, -5.35);
    box(scene, palette.metal, 1.48, .055, .68, x, .98, -5.35);
    box(scene, palette.blue, .57, .51, .03, x - .37, .49, -5.018);
    box(scene, blueLight, .17, .034, .036, x + .42, .73, -5.017);
    addTravelObstacle(scene, x, -5.33, 1.48, .72, 0, 1.01);
  }
  addTravelObstacle(scene, 0, -6.28, 17.55, .33, 0, 3.65);
}

export function table(scene, x, z, w, depth, material = palette.steel) {
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    box(scene, palette.metal, .093, .88, .093, x + sx * (w / 2 - .12), .44, z + sz * (depth / 2 - .12));
    box(scene, palette.rubber, .154, .04, .154, x + sx * (w / 2 - .12), .038, z + sz * (depth / 2 - .12));
  }
  box(scene, palette.dark, w * .84, .061, depth * .77, x, .28, z);
  box(scene, material, w, .14, depth, x, .92, z);
  addTravelObstacle(scene, x, z, w, depth, 0, 1.19);
}

function tray(scene, x, z, width, depth, color) {
  box(scene, palette.dark, width, .045, depth, x, 1.026, z);
  for (const side of [-1, 1]) {
    box(scene, color, .053, .11, depth, x + side * width / 2, 1.072, z);
    box(scene, color, width, .11, .054, x, 1.072, z + side * depth / 2);
  }
}

export function armCell(scene, id) {
  factory(scene, true);
  const arm = makeArm(scene);
  table(scene, -2.17, .83, 1.15, 2.09, conveyor);
  for (let index = 0; index < 17; index++) {
    const roller = cylinder(scene, index % 3 === 0 ? palette.metal : palette.steel,
      .038, .98, -2.17, .997, -.15 + index * .12, 12);
    roller.rotation.z = Math.PI / 2;
  }
  for (const side of [-1, 1]) box(scene, palette.metal, .056, .12, 2.10, -2.17 + side * .57, 1.014, .83);
  table(scene, 2.06, .79, 1.46, 2.15);
  if (id === "assembly") {
    for (let index = 0; index < 3; index++) {
      const z = .13 + index * .61;
      box(scene, palette.dark, .64, .07, .48, 2.02, 1.03, z);
      box(scene, palette.metal, .11, .11, .35, 1.81, 1.105, z);
      box(scene, palette.metal, .11, .11, .35, 2.23, 1.105, z);
      floorMarker(scene, 2.02, 1.065, z, 0xfdac5d, .19);
    }
  } else {
    tray(scene, 2.06, .28, .91, .87, palette.blue);
    tray(scene, 2.06, 1.29, .91, .79, palette.orange);
  }
  let scanner;
  if (id === "vision") {
    table(scene, .02, -2.05, 1.8, .92);
    for (const x of [-.75, .75]) box(scene, palette.metal, .13, 1.03, .14, x, 1.50, -2.11);
    box(scene, palette.dark, 1.72, .20, .35, 0, 2.04, -2.11);
    box(scene, blueLight, .66, .027, .075, 0, 1.931, -1.97);
    scanner = floorMarker(scene, 0, 1.0, -2.04, 0x77dfff, .39);
    scanner.visible = false;
  }
  const items = Array.from({ length: scenarios[id].goals }, (_, index) => {
    const rejected = id === "vision" ? index === 1 : index % 2 === 1;
    const source = new THREE.Vector3(-2.17, 1.132, .08 + index * .49);
    const target = new THREE.Vector3(2.02, id === "assembly" ? 1.176 : 1.16,
      id === "assembly" ? .13 + index * .61 : (rejected ? 1.32 : .23) + (index > 1 ? .21 : -.18));
    const part = makePart(scene, id, rejected);
    part.position.copy(source);
    return { part, source, target, rejected, complete: false, falling: false };
  });
  return { arm, items, scanner };
}

function rampProfile(z) {
  if (z < -2.25 || z > 2.45) return 0;
  if (z < -.75) return (z + 2.25) * .44;
  if (z <= .95) return .66;
  return (2.45 - z) * .44;
}

export function dogCourse(scene, id) {
  factory(scene, false);
  const terrain = id === "terrain";
  const ground = (x, z) => terrain && Math.abs(x) <= 1.16 ? rampProfile(z) : 0;
  if (terrain) {
    for (const [start, end] of [[-2.25, -.75], [-.75, .95], [.95, 2.45]]) {
      const rise = rampProfile(end) - rampProfile(start);
      for (let index = 0; index < 2; index++) {
        const strip = box(scene, index ? palette.steel : palette.blue, 2.31 - index * .18, .10,
          Math.hypot(end - start, rise) + .019, 0, (rampProfile(start) + rampProfile(end)) / 2 - .066 + index * .01, (start + end) / 2);
        strip.rotation.x = -Math.atan2(rise, end - start);
      }
    }
    for (const z of [-.68, -.35, -.02, .31, .64]) {
      box(scene, stripe, .075, .014, .19, -1.08, .663, z);
      box(scene, stripe, .075, .014, .19, 1.08, .663, z);
    }
  }
  const stations = terrain ? [[0, -1.7], [0, .1], [0, 2.9]] : [[-2.68, -.66], [.10, 2.34], [2.72, -.7]];
  const equipment = terrain ? [] : [[-4.22, -.66], [.1, 4.12], [4.22, -.7]];
  for (const [x, z] of equipment) {
    box(scene, palette.dark, 1, 1.35, .89, x, .675, z);
    box(scene, palette.metal, 1.05, .08, .94, x, 1.38, z);
    box(scene, palette.blue, .73, .86, .039, x, .70, z + .454);
    for (let i = 0; i < 5; i++) box(scene, palette.rubber, .5, .033, .035, x, .43 + i * .075, z + .483);
    box(scene, id === "thermal" ? palette.lamp : greenLight, .28, .095, .046, x, 1.14, z + .476);
    addTravelObstacle(scene, x, z + .025, 1.05, .99, 0, 1.43);
  }
  const markers = stations.map(([x, z]) => floorMarker(scene, x, ground(x, z), z, 0xff7a32, .47));
  const dog = makeDog(scene, ground);
  return {
    dog, markers, stations, ground,
    space: travelSpace(scene, "dog"),
    home: terrain ? [0, -3.62] : [-2.92, -3.28]
  };
}
