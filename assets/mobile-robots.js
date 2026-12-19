import * as THREE from "three";
import { box, cylinder, fitLink, group, panel, palette as p } from "./simulation-models.js";

export const mobileRobots = ["humanoid", "amr", "drone", "rover"];

function axle(parent, material, radius, x, y, z, width) {
  const wheel = cylinder(parent, material, radius, width, x, y, z, 24);
  wheel.rotation.z = Math.PI / 2;
  return wheel;
}

export function makeAMR(parent) {
  const root = group(parent);
  panel(root, p.rubber, 1.29, .23, 1.63, 0, .185);
  panel(root, p.white, 1.26, .29, 1.57, 0, .38);
  box(root, p.dark, 1.06, .038, 1.32, 0, .535);
  const wheels = [];
  for (const side of [-1, 1]) {
    for (const z of [-.49, .49]) {
      const wheel = group(root, side * .57, .17, z);
      axle(wheel, p.rubber, .178, 0, 0, 0, .16);
      axle(wheel, p.metal, .117, side * .091, 0, 0, .04);
      box(wheel, p.dark, .052, .19, .026, side * .114, 0, 0);
      wheels.push(wheel);
      box(root, p.lamp, .040, .039, .23, side * .632, .403, z);
    }
    box(root, p.glass, .31, .091, .042, 0, .373, side * .78);
    box(root, p.lamp, .81, .029, .03, 0, .287, side * .794);
  }
  const cargo = group(root, 0, .552, -.045);
  panel(cargo, p.blue, .82, .27, .93, 0, .14);
  box(cargo, p.dark, .83, .043, .94, 0, .289);
  for (const side of [-1, 1]) {
    box(cargo, p.metal, .034, .037, .93, side * .408, .292);
    for (const z of [-.33, -.11, .11, .33]) box(cargo, p.steel, .038, .23, .045, side * .418, .14, z);
  }
  cargo.visible = false;
  return {
    root,
    mount: new THREE.Vector3(0, .637, 0),
    cargo,
    pose(state, dt) {
      root.position.set(state.x, 0, state.z);
      root.rotation.y = state.yaw;
      wheels.forEach((wheel) => { wheel.rotation.x += (state.velocity + Math.sign(wheel.position.x) * state.turning * .56) * dt / .18; });
    }
  };
}

export function makeRover(parent) {
  const root = group(parent);
  panel(root, p.dark, 1.06, .26, 1.37, 0, .29);
  panel(root, p.white, .99, .26, 1.34, 0, .50);
  box(root, p.blue, .79, .05, .78, 0, .657, -.13);
  box(root, p.glass, .59, .10, .037, 0, .463, .686);
  for (const x of [-.37, .37]) box(root, p.lamp, .098, .047, .04, x, .44, .69);
  const trackGroups = [-1, 1].map((side) => {
    const track = group(root, side * .625, .215);
    box(track, p.rubber, .22, .155, 1.09);
    for (const z of [-.53, .53]) axle(track, p.rubber, .207, 0, 0, z, .26);
    for (const z of [-.52, -.27, 0, .27, .52]) axle(track, p.steel, .124, side * .138, 0, z, .031);
    const cleats = Array.from({ length: 34 }, () => box(track, p.dark, .273, .039, .080));
    return { cleats, travel: 0, side };
  });
  cylinder(root, p.dark, .16, .19, 0, .70, .27);
  cylinder(root, p.metal, .081, .27, 0, .87, .27);
  cylinder(root, p.orange, .095, .047, 0, .97, .27);
  const head = group(root, 0, 1.085, .27);
  panel(head, p.white, .43, .25, .34);
  panel(head, p.glass, .35, .15, .037, 0, 0, .175);
  box(head, p.lamp, .06, .054, .038, -.095, 0, .194);
  const straight = 1.06, radius = .212, curve = Math.PI * radius, loop = 2 * (straight + curve);
  return {
    root,
    pose(state, dt) {
      root.position.set(state.x, 0, state.z);
      root.rotation.y = state.yaw;
      head.rotation.y = Math.sin(state.clock * 2.6) * (state.working ? .68 : .15);
      for (const track of trackGroups) {
        track.travel = THREE.MathUtils.euclideanModulo(track.travel + (state.velocity + track.side * state.turning * .62) * dt, loop);
        track.cleats.forEach((cleat, index) => {
          const u = (index * loop / track.cleats.length + track.travel) % loop;
          let y, z, angle;
          if (u < straight) { y = radius; z = u - straight / 2; angle = 0; }
          else if (u < straight + curve) {
            angle = (u - straight) / radius;
            y = radius * Math.cos(angle); z = straight / 2 + radius * Math.sin(angle);
          } else if (u < straight * 2 + curve) {
            y = -radius; z = 1.5 * straight + curve - u; angle = Math.PI;
          } else {
            angle = Math.PI + (u - 2 * straight - curve) / radius;
            y = radius * Math.cos(angle); z = -straight / 2 + radius * Math.sin(angle);
          }
          cleat.position.set(0, y, z);
          cleat.rotation.x = angle;
        });
      }
    }
  };
}

export function makeDrone(parent) {
  const root = group(parent);
  const body = group(root);
  panel(body, p.white, .61, .24, .78, 0, .05);
  panel(body, p.dark, .57, .15, .73, 0, -.082);
  box(body, p.blue, .25, .034, .41, 0, .187, -.08);
  box(body, p.lamp, .39, .032, .035, 0, .065, .401);
  const rotors = [];
  for (const x of [-.64, .64]) for (const z of [-.66, .66]) {
    const start = new THREE.Vector3(Math.sign(x) * .2, .025, Math.sign(z) * .23);
    const tip = new THREE.Vector3(x, .055, z);
    const support = cylinder(body, p.dark, .063, 1);
    fitLink(support, start, tip);
    cylinder(body, p.metal, .112, .16, x, .085, z, 28);
    cylinder(body, p.orange, .10, .028, x, .16, z, 28);
    const prop = group(body, x, .201, z);
    box(prop, p.rubber, .73, .024, .102);
    for (const side of [-1, 1]) box(prop, p.orange, .087, .027, .108, side * .319);
    const blur = cylinder(prop, new THREE.MeshStandardMaterial({ color: 0x85939a, transparent: true, opacity: .13, depthWrite: false }), .355, .016, 0, .008);
    blur.castShadow = false;
    rotors.push({ prop, blur, spin: x * z > 0 ? 1 : -1 });
  }
  for (const side of [-1, 1]) {
    for (const z of [-.27, .27]) box(body, p.dark, .045, .27, .050, side * .245, -.184, z);
    box(body, p.rubber, .060, .044, .72, side * .245, -.325);
  }
  const gimbal = group(body, 0, -.172, .322);
  panel(gimbal, p.dark, .24, .165, .2);
  panel(gimbal, p.glass, .144, .099, .037, 0, 0, .111);
  return {
    root,
    pose(state, dt) {
      const airborne = state.height > .38;
      root.position.set(state.x, state.height + (airborne ? Math.sin(state.clock * 7) * .024 : 0), state.z);
      root.rotation.y = state.yaw;
      body.rotation.x = THREE.MathUtils.damp(body.rotation.x, state.velocity * .13, 6, dt);
      body.rotation.z = THREE.MathUtils.damp(body.rotation.z, -state.turning * .11, 6, dt);
      gimbal.rotation.x = state.working ? -.37 : -.13 - body.rotation.x;
      for (const { prop, blur, spin } of rotors) {
        prop.rotation.y += dt * (airborne ? 42 : 6) * spin;
        blur.visible = airborne;
      }
    }
  };
}

export function makeHumanoid(parent) {
  const root = group(parent);
  const body = group(root);
  panel(body, p.dark, .56, .29, .36, 0, 0);
  panel(body, p.white, .72, .51, .38, 0, .39);
  panel(body, p.dark, .50, .096, .32, 0, .11);
  box(body, p.orange, .23, .033, .025, 0, .49, .198);
  cylinder(body, p.metal, .086, .15, 0, .695);
  const head = group(body, 0, .87, .026);
  panel(head, p.white, .33, .31, .30);
  panel(head, p.glass, .27, .142, .068, 0, .01, .149);
  box(head, p.lamp, .163, .022, .015, 0, .026, .185);
  const legs = [-1, 1].map((side) => ({
    side, thigh: box(root, p.white, .20, 1, .23), shin: box(root, p.white, .145, 1, .18),
    knee: panel(root, p.dark, .19, .17, .18), foot: panel(root, p.dark, .191, .112, .36)
  }));
  const arms = [-1, 1].map((side) => {
    const shoulder = group(body, side * .421, .49);
    panel(shoulder, p.dark, .21, .22, .21);
    panel(shoulder, p.white, .18, .32, .20, 0, -.20);
    const elbow = group(shoulder, 0, -.392);
    panel(elbow, p.dark, .135, .16, .155);
    panel(elbow, p.white, .155, .28, .17, 0, -.164);
    panel(elbow, p.rubber, .13, .16, .1, 0, -.343);
    return { side, shoulder, elbow };
  });
  let cycle = 0;
  const handover = group(body, 0, -.035, .49);
  panel(handover, p.blue, .41, .23, .32, 0, 0);
  box(handover, p.metal, .42, .036, .33, 0, .12);
  handover.visible = false;
  return {
    root,
    cargo: handover,
    pose(state, dt) {
      const effort = Math.min(1, Math.abs(state.velocity) + Math.abs(state.turning) * .24);
      cycle = (cycle + dt * effort * 1.8) % 1;
      root.position.set(state.x, 0, state.z);
      root.rotation.y = state.yaw;
      body.position.y = .96 + Math.sin(cycle * Math.PI * 4) * effort * .031;
      body.rotation.z = Math.sin(cycle * Math.PI * 2) * effort * .053;
      head.rotation.y = state.working ? Math.sin(state.clock * 2.9) * .36 : 0;
      for (const leg of legs) {
        const stride = (cycle + (leg.side > 0 ? .5 : 0)) % 1;
        const swing = Math.max(0, (stride - .59) / .41);
        const footZ = (stride < .59 ? .5 - stride / .59 : -.5 + swing * swing * (3 - 2 * swing)) * state.velocity * .62;
        const x = leg.side * .195;
        const hip = new THREE.Vector3(x, body.position.y, 0);
        const foot = new THREE.Vector3(x, .118 + Math.sin(swing * Math.PI) * .23 * effort, footZ);
        const knee = new THREE.Vector3().addVectors(hip, foot).multiplyScalar(.5);
        knee.z += Math.sqrt(Math.max(.012, .47 ** 2 - (hip.distanceTo(foot) / 2) ** 2));
        fitLink(leg.thigh, hip, knee);
        fitLink(leg.shin, knee, foot);
        leg.knee.position.copy(knee);
        leg.foot.position.copy(foot).add(new THREE.Vector3(0, -.055, .072));
      }
      for (const arm of arms) {
        const working = handover.visible || state.working;
        const swing = Math.sin(cycle * Math.PI * 2) * arm.side * effort * .43;
        arm.shoulder.rotation.x = THREE.MathUtils.damp(arm.shoulder.rotation.x, working ? -.52 : swing, 10, dt);
        arm.elbow.rotation.x = THREE.MathUtils.damp(arm.elbow.rotation.x, working ? -1.23 : -.23, 10, dt);
      }
    }
  };
}

export const mobileModels = { humanoid: makeHumanoid, amr: makeAMR, drone: makeDrone, rover: makeRover };
