/*
 * Original kid-hero, armored bruiser, and cartoon bomb for a THREE scene.
 * Classic script. Expects a global THREE. No imports.
 * Public API: window.GameCharacters
 */
(function () {
  'use strict';

  var materialCache = {};

  function makeMaterial(color, style, unique) {
    var key = String(color) + '|' + style;
    if (!unique && materialCache[key]) return materialCache[key];

    var params = { color: color, roughness: 0.7, metalness: 0.02 };
    if (style === 'armor') {
      params.roughness = 0.4;
      params.metalness = 0.42;
    } else if (style === 'glow') {
      params.roughness = 0.28;
      params.metalness = 0;
      params.emissive = color;
      params.emissiveIntensity = 0.55;
    } else if (style === 'lens') {
      params.roughness = 0.16;
      params.metalness = 0;
      params.emissive = 0xffffff;
      params.emissiveIntensity = 0.42;
    } else if (style === 'flat') {
      params.roughness = 0.9;
      params.metalness = 0;
    } else if (style === 'spark') {
      params.roughness = 0.32;
      params.metalness = 0;
      params.emissive = 0xffb020;
      params.emissiveIntensity = 0.2;
    }

    var mat;
    if (typeof THREE.MeshStandardMaterial === 'function') {
      mat = new THREE.MeshStandardMaterial(params);
    } else if (typeof THREE.MeshLambertMaterial === 'function') {
      mat = new THREE.MeshLambertMaterial({
        color: color,
        emissive: params.emissive || 0x000000
      });
    } else {
      mat = new THREE.MeshBasicMaterial({ color: color });
    }

    if (!unique) materialCache[key] = mat;
    return mat;
  }

  function makeMesh(geometry, color, style) {
    var mesh = new THREE.Mesh(geometry, makeMaterial(color, style || 'cloth'));
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return mesh;
  }

  function box(w, h, d, color, style) {
    return makeMesh(new THREE.BoxGeometry(w, h, d), color, style);
  }

  function sphere(radius, color, style) {
    return makeMesh(new THREE.SphereGeometry(radius, 16, 12), color, style);
  }

  function capsuleGeometry(radius, length) {
    if (typeof THREE.CapsuleGeometry === 'function') {
      return new THREE.CapsuleGeometry(radius, Math.max(length, 0.001), 4, 10);
    }
    return null;
  }

  function cylinderGeometry(radiusTop, radiusBottom, height) {
    if (typeof THREE.CylinderGeometry === 'function') {
      return new THREE.CylinderGeometry(radiusTop, radiusBottom, height, 10);
    }
    return null;
  }

  function coneGeometry(radius, height) {
    if (typeof THREE.ConeGeometry === 'function') {
      return new THREE.ConeGeometry(radius, height, 14);
    }
    return null;
  }

  // Limbs prefer capsules, then cylinder-plus-spheres, then a box.
  function addLimbSegment(parent, radius, length, color, style, y) {
    var geo = capsuleGeometry(radius, length);
    if (geo) {
      var capsule = makeMesh(geo, color, style);
      capsule.position.y = y;
      parent.add(capsule);
      return;
    }

    var cyl = cylinderGeometry(radius, radius, length);
    if (cyl && typeof THREE.SphereGeometry === 'function') {
      var tube = makeMesh(cyl, color, style);
      tube.position.y = y;
      parent.add(tube);
      var capA = sphere(radius, color, style);
      capA.position.y = y + length / 2;
      parent.add(capA);
      var capB = sphere(radius, color, style);
      capB.position.y = y - length / 2;
      parent.add(capB);
      return;
    }

    var fallback = box(radius * 2, length + radius * 2, radius * 2, color, style);
    fallback.position.y = y;
    parent.add(fallback);
  }

  function pivot(name, x, y, z) {
    var group = new THREE.Group();
    group.name = name;
    group.position.set(x || 0, y || 0, z || 0);
    return group;
  }

  function remember(obj) {
    obj.userData.rest = {
      px: obj.position.x,
      py: obj.position.y,
      pz: obj.position.z,
      sx: obj.scale.x,
      sy: obj.scale.y,
      sz: obj.scale.z
    };
    return obj;
  }

  function rememberNamed(root, names) {
    for (var i = 0; i < names.length; i++) {
      var obj = root.getObjectByName(names[i]);
      if (obj) remember(obj);
    }
  }

  // Thin box whose long axis runs from (ax, ay) to (bx, by).
  function boxBetween(parent, ax, ay, bx, by, z, thickness, depth, color, style) {
    var dx = bx - ax;
    var dy = by - ay;
    var len = Math.sqrt(dx * dx + dy * dy) || 0.001;
    var plate = box(thickness, len, depth, color, style);
    plate.position.set((ax + bx) / 2, (ay + by) / 2, z);
    plate.rotation.z = Math.atan2(-dx / len, dy / len);
    parent.add(plate);
    return plate;
  }

  function addLightningBolt(torso) {
    var z = 0.125;
    boxBetween(torso, 0.01, 0.42, 0.08, 0.33, z, 0.042, 0.02, 0xffd400, 'glow');
    boxBetween(torso, 0.08, 0.33, -0.055, 0.285, z, 0.038, 0.02, 0xffe14a, 'glow');
    boxBetween(torso, -0.055, 0.285, 0.02, 0.175, z, 0.038, 0.02, 0xffd400, 'glow');
  }

  function buildWebJack() {
    var SKIN = 0x6b3e26;
    var SKIN_DEEP = 0x4a2a16;
    var JEANS = 0x243e86;
    var VEST = 0x1a1a1a;
    var TANK = 0xf4f0e6;
    var SNEAKER = 0xf7f7f5;
    var GOLD = 0xe2b43a;

    var hero = new THREE.Group();
    hero.name = 'webJack';

    var hip = pivot('hip', 0, 0.54, 0);
    var pelvis = box(0.3, 0.12, 0.18, JEANS, 'cloth');
    pelvis.position.y = 0.02;
    hip.add(pelvis);

    function addLeg(name, x) {
      var leg = pivot(name, x, -0.02, 0);
      addLimbSegment(leg, 0.085, 0.18, JEANS, 'cloth', -0.14);
      addLimbSegment(leg, 0.07, 0.15, JEANS, 'cloth', -0.34);
      var boot = box(0.14, 0.07, 0.22, SNEAKER, 'cloth');
      boot.position.set(0, -0.48, 0.04);
      leg.add(boot);
      var sole = box(0.14, 0.025, 0.22, VEST, 'cloth');
      sole.position.set(0, -0.52, 0.04);
      leg.add(sole);
      hip.add(leg);
      return leg;
    }

    addLeg('legL', 0.1);
    addLeg('legR', -0.1);

    var torso = pivot('torso', 0, 0.12, 0);
    var chest = box(0.42, 0.28, 0.22, TANK, 'cloth');
    chest.position.y = 0.28;
    torso.add(chest);
    var vest = box(0.46, 0.22, 0.24, VEST, 'cloth');
    vest.position.y = 0.18;
    torso.add(vest);

    var belt = box(0.4, 0.06, 0.22, VEST, 'cloth');
    belt.position.y = 0.04;
    torso.add(belt);
    var buckle = box(0.07, 0.045, 0.02, GOLD, 'glow');
    buckle.position.set(0, 0.04, 0.12);
    torso.add(buckle);

    var belly = pivot('belly', 0, 0.1, 0.12);
    var puff = sphere(0.11, SKIN, 'cloth');
    puff.scale.set(1.2, 0.55, 0.5);
    belly.add(puff);
    torso.add(belly);

    var chainGeo = typeof THREE.TorusGeometry === 'function'
      ? new THREE.TorusGeometry(0.13, 0.012, 6, 12)
      : new THREE.BoxGeometry(0.22, 0.02, 0.02);
    var chain = new THREE.Mesh(chainGeo, makeMaterial(GOLD, 'glow', true));
    chain.rotation.x = Math.PI / 2;
    chain.position.set(0, 0.4, -0.08);
    torso.add(chain);

    var head = pivot('head', 0, 0.46, 0);
    var skull = sphere(0.155, SKIN, 'cloth');
    skull.position.y = 0.16;
    head.add(skull);

    var beard = box(0.12, 0.05, 0.04, SKIN_DEEP, 'cloth');
    beard.position.set(0, 0.07, -0.13);
    head.add(beard);
    var grin = box(0.09, 0.028, 0.02, 0x3a2416, 'flat');
    grin.position.set(0, 0.09, -0.16);
    head.add(grin);
    var nose = box(0.05, 0.045, 0.06, SKIN, 'cloth');
    nose.position.set(0, 0.15, -0.175);
    head.add(nose);

    var shade = box(0.17, 0.035, 0.045, VEST, 'cloth');
    shade.position.set(0, 0.2, -0.15);
    head.add(shade);

    var earL = sphere(0.04, SKIN_DEEP, 'cloth');
    earL.position.set(0.15, 0.17, 0);
    head.add(earL);
    var earR = sphere(0.04, SKIN_DEEP, 'cloth');
    earR.position.set(-0.15, 0.17, 0);
    head.add(earR);

    torso.add(head);

    function addArm(name, x) {
      var arm = pivot(name, x, 0.38, 0);
      addLimbSegment(arm, 0.07, 0.15, SKIN, 'cloth', -0.12);
      addLimbSegment(arm, 0.06, 0.13, SKIN_DEEP, 'cloth', -0.28);
      var hand = sphere(0.055, SKIN, 'cloth');
      hand.position.y = -0.4;
      arm.add(hand);
      torso.add(arm);
      return arm;
    }

    addArm('armL', 0.24);
    addArm('armR', -0.24);

    hip.add(torso);
    hero.add(hip);

    rememberNamed(hero, ['hip', 'torso', 'belly', 'head', 'armL', 'armR', 'legL', 'legR']);
    return hero;
  }

  function buildBigHorn() {
    var PLATE = 0x9aa0a6;
    var PLATE_DARK = 0x6a7076;
    var PLATE_LIGHT = 0xc5c9ce;
    var JOINT = 0x34383c;
    var HORN = 0xd7dbe0;

    var hero = new THREE.Group();
    hero.name = 'bigHorn';

    var hip = pivot('hip', 0, 0.35, 0);
    var pelvis = box(0.48, 0.16, 0.32, PLATE_DARK, 'armor');
    hip.add(pelvis);

    function addLeg(name, x) {
      var leg = pivot(name, x, -0.08, 0);
      var thigh = box(0.2, 0.2, 0.2, PLATE, 'armor');
      thigh.position.y = -0.08;
      leg.add(thigh);
      var boot = box(0.22, 0.1, 0.26, PLATE_DARK, 'armor');
      boot.position.set(0, -0.22, 0.03);
      leg.add(boot);
      var joint = box(0.12, 0.05, 0.12, JOINT, 'flat');
      joint.position.y = 0.02;
      leg.add(joint);
      hip.add(leg);
      return leg;
    }

    addLeg('legL', 0.17);
    addLeg('legR', -0.17);

    var torso = pivot('torso', 0, 0.16, 0);
    var chest = box(0.74, 0.5, 0.44, PLATE, 'armor');
    chest.position.y = 0.32;
    torso.add(chest);

    var backPlate = box(0.58, 0.4, 0.08, PLATE_DARK, 'armor');
    backPlate.position.set(0, 0.34, -0.24);
    torso.add(backPlate);

    // Mismatched shoulder plates keep the armor looking cobbled-together.
    var shoulderL = box(0.28, 0.1, 0.34, PLATE_LIGHT, 'armor');
    shoulderL.position.set(0.42, 0.54, 0);
    shoulderL.rotation.z = -0.12;
    torso.add(shoulderL);
    var shoulderR = box(0.22, 0.14, 0.28, PLATE_DARK, 'armor');
    shoulderR.position.set(-0.4, 0.5, 0.02);
    shoulderR.rotation.z = 0.2;
    torso.add(shoulderR);

    var belly = pivot('belly', 0, 0.2, 0.3);
    var bellyPlate = box(0.5, 0.28, 0.2, PLATE_LIGHT, 'armor');
    belly.add(bellyPlate);
    var rivet = sphere(0.035, 0x3e444a, 'armor');
    rivet.position.z = 0.11;
    belly.add(rivet);
    torso.add(belly);

    var head = pivot('head', 0, 0.64, 0.04);
    var skull = box(0.36, 0.28, 0.32, PLATE, 'armor');
    skull.position.y = 0.12;
    head.add(skull);

    var snout = box(0.22, 0.16, 0.28, PLATE_DARK, 'armor');
    snout.position.set(0, 0.02, 0.26);
    head.add(snout);

    var nostrilL = sphere(0.02, 0x1a1c1e, 'flat');
    nostrilL.position.set(0.045, 0.03, 0.4);
    head.add(nostrilL);
    var nostrilR = sphere(0.02, 0x1a1c1e, 'flat');
    nostrilR.position.set(-0.04, 0.025, 0.4);
    head.add(nostrilR);

    var hornGeo = coneGeometry(0.14, 0.82);
    var horn;
    if (hornGeo) {
      horn = makeMesh(hornGeo, HORN, 'armor');
    } else {
      horn = box(0.18, 0.82, 0.18, HORN, 'armor');
    }
    horn.name = 'horn';
    // Base sits on the snout; the cone leans forward and a little up.
    horn.position.set(0.05, 0.26, 0.72);
    horn.rotation.x = Math.PI / 2 - 0.55;
    head.add(horn);

    var earL = box(0.08, 0.1, 0.05, PLATE_DARK, 'armor');
    earL.position.set(0.2, 0.24, 0);
    head.add(earL);
    var earR = box(0.08, 0.1, 0.05, PLATE_DARK, 'armor');
    earR.position.set(-0.2, 0.24, 0);
    head.add(earR);

    var eyeL = sphere(0.022, 0x140e0a, 'flat');
    eyeL.position.set(0.07, 0.16, 0.19);
    head.add(eyeL);
    var eyeR = sphere(0.022, 0x140e0a, 'flat');
    eyeR.position.set(-0.065, 0.155, 0.19);
    head.add(eyeR);

    var browL = box(0.09, 0.025, 0.04, 0x2a2e32, 'armor');
    browL.position.set(0.08, 0.205, 0.2);
    browL.rotation.z = 0.5;
    head.add(browL);
    var browR = box(0.09, 0.025, 0.04, 0x2a2e32, 'armor');
    browR.position.set(-0.075, 0.2, 0.2);
    browR.rotation.z = -0.55;
    head.add(browR);

    torso.add(head);

    function addArm(name, x) {
      var arm = pivot(name, x, 0.4, 0);
      var upper = box(0.18, 0.28, 0.18, PLATE, 'armor');
      upper.position.y = -0.18;
      arm.add(upper);
      var band = box(0.14, 0.05, 0.14, JOINT, 'flat');
      band.position.y = -0.34;
      arm.add(band);
      var fist = box(0.17, 0.15, 0.17, PLATE_DARK, 'armor');
      fist.position.y = -0.46;
      arm.add(fist);
      torso.add(arm);
      return arm;
    }

    addArm('armL', 0.48);
    addArm('armR', -0.46);

    hip.add(torso);
    hero.add(hip);

    rememberNamed(hero, ['hip', 'torso', 'belly', 'head', 'horn', 'armL', 'armR', 'legL', 'legR']);
    return hero;
  }

  function buildBomb() {
    var bomb = new THREE.Group();
    bomb.name = 'bomb';

    var body = sphere(0.3, 0x1a1a1a, 'flat');
    body.name = 'body';
    body.scale.set(1, 0.96, 1);
    bomb.add(body);

    var shine = sphere(0.07, 0x3a3a3a, 'flat');
    shine.position.set(-0.1, 0.14, 0.18);
    bomb.add(shine);

    var fuseGeo = cylinderGeometry(0.028, 0.034, 0.16);
    var fuse = fuseGeo
      ? makeMesh(fuseGeo, 0xc49a6c, 'cloth')
      : box(0.06, 0.16, 0.06, 0xc49a6c, 'cloth');
    fuse.name = 'fuse';
    fuse.position.set(0.04, 0.36, 0);
    fuse.rotation.z = -0.38;
    bomb.add(fuse);

    var collarGeo = cylinderGeometry(0.05, 0.05, 0.03);
    var collar = collarGeo
      ? makeMesh(collarGeo, 0x2a2a2a, 'flat')
      : box(0.1, 0.03, 0.1, 0x2a2a2a, 'flat');
    collar.position.set(0, 0.3, 0);
    bomb.add(collar);

    var fuseTip = new THREE.Mesh(
      new THREE.SphereGeometry(0.04, 10, 8),
      makeMaterial(0xfff3cc, 'spark', true)
    );
    fuseTip.name = 'fuseTip';
    fuseTip.castShadow = true;
    var tipOffset = new THREE.Vector3(0, 0.08 + 0.028, 0);
    tipOffset.applyEuler(fuse.rotation);
    fuseTip.position.copy(fuse.position).add(tipOffset);
    bomb.add(fuseTip);

    return bomb;
  }

  // Justin Jefferson's Griddy. Four beats of heel-toe skips with both
  // arms swinging past the hips, then four beats of the goggles pose.
  function pointArmAt(arm, tx, ty, tz) {
    if (!arm || typeof THREE === 'undefined') return;
    var dx = tx - arm.position.x;
    var dy = ty - arm.position.y;
    var dz = tz - arm.position.z;
    var len = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1;
    dx /= len;
    dy /= len;
    dz /= len;
    var yAxis = new THREE.Vector3(-dx, -dy, -dz);
    var xAxis = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 0, 1), yAxis);
    if (xAxis.lengthSq() < 1e-6) xAxis.crossVectors(new THREE.Vector3(1, 0, 0), yAxis);
    xAxis.normalize();
    var zAxis = new THREE.Vector3().crossVectors(xAxis, yAxis).normalize();
    arm.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(xAxis, yAxis, zAxis));
  }

  function setDancePose(jack, t) {
    if (!jack || !jack.getObjectByName) return;

    var beat = t * 3.15;
    var phrase = Math.floor(beat / 4) % 2;
    var u = beat - Math.floor(beat);
    var tap = Math.sin(u * Math.PI);
    var step = Math.floor(beat) % 2;
    var sway = Math.sin(beat * Math.PI);
    var goggles = phrase === 1;

    var hip = jack.getObjectByName('hip');
    var torso = jack.getObjectByName('torso');
    var head = jack.getObjectByName('head');
    var belly = jack.getObjectByName('belly');
    var armL = jack.getObjectByName('armL');
    var armR = jack.getObjectByName('armR');
    var legL = jack.getObjectByName('legL');
    var legR = jack.getObjectByName('legR');

    if (hip) {
      var hipRest = hip.userData.rest || remember(hip).userData.rest;
      hip.position.x = hipRest.px;
      hip.position.y = hipRest.py + tap * 0.07;
      hip.position.z = hipRest.pz || 0;
      hip.rotation.set(-0.1, 0, step ? 0.06 : -0.06);
    }
    if (torso) {
      var torsoRest = torso.userData.rest || remember(torso).userData.rest;
      var side = goggles ? sway * 0.28 : sway * 0.05;
      torso.rotation.set(-0.42 - tap * 0.1, side * 0.45, side);
      torso.position.y = torsoRest.py + tap * 0.03;
    }
    if (belly && belly.userData.rest) {
      var bellyRest = belly.userData.rest;
      belly.scale.set(bellyRest.sx, bellyRest.sy, bellyRest.sz);
      belly.position.y = bellyRest.py;
      belly.position.z = bellyRest.pz;
    }
    if (head) {
      var headRest = head.userData.rest || remember(head).userData.rest;
      head.rotation.set(0.16, goggles ? -sway * 0.2 : 0, goggles ? sway * 0.38 : sway * 0.06);
      head.position.y = headRest.py + tap * 0.02;
    }
    var heel = 0.2 + tap * 0.95;
    var plant = -0.22 + tap * 0.08;
    if (legL) legL.rotation.set(step === 0 ? heel : plant, 0, step === 0 ? 0.05 : 0);
    if (legR) legR.rotation.set(step === 1 ? heel : plant, 0, step === 1 ? -0.05 : 0);
    if (goggles) {
      pointArmAt(armL, 0.08, 0.7, -0.22);
      pointArmAt(armR, -0.08, 0.7, -0.22);
    } else {
      var swing = Math.sin(beat * Math.PI);
      var ax = 0.45 - swing * 1.05;
      if (armL) armL.rotation.set(ax, 0.08, 0.28);
      if (armR) armR.rotation.set(ax, -0.08, -0.28);
    }
  }

  window.GameCharacters = {
    buildWebJack: buildWebJack,
    buildBigHorn: buildBigHorn,
    buildBomb: buildBomb,
    setDancePose: setDancePose
  };
})();
