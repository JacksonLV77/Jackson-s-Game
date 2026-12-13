/*
 * Crime City streets, blocks, safehouse, gun shop, and motorcycle.
 * Classic script. Expects a global THREE.
 * Public API: window.GameMap.build(scene)
 */
(function () {
  'use strict';

  var T = window.THREE;
  var COLS = 4;
  var ROWS = 4;
  var CELL = 34;
  var ROAD = 12;
  var ORIGIN_X = 18;
  var ORIGIN_Z = -68;
  var VERT_NAMES = ['Pier Ave', 'Market St', 'Crown Ave', 'Lumen St', 'Harbor Ave'];
  var HORIZ_NAMES = ['Front St', 'Cedar St', 'Union St', 'Hill St', 'North Rd'];
  var WALL_COLORS = [0x8d4b3c, 0x6d655c, 0xc4a574, 0x3e5c56, 0x5c3a48, 0xd5cfc2, 0x4a5568, 0xa36b45];
  var SIGNS = ['LIQUOR', 'PIZZA', 'PAWN', 'MOTEL', 'DINER', 'BARBER', 'LAUNDRY', 'MARKET'];

  function roadX(i) { return ORIGIN_X + i * CELL; }
  function roadZ(j) { return ORIGIN_Z + j * CELL; }

  function blockCenter(ix, iz) {
    return {
      x: ORIGIN_X + (ix + 0.5) * CELL,
      z: ORIGIN_Z + (iz + 0.5) * CELL
    };
  }

  function hash(n) {
    var x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
    return x - Math.floor(x);
  }

  var GEO = {};
  var MAT = {};
  function sharedGeo(w, h, d) {
    var k = Math.round(w * 100) + 'x' + Math.round(h * 100) + 'x' + Math.round(d * 100);
    var g = GEO[k];
    if (!g) {
      g = new T.BoxGeometry(w, h, d);
      GEO[k] = g;
    }
    return g;
  }
  function sharedMat(color) {
    var k = String(color);
    var m = MAT[k];
    if (!m) {
      m = new T.MeshLambertMaterial({ color: color });
      MAT[k] = m;
    }
    return m;
  }
  function box(w, h, d, color) {
    var mesh = new T.Mesh(sharedGeo(w, h, d), sharedMat(color));
    mesh.castShadow = false;
    mesh.receiveShadow = true;
    return mesh;
  }

  var GLASS = null;
  function glassMat() {
    if (!GLASS) {
      GLASS = new T.MeshLambertMaterial({
        color: 0xffe2b0,
        emissive: 0xffb85a,
        emissiveIntensity: 0.5
      });
    }
    return GLASS;
  }

  var KINDS = [
    { id: 'bike', sign: 'BIKE MODS', bg: '#1c2430', fg: '#f3d36b' },
    { id: 'grocery', sign: 'GROCERY', bg: '#1f6b45', fg: '#f4f1ea' },
    { id: 'laundry', sign: 'LAUNDRY', bg: '#d8ecf5', fg: '#1c4d6e' },
    { id: 'diner', sign: 'DINER', bg: '#c0392b', fg: '#fff6e8' },
    { id: 'cafe', sign: 'CAFE', bg: '#6b3a2a', fg: '#f6e7c1' },
    { id: 'clothes', sign: 'CLOTHES', bg: '#f3d36b', fg: '#1c2430' },
    { id: 'arcade', sign: 'ARCADE', bg: '#24143a', fg: '#7dffe1' },
    { id: 'gym', sign: 'GYM', bg: '#2c3138', fg: '#f4f1ea' },
    { id: 'pawn', sign: 'PAWN', bg: '#f0c94a', fg: '#1c2430' },
    { id: 'bank', sign: 'BANK', bg: '#1d4e89', fg: '#f4f1ea' },
    { id: 'barber', sign: 'BARBER', bg: '#f4efe6', fg: '#2c241c' },
    { id: 'liquor', sign: 'LIQUOR', bg: '#3a1d4e', fg: '#f3d36b' },
    { id: 'pizza', sign: 'PIZZA', bg: '#a33b24', fg: '#fff4e0' },
    { id: 'motel', sign: 'MOTEL', bg: '#6d3a5c', fg: '#f4f1ea' }
  ];

  function build(scene) {
    var buildings = [];
    var roofs = [];
    var minX = ORIGIN_X - 10;
    var maxX = ORIGIN_X + COLS * CELL + 10;
    var minZ = ORIGIN_Z - 10;
    var maxZ = ORIGIN_Z + ROWS * CELL + 10;
    var bounds = { minX: minX, maxX: maxX, minZ: minZ, maxZ: maxZ };

    scene.background = new T.Color(0x8eb4c9);
    scene.fog = new T.Fog(0xb7c9d4, 90, 280);
    scene.add(new T.HemisphereLight(0xd5e6f2, 0x8a8175, 0.72));
    var sun = new T.DirectionalLight(0xfff1d6, 0.95);
    sun.position.set(40, 90, 24);
    scene.add(sun);

    var ground = new T.Mesh(
      new T.PlaneGeometry(maxX - minX, maxZ - minZ),
      new T.MeshLambertMaterial({ color: 0x3a3e44, map: roadTexture(bounds) })
    );
    ground.rotation.x = -Math.PI / 2;
    ground.position.set((minX + maxX) / 2, 0.02, (minZ + maxZ) / 2);
    ground.userData.kind = 'ground';
    scene.add(ground);

    var bag = { buildings: buildings, roofs: roofs, floors: [], rooms: [], stations: [], n: 0 };
    var blocks = [];
    var ix;
    var iz;
    for (ix = 0; ix < COLS; ix++) {
      for (iz = 0; iz < ROWS; iz++) {
        blocks.push(addBlock(scene, bag, ix, iz));
      }
    }

    addCurbs(scene);
    var lights = addStreetlights(scene);
    var signals = addSignals(scene);
    addTrees(scene);
    addCars(scene);

    var cityBag = { buildings: buildings, roofs: roofs };
    var house = buildSafehouse(scene, cityBag);
    var shop = buildGunShop(scene, cityBag);
    var bike = buildBike(scene, house.park);
    if (house.parkYaw) bike.rotation.y = house.parkYaw;
    var peds = addCrowd(scene);

    var vertical = [];
    var horizontal = [];
    var i;
    for (i = 0; i <= COLS; i++) vertical.push({ x: roadX(i), name: VERT_NAMES[i] });
    for (i = 0; i <= ROWS; i++) horizontal.push({ z: roadZ(i), name: HORIZ_NAMES[i] });

    return {
      buildings: cityBag.buildings,
      roofs: cityBag.roofs,
      blocks: blocks,
      bounds: bounds,
      streets: { vertical: vertical, horizontal: horizontal },
      spawn: house.spawn,
      floor: { minX: minX, maxX: maxX, minZ: minZ, maxZ: maxZ, y: 0.22 },
      safeFloor: house.floor,
      floors: house.floors.concat(bag.floors),
      interior: house.interior,
      rooms: [house.interior, shop.room].concat(bag.rooms),
      stations: (house.stations || []).concat(bag.stations),
      safeWalls: house.walls,
      keepOut: house.keepOut,
      shop: shop,
      bike: bike,
      bikePark: house.park.clone(),
      showcase: { x: roadX(2), z: roadZ(2) },
      step: function (dt) {
        stepSignals(signals, dt);
        stepLamps(lights, dt);
        stepPeds(peds, dt);
      }
    };
  }

  function roadTexture(bounds) {
    var S = 1024;
    var canvas = document.createElement('canvas');
    canvas.width = S;
    canvas.height = S;
    var g = canvas.getContext('2d');
    g.fillStyle = '#3a3e44';
    g.fillRect(0, 0, S, S);

    function px(x, z) {
      return {
        x: (x - bounds.minX) / (bounds.maxX - bounds.minX) * S,
        y: (1 - (z - bounds.minZ) / (bounds.maxZ - bounds.minZ)) * S
      };
    }

    var ix;
    var iz;
    g.fillStyle = '#b7b1a4';
    for (ix = 0; ix < COLS; ix++) {
      for (iz = 0; iz < ROWS; iz++) {
        var c = blockCenter(ix, iz);
        var half = (CELL - ROAD) / 2;
        var a = px(c.x - half, c.z + half);
        var b = px(c.x + half, c.z - half);
        g.fillRect(a.x, a.y, b.x - a.x, b.y - a.y);
      }
    }

    g.strokeStyle = '#d8d2c4';
    g.lineWidth = 3;
    g.setLineDash([14, 16]);
    var i;
    for (i = 0; i <= COLS; i++) {
      var top = px(roadX(i), bounds.maxZ);
      var bot = px(roadX(i), bounds.minZ);
      g.beginPath();
      g.moveTo(top.x, top.y);
      g.lineTo(bot.x, bot.y);
      g.stroke();
    }
    for (i = 0; i <= ROWS; i++) {
      var left = px(bounds.minX, roadZ(i));
      var right = px(bounds.maxX, roadZ(i));
      g.beginPath();
      g.moveTo(left.x, left.y);
      g.lineTo(right.x, right.y);
      g.stroke();
    }
    g.setLineDash([]);

    g.strokeStyle = '#f4f1ea';
    g.lineWidth = 2;
    for (ix = 1; ix < COLS; ix++) {
      for (iz = 1; iz < ROWS; iz++) {
        paintCross(g, px, roadX(ix), roadZ(iz));
      }
    }

    var tex = new T.CanvasTexture(canvas);
    tex.needsUpdate = true;
    return tex;
  }

  function paintCross(g, px, x, z) {
    var k;
    for (k = -3; k <= 3; k++) {
      var a = px(x - 4.2, z + k * 0.7);
      var b = px(x - 2.4, z + k * 0.7 + 0.28);
      g.strokeStyle = '#f4f1ea';
      g.beginPath();
      g.moveTo(a.x, a.y);
      g.lineTo(b.x, b.y);
      g.stroke();
      a = px(x + k * 0.7, z - 4.2);
      b = px(x + k * 0.7 + 0.28, z - 2.4);
      g.beginPath();
      g.moveTo(a.x, a.y);
      g.lineTo(b.x, b.y);
      g.stroke();
    }
  }

  function addBlock(scene, bag, ix, iz) {
    var c = blockCenter(ix, iz);
    var span = CELL - ROAD - 0.3;
    var walk = box(span, 0.1, span, 0xb7b1a4);
    walk.position.set(c.x, 0.1, c.z);
    walk.userData.decorative = true;
    scene.add(walk);

    if ((ix === 3 && iz === 2) || (ix === 2 && iz === 2)) {
      return { x: c.x, z: c.z, w: span, d: span, special: true };
    }
    if (ix === 1 && iz === 2) {
      addLot(scene, bag.buildings, c.x, c.z, span);
      return { x: c.x, z: c.z, w: span, d: span, lot: true };
    }

    var curb = (CELL - ROAD) / 2;
    var frontWalk = 4.15;
    var depth = 6.35;
    var width = (CELL - ROAD) - 6.1;
    var zSouth = c.z - curb + frontWalk + depth / 2;
    var zNorth = c.z + curb - frontWalk - depth / 2;
    var hA = 5.1 + Math.floor(hash(ix * 19 + iz * 7) * 5);
    var hB = 4.7 + Math.floor(hash(ix * 3 + iz * 13 + 2) * 4);
    var colorA = WALL_COLORS[Math.floor(hash(ix + iz * 5) * WALL_COLORS.length)];
    var colorB = WALL_COLORS[Math.floor(hash(ix * 9 + iz + 4) * WALL_COLORS.length)];
    addEnterable(scene, bag, c.x, zSouth, width, depth, hA, colorA, -1);
    addEnterable(scene, bag, c.x, zNorth, width, depth, hB, colorB, 1);
    return { x: c.x, z: c.z, w: span, d: span };
  }

  function addEnterable(scene, bag, x, z, w, d, h, color, face) {
    var kind = KINDS[bag.n % KINDS.length];
    bag.n += 1;
    var tw = 0.38;
    var doorW = 2.45;
    var doorH = 3.15;
    var buildings = bag.buildings;
    var sideLen = (w - doorW) / 2;
    var frontZ = z + face * (d / 2 - tw / 2);
    var backZ = z - face * (d / 2 - tw / 2);

    function wall(ww, hh, dd, px, py, pz) {
      var mesh = box(ww, hh, dd, color);
      mesh.position.set(px, py, pz);
      mesh.userData.kind = 'building';
      scene.add(mesh);
      buildings.push(mesh);
      return mesh;
    }

    wall(tw, h, d, x - w / 2 + tw / 2, h / 2, z);
    wall(tw, h, d, x + w / 2 - tw / 2, h / 2, z);
    wall(w - tw * 2, h, tw, x, h / 2, backZ);
    wall(sideLen, h, tw, x - doorW / 2 - sideLen / 2, h / 2, frontZ);
    wall(sideLen, h, tw, x + doorW / 2 + sideLen / 2, h / 2, frontZ);
    if (h - doorH > 0.25) wall(doorW, h - doorH, tw, x, doorH + (h - doorH) / 2, frontZ);

    var roof = wall(w + 0.35, 0.28, d + 0.35, x, h + 0.14, z);
    roof.userData.kind = 'roof';
    roof.userData.surfaceY = h + 0.28;
    bag.roofs.push(roof);

    function decor(ww, hh, dd, col, px, py, pz) {
      var mesh = box(ww, hh, dd, col);
      mesh.position.set(px, py, pz);
      mesh.userData.decorative = true;
      scene.add(mesh);
      return mesh;
    }

    var floorY = 0.3;
    var ceilY = 3.32;
    decor(w - 1.05, 0.08, d - 1.05, 0x8d6848, x, floorY - 0.02, z);
    var ceil = decor(w - 1.15, 0.08, d - 1.15, 0xf6f1e8, x, ceilY, z);
    ceil.material = ceil.material.clone();
    ceil.material.emissive = new T.Color(0xffe6c2);
    ceil.material.emissiveIntensity = 0.28;
    decor(w - 1.3, 2.5, 0.08, 0xe7d8c4, x, 1.45, backZ - face * 0.12);

    var sign = labelPlane(kind.sign, Math.min(w * 0.62, 7.2), 1.05, kind.bg, kind.fg);
    sign.position.set(x, doorH + 0.7, frontZ + face * 0.28);
    if (face < 0) sign.rotation.y = Math.PI;
    scene.add(sign);
    var awning = decor(Math.min(w * 0.55, 6.4), 0.12, 1.15, 0xc0392b, x, doorH + 0.15, frontZ + face * 0.7);
    awning.position.z = frontZ + face * 0.62;
    var pane = new T.Mesh(sharedGeo(0.85, 1.15, 0.06), glassMat());
    pane.position.set(x - doorW / 2 - 1.15, 1.85, frontZ + face * 0.08);
    pane.userData.decorative = true;
    scene.add(pane);
    var paneB = pane.clone();
    paneB.position.x = x + doorW / 2 + 1.15;
    scene.add(paneB);

    var back = z - face * (d * 0.22);
    var stand = back + face * 1.2;
    furnishShop(decor, kind.id, x, z, w, d, face, floorY, back);

    bag.floors.push({
      minX: x - w / 2 + 0.55,
      maxX: x + w / 2 - 0.55,
      minZ: z - d / 2 + 0.55,
      maxZ: z + d / 2 - 0.55,
      y: floorY
    });
    bag.rooms.push({
      minX: x - w / 2 + 0.55,
      maxX: x + w / 2 - 0.55,
      minZ: z - d / 2 + 0.55,
      maxZ: z + d / 2 - 0.55,
      floorY: floorY,
      ceilingY: ceilY
    });

    if (kind.id === 'grocery') {
      bag.stations.push({ x: x - 1.35, z: stand, kind: 'snack', label: 'Snack — sprint' });
      bag.stations.push({ x: x, z: stand, kind: 'drink', label: 'Drink — high jump' });
      bag.stations.push({ x: x + 1.35, z: stand, kind: 'meds', label: 'Meds — heal' });
    } else if (kind.id === 'bike') {
      bag.stations.push({ x: x - 1.7, z: stand, kind: 'paint', label: 'Paint the bike' });
      bag.stations.push({ x: x - 0.55, z: stand, kind: 'rims', label: 'Change the rims' });
      bag.stations.push({ x: x + 0.55, z: stand, kind: 'turbo', label: 'Fit a turbo' });
      bag.stations.push({ x: x + 1.7, z: stand, kind: 'neon', label: 'Neon underglow' });
    } else {
      bag.stations.push({ x: x, z: stand, kind: kind.id, label: kind.sign });
    }
  }

  function furnishShop(decor, id, x, z, w, d, face, floorY, back) {
    var y = floorY;
    if (id === 'grocery' || id === 'liquor') {
      decor(w * 0.62, 1.15, 0.5, 0xd7c4a1, x, y + 0.62, back);
      decor(0.62, 1.55, 0.5, 0xd5e7ef, x - w * 0.28, y + 0.82, z);
      decor(0.62, 1.55, 0.5, 0xc5d5ef, x + w * 0.28, y + 0.82, z);
    } else if (id === 'bike') {
      decor(w * 0.5, 0.9, 0.7, 0x3a414a, x, y + 0.5, back);
      decor(1.1, 0.55, 0.45, 0xf3d36b, x - 1.5, y + 0.9, back);
      decor(0.35, 0.7, 1.3, 0x22262b, x + w * 0.3, y + 0.4, z + face * 0.4);
    } else if (id === 'laundry') {
      decor(0.7, 1.15, 0.7, 0xe8f4fb, x - 1.3, y + 0.62, back);
      decor(0.7, 1.15, 0.7, 0xd5e4ee, x, y + 0.62, back);
      decor(0.7, 1.15, 0.7, 0xc5d8e6, x + 1.3, y + 0.62, back);
      decor(1.4, 0.85, 0.55, 0xf7f4ee, x, y + 0.48, z + face * 0.8);
    } else if (id === 'diner' || id === 'pizza' || id === 'cafe') {
      decor(1.3, 0.75, 0.7, 0xc0392b, x - 1.2, y + 0.42, z);
      decor(1.3, 0.75, 0.7, 0xc0392b, x + 1.2, y + 0.42, z);
      decor(0.35, 0.45, 0.35, 0xf4efe6, x - 1.2, y + 0.95, z - 0.55);
      decor(0.35, 0.45, 0.35, 0xf4efe6, x + 1.2, y + 0.95, z + 0.55);
      decor(w * 0.45, 1.05, 0.45, 0x6b3a2a, x, y + 0.58, back);
    } else if (id === 'clothes') {
      decor(0.45, 1.7, 0.35, 0xf3d36b, x - 1.4, y + 0.9, back);
      decor(0.45, 1.7, 0.35, 0x2f6fad, x, y + 0.9, back);
      decor(0.45, 1.7, 0.35, 0xc23b3b, x + 1.4, y + 0.9, back);
      decor(1.6, 0.9, 0.5, 0xe7e0d4, x, y + 0.5, z);
    } else if (id === 'arcade') {
      decor(0.7, 1.45, 0.45, 0x24143a, x - 1.3, y + 0.78, back);
      decor(0.7, 1.45, 0.45, 0x1a3a4a, x, y + 0.78, back);
      decor(0.7, 1.45, 0.45, 0x3a1a38, x + 1.3, y + 0.78, back);
    } else if (id === 'gym') {
      decor(1.6, 0.35, 0.5, 0x2c3138, x, y + 0.7, z);
      decor(0.2, 1.3, 0.2, 0x888888, x - 0.55, y + 0.7, z);
      decor(0.2, 1.3, 0.2, 0x888888, x + 0.55, y + 0.7, z);
      decor(1.2, 0.2, 0.35, 0x111111, x, y + 1.35, z);
    } else if (id === 'pawn') {
      decor(w * 0.5, 0.9, 0.5, 0x8a6a32, x, y + 0.5, back);
      decor(0.35, 0.35, 0.35, 0xf0c94a, x - 0.4, y + 1.1, back);
      decor(0.45, 0.25, 0.3, 0xc23b3b, x + 0.45, y + 1.05, back);
    } else if (id === 'bank') {
      decor(w * 0.55, 1.15, 0.4, 0x1d4e89, x, y + 0.62, back);
      decor(0.9, 0.55, 0.7, 0xd8d2c6, x, y + 0.32, z + face * 0.3);
    } else if (id === 'barber') {
      decor(0.7, 0.5, 0.7, 0x6b3a2a, x, y + 0.3, z);
      decor(0.55, 1.15, 0.15, 0xd8dde2, x, y + 1.15, back);
      decor(1.3, 0.8, 0.4, 0xf4efe6, x - 1.3, y + 0.45, back);
    } else if (id === 'motel') {
      decor(1.8, 0.45, 1.05, 0x6a4030, x, y + 0.28, back);
      decor(1.85, 0.16, 1.1, 0xe7e0d4, x, y + 0.55, back);
      decor(0.4, 0.45, 0.4, 0x5c4334, x + 1.2, y + 0.28, z);
    } else {
      decor(1.2, 0.8, 0.5, 0x6b5344, x, y + 0.45, back);
    }
  }

  function addLot(scene, buildings, x, z, lot) {
    var pad = box(lot - 2, 0.04, lot - 2, 0x4a4e55);
    pad.position.set(x, 0.2, z);
    pad.userData.decorative = true;
    scene.add(pad);
    var i;
    for (i = -2; i <= 2; i++) {
      var stall = box(0.12, 0.02, lot * 0.35, 0xf4f1ea);
      stall.position.set(x + i * 2.4, 0.24, z);
      stall.userData.decorative = true;
      scene.add(stall);
    }
    var fence = box(lot - 1, 0.9, 0.16, 0x8a9098);
    fence.position.set(x, 0.7, z + lot / 2 - 0.5);
    fence.userData.kind = 'building';
    scene.add(fence);
    buildings.push(fence);
  }

  function addCurbs(scene) {
    var ix;
    var iz;
    for (ix = 0; ix < COLS; ix++) {
      for (iz = 0; iz < ROWS; iz++) {
        var c = blockCenter(ix, iz);
        var half = (CELL - ROAD) / 2;
        curb(scene, c.x, c.z - half, CELL - ROAD, 0.35, true);
        curb(scene, c.x, c.z + half, CELL - ROAD, 0.35, true);
        curb(scene, c.x - half, c.z, 0.35, CELL - ROAD, false);
        curb(scene, c.x + half, c.z, 0.35, CELL - ROAD, false);
      }
    }
  }

  function curb(scene, x, z, w, d) {
    var mesh = box(w, 0.16, d, 0xd9d3c6);
    mesh.position.set(x, 0.16, z);
    mesh.userData.decorative = true;
    scene.add(mesh);
  }

  function addStreetlights(scene) {
    var lamps = [];
    var i;
    for (i = 0; i < COLS; i++) {
      var x = ORIGIN_X + (i + 0.5) * CELL;
      lamps.push(lamp(scene, x, ORIGIN_Z + 6));
      lamps.push(lamp(scene, x, ORIGIN_Z + ROWS * CELL - 6));
    }
    for (i = 0; i < ROWS; i++) {
      var z = ORIGIN_Z + (i + 0.5) * CELL;
      lamps.push(lamp(scene, ORIGIN_X + 6, z));
      lamps.push(lamp(scene, ORIGIN_X + COLS * CELL - 6, z));
    }
    return lamps;
  }

  function lamp(scene, x, z) {
    var pole = box(0.18, 4.4, 0.18, 0x2c3138);
    pole.position.set(x, 2.2, z);
    pole.userData.decorative = true;
    scene.add(pole);
    var arm = box(1.1, 0.1, 0.1, 0x2c3138);
    arm.position.set(x + 0.45, 4.3, z);
    arm.userData.decorative = true;
    scene.add(arm);
    var bulb = new T.Mesh(
      new T.SphereGeometry(0.22, 10, 8),
      new T.MeshLambertMaterial({ color: 0xfff4cc, emissive: 0xffe7a0, emissiveIntensity: 0.7 })
    );
    bulb.position.set(x + 0.9, 4.15, z);
    bulb.userData.decorative = true;
    scene.add(bulb);
    return bulb;
  }

  function stepLamps(lamps, dt) {
    var i;
    for (i = 0; i < lamps.length; i++) {
      var mat = lamps[i].material;
      if (!mat) continue;
      mat.emissiveIntensity = 0.45 + Math.sin(performance.now() * 0.002 + i) * 0.08;
    }
  }

  function addSignals(scene) {
    var spots = [[1, 1], [2, 1], [2, 2], [3, 2]];
    var list = [];
    var i;
    for (i = 0; i < spots.length; i++) {
      list.push(signal(scene, roadX(spots[i][0]) + 4.2, roadZ(spots[i][1]) + 4.2, i * 1.3));
    }
    return list;
  }

  function signal(scene, x, z, phase) {
    var pole = box(0.16, 4.2, 0.16, 0x22262b);
    pole.position.set(x, 2.1, z);
    pole.userData.decorative = true;
    scene.add(pole);
    var boxH = box(0.34, 0.95, 0.28, 0x1a1d22);
    boxH.position.set(x, 3.9, z);
    boxH.userData.decorative = true;
    scene.add(boxH);
    var colors = [0xff3b3b, 0xf0c94a, 0x3ddc6a];
    var lamps = [];
    var i;
    for (i = 0; i < 3; i++) {
      var lampMesh = new T.Mesh(
        new T.SphereGeometry(0.09, 8, 6),
        new T.MeshLambertMaterial({ color: colors[i], emissive: 0x000000, emissiveIntensity: 0 })
      );
      lampMesh.position.set(x, 4.18 - i * 0.26, z + 0.16);
      lampMesh.userData.color = colors[i];
      scene.add(lampMesh);
      lamps.push(lampMesh);
    }
    return { lamps: lamps, phase: phase };
  }

  function stepSignals(list, dt) {
    var t = performance.now() * 0.001;
    var i;
    var k;
    for (i = 0; i < list.length; i++) {
      var sig = list[i];
      var tick = Math.floor(t + sig.phase) % 8;
      var on = tick < 4 ? 0 : (tick < 5 ? 1 : 2);
      for (k = 0; k < sig.lamps.length; k++) {
        var mat = sig.lamps[k].material;
        if (k === on) {
          mat.emissive.setHex(sig.lamps[k].userData.color);
          mat.emissiveIntensity = 0.9;
        } else {
          mat.emissive.setHex(0x000000);
          mat.emissiveIntensity = 0;
        }
      }
    }
  }

  function addTrees(scene) {
    var spots = [
      [0, 0], [2, 0], [0, 3], [1, 3], [2, 3], [3, 0], [3, 3], [1, 0]
    ];
    var i;
    for (i = 0; i < spots.length; i++) {
      var c = blockCenter(spots[i][0], spots[i][1]);
      tree(scene, c.x + 7, c.z + 7);
    }
  }

  function tree(scene, x, z) {
    var trunk = new T.Mesh(
      new T.CylinderGeometry(0.18, 0.26, 1.8, 6),
      new T.MeshLambertMaterial({ color: 0x6b4a32 })
    );
    trunk.position.set(x, 1.1, z);
    trunk.userData.decorative = true;
    scene.add(trunk);
    var crown = new T.Mesh(
      new T.SphereGeometry(1.15, 8, 6),
      new T.MeshLambertMaterial({ color: 0x2f7a45 })
    );
    crown.position.set(x, 2.5, z);
    crown.userData.decorative = true;
    scene.add(crown);
  }

  function addCars(scene) {
    var paints = [0xc0392b, 0x1d4e89, 0xf0f2f4, 0x1a1a1a, 0xd4a017, 0x2e8b57];
    var spots = [
      [roadX(1) + 2.2, roadZ(0) + 8],
      [roadX(2) - 2.2, roadZ(1) + 14],
      [roadX(0) + 10, roadZ(2) + 2.1],
      [roadX(3) - 8, roadZ(3) - 2.2],
      [roadX(2) + 2.2, roadZ(3) + 12],
      [roadX(1) + 16, roadZ(1) - 2.2]
    ];
    var i;
    for (i = 0; i < spots.length; i++) {
      car(scene, spots[i][0], spots[i][1], paints[i], i % 2 === 0 ? 0 : Math.PI / 2);
    }
  }

  function car(scene, x, z, color, yaw) {
    var g = new T.Group();
    var body = box(1.7, 0.55, 3.4, color);
    body.position.y = 0.7;
    g.add(body);
    var cabin = box(1.5, 0.48, 1.6, 0x1c2830);
    cabin.position.set(0, 1.15, -0.15);
    g.add(cabin);
    function wheel(wx, wz) {
      var w = new T.Mesh(
        new T.CylinderGeometry(0.32, 0.32, 0.22, 10),
        new T.MeshLambertMaterial({ color: 0x151515 })
      );
      w.rotation.z = Math.PI / 2;
      w.position.set(wx, 0.32, wz);
      g.add(w);
    }
    wheel(0.85, 1.05);
    wheel(-0.85, 1.05);
    wheel(0.85, -1.05);
    wheel(-0.85, -1.05);
    g.position.set(x, 0.22, z);
    g.rotation.y = yaw;
    g.traverse(function (obj) { obj.userData.decorative = true; });
    scene.add(g);
  }

  function labelPlane(text, w, h, bg, fg) {
    var canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 64;
    var g = canvas.getContext('2d');
    g.fillStyle = bg || '#f3d36b';
    g.fillRect(0, 0, 256, 64);
    g.fillStyle = fg || '#1c2430';
    g.font = '900 36px sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(text, 128, 34);
    var tex = new T.CanvasTexture(canvas);
    var mesh = new T.Mesh(
      new T.PlaneGeometry(w, h),
      new T.MeshBasicMaterial({ map: tex })
    );
    mesh.userData.decorative = true;
    return mesh;
  }

  function shingleMaterial() {
    var canvas = document.createElement('canvas');
    canvas.width = 64;
    canvas.height = 64;
    var g = canvas.getContext('2d');
    g.fillStyle = '#6e4032';
    g.fillRect(0, 0, 64, 64);
    g.strokeStyle = '#3a2218';
    g.lineWidth = 2;
    var row;
    var x;
    for (row = 0; row < 4; row++) {
      var y = row * 16 + 15;
      g.beginPath();
      g.moveTo(0, y);
      g.lineTo(64, y);
      g.stroke();
      var offset = (row % 2) * 16;
      for (x = offset; x < 64; x += 32) {
        g.beginPath();
        g.moveTo(x, y - 16);
        g.lineTo(x, y);
        g.stroke();
      }
    }
    var tex = new T.CanvasTexture(canvas);
    tex.wrapS = T.RepeatWrapping;
    tex.wrapT = T.RepeatWrapping;
    tex.repeat.set(5, 2);
    return new T.MeshLambertMaterial({ map: tex });
  }

  function buildSafehouse(scene, city) {
    var c = blockCenter(3, 2);
    var tw = 0.3;
    var H = 3.72;
    var siding = 0x6f8b6c;
    var trimC = 0xf4efe6;
    var wood = 0x7b4f31;
    var wallIn = 0xe7d8c4;
    var westX = c.x - 6.1;
    var eastX = c.x + 5.5;
    var southZ = c.z - 6.8;
    var northZ = c.z + 6.8;
    var midX = (westX + eastX) / 2;
    var midZ = (southZ + northZ) / 2;
    var doorZ = c.z + 0.15;
    var door0 = doorZ - 1.05;
    var door1 = doorZ + 1.05;
    var bedZ = c.z - 2.35;
    var kitZ = c.z + 3.45;
    var gapX0 = westX + 0.55;
    var gapX1 = westX + 4.9;
    var floorY = 0.44;
    var ceilY = 3.38;
    var walls = [];
    var shingles = shingleMaterial();

    function solid(w, height, d, x, y, z, color) {
      var mesh = box(w, height, d, color == null ? siding : color);
      mesh.material = mesh.material.clone();
      mesh.position.set(x, y, z);
      mesh.userData.kind = 'building';
      mesh.userData.role = 'house';
      scene.add(mesh);
      city.buildings.push(mesh);
      walls.push(mesh);
      return mesh;
    }

    function decor(w, height, d, color, x, y, z) {
      var mesh = box(w, height, d, color);
      mesh.position.set(x, y, z);
      mesh.userData.decorative = true;
      scene.add(mesh);
      return mesh;
    }

    function glowBox(w, height, d, color, emissive, x, y, z) {
      var mesh = decor(w, height, d, color, x, y, z);
      mesh.material = mesh.material.clone();
      mesh.material.emissive = new T.Color(emissive);
      mesh.material.emissiveIntensity = 0.65;
      return mesh;
    }

    function spanZ(x, z0, z1, color) {
      if (z1 - z0 < 0.2) return;
      solid(tw, H, z1 - z0, x, H / 2, (z0 + z1) / 2, color);
    }

    function spanX(z, x0, x1, color) {
      if (x1 - x0 < 0.2) return;
      solid(x1 - x0, H, tw, (x0 + x1) / 2, H / 2, z, color);
    }

    function headerZ(x, z0, z1) {
      solid(tw, 1.25, z1 - z0, x, H - 0.62, (z0 + z1) / 2, siding);
    }

    function headerX(z, x0, x1) {
      solid(x1 - x0, 1.25, tw, (x0 + x1) / 2, H - 0.62, z, wallIn);
    }

    spanZ(westX, southZ, door0, siding);
    spanZ(westX, door1, northZ, siding);
    headerZ(westX, door0, door1);
    spanZ(eastX, southZ, northZ, siding);
    spanX(southZ, westX, eastX, siding);
    spanX(northZ, westX, eastX, siding);
    spanX(bedZ, westX, gapX0, wallIn);
    spanX(bedZ, gapX1, eastX, wallIn);
    headerX(bedZ, gapX0, gapX1);
    spanX(kitZ, westX, gapX0, wallIn);
    spanX(kitZ, gapX1, eastX, wallIn);
    headerX(kitZ, gapX0, gapX1);

    var innerW = eastX - westX - tw;
    var innerD = northZ - southZ - tw;
    decor(innerW, 0.08, innerD, wood, midX, floorY - 0.04, midZ);
    decor(innerW - 0.2, 0.1, innerD - 0.2, 0xf6f1e8, midX, ceilY + 0.06, midZ);
    decor(innerW - 0.4, 0.08, 0.1, trimC, midX, floorY + 0.08, southZ + tw);
    decor(innerW - 0.4, 0.08, 0.1, trimC, midX, floorY + 0.08, northZ - tw);
    decor(0.1, 0.08, innerD - 0.5, trimC, westX + tw, floorY + 0.08, midZ);
    decor(0.1, 0.08, innerD - 0.5, trimC, eastX - tw, floorY + 0.08, midZ);

    var rug = decor(3.2, 0.04, 2.2, 0x8d3b3b, midX + 0.6, floorY + 0.02, doorZ);
    rug.material.color.setHex(0x8d3b3b);

    var eave = 0.7;
    var run = (eastX - westX) / 2 + eave;
    var rise = 3.15;
    var slope = Math.sqrt(run * run + rise * rise);
    var pitch = Math.atan2(rise, run);
    var roofLen = (northZ - southZ) + 1.3;
    var ridgeY = H + rise;
    function roofSide(sign) {
      var mesh = new T.Mesh(new T.BoxGeometry(slope, 0.16, roofLen), shingles);
      mesh.position.set(midX + sign * run / 2, H + rise / 2, midZ);
      mesh.rotation.z = -sign * pitch;
      mesh.userData.decorative = true;
      scene.add(mesh);
    }
    roofSide(-1);
    roofSide(1);
    decor(0.42, 0.2, roofLen, 0x4a2c22, midX, ridgeY + 0.02, midZ);
    decor(0.16, 0.22, roofLen, trimC, westX - eave, H - 0.02, midZ);
    decor(0.16, 0.22, roofLen, trimC, eastX + eave, H - 0.02, midZ);
    decor((eastX - westX) + 1.4, 0.18, 0.22, trimC, midX, H + 0.04, southZ - 0.48);
    decor((eastX - westX) + 1.4, 0.18, 0.22, trimC, midX, H + 0.04, northZ + 0.48);
    decor(0.62, 1.55, 0.62, 0x6d5348, midX + 1.5, ridgeY + 0.4, midZ);
    (function sealGables() {
      var gableMat = sharedMat(siding).clone();
      gableMat.side = T.DoubleSide;
      function seal(gz) {
        var shape = new T.Shape();
        var left = westX - 0.02;
        var right = eastX + 0.02;
        var base = H - 0.02;
        var peak = ridgeY + 0.04;
        shape.moveTo(left, base);
        shape.lineTo(midX, peak);
        shape.lineTo(right, base);
        shape.closePath();
        var cap = new T.Mesh(new T.ShapeGeometry(shape), gableMat);
        cap.position.set(0, 0, gz);
        cap.userData.decorative = true;
        scene.add(cap);
        function slopeTrim(sign) {
          var trim = new T.Mesh(sharedGeo(slope + 0.05, 0.16, 0.22), sharedMat(trimC));
          trim.position.set(midX + sign * run / 2, H + rise / 2 + 0.06, gz);
          trim.rotation.z = -sign * pitch;
          trim.userData.decorative = true;
          scene.add(trim);
        }
        slopeTrim(-1);
        slopeTrim(1);
      }
      seal(southZ - 0.2);
      seal(northZ + 0.2);
    })();

    var winY = 1.85;
    function windowX(x, z, face) {
      var o = face * 0.2;
      decor(0.08, 1.28, 1.12, trimC, x + o, winY, z);
      glowBox(0.05, 0.96, 0.8, 0xffe2b0, 0xffb85a, x + o + face * 0.03, winY, z);
      decor(0.06, 0.96, 0.05, trimC, x + o + face * 0.05, winY, z);
      decor(0.06, 0.05, 0.8, trimC, x + o + face * 0.05, winY, z);
    }
    function windowZ(x, z, face) {
      var o = face * 0.2;
      decor(1.12, 1.28, 0.08, trimC, x, winY, z + o);
      glowBox(0.8, 0.96, 0.05, 0xffe2b0, 0xffb85a, x, winY, z + o + face * 0.03);
      decor(0.05, 0.96, 0.06, trimC, x, winY, z + o + face * 0.05);
      decor(0.8, 0.05, 0.06, trimC, x, winY, z + o + face * 0.05);
    }
    windowX(westX, southZ + 2.3, -1);
    windowX(westX, northZ - 2.1, -1);
    windowX(eastX, c.z - 4.2, 1);
    windowX(eastX, c.z + 1.2, 1);
    windowX(eastX, c.z + 4.6, 1);
    windowZ(midX - 1.5, southZ, -1);
    windowZ(midX + 1.8, southZ, -1);
    windowZ(midX, northZ, 1);
    windowZ(midX + 2.4, northZ, 1);

    decor(0.16, 2.35, 0.16, trimC, westX - 0.12, 1.28, door0);
    decor(0.16, 2.35, 0.16, trimC, westX - 0.12, 1.28, door1);
    decor(0.16, 0.16, door1 - door0 + 0.2, trimC, westX - 0.12, 2.42, doorZ);
    var doorSlab = decor(0.1, 2.15, 0.92, 0x6b3a24, westX + 0.55, floorY + 1.1, door0 - 0.15);
    doorSlab.rotation.y = 0.85;

    var plaque = labelPlane('1421', 0.62, 0.28, '#f4efe6', '#2c241c');
    plaque.position.set(westX - 0.22, 2.15, door1 + 0.55);
    plaque.rotation.y = -Math.PI / 2;
    scene.add(plaque);

    var porchZ0 = doorZ - 2.15;
    var porchZ1 = doorZ + 2.15;
    var porchX0 = westX - 2.55;
    var porchX1 = westX - 0.12;
    decor(porchX1 - porchX0, 0.1, porchZ1 - porchZ0, 0x8d6844, (porchX0 + porchX1) / 2, 0.36, doorZ);
    decor(1.3, 0.08, 1.5, 0x9a734c, porchX0 - 0.55, 0.28, doorZ);
    decor(porchX1 - porchX0 + 0.3, 0.12, porchZ1 - porchZ0 + 0.4, 0x6e5340, (porchX0 + porchX1) / 2, 2.72, doorZ);
    function post(x, z) {
      decor(0.16, 2.35, 0.16, trimC, x, 1.5, z);
    }
    post(porchX0 + 0.12, porchZ0 + 0.12);
    post(porchX0 + 0.12, porchZ1 - 0.12);
    post(porchX1 - 0.05, porchZ0 + 0.12);
    post(porchX1 - 0.05, porchZ1 - 0.12);
    decor(0.08, 0.55, porchZ1 - porchZ0 - 1.7, trimC, porchX0 + 0.12, 0.85, doorZ + 1.15);
    decor(0.08, 0.55, porchZ1 - porchZ0 - 1.7, trimC, porchX0 + 0.12, 0.85, doorZ - 1.15);
    decor(porchX1 - porchX0 - 0.3, 0.55, 0.08, trimC, (porchX0 + porchX1) / 2, 0.85, porchZ0 + 0.12);
    decor(porchX1 - porchX0 - 0.3, 0.55, 0.08, trimC, (porchX0 + porchX1) / 2, 0.85, porchZ1 - 0.12);
    glowBox(0.22, 0.16, 0.22, 0xfff1c4, 0xffd27a, westX - 0.45, 2.5, doorZ);
    var porchLight = new T.PointLight(0xffc98a, 0.7, 8, 2);
    porchLight.position.set(westX - 0.7, 2.4, doorZ);
    scene.add(porchLight);

    var yardX = westX - 4.6;
    decor(7.2, 0.08, 12.4, 0x3c7a46, yardX, 0.22, midZ - 0.4);
    decor(1.35, 0.06, 1.45, 0xc8c2b6, porchX0 - 1.15, 0.3, doorZ);
    decor(9.2, 0.06, 3.4, 0x8e9296, midX - 0.4, 0.26, northZ + 2.05);
    function bush(x, z, s) {
      var m = new T.Mesh(
        new T.SphereGeometry(s, 8, 6),
        new T.MeshLambertMaterial({ color: 0x2f6a3c })
      );
      m.position.set(x, 0.42 + s * 0.2, z);
      m.userData.decorative = true;
      scene.add(m);
    }
    bush(westX - 0.7, southZ + 1.1, 0.42);
    bush(westX - 0.85, northZ - 1.3, 0.48);
    bush(westX - 1.5, doorZ - 2.5, 0.36);
    bush(eastX + 0.8, midZ + 1.5, 0.5);
    decor(0.1, 0.62, 5.2, trimC, westX - 5.6, 0.52, southZ + 2.4);
    decor(0.1, 0.62, 4.4, trimC, westX - 5.6, 0.52, northZ - 2.2);
    decor(0.12, 1.05, 0.12, 0x5a4636, westX - 5.3, 0.72, doorZ + 1.7);
    decor(0.42, 0.26, 0.28, 0x243044, westX - 5.3, 1.18, doorZ + 1.7);

    solid(0.9, 0.7, 2.3, midX + 1.5, floorY + 0.4, doorZ - 0.15, 0x6d5344);
    decor(0.95, 0.35, 2.35, 0x8a6a52, midX + 1.5, floorY + 0.82, doorZ - 0.15);
    solid(0.7, 0.32, 1.15, midX + 2.55, floorY + 0.2, doorZ, 0x6b4a32);
    solid(0.4, 0.55, 1.35, eastX - 0.55, floorY + 0.45, doorZ, 0x3d342c);
    glowBox(0.08, 0.72, 1.05, 0xd7ecff, 0x9fd0ff, eastX - 0.32, floorY + 1.15, doorZ);
    solid(0.32, 0.9, 0.32, eastX - 0.7, floorY + 0.5, kitZ - 0.7, 0x5c4030);
    glowBox(0.22, 0.22, 0.22, 0xfff3c8, 0xffcc77, eastX - 0.7, floorY + 1.15, kitZ - 0.7);
    decor(0.06, 0.7, 1.1, 0xc4553a, midX + 1.2, floorY + 1.7, eastX - 0.22);

    var bedX = midX + 1.7;
    var bedZc = southZ + 1.7;
    solid(3.1, 0.48, 1.9, bedX, floorY + 0.28, bedZc, 0x6a4030);
    decor(3.15, 0.18, 1.95, 0xd8d2c8, bedX, floorY + 0.55, bedZc);
    decor(0.7, 0.22, 0.45, 0xf4f1ea, bedX + 0.85, floorY + 0.72, bedZc - 0.45);
    decor(0.7, 0.22, 0.45, 0xf7f4ee, bedX + 0.85, floorY + 0.72, bedZc + 0.4);
    decor(3.0, 0.55, 0.12, 0x5a3828, bedX, floorY + 0.85, bedZc + 0.95);
    solid(0.5, 0.48, 0.5, bedX + 1.85, floorY + 0.28, bedZc + 0.85, 0x6b4e34);
    solid(0.5, 0.95, 1.15, eastX - 0.5, floorY + 0.55, southZ + 3.15, 0x5c4334);

    solid(7.2, 0.9, 0.6, midX + 0.8, floorY + 0.5, northZ - 0.55, 0xe8e0d4);
    decor(7.0, 0.55, 0.4, 0xf3efe6, midX + 0.8, floorY + 1.85, northZ - 0.48);
    solid(0.75, 1.7, 0.7, westX + 1.15, floorY + 0.9, northZ - 1.15, 0xd8dde2);
    solid(1.3, 0.7, 0.8, midX + 0.2, floorY + 0.4, kitZ + 1.15, 0x8d6848);
    decor(0.35, 0.7, 0.35, 0x6b5344, midX - 0.55, floorY + 0.4, kitZ + 1.15);
    decor(0.35, 0.7, 0.35, 0x6b5344, midX + 0.95, floorY + 0.4, kitZ + 1.15);
    decor(0.35, 0.7, 0.35, 0x6b5344, midX + 0.2, floorY + 0.4, kitZ + 0.65);
    decor(0.35, 0.7, 0.35, 0x6b5344, midX + 0.2, floorY + 0.4, kitZ + 1.65);

    glowBox(0.35, 0.12, 0.35, 0xfff6d8, 0xffe0a0, midX, ceilY - 0.12, c.z);
    var roomLight = new T.PointLight(0xffe0b8, 1.15, 16, 2);
    roomLight.position.set(midX, ceilY - 0.25, c.z);
    scene.add(roomLight);

    var stepY = 0.32;
    var porchTop = 0.4;
    return {
      spawn: { x: porchX0 - 1.7, y: 0.42, z: doorZ, yaw: Math.PI / 2 },
      floor: {
        minX: westX - 0.08,
        maxX: eastX - 0.28,
        minZ: southZ + 0.28,
        maxZ: northZ - 0.28,
        y: floorY
      },
      floors: [
        { minX: porchX0, maxX: westX + 0.02, minZ: porchZ0, maxZ: porchZ1, y: porchTop },
        { minX: porchX0 - 1.2, maxX: porchX0 + 0.05, minZ: doorZ - 0.7, maxZ: doorZ + 0.7, y: stepY }
      ],
      interior: {
        minX: westX + 0.22,
        maxX: eastX - 0.22,
        minZ: southZ + 0.22,
        maxZ: northZ - 0.22,
        floorY: floorY,
        ceilingY: ceilY
      },
      keepOut: { minX: westX, maxX: eastX, minZ: southZ, maxZ: northZ },
      walls: walls,
      stations: [
        { x: bedX, z: bedZc, kind: 'rest', label: 'Rest on the bed' },
        { x: eastX - 0.85, z: southZ + 3.15, kind: 'wardrobe', label: 'Open the wardrobe' }
      ],
      park: new T.Vector3(midX - 0.3, 0.22, northZ + 2.45),
      parkYaw: -Math.PI / 2
    };
  }

  function buildGunShop(scene, city) {
    var c = blockCenter(2, 2);
    var minX = c.x - 1;
    var maxX = c.x + 9;
    var minZ = c.z - 4.4;
    var maxZ = c.z + 4.4;
    var h = 5.6;
    var wall = 0x1d4e89;
    var doorZ = c.z;
    var gap0 = doorZ - 2.4;
    var gap1 = doorZ + 2.4;
    var walls = [];

    function solid(w, height, d, x, y, z) {
      var mesh = box(w, height, d, wall);
      mesh.material = mesh.material.clone();
      mesh.position.set(x, y, z);
      mesh.userData.kind = 'building';
      mesh.userData.role = 'gunshop';
      scene.add(mesh);
      city.buildings.push(mesh);
      walls.push(mesh);
      return mesh;
    }

    var southLen = gap0 - minZ;
    var northLen = maxZ - gap1;
    solid(0.45, h, maxZ - minZ, minX, h / 2, c.z);
    solid(0.45, h, southLen, maxX, h / 2, minZ + southLen / 2);
    solid(0.45, h, northLen, maxX, h / 2, gap1 + northLen / 2);
    solid(0.45, 1.4, gap1 - gap0, maxX, h - 0.7, doorZ);
    solid(maxX - minX, h, 0.45, c.x, h / 2, minZ);
    solid(maxX - minX, h, 0.45, c.x, h / 2, maxZ);
    var roof = solid(maxX - minX + 0.5, 0.28, maxZ - minZ + 0.5, c.x, h + 0.14, c.z);
    roof.userData.kind = 'roof';
    roof.userData.surfaceY = h + 0.28;
    city.roofs.push(roof);

    var floor = new T.Mesh(
      new T.BoxGeometry(maxX - minX - 1.1, 0.08, maxZ - minZ - 1.1),
      new T.MeshLambertMaterial({ color: 0x6b4428 })
    );
    floor.position.set(c.x, 0.28, c.z);
    floor.userData.decorative = true;
    scene.add(floor);

    var sign = labelPlane('GUNS', 5.6, 1.3, '#f3d36b', '#1c2430');
    sign.position.set(maxX + 0.16, 4.4, doorZ);
    sign.rotation.y = Math.PI / 2;
    scene.add(sign);

    var spots = [
      { id: 'pistol', name: 'PISTOL', x: c.x + 6.2, z: c.z - 1.4 },
      { id: 'shotgun', name: 'SHOTGUN', x: c.x + 6.2, z: c.z },
      { id: 'rifle', name: 'RIFLE', x: c.x + 6.2, z: c.z + 1.4 }
    ];
    var guns = [];
    var i;
    for (i = 0; i < spots.length; i++) {
      var spot = spots[i];
      var stand = box(0.7, 0.85, 0.7, 0xf4f1ea);
      stand.position.set(spot.x, 0.72, spot.z);
      stand.userData.decorative = true;
      scene.add(stand);
      var prop = gunProp(spot.id);
      prop.position.set(spot.x, 1.25, spot.z);
      scene.add(prop);
      var tag = labelPlane(spot.name, 1.6, 0.4, '#f3d36b', '#1c2430');
      tag.position.set(spot.x, 1.85, spot.z);
      scene.add(tag);
      guns.push({ id: spot.id, x: spot.x, y: 1.25, z: spot.z, mesh: prop });
    }

    var counter = box(2.4, 0.9, 0.55, 0x1a3048);
    counter.position.set(c.x - 1.2, 0.75, c.z + 2.4);
    counter.userData.decorative = true;
    scene.add(counter);
    var ceil = box(maxX - minX - 1.3, 0.08, maxZ - minZ - 1.3, 0xf4efe6);
    ceil.position.set(c.x, 3.3, c.z);
    ceil.material = ceil.material.clone();
    ceil.material.emissive = new T.Color(0xffe6c2);
    ceil.material.emissiveIntensity = 0.25;
    ceil.userData.decorative = true;
    scene.add(ceil);

    return {
      floor: { minX: minX + 0.8, maxX: maxX - 0.8, minZ: minZ + 0.8, maxZ: maxZ - 0.8, y: 0.36 },
      room: { minX: minX + 0.7, maxX: maxX - 0.7, minZ: minZ + 0.7, maxZ: maxZ - 0.7, floorY: 0.36, ceilingY: 3.28 },
      walls: walls,
      guns: guns
    };
  }

  function gunProp(kind) {
    var g = new T.Group();
    function part(w, h, d, color, x, y, z) {
      var m = box(w, h, d, color);
      m.position.set(x, y, z);
      m.userData.decorative = true;
      g.add(m);
    }
    if (kind === 'pistol') {
      part(0.12, 0.16, 0.34, 0x2a2a2a, 0, 0.1, 0.08);
      part(0.1, 0.1, 0.28, 0x4a4a4a, 0, 0.16, 0.22);
      part(0.08, 0.18, 0.1, 0x1a1a1a, 0, 0.02, -0.02);
    } else if (kind === 'shotgun') {
      part(0.1, 0.1, 0.7, 0x6b3a1f, 0, 0.08, -0.05);
      part(0.08, 0.08, 0.62, 0x2c2c2c, -0.05, 0.16, 0.22);
      part(0.08, 0.08, 0.62, 0xc0c4c8, 0.05, 0.16, 0.22);
    } else {
      part(0.1, 0.12, 0.85, 0x1c2a22, 0, 0.1, 0.05);
      part(0.06, 0.06, 0.4, 0x111111, 0, 0.16, 0.42);
      part(0.12, 0.16, 0.16, 0x333333, 0, 0.02, 0.12);
    }
    return g;
  }

  function buildBike(scene, park) {
    var bike = new T.Group();
    bike.name = 'motorcycle';

    function part(w, h, d, color, x, y, z) {
      var m = box(w, h, d, color);
      m.position.set(x, y, z);
      m.userData.decorative = true;
      bike.add(m);
      return m;
    }

    function cyl(r, len, color, x, y, z, rx, ry, rz) {
      var m = new T.Mesh(
        new T.CylinderGeometry(r, r, len, 12),
        new T.MeshLambertMaterial({ color: color })
      );
      m.position.set(x, y, z);
      m.rotation.set(rx || 0, ry || 0, rz || 0);
      m.userData.decorative = true;
      bike.add(m);
      return m;
    }

    function wheel(z, name) {
      var g = new T.Group();
      g.name = name;
      var tire = new T.Mesh(
        new T.CylinderGeometry(0.5, 0.5, 0.2, 16),
        new T.MeshLambertMaterial({ color: 0x161616 })
      );
      tire.rotation.z = Math.PI / 2;
      g.add(tire);
      var rim = new T.Mesh(
        new T.CylinderGeometry(0.24, 0.24, 0.22, 10),
        new T.MeshLambertMaterial({ color: 0xb7bcc2 })
      );
      rim.rotation.z = Math.PI / 2;
      rim.material = rim.material.clone();
      rim.userData.rim = 1;
      g.add(rim);
      var hub = new T.Mesh(
        new T.SphereGeometry(0.08, 8, 6),
        new T.MeshLambertMaterial({ color: 0xeeeeee })
      );
      g.add(hub);
      g.position.set(0, 0.5, z);
      g.userData.spin = 0;
      bike.add(g);
      return g;
    }

    wheel(1.05, 'wheelF');
    wheel(-0.95, 'wheelR');
    part(0.46, 0.38, 0.62, 0x2a2d32, 0, 0.62, 0.05);
    part(0.14, 0.1, 1.9, 0x1a1c20, 0, 0.72, 0.05);
    var tank = part(0.4, 0.32, 0.7, 0xb4232a, 0, 0.98, 0.48);
    tank.material = tank.material.clone();
    tank.userData.paint = 1;
    var neon = new T.Mesh(
      sharedGeo(0.72, 0.05, 1.55),
      new T.MeshLambertMaterial({ color: 0x111111, emissive: 0x000000, emissiveIntensity: 1 })
    );
    neon.position.set(0, 0.16, 0.05);
    neon.userData.neon = 1;
    neon.visible = false;
    bike.add(neon);
    bike.userData.turbo = 1;
    part(0.36, 0.14, 0.62, 0x141414, 0, 0.96, -0.28);
    part(0.26, 0.1, 0.78, 0x22262b, 0, 1.02, 1.02);
    part(0.28, 0.1, 0.7, 0x22262b, 0, 0.98, -0.95);
    cyl(0.045, 0.78, 0x9aa0a6, 0.12, 0.88, 0.82, 0.42, 0, 0);
    cyl(0.045, 0.78, 0x9aa0a6, -0.12, 0.88, 0.82, 0.42, 0, 0);
    part(0.78, 0.07, 0.07, 0x111111, 0, 1.22, 0.58);
    cyl(0.04, 0.32, 0x111111, 0.32, 1.14, 0.68, 0.5, 0, 0);
    cyl(0.04, 0.32, 0x111111, -0.32, 1.14, 0.68, 0.5, 0, 0);
    cyl(0.055, 0.95, 0x8d9298, 0.32, 0.42, -0.35, Math.PI / 2, 0, 0);
    part(0.08, 0.08, 0.16, 0x555, 0.32, 0.42, -0.82);

    var head = new T.Mesh(
      new T.SphereGeometry(0.13, 10, 8),
      new T.MeshLambertMaterial({ color: 0xfff6d8, emissive: 0xfff1c2, emissiveIntensity: 0.85 })
    );
    head.position.set(0, 0.98, 1.28);
    head.userData.decorative = true;
    bike.add(head);

    var tail = new T.Mesh(
      new T.BoxGeometry(0.22, 0.1, 0.08),
      new T.MeshLambertMaterial({ color: 0xff3344, emissive: 0xff2233, emissiveIntensity: 0.7 })
    );
    tail.position.set(0, 1.02, -1.22);
    tail.userData.decorative = true;
    bike.add(tail);

    bike.position.copy(park);
    scene.add(bike);
    return bike;
  }

  var SHIRTS = [0xc23b3b, 0x2f6fad, 0xf2f2f2, 0x2e8b57, 0xf0c94a, 0x6b3a8a, 0xe07a3d, 0x1c2430];
  var PANTS = [0x243044, 0x3d4a6b, 0x5a4636, 0x222222];
  var SKINS = [0xf1c7a2, 0xd9a679, 0x8d5a3c, 0x5a3828];

  function addCrowd(scene) {
    var peds = [];
    var ix;
    var iz;
    var n = 0;
    var pathHalf = (CELL - ROAD) / 2 - 1.65;
    for (ix = 0; ix < COLS; ix++) {
      for (iz = 0; iz < ROWS; iz++) {
        var c = blockCenter(ix, iz);
        var pts = [
          { x: c.x - pathHalf, z: c.z - pathHalf },
          { x: c.x + pathHalf, z: c.z - pathHalf },
          { x: c.x + pathHalf, z: c.z + pathHalf },
          { x: c.x - pathHalf, z: c.z + pathHalf }
        ];
        var k;
        for (k = 0; k < 3; k++) {
          var flip = (n + k) % 2 === 1;
          var loop = flip ? [pts[0], pts[3], pts[2], pts[1]] : pts;
          peds.push(makePed(scene, loop, n));
          n += 1;
        }
      }
    }
    return peds;
  }

  function makePed(scene, pts, n) {
    var shirt = SHIRTS[n % SHIRTS.length];
    var pants = PANTS[Math.floor(n / 3) % PANTS.length];
    var skin = SKINS[n % SKINS.length];
    var g = new T.Group();
    function limb(name, w, h, d, color, x, y) {
      var pivot = new T.Group();
      pivot.name = name;
      pivot.position.set(x, y, 0);
      var mesh = new T.Mesh(sharedGeo(w, h, d), sharedMat(color));
      mesh.position.y = -h / 2;
      mesh.userData.decorative = true;
      pivot.add(mesh);
      g.add(pivot);
      return pivot;
    }
    var torso = new T.Mesh(sharedGeo(0.46, 0.52, 0.24), sharedMat(shirt));
    torso.position.y = 1.28;
    torso.userData.decorative = true;
    g.add(torso);
    var head = new T.Mesh(sharedGeo(0.26, 0.26, 0.26), sharedMat(skin));
    head.position.y = 1.68;
    head.userData.decorative = true;
    g.add(head);
    if (n % 4 === 0) {
      var cap = new T.Mesh(sharedGeo(0.3, 0.1, 0.3), sharedMat(shirt));
      cap.position.y = 1.84;
      cap.userData.decorative = true;
      g.add(cap);
    }
    var hip = new T.Mesh(sharedGeo(0.4, 0.2, 0.22), sharedMat(pants));
    hip.position.y = 0.96;
    hip.userData.decorative = true;
    g.add(hip);
    var legL = limb('legL', 0.15, 0.52, 0.15, pants, -0.1, 0.86);
    var legR = limb('legR', 0.15, 0.52, 0.15, pants, 0.1, 0.86);
    var armL = limb('armL', 0.12, 0.46, 0.12, shirt, -0.3, 1.42);
    var armR = limb('armR', 0.12, 0.46, 0.12, shirt, 0.3, 1.42);
    var side = Math.sqrt(Math.pow(pts[1].x - pts[0].x, 2) + Math.pow(pts[1].z - pts[0].z, 2));
    var start = hash(n * 17 + 3) * 4;
    var legI = Math.floor(start) % 4;
    g.position.y = 0.22;
    g.userData.ped = 1;
    g.traverse(function (obj) { obj.userData.decorative = true; obj.castShadow = false; });
    scene.add(g);
    return {
      group: g,
      pts: pts,
      legI: legI,
      along: (start - legI) * side,
      speed: 1.55 + hash(n * 9 + 1) * 0.9,
      phase: hash(n * 5) * Math.PI * 2,
      legL: legL,
      legR: legR,
      armL: armL,
      armR: armR
    };
  }

  function stepPeds(peds, dt) {
    var i;
    for (i = 0; i < peds.length; i++) {
      var p = peds[i];
      p.phase += dt * p.speed * 3.4;
      var swing = Math.sin(p.phase);
      p.legL.rotation.x = swing * 0.75;
      p.legR.rotation.x = -swing * 0.75;
      p.armL.rotation.x = -swing * 0.5;
      p.armR.rotation.x = swing * 0.5;
      var a = p.pts[p.legI];
      var b = p.pts[(p.legI + 1) % p.pts.length];
      var dx = b.x - a.x;
      var dz = b.z - a.z;
      var len = Math.sqrt(dx * dx + dz * dz) || 1;
      p.along += p.speed * dt;
      if (p.along >= len) {
        p.along -= len;
        p.legI = (p.legI + 1) % p.pts.length;
        a = p.pts[p.legI];
        b = p.pts[(p.legI + 1) % p.pts.length];
        dx = b.x - a.x;
        dz = b.z - a.z;
        len = Math.sqrt(dx * dx + dz * dz) || 1;
      }
      var t = p.along / len;
      p.group.position.set(a.x + dx * t, 0.22 + Math.abs(swing) * 0.04, a.z + dz * t);
      p.group.rotation.y = Math.atan2(dx, dz);
    }
  }

  window.GameMap = { build: build };
})();
