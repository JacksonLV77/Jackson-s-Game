/*
 * JJ, the playable character for a THREE scene.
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

  // Athletic street character: buzz cut, white tank, blue jeans, sneakers.
  function buildJJ() {
    var SKIN = 0x4a2c1c;
    var SKIN_DEEP = 0x2c180f;
    var HAIR = 0x140e0c;
    var JEANS = 0x1a3c86;
    var TANK = 0xf4f1ea;
    var SHOE = 0xf7f7f5;
    var SOLE = 0x1a1a1a;

    var hero = new THREE.Group();
    hero.name = 'jj';

    var hip = pivot('hip', 0, 0.58, 0);
    var pelvis = box(0.32, 0.12, 0.18, JEANS, 'cloth');
    pelvis.position.y = 0.02;
    hip.add(pelvis);

    function addLeg(name, x) {
      var leg = pivot(name, x, -0.02, 0);
      addLimbSegment(leg, 0.09, 0.2, JEANS, 'cloth', -0.14);
      addLimbSegment(leg, 0.075, 0.16, SKIN_DEEP, 'cloth', -0.36);
      var shoe = box(0.13, 0.07, 0.24, SHOE, 'cloth');
      shoe.position.set(0, -0.5, 0.05);
      leg.add(shoe);
      var sole = box(0.13, 0.025, 0.24, SOLE, 'cloth');
      sole.position.set(0, -0.54, 0.05);
      leg.add(sole);
      hip.add(leg);
      return leg;
    }

    addLeg('legL', 0.11);
    addLeg('legR', -0.11);

    var torso = pivot('torso', 0, 0.12, 0);
    var chest = box(0.48, 0.32, 0.22, TANK, 'cloth');
    chest.position.y = 0.3;
    torso.add(chest);
    var waist = box(0.34, 0.14, 0.18, TANK, 'cloth');
    waist.position.y = 0.1;
    torso.add(waist);
    var belt = box(0.36, 0.05, 0.2, SOLE, 'cloth');
    belt.position.y = 0.02;
    torso.add(belt);

    var belly = pivot('belly', 0, 0.16, 0.1);
    var flat = box(0.28, 0.1, 0.06, TANK, 'cloth');
    belly.add(flat);
    torso.add(belly);

    var head = pivot('head', 0, 0.5, 0);
    var skull = sphere(0.15, SKIN, 'cloth');
    skull.position.y = 0.15;
    head.add(skull);
    var buzz = sphere(0.152, HAIR, 'cloth');
    buzz.name = 'hair';
    buzz.position.y = 0.2;
    buzz.scale.set(1, 0.55, 1);
    head.add(buzz);
    var brow = box(0.12, 0.025, 0.04, HAIR, 'flat');
    brow.position.set(0, 0.2, 0.12);
    head.add(brow);
    var eyeL = sphere(0.02, 0x140e0a, 'flat');
    eyeL.position.set(0.05, 0.17, 0.13);
    head.add(eyeL);
    var eyeR = sphere(0.02, 0x140e0a, 'flat');
    eyeR.position.set(-0.05, 0.17, 0.13);
    head.add(eyeR);
    var nose = box(0.04, 0.045, 0.05, SKIN_DEEP, 'cloth');
    nose.position.set(0, 0.13, 0.16);
    head.add(nose);
    var mouth = box(0.07, 0.02, 0.02, 0x2a140e, 'flat');
    mouth.position.set(0, 0.08, 0.14);
    head.add(mouth);
    var earL = sphere(0.035, SKIN_DEEP, 'cloth');
    earL.position.set(0.14, 0.15, 0);
    head.add(earL);
    var earR = sphere(0.035, SKIN_DEEP, 'cloth');
    earR.position.set(-0.14, 0.15, 0);
    head.add(earR);
    torso.add(head);

    function addArm(name, x) {
      var arm = pivot(name, x, 0.42, 0);
      addLimbSegment(arm, 0.07, 0.16, SKIN, 'cloth', -0.12);
      addLimbSegment(arm, 0.06, 0.14, SKIN_DEEP, 'cloth', -0.3);
      var hand = sphere(0.055, SKIN, 'cloth');
      hand.position.y = -0.42;
      arm.add(hand);
      torso.add(arm);
      return arm;
    }

    addArm('armL', 0.3);
    addArm('armR', -0.3);

    hip.add(torso);
    hero.add(hip);
    rememberNamed(hero, ['hip', 'torso', 'belly', 'head', 'armL', 'armR', 'legL', 'legR']);
    return hero;
  }

  window.GameCharacters = {
    buildJJ: buildJJ
  };
})();
