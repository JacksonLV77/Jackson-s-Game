/*
 * Missions, stealable cars, cash, and the save file for Crime City.
 * Classic script. Expects a global THREE. No imports.
 * Public API: window.CityLife
 */
(function () {
  'use strict';

  var T = window.THREE;
  var SAVE_KEY = 'crimeCitySave';
  var layout = null;
  var useExtra = false;
  var extraSolids = [];
  var TYPES = {
    sports: { top: 56, hp: 160, pay: 2200, price: 14000, name: 'Sports' },
    lowrider: { top: 36, hp: 190, pay: 2800, price: 7200, name: 'Lowrider' },
    truck: { top: 28, hp: 240, pay: 1800, price: 5400, name: 'Truck' },
    van: { top: 30, hp: 210, pay: 1600, price: 3800, name: 'Van' },
    junk: { top: 24, hp: 120, pay: 450, price: 1400, name: 'Junk' },
    super: { top: 64, hp: 180, pay: 8000, price: 0, name: 'Super' }
  };
  var OFFER = ['junk', 'van', 'truck', 'lowrider', 'sports'];
  var GUNS = [
    { id: 'pistol', name: 'Pistol', price: 500 },
    { id: 'shotgun', name: 'Shotgun', price: 1100 },
    { id: 'rifle', name: 'Rifle', price: 1800 }
  ];

  var scene = null;
  var world = null;
  var save = blank();
  var cars = [];
  var cashBits = [];
  var enemies = [];
  var marker = null;
  var objective = null;
  var mission = null;
  var markerArmed = true;
  var offerI = 0;
  var gunI = 0;
  var radioI = 0;
  var radioOn = false;
  var nodes = [];
  var turfMesh = null;
  var party = false;
  var audio = null;
  var voices = [];

  function blank() {
    return {
      v: 1,
      money: 40,
      mission: 0,
      boss: false,
      guns: {},
      ammo: {},
      houses: {},
      crewRank: 0,
      garage: [],
      cashTaken: {},
      turf: false,
      outfit: 0,
      hair: 0,
      x: null,
      z: null,
      yaw: null
    };
  }

  function cell(ix, iz) {
    return { x: 18 + (ix + 0.5) * 34, z: -68 + (iz + 0.5) * 34 };
  }

  function lane(ix, iz, along) {
    return { x: 18 + (ix + 0.5) * 34 + (along || 0), z: -68 + iz * 34 + 3.15 };
  }

  function walk(ix, iz, along) {
    return { x: 18 + (ix + 0.5) * 34 + (along || 0), z: -68 + iz * 34 + 8.1 };
  }

  function cross(ix, iz) {
    return { x: 18 + ix * 34, z: -68 + iz * 34 };
  }

  function dist2(ax, az, bx, bz) {
    var dx = ax - bx;
    var dz = az - bz;
    return dx * dx + dz * dz;
  }

  function meshBox(w, h, d, color, x, y, z) {
    var mesh = new T.Mesh(new T.BoxGeometry(w, h, d), new T.MeshLambertMaterial({ color: color }));
    mesh.position.set(x, y, z);
    mesh.userData.decorative = true;
    return mesh;
  }

  function paintMat(color) {
    return new T.MeshPhongMaterial({ color: color, shininess: 188, specular: 0xffffff });
  }

  function addCarPart(g, w, h, d, mat, x, y, z, paint) {
    var mesh = new T.Mesh(new T.BoxGeometry(w, h, d), mat);
    mesh.position.set(x, y, z);
    if (paint) mesh.userData.paint = true;
    g.add(mesh);
    return mesh;
  }

  function makeCar(type, color, x, z, yaw) {
    var spec = {
      sports: [1.72, 0.38, 3.45, 0.5],
      lowrider: [2.02, 0.40, 4.72, 0.40],
      truck: [2.15, 0.85, 4.6, 0.9],
      van: [2.0, 0.95, 4.2, 0.95],
      junk: [1.65, 0.55, 3.2, 0.62],
      super: [1.92, 0.32, 3.85, 0.46]
    }[type];
    var g = new T.Group();
    var paint = paintMat(color);
    var chrome = new T.MeshPhongMaterial({ color: 0xdde3ea, shininess: 150, specular: 0xffffff });
    var glassMat = new T.MeshPhongMaterial({ color: type === 'lowrider' ? 0x1d4a62 : 0x1a3344, shininess: 190, specular: 0xffffff, transparent: true, opacity: type === 'lowrider' ? 0.82 : 0.78 });
    var darkGlass = new T.MeshPhongMaterial({ color: 0x101820, shininess: 170, specular: 0xf4fbff });
    var low = type === 'lowrider';
    var tall = type === 'truck' || type === 'van';
    var bodyH = low ? 0.28 : (tall ? spec[1] * 0.72 : 0.26);
    var bodyY = low ? 0.38 : (tall ? spec[3] * 0.72 : 0.4);
    var cabinH = low ? 0.32 : (tall ? spec[1] * 0.95 : 0.46);
    var cabinZ = low ? -0.42 : -0.12;
    var lampMat = new T.MeshLambertMaterial({ color: 0xfff1c2, emissive: 0xffe08a, emissiveIntensity: 0.5 });
    var tailMat = new T.MeshLambertMaterial({ color: 0xff3344, emissive: 0xaa1122, emissiveIntensity: 0.45 });
    if (low) {
      var seatMat = new T.MeshLambertMaterial({ color: 0x2a1a14 });
      addCarPart(g, spec[0] * 0.86, 0.16, spec[2] * 0.94, paint, 0, 0.30, -0.04, true);
      addCarPart(g, spec[0] * 0.78, 0.10, spec[2] * 0.46, paint, 0, 0.42, spec[2] * 0.24, true);
      var hood = addCarPart(g, spec[0] * 0.74, 0.06, spec[2] * 0.42, paint, 0, 0.50, spec[2] * 0.26, true);
      hood.rotation.x = 0.08;
      addCarPart(g, spec[0] * 0.70, 0.08, spec[2] * 0.10, paint, 0, 0.46, spec[2] * 0.46, true);
      addCarPart(g, spec[0] * 0.82, 0.12, 0.22, paint, 0, 0.48, spec[2] * 0.02, true);
      addCarPart(g, spec[0] * 0.80, 0.16, spec[2] * 0.20, paint, 0, 0.44, -spec[2] * 0.38, true);
      addCarPart(g, spec[0] * 0.72, 0.05, spec[2] * 0.18, paint, 0, 0.54, -spec[2] * 0.38, true);
      addCarPart(g, spec[0] * 0.50, 0.08, spec[2] * 0.24, seatMat, 0, 0.40, cabinZ, false);
      addCarPart(g, spec[0] * 0.50, 0.20, 0.08, seatMat, 0, 0.48, cabinZ - spec[2] * 0.08, false);
      addCarPart(g, spec[0] * 0.62, 0.54, spec[2] * 0.30, glassMat, 0, 0.86, cabinZ, false);
      var roofPaint = new T.MeshPhongMaterial({ color: 0xf3efe4, shininess: 80, specular: 0xffffff });
      addCarPart(g, spec[0] * 0.74, 0.09, spec[2] * 0.34, roofPaint, 0, 1.18, cabinZ, false);
      addCarPart(g, spec[0] * 0.74, 0.03, spec[2] * 0.34, chrome, 0, 1.13, cabinZ, false);
      var windshield = addCarPart(g, spec[0] * 0.58, 0.48, 0.05, glassMat, 0, 0.84, cabinZ + spec[2] * 0.17, false);
      windshield.rotation.x = -0.58;
      addCarPart(g, spec[0] * 0.56, 0.42, 0.05, glassMat, 0, 0.86, cabinZ - spec[2] * 0.17, false);
      addCarPart(g, 0.07, 0.54, spec[2] * 0.30, paint, -spec[0] * 0.33, 0.86, cabinZ, true);
      addCarPart(g, 0.07, 0.54, spec[2] * 0.30, paint, spec[0] * 0.33, 0.86, cabinZ, true);
      addCarPart(g, 0.04, 0.04, spec[2] * 0.32, chrome, -spec[0] * 0.35, 1.12, cabinZ, false);
      addCarPart(g, 0.04, 0.04, spec[2] * 0.32, chrome, spec[0] * 0.35, 1.12, cabinZ, false);
      addCarPart(g, spec[0] * 1.12, 0.12, 0.20, chrome, 0, 0.22, spec[2] * 0.50, false);
      addCarPart(g, spec[0] * 1.12, 0.12, 0.20, chrome, 0, 0.22, -spec[2] * 0.50, false);
      addCarPart(g, spec[0] * 0.58, 0.18, 0.08, chrome, 0, 0.40, spec[2] * 0.51, false);
      var bar;
      for (bar = -3; bar <= 3; bar++) addCarPart(g, 0.03, 0.16, 0.04, chrome, bar * 0.1, 0.40, spec[2] * 0.54, false);
      addCarPart(g, 0.28, 0.12, 0.07, lampMat, -spec[0] * 0.32, 0.42, spec[2] * 0.49, false);
      addCarPart(g, 0.28, 0.12, 0.07, lampMat, spec[0] * 0.32, 0.42, spec[2] * 0.49, false);
      addCarPart(g, 0.30, 0.10, 0.06, tailMat, -spec[0] * 0.32, 0.44, -spec[2] * 0.49, false);
      addCarPart(g, 0.30, 0.10, 0.06, tailMat, spec[0] * 0.32, 0.44, -spec[2] * 0.49, false);
      addCarPart(g, spec[0] * 0.98, 0.06, spec[2] * 0.80, paint, 0, 0.16, 0, true);
      addCarPart(g, 0.05, 0.05, spec[2] * 0.88, chrome, -spec[0] * 0.46, 0.36, 0, false);
      addCarPart(g, 0.05, 0.05, spec[2] * 0.88, chrome, spec[0] * 0.46, 0.36, 0, false);
      var wells = [
        [-spec[0] * 0.50, spec[2] * 0.32],
        [spec[0] * 0.50, spec[2] * 0.32],
        [-spec[0] * 0.50, -spec[2] * 0.32],
        [spec[0] * 0.50, -spec[2] * 0.32]
      ];
      var wi;
      for (wi = 0; wi < wells.length; wi++) {
        var fender = new T.Mesh(new T.TorusGeometry(0.46, 0.10, 8, 18, Math.PI), paint);
        fender.rotation.y = Math.PI / 2;
        fender.rotation.z = wells[wi][0] < 0 ? Math.PI : 0;
        fender.position.set(wells[wi][0], 0.44, wells[wi][1]);
        fender.userData.paint = true;
        g.add(fender);
      }
    } else {
      addCarPart(g, spec[0] * 0.94, bodyH, spec[2] * 0.92, paint, 0, bodyY, 0, true);
      addCarPart(g, spec[0] * 0.9, tall ? 0.22 : 0.12, spec[2] * 0.28, paint, 0, bodyY + bodyH * 0.52, spec[2] * 0.28, true);
      addCarPart(g, spec[0] * 0.88, 0.16, spec[2] * 0.2, paint, 0, bodyY + bodyH * 0.68, -spec[2] * 0.36, true);
      var cabin = addCarPart(g, spec[0] * 0.72, cabinH, spec[2] * 0.36, glassMat, 0, bodyY + bodyH * 0.5 + cabinH * 0.5, cabinZ, false);
      cabin.material = tall ? darkGlass : glassMat;
      addCarPart(g, spec[0] * 0.76, 0.05, spec[2] * 0.38, paint, 0, bodyY + bodyH * 0.5 + cabinH + 0.03, cabinZ, true);
      var windshield = addCarPart(g, spec[0] * 0.68, cabinH * 0.78, 0.05, darkGlass, 0, bodyY + bodyH * 0.5 + cabinH * 0.46, cabinZ + spec[2] * 0.16, false);
      windshield.rotation.x = -0.18;
      addCarPart(g, spec[0] * 0.68, cabinH * 0.62, 0.04, darkGlass, 0, bodyY + bodyH * 0.5 + cabinH * 0.46, cabinZ - spec[2] * 0.16, false);
      addCarPart(g, 0.07, cabinH * 0.92, spec[2] * 0.34, paint, -spec[0] * 0.38, bodyY + bodyH * 0.5 + cabinH * 0.42, -0.1, true);
      addCarPart(g, 0.07, cabinH * 0.92, spec[2] * 0.34, paint, spec[0] * 0.38, bodyY + bodyH * 0.5 + cabinH * 0.42, -0.1, true);
      addCarPart(g, spec[0] * 1.06, 0.1, 0.18, chrome, 0, 0.24, spec[2] * 0.5, false);
      addCarPart(g, spec[0] * 1.06, 0.1, 0.18, chrome, 0, 0.24, -spec[2] * 0.5, false);
      addCarPart(g, spec[0] * 0.4, 0.14, 0.06, chrome, 0, bodyY + 0.02, spec[2] * 0.48, false);
      addCarPart(g, 0.24, 0.12, 0.08, lampMat, -spec[0] * 0.32, bodyY + 0.04, spec[2] * 0.48, false);
      addCarPart(g, 0.24, 0.12, 0.08, lampMat, spec[0] * 0.32, bodyY + 0.04, spec[2] * 0.48, false);
      addCarPart(g, 0.26, 0.1, 0.06, tailMat, -spec[0] * 0.32, bodyY + 0.04, -spec[2] * 0.48, false);
      addCarPart(g, 0.26, 0.1, 0.06, tailMat, spec[0] * 0.32, bodyY + 0.04, -spec[2] * 0.48, false);
    }
    var wheelR = low ? 0.42 : 0.34;
    var wheelW = low ? 0.34 : 0.22;
    var wheelGeo = new T.CylinderGeometry(wheelR, wheelR, wheelW, 20);
    var wheelMat = new T.MeshLambertMaterial({ color: 0x161616 });
    var wallMat = new T.MeshLambertMaterial({ color: 0xf4f1ea });
    var rimMat = new T.MeshPhongMaterial({ color: low ? 0xf0d36a : 0xf0f3f6, shininess: 150, specular: 0xfff4c8 });
    var wx = [-spec[0] * (low ? 0.62 : 0.5), spec[0] * (low ? 0.62 : 0.5)];
    var wz = [-spec[2] * 0.32, spec[2] * 0.32];
    var a;
    var b;
    for (a = 0; a < 2; a++) {
      for (b = 0; b < 2; b++) {
        var wheel = new T.Mesh(wheelGeo, wheelMat);
        wheel.rotation.z = Math.PI / 2;
        wheel.position.set(wx[a], wheelR, wz[b]);
        g.add(wheel);
        if (low) {
          var wall = new T.Mesh(new T.TorusGeometry(wheelR * 0.78, 0.075, 8, 20), wallMat);
          wall.rotation.y = Math.PI / 2;
          wall.position.copy(wheel.position);
          g.add(wall);
        }
        var rim = new T.Mesh(new T.CylinderGeometry(wheelR * 0.50, wheelR * 0.50, wheelW + 0.02, 16), rimMat);
        rim.rotation.z = Math.PI / 2;
        rim.position.copy(wheel.position);
        g.add(rim);
        if (low) {
          var hub = new T.Mesh(new T.CylinderGeometry(0.09, 0.09, wheelW + 0.04, 12), chrome);
          hub.rotation.z = Math.PI / 2;
          hub.position.copy(wheel.position);
          g.add(hub);
          var spoke;
          for (spoke = 0; spoke < 12; spoke++) {
            var bar = new T.Mesh(new T.BoxGeometry(0.032, wheelR * 0.92, 0.032), rimMat);
            bar.position.copy(wheel.position);
            bar.rotation.z = Math.PI / 2;
            bar.rotation.y = spoke * Math.PI / 12;
            g.add(bar);
          }
        }
      }
    }
    var smoke = meshBox(0.4, 0.4, 0.4, 0x666666, 0, spec[3] + 0.8, -spec[2] * 0.4);
    smoke.visible = false;
    g.add(smoke);
    var fire = meshBox(0.35, 0.5, 0.35, 0xff5522, 0, spec[3] + 1.1, -spec[2] * 0.35);
    fire.material.emissive = new T.Color(0xff3300);
    fire.material.emissiveIntensity = 0.8;
    fire.visible = false;
    g.add(fire);
    g.position.set(x, 0.22, z);
    g.rotation.y = yaw || 0;
    g.traverse(function (obj) { obj.userData.decorative = true; obj.castShadow = true; });
    scene.add(g);
    return {
      group: g,
      type: type,
      hp: TYPES[type].hp,
      maxHp: TYPES[type].hp,
      cracked: false,
      held: true,
      occupied: false,
      parked: true,
      yaw: yaw || 0,
      bounce: 0,
      hop: 0,
      smoke: smoke,
      fire: fire,
      color: color,
      dead: false,
      id: type + ':' + Math.round(x) + ':' + Math.round(z)
    };
  }

  function decorateTraffic(list) {
    var i;
    for (i = 0; i < list.length; i++) {
      var car = list[i];
      if (car.smoke) continue;
      var smoke = meshBox(0.35, 0.35, 0.35, 0x777777, 0, 1.5, -1.2);
      smoke.visible = false;
      car.group.add(smoke);
      var fire = meshBox(0.3, 0.45, 0.3, 0xff5522, 0, 1.7, -1.1);
      fire.material = fire.material.clone();
      fire.material.emissive = new T.Color(0xff3300);
      fire.material.emissiveIntensity = 0.8;
      fire.visible = false;
      car.group.add(fire);
      car.smoke = smoke;
      car.fire = fire;
      car.maxHp = car.hp || 70;
      car.dead = false;
      car.hop = 0;
      car.bounce = i;
      car.id = 'traffic:' + i;
      car.color = 0xf0f2f4;
    }
  }

  function person(color, hat, scale) {
    var g = new T.Group();
    function part(w, h, d, col, y) {
      var m = meshBox(w, h, d, col, 0, y, 0);
      g.add(m);
    }
    part(0.5 * scale, 0.55, 0.28 * scale, color, 1.28);
    part(0.28, 0.26, 0.26, 0x4a2c1c, 1.72);
    part(0.4, 0.45, 0.22, 0x1a1a1a, 0.7);
    if (hat) part(0.36, 0.1, 0.36, hat, 1.9);
    g.scale.setScalar(scale || 1);
    g.visible = false;
    scene.add(g);
    return { group: g, hp: 80, shown: false, cd: 1, boss: false, name: '' };
  }

  function poolEnemies() {
    var i;
    for (i = 0; i < 8; i++) enemies.push(person(0x6a2ca8, 0x2a1048, i === 0 ? 1.35 : 1));
    enemies[0].boss = true;
    enemies[0].name = 'Violet Vince';
  }

  function glowAt(x, z, color) {
    var g = new T.Group();
    var m = new T.Mesh(
      new T.SphereGeometry(0.45, 10, 8),
      new T.MeshLambertMaterial({ color: color, emissive: color, emissiveIntensity: 1.35 })
    );
    m.position.set(0, 1.55, 0);
    m.scale.setScalar(2.6);
    g.add(m);
    var ring = new T.Mesh(
      new T.TorusGeometry(3.15, 0.34, 8, 28),
      new T.MeshBasicMaterial({ color: color })
    );
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.18;
    g.add(ring);
    var beam = new T.Mesh(
      new T.CylinderGeometry(0.22, 0.42, 8.4, 10),
      new T.MeshBasicMaterial({ color: color, transparent: true, opacity: 0.82 })
    );
    beam.position.y = 4.1;
    g.add(beam);
    g.position.set(x, 0, z);
    g.userData.decorative = true;
    scene.add(g);
    return g;
  }

  var MISSIONS = [
    { kind: 'fight', giver: 'Damien', line: 'Purple is on the east side. Run them off.', count: 4, time: 55, pay: 220, at: [8, 4] },
    { kind: 'steal', giver: 'Lucky', line: 'That gold lowrider. Bring it back to Grove.', time: 62, pay: 1100, car: 'lowrider' },
    { kind: 'race', giver: 'Driver', line: 'Clock is running. Hit every gate.', time: 52, pay: 1200 },
    { kind: 'protect', giver: 'Small Smoke', line: 'They are coming up Grove. Keep them off the lawn.', count: 5, time: 48, pay: 1000 },
    { kind: 'fight', giver: 'Damien', line: 'Vince sent a second crew. Finish them.', count: 6, time: 56, pay: 1400, at: [8, 3] },
    { kind: 'steal', giver: 'Lucky', line: 'The red sports car. Do not scratch it much.', time: 58, pay: 1600, car: 'sports' },
    { kind: 'race', giver: 'Driver', line: 'Long way home. Miss a gate and you eat the fine.', time: 48, pay: 1800 },
    { kind: 'protect', giver: 'Small Smoke', line: 'Last wave before Vince. Hold the block.', count: 7, time: 50, pay: 2000 },
    { kind: 'boss', giver: 'Damien', line: 'Violet Vince is on his turf. End it.', time: 90, pay: 6000, at: [6, 6] }
  ];

  function missionDef() {
    return MISSIONS[save.mission] || null;
  }

  function placeMarker() {
    if (!scene) return;
    var def = missionDef();
    if (!marker) marker = glowAt(0, 0, 0xf3d36b);
    if (layout && !layout.main) {
      marker.visible = false;
      return;
    }
    if (layout && layout.main) {
      var custom = layout.missions && layout.missions[save.mission];
      if (!def || save.boss || !custom) {
        marker.visible = false;
        if (def && !save.boss && !custom && !mission) {
          if (layout.removed && layout.removed[save.mission]) setChip('That job was taken off this map.');
          else setChip('Place more story markers to unlock the next job.');
        }
        return;
      }
      marker.position.set(custom.x, 0, custom.z);
      marker.visible = !mission;
      return;
    }
    if (!def || save.boss) {
      marker.visible = false;
      return;
    }
    var spot = walk(3, 2, 0);
    if (def.kind === 'protect') spot = walk(3, 1, 0);
    else if (def.kind === 'steal') spot = walk(def.car === 'sports' ? 6 : 5, def.car === 'sports' ? 5 : 2, 0);
    else if (def.kind === 'race') spot = lane(4, 4, 0);
    else if (def.at) spot = walk(def.at[0], def.at[1], 0);
    marker.position.set(spot.x, 0, spot.z);
    marker.visible = !mission;
  }

  function boot(nextScene, nextWorld) {
    scene = nextScene;
    world = nextWorld;
    decorateTraffic(world.traffic || []);
    var parked = [
      ['junk', 0xb7a48a, 4, 2, -5],
      ['van', 0xd8d2c4, 1, 3, 0],
      ['truck', 0x6e5344, 7, 3, 4],
      ['lowrider', 0xd4a017, 5, 2, 0],
      ['lowrider', 0x6a2ca8, 6, 6, 4],
      ['sports', 0xc0392b, 6, 5, -4],
      ['sports', 0x1d4e89, 8, 5, 4]
    ];
    var i;
    for (i = 0; i < parked.length; i++) {
      var curb = lane(parked[i][2], parked[i][3], parked[i][4]);
      cars.push(makeCar(parked[i][0], parked[i][1], curb.x, curb.z, Math.PI / 2));
    }
    var drops = [[2, 4], [5, 6], [8, 2], [1, 6], [4, 0]];
    for (i = 0; i < drops.length; i++) {
      var p = walk(drops[i][0], drops[i][1], 5);
      var bit = meshBox(0.45, 0.2, 0.28, 0x3ddc6a, p.x, 0.4, p.z);
      bit.material = bit.material.clone();
      bit.material.emissive = new T.Color(0x1f8a4c);
      bit.material.emissiveIntensity = 0.4;
      scene.add(bit);
      cashBits.push({ mesh: bit, x: p.x, z: p.z, id: 'cash' + i, taken: !!save.cashTaken['cash' + i] });
      bit.visible = !cashBits[i].taken;
    }
    poolEnemies();
    placeMarker();
    if (save.turf) showTurf();
  }

  function allCars() {
    return cars.concat(world.traffic || []);
  }

  function nearestCar(x, z, max2) {
    var best = null;
    var bestD = max2;
    var list = allCars();
    var i;
    for (i = 0; i < list.length; i++) {
      var car = list[i];
      if (!car.group || car.dead || car.occupied) continue;
      var d = dist2(x, z, car.group.position.x, car.group.position.z);
      if (d < bestD) { bestD = d; best = car; }
    }
    return best;
  }

  function crackNearest(pos) {
    var car = nearestCar(pos.x, pos.z, 16);
    if (!car || car.cracked) return false;
    car.cracked = true;
    car.held = true;
    return true;
  }

  function nearestOpen(pos) {
    var car = nearestCar(pos.x, pos.z, 14);
    if (!car || car.dead) return null;
    if (!car.cracked) {
      car.cracked = true;
      car.held = true;
    }
    return car;
  }

  function occupy(car, on) {
    car.occupied = !!on;
    car.held = true;
  }

  function copsNear(pos, pool) {
    var i;
    for (i = 0; i < pool.length; i++) {
      var u = pool[i];
      if (!u.shown) continue;
      if (dist2(pos.x, pos.z, u.mesh.position.x, u.mesh.position.z) < 26 * 26) return true;
    }
    return false;
  }

  function paintCar(car, hex) {
    car.color = hex;
    car.group.traverse(function (obj) {
      if (obj.userData && obj.userData.paint && obj.material && obj.material.color) {
        if (!obj.userData.ownMat) {
          obj.material = obj.material.clone();
          obj.userData.ownMat = 1;
        }
        obj.material.color.setHex(hex);
      }
    });
  }

  function hurtCar(car, n, api) {
    if (!car || car.dead) return;
    car.hp -= n;
    if (car.smoke) car.smoke.visible = car.hp < car.maxHp * 0.55;
    if (car.fire) car.fire.visible = car.hp < car.maxHp * 0.28 && car.hp > 0;
    if (car.group && car.hp < car.maxHp * 0.7) {
      car.group.traverse(function (obj) {
        if (obj.userData && obj.userData.paint && obj.material && obj.material.color) {
          if (!obj.userData.ownMat) {
            obj.material = obj.material.clone();
            obj.userData.ownMat = 1;
          }
          obj.material.color.offsetHSL(0, -0.04, -0.03);
        }
      });
    }
    if (car.hp <= 0) explode(car, api);
  }

  function explode(car, api) {
    if (car.dead) return;
    car.dead = true;
    car.occupied = false;
    car.group.visible = false;
    if (api && api.boom) api.boom(car.group.position.x, car.group.position.z);
    if (api && api.popup) api.popup('It blew', '#ff6644');
  }

  function hideEnemies() {
    var i;
    for (i = 0; i < enemies.length; i++) {
      enemies[i].shown = false;
      enemies[i].group.visible = false;
    }
  }

  function spawnEnemy(unit, x, z, hp) {
    unit.hp = hp;
    unit.shown = true;
    unit.boss = false;
    unit.group.visible = true;
    unit.group.position.set(x, 0.22, z);
    unit.cd = 0.6;
  }

  function claimCar(car, home) {
    mission.carId = car.id;
    car.cracked = true;
    car.held = true;
    if (!objective) objective = glowAt(0, 0, 0x3ddc6a);
    objective.position.set(home.x, 0, home.z);
    objective.visible = true;
  }

  function startMission(api) {
    var def = missionDef();
    if (!def || mission) return;
    var customSpot = null;
    if (layout && layout.main) {
      customSpot = layout.missions && layout.missions[save.mission];
      if (!customSpot) {
        if (layout.removed && layout.removed[save.mission]) setChip('That job was taken off this map.');
        else setChip('Place more story markers to unlock the next job.');
        return;
      }
    }
    mission = { def: def, time: def.time, kills: 0, gate: 0, carId: null };
    markerArmed = false;
    marker.visible = false;
    var banner = document.getElementById('jobBanner');
    if (banner) banner.hidden = true;
    if (api.popup) api.popup(def.giver + ': ' + def.line, '#f3d36b');
    if (def.kind === 'fight' || def.kind === 'boss') {
      var spot = customSpot || lane(def.at[0], def.at[1], 0);
      var n = def.kind === 'boss' ? 4 : def.count;
      var i;
      for (i = 0; i < n; i++) {
        var unit = enemies[i];
        var gx = spot.x + (i - n / 2) * 2.2;
        var gz = spot.z + 4;
        if (customSpot && layout.gangs && layout.gangs.length) {
          var gpnt = layout.gangs[i % layout.gangs.length];
          gx = gpnt.x + (i - n / 2) * 1.4;
          gz = gpnt.z;
        }
        spawnEnemy(unit, gx, gz, def.kind === 'boss' && i === 0 ? 420 : 95 + save.mission * 14);
      }
      enemies[0].boss = def.kind === 'boss';
    }
    if (def.kind === 'steal') {
      var list = allCars();
      var i2;
      var want = def.car;
      var home = (customSpot && layout.safehouse) ? layout.safehouse : lane(3, 1, 0);
      var found = false;
      for (i2 = 0; i2 < list.length; i2++) {
        if (list[i2].type !== want || list[i2].dead) continue;
        if (customSpot && !list[i2].spawned) continue;
        claimCar(list[i2], home);
        found = true;
        break;
      }
      if (customSpot && !found) {
        mission = null;
        placeMarker();
        setChip('Place a car spawn, then try this job again.');
        return;
      }
    }
    if (def.kind === 'race') {
      if (customSpot) {
        var gates = [];
        var mi;
        for (mi = save.mission + 1; mi < layout.missions.length; mi++) {
          if (!layout.missions[mi]) continue;
          gates.push({ x: layout.missions[mi].x, z: layout.missions[mi].z });
        }
        if (layout.safehouse) gates.push({ x: layout.safehouse.x, z: layout.safehouse.z });
        if (!gates.length) gates.push({ x: customSpot.x + 36, z: customSpot.z });
        mission.gates = gates;
        mission.gate = 0;
      } else {
        mission.gates = [cross(5, 4), cross(7, 4), cross(7, 6), cross(5, 6), cross(4, 2)];
        mission.gate = 0;
      }
      showGate();
    }
    if (def.kind === 'protect') {
      var door = customSpot ? (layout.safehouse || customSpot) : walk(3, 1, 0);
      var k;
      for (k = 0; k < def.count; k++) {
        var rush = lane(5, 1, k * 3.2);
        var px = rush.x;
        var pz = rush.z;
        if (customSpot && layout.gangs && layout.gangs.length) {
          var gspot = layout.gangs[k % layout.gangs.length];
          px = gspot.x;
          pz = gspot.z;
        } else if (customSpot) {
          px = customSpot.x + 18 + k * 2;
          pz = customSpot.z;
        }
        spawnEnemy(enemies[k], px, pz, 88 + save.mission * 10);
      }
      mission.door = door;
    }
    setChip(def.giver + ' — ' + def.line);
  }

  function showGate() {
    if (!mission || !mission.gates) return;
    var g = mission.gates[mission.gate];
    if (!g) return;
    if (!objective) objective = glowAt(g.x, g.z, 0x7dffe1);
    objective.position.set(g.x, 0, g.z);
    objective.scale.setScalar(3.1);
    objective.visible = true;
  }

  function fail(api, why) {
    if (!mission) return;
    var fine = 200 + save.mission * 80;
    save.money = Math.max(0, save.money - fine);
    mission = null;
    hideEnemies();
    if (objective) objective.visible = false;
    placeMarker();
    syncCash();
    var overlay = document.getElementById('missionOverlay');
    var fineEl = document.getElementById('missionFine');
    if (fineEl) fineEl.textContent = (why || 'Too slow') + ' — lost $' + fine;
    if (overlay) overlay.hidden = false;
    setChip('Mission failed');
    if (api && api.popup) api.popup('Mission failed', '#ff6644');
    writeSave();
    markerArmed = false;
  }

  function win(api) {
    var def = mission.def;
    var pay = def.pay + save.crewRank * 150;
    save.money += pay;
    if (api && api.popup) api.popup('Job complete — ' + def.giver + ': clean. +$' + pay, '#3ddc6a');
    mission = null;
    markerArmed = false;
    hideEnemies();
    if (objective) objective.visible = false;
    if (def.kind === 'boss') {
      save.boss = true;
      save.turf = true;
      save.money += 8000;
      save.garage.push({ type: 'super', color: 0x6a2ca8 });
      showTurf();
      party = true;
      if (api && api.party) api.party();
      setChip('Grove Street owns the turf');
    } else {
      save.mission += 1;
      placeMarker();
      setChip(missionDef() ? 'Next job is on the map' : 'Turf is quiet');
    }
    writeSave();
    syncCash();
  }

  function showTurf() {
    if (!scene || turfMesh) return;
    var c = cell(6, 6);
    turfMesh = new T.Mesh(
      new T.PlaneGeometry(28, 28),
      new T.MeshLambertMaterial({ color: 0x3d8f4a, transparent: true, opacity: 0.55 })
    );
    turfMesh.rotation.x = -Math.PI / 2;
    turfMesh.position.set(c.x, 0.05, c.z);
    turfMesh.userData.decorative = true;
    scene.add(turfMesh);
  }

  function stepEnemies(dt, api) {
    var i;
    for (i = 0; i < enemies.length; i++) {
      var unit = enemies[i];
      if (!unit.shown) continue;
      var tx = api.player.position.x;
      var tz = api.player.position.z;
      if (mission && mission.def.kind === 'protect') {
        var home = mission.door || walk(3, 1, 0);
        tx = home.x;
        tz = home.z;
        if (dist2(unit.group.position.x, unit.group.position.z, home.x, home.z) < 9) {
          fail(api, 'They reached the lawn');
          return;
        }
      }
      var dx = tx - unit.group.position.x;
      var dz = tz - unit.group.position.z;
      var len = Math.sqrt(dx * dx + dz * dz) || 1;
      var speed = unit.boss ? 8.4 : 7.1;
      if (len > 2.2) {
        unit.group.position.x += dx / len * speed * dt;
        unit.group.position.z += dz / len * speed * dt;
        if (window.CityCollide) window.CityCollide.collide(unit.group.position, 0.45, solidList());
        unit.group.position.y = 0.22;
      }
      unit.group.rotation.y = Math.atan2(dx, dz);
      unit.cd -= dt;
      if (unit.cd <= 0 && len < 20 && api.shot) {
        unit.cd = unit.boss ? 0.38 : 0.7;
        api.shot(unit.group.position.x, 1.4, unit.group.position.z, api.player.position.x, api.player.position.y + 1.1, api.player.position.z, 0xc45cff);
        var reach = mission && mission.def.kind === 'protect'
          ? dist2(unit.group.position.x, unit.group.position.z, api.player.position.x, api.player.position.z)
          : len * len;
        if (reach < 18 * 18) api.hurt(unit.boss ? 18 : 11);
      }
    }
  }

  function livingCount() {
    var n = 0;
    var i;
    for (i = 0; i < enemies.length; i++) if (enemies[i].shown && enemies[i].hp > 0) n += 1;
    return n;
  }

  function stepMission(dt, api) {
    if (!mission) return;
    mission.time -= dt;
    if (mission.time <= 0) {
      fail(api, 'Time');
      return;
    }
    var def = mission.def;
    if (def.kind === 'fight' || def.kind === 'protect') {
      if (mission.kills >= def.count) win(api);
    }
    if (def.kind === 'boss') {
      if (enemies[0].hp <= 0) win(api);
    }
    if (def.kind === 'steal' && api.car && api.car.id === mission.carId) {
      var home = (layout && layout.safehouse) ? layout.safehouse : lane(3, 1, 0);
      if (dist2(api.player.position.x, api.player.position.z, home.x, home.z) < 36) win(api);
    }
    if (def.kind === 'race' && api.car) {
      var gate = mission.gates[mission.gate];
      if (gate && dist2(api.player.position.x, api.player.position.z, gate.x, gate.z) < 64) {
        mission.gate += 1;
        if (mission.gate >= mission.gates.length) win(api);
        else showGate();
      }
    }
    var chip = document.getElementById('missionText');
    if (chip && mission) {
      var extra = '';
      if (def.kind === 'fight' || def.kind === 'protect') extra = ' · ' + mission.kills + '/' + def.count;
      else if (def.kind === 'boss') extra = enemies[0].hp > 0 ? ' · Vince up' : ' · Vince down';
      else if (def.kind === 'race' && mission.gates) extra = ' · gate ' + Math.min(mission.gate + 1, mission.gates.length) + '/' + mission.gates.length;
      else if (def.kind === 'steal') extra = ' · bring the car home';
      chip.textContent = def.giver + ' ' + Math.ceil(mission.time) + 's' + extra + ' — ' + def.line;
    }
  }

  function step(dt, api) {
    audio = api.audio || audio;
    var pulse = 0.75 + Math.sin(performance.now() * 0.006) * 0.2;
    if (marker && marker.visible) {
      marker.scale.setScalar(pulse);
      var def = missionDef();
      var onMark = def && dist2(api.player.position.x, api.player.position.z, marker.position.x, marker.position.z) < 5.8;
      if (!onMark) markerArmed = true;
      if (onMark && markerArmed) startMission(api);
    }
    if (objective && objective.visible) objective.scale.setScalar(pulse);
    var i;
    for (i = 0; i < cashBits.length; i++) {
      var bit = cashBits[i];
      if (bit.taken) continue;
      bit.mesh.rotation.y += dt * 2;
      if (dist2(api.player.position.x, api.player.position.z, bit.x, bit.z) < 2.4) {
        bit.taken = true;
        bit.mesh.visible = false;
        save.cashTaken[bit.id] = 1;
        save.money += 100;
        syncCash();
        if (api.popup) api.popup('+$100', '#3ddc6a');
      }
    }
    if (api.car && api.hitWall && !api.car.hitCd) {
      hurtCar(api.car, 5, api);
      api.car.hitCd = 0.4;
    }
    if (api.car && api.car.hitCd) api.car.hitCd = Math.max(0, api.car.hitCd - dt);
    if (api.car && api.car.smoke) {
      api.car.smoke.visible = api.car.hp < api.car.maxHp * 0.55 && !api.car.dead;
      api.car.fire.visible = api.car.hp < api.car.maxHp * 0.28 && api.car.hp > 0;
    }
    stepEnemies(dt, api);
    stepMission(dt, api);
    stepRadio(dt);
    if (party && world.crew) {
      var lawn = walk(3, 1, -3);
      for (i = 0; i < world.crew.length; i++) {
        world.crew[i].following = false;
        world.crew[i].group.position.set(lawn.x + i * 1.5, 0.22, lawn.z);
      }
      party = false;
    }
  }

  function damageFromShot(test, dmg) {
    var hit = false;
    var i;
    var amount = (dmg == null ? 28 : dmg) + save.crewRank * 4;
    for (i = 0; i < enemies.length; i++) {
      var unit = enemies[i];
      if (!unit.shown || unit.hp <= 0) continue;
      if (test(unit.group.position.x, unit.group.position.z)) {
        var bossCap = dmg === 5 ? 4 : 9;
        unit.hp -= unit.boss ? Math.min(amount, bossCap) : amount;
        hit = true;
        if (unit.hp <= 0) {
          unit.shown = false;
          unit.group.visible = false;
          if (mission) mission.kills += 1;
          save.money += unit.boss ? 1500 : 75;
          syncCash();
        }
      }
    }
    return hit;
  }

  function services() {
    if (layout && layout.services && layout.services.length) {
      var named = {
        garage: 'Garage', guns: 'Gun counter', pizza: 'Pizza job', taxi: 'Taxi stand',
        dealer: 'Car dealer', chop: 'Chop shop', beachhouse: 'Beach house', loft: 'Downtown loft',
        crew: 'Crew upgrades'
      };
      var out = [];
      var n;
      for (n = 0; n < layout.services.length; n++) {
        var spot = layout.services[n];
        out.push({ id: spot.id, x: spot.x, z: spot.z, label: named[spot.id] || spot.label || spot.id });
      }
      return out;
    }
    if (layout) {
      var custom = [];
      if (layout.garage) custom.push({ id: 'garage', x: layout.garage.x, z: layout.garage.z, label: 'Garage' });
      if (layout.gunshop) custom.push({ id: 'guns', x: layout.gunshop.x, z: layout.gunshop.z, label: 'Gun counter' });
      return custom;
    }
    var grove = lane(3, 1, 7);
    var pizza = walk(4, 3, 0);
    var taxi = lane(5, 5, -6);
    var dealer = lane(5, 5, 6);
    var chop = lane(7, 3, 0);
    var beach = walk(1, 5, 0);
    var loft = walk(5, 6, 0);
    var guns = walk(4, 1, 5);
    var crew = walk(3, 1, -6);
    return [
      { id: 'garage', x: grove.x, z: grove.z, label: 'Garage' },
      { id: 'pizza', x: pizza.x, z: pizza.z, label: 'Pizza job' },
      { id: 'taxi', x: taxi.x, z: taxi.z, label: 'Taxi stand' },
      { id: 'dealer', x: dealer.x, z: dealer.z, label: 'Car dealer' },
      { id: 'chop', x: chop.x, z: chop.z, label: 'Chop shop' },
      { id: 'beachhouse', x: beach.x, z: beach.z, label: 'Beach house' },
      { id: 'loft', x: loft.x, z: loft.z, label: 'Downtown loft' },
      { id: 'guns', x: guns.x, z: guns.z, label: 'Gun counter' },
      { id: 'crew', x: crew.x, z: crew.z, label: 'Crew upgrades' }
    ];
  }

  var side = null;

  function nearestService(pos) {
    var list = services();
    var best = null;
    var bestD = 20;
    var i;
    for (i = 0; i < list.length; i++) {
      var d = dist2(pos.x, pos.z, list[i].x, list[i].z);
      if (d < bestD) { bestD = d; best = list[i]; }
    }
    return best;
  }

  function servicePrompt(pos, car) {
    if (side && side.phase === 'pizza') return 'Drop the pizza on the green marker';
    if (side && side.phase === 'taxi') return 'Fare is in. Drive to the marker';
    var spot = nearestService(pos);
    if (!spot) return '';
    if (spot.id === 'garage' && car) return car.paintedHere ? 'E — Store this car' : 'E — Paint this car';
    if (spot.id === 'garage') return save.garage.length ? 'E — Pull a car out' : 'Garage is empty';
    if (spot.id === 'chop' && car) return 'E — Sell ' + TYPES[car.type].name + ' $' + sellPrice(car);
    if (spot.id === 'dealer') return 'E — Buy ' + TYPES[OFFER[offerI]].name + ' $' + TYPES[OFFER[offerI]].price;
    if (spot.id === 'pizza') return 'E — Pizza delivery $220';
    if (spot.id === 'taxi') return 'E — Taxi fare $400';
    if (spot.id === 'beachhouse') return save.houses.beach ? 'E — Sleep and save' : 'E — Buy the beach house $6000';
    if (spot.id === 'loft') return save.houses.loft ? 'E — Sleep and save' : 'E — Buy the loft $14000';
    if (spot.id === 'guns') return 'E — ' + GUNS[gunI].name + ' $' + GUNS[gunI].price;
    if (spot.id === 'crew') return 'E — Crew gear $1800 (rank ' + save.crewRank + ')';
    return '';
  }

  function sellPrice(car) {
    var base = TYPES[car.type] ? TYPES[car.type].pay : 400;
    var shape = Math.max(0.25, car.hp / (car.maxHp || 70));
    return Math.round(base * shape);
  }

  function pay(n) {
    if (save.money < n) return false;
    save.money -= n;
    syncCash();
    return true;
  }

  function spawnGarageCar(entry) {
    var grove = (layout && layout.garage) ? layout.garage : lane(3, 1, 8);
    var car = makeCar(entry.type, entry.color || 0xf4f1ea, grove.x, grove.z, Math.PI / 2);
    cars.push(car);
    return car;
  }

  function serviceUse(pos, car, api) {
    if (side && side.phase === 'pizza') {
      if (dist2(pos.x, pos.z, side.x, side.z) < 10) {
        save.money += 220;
        syncCash();
        if (objective) objective.visible = false;
        side = null;
        if (api.popup) api.popup('Pizza delivered +$220', '#3ddc6a');
        return true;
      }
    }
    if (side && side.phase === 'taxi' && car) {
      if (dist2(pos.x, pos.z, side.x, side.z) < 16) {
        save.money += 400;
        syncCash();
        if (objective) objective.visible = false;
        side = null;
        if (api.popup) api.popup('Fare paid +$400', '#3ddc6a');
        return true;
      }
    }
    var spot = nearestService(pos);
    if (!spot) return false;
    if (spot.id === 'chop' && car) {
      var cash = sellPrice(car);
      save.money += cash;
      car.dead = true;
      car.occupied = false;
      car.group.visible = false;
      syncCash();
      if (api.popup) api.popup('Chopped +$' + cash, '#f0c94a');
      if (api.clearCar) api.clearCar();
      return true;
    }
    if (spot.id === 'garage' && car) {
      var paints = [0xf4f1ea, 0xc0392b, 0x1d4e89, 0xd4a017, 0x3d8f4a, 0x111111];
      if (!car.paintedHere) {
        var pi = 0;
        var pj;
        for (pj = 0; pj < paints.length; pj++) if (paints[pj] === car.color) pi = pj;
        paintCar(car, paints[(pi + 1) % paints.length]);
        car.paintedHere = true;
        if (api.popup) api.popup('Painted. E again to store.', '#f3d36b');
        return true;
      }
      save.garage.push({ type: car.type, color: car.color || 0xf4f1ea });
      car.dead = true;
      car.occupied = false;
      car.group.visible = false;
      if (api.popup) api.popup('Parked in the garage', '#f3d36b');
      if (api.clearCar) api.clearCar();
      return true;
    }
    if (spot.id === 'garage' && !car && save.garage.length) {
      var entry = save.garage.pop();
      var pulled = spawnGarageCar(entry);
      pulled.cracked = true;
      if (api.popup) api.popup(TYPES[pulled.type].name + ' is in the driveway', '#f3d36b');
      return true;
    }
    if (spot.id === 'dealer') {
      var kind = OFFER[offerI % OFFER.length];
      offerI += 1;
      if (!pay(TYPES[kind].price)) {
        if (api.popup) api.popup('Short on cash', '#ff6644');
        return true;
      }
      save.garage.push({ type: kind, color: 0xf4f1ea });
      if (api.popup) api.popup('Bought a ' + TYPES[kind].name, '#3ddc6a');
      return true;
    }
    if (spot.id === 'pizza' && !side) {
      var drop = walk(2, 5, 0);
      side = { phase: 'pizza', x: drop.x, z: drop.z };
      if (!objective) objective = glowAt(drop.x, drop.z, 0xf0c94a);
      objective.position.set(drop.x, 0, drop.z);
      objective.visible = true;
      if (api.popup) api.popup('Pizza is hot. Move.', '#f0c94a');
      return true;
    }
    if (spot.id === 'taxi' && !side) {
      if (!car) {
        if (api.popup) api.popup('Need a car for the fare', '#f3d36b');
        return true;
      }
      var dest = lane(8, 6, 0);
      side = { phase: 'taxi', x: dest.x, z: dest.z };
      if (!objective) objective = glowAt(dest.x, dest.z, 0x7dffe1);
      objective.position.set(dest.x, 0, dest.z);
      objective.visible = true;
      if (api.popup) api.popup('Fare hops in. Downtown.', '#7dffe1');
      return true;
    }
    if (spot.id === 'beachhouse' || spot.id === 'loft') {
      var key = spot.id === 'beachhouse' ? 'beach' : 'loft';
      var cost = key === 'beach' ? 6000 : 14000;
      if (!save.houses[key]) {
        if (!pay(cost)) {
          if (api.popup) api.popup('Short on cash', '#ff6644');
          return true;
        }
        save.houses[key] = 1;
        if (api.popup) api.popup('The keys are yours', '#3ddc6a');
        return true;
      }
      writeSave();
      if (api.popup) api.popup('Slept. Game saved.', '#3ddc6a');
      if (api.healFull) api.healFull();
      return true;
    }
    if (spot.id === 'guns') {
      var gun = GUNS[gunI % GUNS.length];
      gunI += 1;
      if (save.guns[gun.id]) {
        if (!pay(80)) {
          if (api.popup) api.popup('Short on ammo money', '#ff6644');
          return true;
        }
        if (api.giveGun) api.giveGun(gun.id, true);
        if (api.popup) api.popup(gun.name + ' ammo', '#f3d36b');
        return true;
      }
      if (!pay(gun.price)) {
        if (api.popup) api.popup('Short on cash', '#ff6644');
        return true;
      }
      save.guns[gun.id] = 1;
      if (api.giveGun) api.giveGun(gun.id, false);
      if (api.popup) api.popup(gun.name + ' is yours', '#3ddc6a');
      return true;
    }
    if (spot.id === 'crew') {
      if (save.crewRank >= 3) {
        if (api.popup) api.popup('Crew is already strapped', '#f3d36b');
        return true;
      }
      if (!pay(1800)) {
        if (api.popup) api.popup('Short on cash', '#ff6644');
        return true;
      }
      save.crewRank += 1;
      if (api.popup) api.popup('Crew rank ' + save.crewRank, '#8fd18a');
      return true;
    }
    return false;
  }

  function syncCash() {
    var el = document.getElementById('cashText');
    if (el) el.textContent = '$' + save.money;
  }

  function setChip(text) {
    var el = document.getElementById('missionText');
    if (el) el.textContent = text || '';
  }

  function writeSave() {
    try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch (err) {}
  }

  function readSave() {
    try {
      var raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return null;
      var data = JSON.parse(raw);
      if (!data || data.v !== 1) return null;
      return data;
    } catch (err) { return null; }
  }

  function applySave(data) {
    save = data || blank();
    if (!save.guns) save.guns = {};
    if (!save.ammo) save.ammo = {};
    if (!save.houses) save.houses = {};
    if (!save.garage) save.garage = [];
    if (!save.cashTaken) save.cashTaken = {};
    if (!save.outfit) save.outfit = 0;
    if (save.hair == null) save.hair = 0;
    if (save.x == null) save.x = null;
    syncCash();
    placeMarker();
    if (save.turf) showTurf();
  }

  function load() {
    var data = readSave();
    if (data) applySave(data);
    else applySave(blank());
    return save;
  }

  function reset() {
    try { localStorage.removeItem(SAVE_KEY); } catch (err) {}
    save = blank();
    mission = null;
    side = null;
    party = false;
    hideEnemies();
    if (objective) objective.visible = false;
    if (turfMesh) {
      scene.remove(turfMesh);
      turfMesh = null;
    }
    var i;
    for (i = 0; i < cashBits.length; i++) {
      cashBits[i].taken = false;
      cashBits[i].mesh.visible = true;
    }
    placeMarker();
    syncCash();
    setChip('');
  }

  function sleepSave(api) {
    if (api && api.outfit) save.outfit = api.outfit();
    writeSave();
    if (api && api.popup) api.popup('Slept. Game saved.', '#3ddc6a');
  }

  var STATIONS = [
    { name: 'Grove FM 98.4', kind: 'hop' },
    { name: 'Radio Los Santos', kind: 'funk' },
    { name: 'Playback FM', kind: 'rock' },
    { name: 'K-Rose', kind: 'talk' }
  ];

  function nextRadio() {
    if (!radioOn) {
      radioOn = true;
      return STATIONS[radioI].name;
    }
    radioI = (radioI + 1) % STATIONS.length;
    stopVoices();
    return STATIONS[radioI].name;
  }

  function stopVoices() {
    var i;
    for (i = 0; i < voices.length; i++) {
      try { voices[i].stop(); } catch (err) {}
    }
    voices = [];
  }

  function tone(freq, dur, type, gain) {
    if (!audio || audio.state !== 'running') return;
    try {
      var o = audio.createOscillator();
      var g = audio.createGain();
      o.type = type || 'square';
      o.frequency.setValueAtTime(freq, audio.currentTime);
      g.gain.setValueAtTime(gain || 0.03, audio.currentTime);
      g.gain.exponentialRampToValueAtTime(0.0001, audio.currentTime + dur);
      o.connect(g);
      g.connect(audio.destination);
      o.start();
      o.stop(audio.currentTime + dur);
      voices.push(o);
    } catch (err) {}
  }

  var radioClock = 0;
  function stepRadio(dt) {
    if (!radioOn) return;
    radioClock -= dt;
    if (radioClock > 0) return;
    var kind = STATIONS[radioI].kind;
    if (kind === 'hop') {
      tone(70, 0.08, 'sine', 0.05);
      tone(180 + Math.random() * 40, 0.05, 'square', 0.02);
      radioClock = 0.24;
    } else if (kind === 'rock') {
      tone(90 + (Math.random() > 0.5 ? 0 : 50), 0.12, 'sawtooth', 0.03);
      radioClock = 0.18;
    } else if (kind === 'funk') {
      tone(110, 0.1, 'triangle', 0.04);
      tone(165, 0.08, 'sine', 0.02);
      radioClock = 0.28;
    } else {
      tone(220 + Math.random() * 180, 0.14, 'square', 0.015);
      radioClock = 0.22 + Math.random() * 0.2;
    }
  }

  function radioName() {
    return radioOn ? STATIONS[radioI].name : 'Radio off';
  }

  function blip() {
    if (mission && objective && objective.visible) {
      return { x: objective.position.x, z: objective.position.z, color: '#7dffe1' };
    }
    if (marker && marker.visible) return { x: marker.position.x, z: marker.position.z, color: '#f3d36b' };
    if (side) return { x: side.x, z: side.z, color: '#f0c94a' };
    return null;
  }

  function topSpeed(car) {
    var spec = TYPES[car.type] || TYPES.junk;
    return spec.top;
  }

  function closeFail() {
    var overlay = document.getElementById('missionOverlay');
    if (overlay) overlay.hidden = true;
    markerArmed = false;
  }

  function solidList() {
    if (useExtra) return extraSolids;
    return world && world.buildings ? world.buildings : [];
  }

  function setSolids(list) {
    if (!list) {
      useExtra = false;
      extraSolids = [];
      return;
    }
    useExtra = true;
    extraSolids = list;
  }

  function setDecorVisible(on) {
    var i;
    for (i = 0; i < cars.length; i++) {
      if (cars[i].spawned || cars[i].occupied) continue;
      cars[i].group.visible = !!on && !cars[i].dead;
    }
    for (i = 0; i < cashBits.length; i++) cashBits[i].mesh.visible = !!on && !cashBits[i].taken;
    if (!on && marker) marker.visible = false;
    if (on && !layout) placeMarker();
  }

  function clearSpawned() {
    var i;
    for (i = cars.length - 1; i >= 0; i--) {
      if (!cars[i].spawned || cars[i].occupied) continue;
      if (cars[i].group.parent) cars[i].group.parent.remove(cars[i].group);
      cars.splice(i, 1);
    }
  }

  function parkFarCars() {
    var i;
    for (i = cars.length - 1; i >= 0; i--) {
      var car = cars[i];
      if (car.spawned || car.occupied || car.dead) continue;
      if (car.group.position.x < 800) continue;
      save.garage.push({ type: car.type, color: car.color });
      if (car.group.parent) car.group.parent.remove(car.group);
      cars.splice(i, 1);
    }
  }

  function spawnParked(type, color, x, z, yaw) {
    var car = makeCar(type, color, x, z, yaw || 0);
    car.spawned = true;
    car.held = true;
    cars.push(car);
    return car;
  }

  function bindLayout(next) {
    if (mission) {
      hideEnemies();
      if (objective) objective.visible = false;
      mission = null;
    }
    if (!next) parkFarCars();
    layout = next || null;
    clearSpawned();
    placeMarker();
  }

  window.CityLife = {
    boot: boot,
    load: load,
    reset: reset,
    step: step,
    crackNearest: crackNearest,
    nearestOpen: nearestOpen,
    occupy: occupy,
    copsNear: copsNear,
    hurtCar: hurtCar,
    damageFromShot: damageFromShot,
    servicePrompt: servicePrompt,
    serviceUse: serviceUse,
    sleepSave: sleepSave,
    writeSave: writeSave,
    nextRadio: nextRadio,
    radioName: radioName,
    stationNames: function () {
      var names = [];
      var i;
      for (i = 0; i < STATIONS.length; i++) names.push(STATIONS[i].name);
      return names;
    },
    tune: function (name) {
      var i;
      for (i = 0; i < STATIONS.length; i++) {
        if (STATIONS[radioI].name === name) {
          if (!radioOn) return nextRadio();
          return name;
        }
        nextRadio();
      }
      return STATIONS[radioI].name;
    },
    carPoints: function () {
      var list = allCars();
      var out = [];
      var i;
      for (i = 0; i < list.length; i++) {
        if (!list[i].group || list[i].dead) continue;
        out.push({ x: list[i].group.position.x, z: list[i].group.position.z, r: 2.4 });
      }
      return out;
    },
    covers: function () {
      var list = allCars();
      var out = [];
      var i;
      for (i = 0; i < list.length; i++) {
        if (!list[i].group || list[i].dead || list[i].occupied) continue;
        out.push(list[i]);
      }
      return out;
    },
    stopRadio: function () { radioOn = false; stopVoices(); },
    blip: blip,
    money: function () { return save.money; },
    rank: function () { return save.crewRank; },
    topSpeed: topSpeed,
    guns: function () { return save.guns; },
    ammoPack: function () { return save.ammo || (save.ammo = {}); },
    rememberGun: function (id, pack) {
      save.guns[id] = 1;
      if (!save.ammo) save.ammo = {};
      if (pack) save.ammo[id] = { mag: pack.mag, reserve: pack.reserve };
      writeSave();
    },
    noteAmmo: function (id, mag, reserve) {
      if (!save.ammo) save.ammo = {};
      save.ammo[id] = { mag: mag, reserve: reserve };
    },
    saveNow: function (pos) {
      if (pos) {
        save.x = pos.x;
        save.z = pos.z;
        save.yaw = pos.yaw;
      }
      writeSave();
    },
    savedSpot: function () {
      if (save.x == null || save.z == null) return null;
      return { x: save.x, z: save.z, yaw: save.yaw || 0 };
    },
    missionInfo: function () {
      if (!mission) return null;
      return {
        kind: mission.def.kind,
        kills: mission.kills,
        time: mission.time,
        giver: mission.def.giver,
        line: mission.def.line,
        gate: mission.gate,
        gates: mission.gates || null,
        carId: mission.carId,
        door: mission.door || null,
        count: mission.def.count || 0
      };
    },
    foes: function () {
      var out = [];
      var i;
      for (i = 0; i < enemies.length; i++) {
        if (!enemies[i].shown || enemies[i].hp <= 0) continue;
        out.push({
          x: enemies[i].group.position.x,
          z: enemies[i].group.position.z,
          hp: enemies[i].hp,
          boss: !!enemies[i].boss
        });
      }
      return out;
    },
    carList: function () {
      var list = allCars();
      var out = [];
      var i;
      for (i = 0; i < list.length; i++) {
        if (!list[i].group || list[i].dead) continue;
        out.push({
          id: list[i].id,
          type: list[i].type,
          x: list[i].group.position.x,
          z: list[i].group.position.z,
          yaw: list[i].group.rotation.y
        });
      }
      return out;
    },
    carById: function (id) {
      var list = allCars();
      var i;
      for (i = 0; i < list.length; i++) if (list[i].id === id) return list[i];
      return null;
    },
    payIn: function (n) {
      save.money += n;
      syncCash();
      writeSave();
    },
    outfit: function () { return save.outfit || 0; },
    noteOutfit: function (n) { save.outfit = n; writeSave(); },
    hair: function () { return save.hair || 0; },
    noteHair: function (n) { save.hair = n; writeSave(); },
    closeFail: closeFail,
    bindLayout: bindLayout,
    setSolids: setSolids,
    setDecorVisible: setDecorVisible,
    spawnParked: spawnParked,
    clearSpawned: clearSpawned,
    trySpend: function (n) {
      if (save.money < n) return false;
      save.money -= n;
      syncCash();
      return true;
    },
    turf: function () { return !!save.turf; },
    pins: function () {
      var pin = null;
      if (layout && layout.main) {
        if (marker && marker.visible) pin = { x: marker.position.x, z: marker.position.z, pulse: true };
        else if (mission && objective && objective.visible) pin = { x: objective.position.x, z: objective.position.z, pulse: true };
        var houses = [];
        var svc = layout.services || [];
        var hi;
        for (hi = 0; hi < svc.length; hi++) {
          if (svc[hi].id === 'beachhouse' && save.houses.beach) houses.push({ x: svc[hi].x, z: svc[hi].z, name: 'Beach house' });
          if (svc[hi].id === 'loft' && save.houses.loft) houses.push({ x: svc[hi].x, z: svc[hi].z, name: 'Loft' });
        }
        return {
          mission: pin,
          garage: layout.garage ? { x: layout.garage.x, z: layout.garage.z } : null,
          houses: houses
        };
      }
      if (layout) return { mission: null, garage: layout.garage ? { x: layout.garage.x, z: layout.garage.z } : null, houses: [] };
      if (marker && marker.visible) pin = { x: marker.position.x, z: marker.position.z, pulse: true };
      else if (mission && objective && objective.visible) pin = { x: objective.position.x, z: objective.position.z, pulse: true };
      var houses = [];
      if (save.houses.beach) {
        var beach = walk(1, 5, 0);
        houses.push({ x: beach.x, z: beach.z, name: 'Beach house' });
      }
      if (save.houses.loft) {
        var loft = walk(5, 6, 0);
        houses.push({ x: loft.x, z: loft.z, name: 'Loft' });
      }
      var garage = lane(3, 1, 7);
      return { mission: pin, garage: { x: garage.x, z: garage.z }, houses: houses };
    },
    bossHp: function () {
      return enemies[0] ? { hp: enemies[0].hp, shown: enemies[0].shown, boss: enemies[0].boss } : null;
    },
    state: function () {
      return {
        money: save.money,
        mission: save.mission,
        boss: save.boss,
        active: !!mission,
        garage: save.garage.length,
        rank: save.crewRank,
        turf: !!save.turf,
        houses: save.houses
      };
    }
  };
})();
