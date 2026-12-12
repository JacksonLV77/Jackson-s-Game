/*
 * Streets, safehouse, cage, airport, pedestrians, and the motorcycle.
 * Classic script. Expects a global THREE.
 * Public API: window.GameMap.dress(scene, city)
 */
(function () {
  'use strict';

  var T = window.THREE;

  function box(w, h, d, color) {
    var mesh = new T.Mesh(
      new T.BoxGeometry(w, h, d),
      new T.MeshLambertMaterial({ color: color })
    );
    mesh.castShadow = false;
    mesh.receiveShadow = true;
    return mesh;
  }

  function dress(scene, city) {
    var asphalt = new T.MeshLambertMaterial({ color: 0x3c4148 });
    var sidewalkMat = new T.MeshLambertMaterial({ color: 0xc9c3b4 });
    var lineMat = new T.MeshLambertMaterial({ color: 0xe6c84a });
    var walkMat = new T.MeshLambertMaterial({ color: 0xf4f1ea });
    scene.traverse(function (obj) {
      if (obj.isMesh && obj.userData && obj.userData.kind === 'ground') obj.material = asphalt;
    });

    var COLS = 6;
    var ROWS = 7;
    var BLOCK = 28;
    var ORIGIN_X = 20;
    var originZ = -((ROWS - 1) * BLOCK) / 2;
    var i;

    for (i = 0; i < COLS - 1; i++) {
      var rx = ORIGIN_X + (i + 0.5) * BLOCK;
      addSidewalk(scene, sidewalkMat, rx - 5.2, 0.16, 0, 2.2, 204);
      addSidewalk(scene, sidewalkMat, rx + 5.2, 0.16, 0, 2.2, 204);
      var line = box(0.28, 0.04, 150, 0xe6c84a);
      line.material = lineMat;
      line.position.set(rx, 0.2, 0);
      scene.add(line);
    }
    for (i = 0; i < ROWS - 1; i++) {
      var rz = originZ + (i + 0.5) * BLOCK;
      addSidewalk(scene, sidewalkMat, 90, 0.16, rz - 5.2, 176, 2.2);
      addSidewalk(scene, sidewalkMat, 90, 0.16, rz + 5.2, 176, 2.2);
    }

    var cageX = ORIGIN_X + 2.5 * BLOCK;
    var cageZ = originZ + 2.5 * BLOCK;
    var stripe;
    for (i = -3; i <= 3; i++) {
      stripe = box(7.2, 0.05, 0.45, 0xf7f4ee);
      stripe.material = walkMat;
      stripe.position.set(cageX, 0.21, cageZ + i * 0.9);
      scene.add(stripe);
    }

    var cage = buildCage(scene, cageX, cageZ);
    var house = buildSafehouse(scene, city);
    var bike = buildBike(scene, house.park);
    var airport = buildAirport(scene, city);
    var peds = buildPeds(scene);

    return {
      spawn: house.spawn,
      floor: { minX: 6, maxX: 248, minZ: -128, maxZ: 120, y: 0.22 },
      safeFloor: house.floor,
      interior: house.interior,
      safeWalls: house.walls,
      keepOut: house.keepOut,
      cage: { x: cageX, z: cageZ },
      bike: bike,
      bikePark: house.park.clone(),
      airport: airport,
      openCage: cage.open,
      resetCage: cage.reset,
      step: function (dt, danger) { stepPeds(peds, dt, danger); }
    };
  }

  function addSidewalk(scene, mat, x, y, z, w, d) {
    var mesh = new T.Mesh(new T.BoxGeometry(w, 0.08, d), mat);
    mesh.position.set(x, y, z);
    mesh.userData.kind = 'ground';
    scene.add(mesh);
  }

  function buildCage(scene, x, z) {
    var group = new T.Group();
    group.position.set(x, 0, z);
    var post = 0x8d97a3;
    var bar = 0xb7c0cb;
    var corners = [[-4.2, -4.2], [4.2, -4.2], [4.2, 4.2], [-4.2, 4.2]];
    var i;
    for (i = 0; i < corners.length; i++) {
      var p = box(0.28, 8.5, 0.28, post);
      p.position.set(corners[i][0], 4.25, corners[i][1]);
      group.add(p);
    }
    function rail(px, pz, sx, sz) {
      var m = box(sx, 0.16, sz, bar);
      m.position.set(px, 7.6, pz);
      group.add(m);
    }
    rail(0, -4.2, 8.4, 0.16);
    rail(0, 4.2, 8.4, 0.16);
    rail(-4.2, 0, 0.16, 8.4);
    rail(4.2, 0, 0.16, 8.4);
    var door = new T.Group();
    for (i = -3; i <= 3; i++) {
      var b = box(0.14, 7.4, 0.14, bar);
      b.position.set(0, 3.7, i * 1.15);
      door.add(b);
    }
    door.position.set(4.2, 0, 0);
    group.add(door);
    scene.add(group);
    var homeX = door.position.x;
    return {
      open: function () { door.position.x = homeX + 6.5; },
      reset: function () { door.position.x = homeX; }
    };
  }

  function buildSafehouse(scene, city) {
    var cz = 18;
    var minX = 196;
    var maxX = 220;
    var minZ = 6;
    var maxZ = 30;
    var cx = (minX + maxX) / 2;
    var h = 7.4;
    var wall = 0xc96b4a;
    var gap0 = cz - 2;
    var gap1 = cz + 2;
    var walls = [];

    function solid(w, height, d, x, y, z, color) {
      var mesh = box(w, height, d, color || wall);
      mesh.position.set(x, y, z);
      mesh.userData.kind = 'building';
      mesh.userData.role = 'safehouse';
      scene.add(mesh);
      city.buildings.push(mesh);
      walls.push(mesh);
      return mesh;
    }

    var southLen = gap0 - minZ;
    var northLen = maxZ - gap1;
    solid(0.5, h, southLen, minX, h / 2, minZ + southLen / 2);
    solid(0.5, h, northLen, minX, h / 2, gap1 + northLen / 2);
    var lintel = solid(0.5, 1.6, gap1 - gap0, minX, h - 0.8, cz);
    solid(0.5, h, maxZ - minZ, maxX, h / 2, cz);
    solid(maxX - minX, h, 0.5, cx, h / 2, minZ);
    solid(maxX - minX, h, 0.5, cx, h / 2, maxZ);
    var roof = solid(maxX - minX + 0.8, 0.35, maxZ - minZ + 0.8, cx, h + 0.18, cz, 0x6f513c);
    roof.userData.kind = 'roof';
    roof.userData.surfaceY = h + 0.36;
    city.roofs.push(roof);

    var floorMat = new T.Mesh(
      new T.BoxGeometry(maxX - minX - 1.2, 0.08, maxZ - minZ - 1.2),
      new T.MeshLambertMaterial({ color: 0xd7c4a4 })
    );
    floorMat.position.set(cx, 0.36, cz);
    floorMat.userData.decorative = true;
    scene.add(floorMat);

    var sign = box(3.4, 0.7, 0.12, 0xffe566);
    sign.position.set(minX - 0.35, 3.2, cz);
    scene.add(sign);

    return {
      spawn: { x: cx, y: 0.62, z: cz, yaw: -Math.PI / 2 },
      floor: { minX: minX + 0.6, maxX: maxX - 0.6, minZ: minZ + 0.6, maxZ: maxZ - 0.6, y: 0.42 },
      interior: { minX: minX + 0.4, maxX: maxX - 0.4, minZ: minZ + 0.4, maxZ: maxZ - 0.4, floorY: 0.42 },
      keepOut: { minX: minX + 0.2, maxX: maxX - 0.2, minZ: minZ + 0.2, maxZ: maxZ - 0.2 },
      walls: walls,
      park: new T.Vector3(minX - 3.4, 0.22, cz),
      lintel: lintel
    };
  }

  function buildBike(scene, park) {
    var bike = new T.Group();
    bike.name = 'motorcycle';
    var body = box(0.38, 0.28, 1.35, 0xff5d8f);
    body.position.set(0, 0.62, 0);
    bike.add(body);
    var seat = box(0.32, 0.1, 0.42, 0x1a1a1a);
    seat.position.set(0, 0.8, -0.12);
    bike.add(seat);
    var tank = box(0.3, 0.16, 0.4, 0xffe566);
    tank.position.set(0, 0.78, 0.28);
    bike.add(tank);
    function wheel(z) {
      var w = new T.Mesh(
        new T.CylinderGeometry(0.28, 0.28, 0.12, 10),
        new T.MeshLambertMaterial({ color: 0x1c1c1c })
      );
      w.rotation.z = Math.PI / 2;
      w.position.set(0, 0.28, z);
      bike.add(w);
    }
    wheel(0.48);
    wheel(-0.48);
    bike.position.copy(park);
    scene.add(bike);
    return bike;
  }

  function buildAirport(scene, city) {
    var runway = box(110, 0.06, 10, 0x5c636c);
    runway.position.set(95, 0.2, -112);
    scene.add(runway);
    var paint = box(70, 0.02, 0.35, 0xf4f1ea);
    paint.position.set(95, 0.25, -112);
    scene.add(paint);

    var terminal = box(18, 5, 8, 0x7ec8ff);
    terminal.position.set(36, 2.7, -112);
    terminal.userData.kind = 'building';
    scene.add(terminal);
    city.buildings.push(terminal);

    function plane(x, z, tint) {
      var body = box(2.1, 1.6, 7.2, tint);
      body.position.set(x, 0.8, z);
      body.userData.kind = 'building';
      scene.add(body);
      city.buildings.push(body);
      var wing = box(7.5, 0.12, 1.3, tint);
      wing.position.set(x, 1.55, z);
      scene.add(wing);
      var tail = box(0.16, 1.4, 1.1, tint);
      tail.position.set(x, 2.3, z - 2.8);
      scene.add(tail);
    }
    plane(78, -108, 0xfffdf6);
    plane(128, -116, 0xffd84a);
    return { x: 95, z: -112 };
  }

  function buildPeds(scene) {
    var spots = [
      [40, -48], [66, -36], [100, 20], [124, 46],
      [52, 62], [146, -20], [78, 74], [160, 8]
    ];
    var shirts = [0xff5d8f, 0x2f6fed, 0x19a15a, 0xff8a00, 0x7d5cff, 0xffd84a, 0x14b8c7, 0xfffdf6];
    var list = [];
    var i;
    for (i = 0; i < spots.length; i++) {
      var g = new T.Group();
      var torso = box(0.38, 0.55, 0.22, shirts[i]);
      torso.position.y = 0.85;
      g.add(torso);
      var head = new T.Mesh(
        new T.SphereGeometry(0.16, 8, 6),
        new T.MeshLambertMaterial({ color: 0xc68642 })
      );
      head.position.y = 1.28;
      g.add(head);
      var legs = box(0.28, 0.4, 0.16, 0x243e86);
      legs.position.y = 0.38;
      g.add(legs);
      g.position.set(spots[i][0], 0.22, spots[i][1]);
      scene.add(g);
      list.push({ mesh: g, seed: i * 1.7 });
    }
    return list;
  }

  function stepPeds(list, dt, danger) {
    var i;
    for (i = 0; i < list.length; i++) {
      var ped = list[i];
      var x = ped.mesh.position.x;
      var z = ped.mesh.position.z;
      var dx = x - danger.x;
      var dz = z - danger.z;
      var dist = Math.sqrt(dx * dx + dz * dz) || 1;
      if (dist < 18) {
        x += (dx / dist) * 7 * dt;
        z += (dz / dist) * 7 * dt;
      } else {
        x += Math.sin(performance.now() * 0.001 + ped.seed) * 0.6 * dt;
      }
      if (x < 12) x = 12;
      if (x > 180) x = 180;
      if (z < -100) z = -100;
      if (z > 90) z = 90;
      ped.mesh.position.x = x;
      ped.mesh.position.y = 0.22;
      ped.mesh.position.z = z;
    }
  }

  window.GameMap = { dress: dress };
})();
