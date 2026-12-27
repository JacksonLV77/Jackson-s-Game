/*
 * Crime City streets, blocks, safehouse, gun shop, and motorcycle.
 * Classic script. Expects a global THREE.
 * Public API: window.GameMap.build(scene)
 */
(function () {
  'use strict';

  var T = window.THREE;
  var COLS = 9;
  var ROWS = 9;
  var CELL = 34;
  var ROAD = 12;
  var ORIGIN_X = 18;
  var ORIGIN_Z = -68;
  var VERT_NAMES = ['Ocean Ave', 'Boardwalk', 'Grove St', 'Palm Ave', 'Market St', 'Lumen St', 'Main St', 'Dock St', 'Industrial Rd', 'Harbor Ave'];
  var HORIZ_NAMES = ['Pier St', 'Grove St', 'Cedar St', 'Union St', 'Strip Blvd', 'Center Ave', 'Downtown Ave', 'Ridge Rd', 'Scenic Dr', 'North Rd'];
  var SHOP_AT = {
    '3,2': [{ face: -1, kind: 0 }],
    '2,1': [{ face: 1, kind: 1 }],
    '2,2': [{ face: -1, kind: 2 }],
    '5,5': [{ face: 1, kind: 3 }],
    '5,4': [{ face: -1, kind: 4 }],
    '3,4': [{ face: 1, kind: 5 }],
    '1,4': [{ face: -1, kind: 6 }],
    '6,5': [{ face: 1, kind: 7 }],
    '3,3': [{ face: -1, kind: 8 }],
    '6,6': [{ face: -1, kind: 9 }],
    '4,2': [{ face: 1, kind: 10 }],
    '7,1': [{ face: -1, kind: 11 }],
    '4,3': [{ face: 1, kind: 12 }],
    '8,1': [{ face: 1, kind: 13 }],
    '3,0': [{ face: -1, kind: 1 }],
    '2,4': [{ face: -1, kind: 1 }],
    '5,2': [{ face: 1, kind: 1 }],
    '7,5': [{ face: -1, kind: 1 }],
    '4,4': [{ face: -1, kind: 11 }],
    '5,0': [{ face: 1, kind: 11 }],
    '7,3': [{ face: -1, kind: 14, xOff: 6.5 }],
    '5,1': [{ face: -1, kind: 14, xOff: -6.5 }],
    '5,6': [{ face: 1, kind: 15 }]
  };

  function districtOf(ix, iz) {
    if (iz >= 7) return 'hills';
    if (ix <= 1) return 'beach';
    if (ix >= 6 && iz <= 2) return 'harbor';
    if (ix >= 6 && iz <= 4) return 'industrial';
    if (ix >= 4 && iz >= 5) return 'downtown';
    if (iz >= 3 && iz <= 4 && ix >= 2 && ix <= 5) return 'strip';
    if (ix >= 2 && ix <= 4 && iz <= 2) return 'grove';
    return 'neighborhood';
  }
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
    mesh.castShadow = true;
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
    { id: 'motel', sign: 'MOTEL', bg: '#6d3a5c', fg: '#f4f1ea' },
    { id: 'gas', sign: 'GAS', bg: '#f5c518', fg: '#1c2430' },
    { id: 'jewelry', sign: 'JEWELRY', bg: '#5eead4', fg: '#1c2430' }
  ];

  function build(scene) {
    var buildings = [];
    var roofs = [];
    var minX = ORIGIN_X - 10;
    var maxX = ORIGIN_X + COLS * CELL + 10;
    var minZ = ORIGIN_Z - 10;
    var maxZ = ORIGIN_Z + ROWS * CELL + 10;
    var bounds = { minX: minX, maxX: maxX, minZ: minZ, maxZ: maxZ };

    scene.background = new T.Color(0xf0a060);
    scene.fog = new T.Fog(0xe0a070, 140, 640);
    scene.add(new T.HemisphereLight(0xffd2a0, 0x8a5a3a, 0.62));
    var sun = new T.DirectionalLight(0xffb060, 1.15);
    sun.position.set(-30, 42, 55);
    sun.castShadow = true;
    scene.add(sun);

    var ground = new T.Mesh(
      new T.PlaneGeometry(maxX - minX, maxZ - minZ),
      new T.MeshLambertMaterial({ color: 0x3a3e44, map: roadTexture(bounds) })
    );
    ground.rotation.x = -Math.PI / 2;
    ground.position.set((minX + maxX) / 2, 0.02, (minZ + maxZ) / 2);
    ground.userData.kind = 'ground';
    ground.receiveShadow = true;
    scene.add(ground);
    addLaneLines(scene, bounds);

    var bag = { buildings: buildings, roofs: roofs, floors: [], rooms: [], stations: [], markers: [], fillers: [], roofBits: [], n: 0, crew: [], shops: [] };
    var blocks = [];
    var ix;
    var iz;
    for (ix = 0; ix < COLS; ix++) {
      for (iz = 0; iz < ROWS; iz++) {
        blocks.push(addBlock(scene, bag, ix, iz));
      }
    }

    flushFillers(scene, bag.fillers);
    flushRoofBits(scene, bag.roofBits);
    addCurbs(scene);
    var lights = addStreetlights(scene);
    var signals = addSignals(scene);
    addWater(scene, bounds);
    addPalms(scene);
    var stopSigns = addStopSigns(scene);
    var traffic = addTraffic(scene);

    var cityBag = { buildings: buildings, roofs: roofs };
    var house = buildSafehouse(scene, cityBag);
    var shop = buildGunShop(scene, cityBag);
    var bike = buildBike(scene, house.park);
    if (house.parkYaw) bike.rotation.y = house.parkYaw;
    var peds = addCrowd(scene);
    addCulDeSac(scene, blockCenter(3, 1));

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
      shops: bag.shops,
      bike: bike,
      bikePark: house.park.clone(),
      showcase: { x: blockCenter(3, 1).x - 14.5, z: blockCenter(3, 1).z },
      markers: bag.markers.concat([
        { x: house.spawn.x, z: house.spawn.z, color: '#8fd18a', name: 'GROVE' },
        { x: blockCenter(4, 1).x + 4, z: blockCenter(4, 1).z, color: '#f3d36b', name: 'GUNS' }
      ]),
      peds: peds,
      traffic: traffic,
      stopSigns: stopSigns,
      crew: bag.crew,
      focus: { x: 0, z: 0, active: false },
      step: function (dt) {
        stepSignals(signals, dt);
        stepLamps(lights, dt);
        stepPeds(peds, dt);
        stepTraffic(traffic, dt, this.focus);
      }
    };
  }

  function addLaneLines(scene, bounds) {
    var yellow = new T.MeshBasicMaterial({ color: 0xffe14a });
    var white = new T.MeshBasicMaterial({ color: 0xf4f1ea });
    var wear = new T.MeshBasicMaterial({ color: 0x2a2c30 });
    var i;
    var k;
    for (i = 0; i <= COLS; i++) {
      for (k = 0; k < 48; k++) {
        var z = bounds.minZ + 6 + k * 7.2;
        if (z > bounds.maxZ - 4) continue;
        var dash = new T.Mesh(new T.BoxGeometry(0.32, 0.035, 3.4), yellow);
        dash.position.set(roadX(i), 0.055, z);
        dash.userData.decorative = true;
        scene.add(dash);
      }
      var edgeL = new T.Mesh(new T.BoxGeometry(0.16, 0.03, bounds.maxZ - bounds.minZ - 4), white);
      edgeL.position.set(roadX(i) - ROAD * 0.42, 0.05, (bounds.minZ + bounds.maxZ) / 2);
      edgeL.userData.decorative = true;
      scene.add(edgeL);
      var edgeR = edgeL.clone();
      edgeR.position.x = roadX(i) + ROAD * 0.42;
      scene.add(edgeR);
    }
    for (i = 0; i <= ROWS; i++) {
      for (k = 0; k < 48; k++) {
        var x = bounds.minX + 6 + k * 7.2;
        if (x > bounds.maxX - 4) continue;
        var dashH = new T.Mesh(new T.BoxGeometry(3.4, 0.035, 0.32), yellow);
        dashH.position.set(x, 0.055, roadZ(i));
        dashH.userData.decorative = true;
        scene.add(dashH);
      }
      var edgeT = new T.Mesh(new T.BoxGeometry(bounds.maxX - bounds.minX - 4, 0.03, 0.16), white);
      edgeT.position.set((bounds.minX + bounds.maxX) / 2, 0.05, roadZ(i) + ROAD * 0.42);
      edgeT.userData.decorative = true;
      scene.add(edgeT);
      var edgeB = edgeT.clone();
      edgeB.position.z = roadZ(i) - ROAD * 0.42;
      scene.add(edgeB);
    }
    for (k = 0; k < 72; k++) {
      var patch = new T.Mesh(new T.BoxGeometry(2.2 + (k % 4) * 0.5, 0.025, 0.9 + (k % 3) * 0.25), wear);
      patch.position.set(bounds.minX + 20 + (k * 17) % (bounds.maxX - bounds.minX - 40), 0.048, bounds.minZ + 18 + (k * 23) % (bounds.maxZ - bounds.minZ - 36));
      patch.userData.decorative = true;
      scene.add(patch);
    }
    var walkMat = new T.MeshLambertMaterial({ color: 0xcfc6b0 });
    var walkW = 2.15;
    for (i = 0; i <= COLS; i++) {
      var walkL = new T.Mesh(new T.BoxGeometry(walkW, 0.12, bounds.maxZ - bounds.minZ - 2), walkMat);
      walkL.position.set(roadX(i) - ROAD * 0.5 - walkW * 0.5, 0.08, (bounds.minZ + bounds.maxZ) / 2);
      walkL.userData.decorative = true;
      walkL.receiveShadow = true;
      scene.add(walkL);
      var walkR = walkL.clone();
      walkR.position.x = roadX(i) + ROAD * 0.5 + walkW * 0.5;
      scene.add(walkR);
    }
    for (i = 0; i <= ROWS; i++) {
      var walkT = new T.Mesh(new T.BoxGeometry(bounds.maxX - bounds.minX - 2, 0.12, walkW), walkMat);
      walkT.position.set((bounds.minX + bounds.maxX) / 2, 0.08, roadZ(i) + ROAD * 0.5 + walkW * 0.5);
      walkT.userData.decorative = true;
      walkT.receiveShadow = true;
      scene.add(walkT);
      var walkB = walkT.clone();
      walkB.position.z = roadZ(i) - ROAD * 0.5 - walkW * 0.5;
      scene.add(walkB);
    }
  }

  function roadTexture(bounds) {
    var S = 1024;
    var canvas = document.createElement('canvas');
    canvas.width = S;
    canvas.height = S;
    var g = canvas.getContext('2d');
    g.fillStyle = '#3a3e44';
    g.fillRect(0, 0, S, S);
    var wear;
    for (wear = 0; wear < 4200; wear++) {
      var wn = ((Math.sin(wear * 17.3) * 9999) % 1 + 1) % 1;
      g.fillStyle = wn > 0.55 ? 'rgba(255,255,255,0.1)' : 'rgba(0,0,0,0.28)';
      g.fillRect((wn * 900 + wear * 13) % S, (wn * 400 + wear * 19) % S, 7, 3);
    }
    for (wear = 0; wear < 180; wear++) {
      var cxw = ((Math.sin(wear * 9.1) * 9999) % 1 + 1) % 1;
      g.fillStyle = 'rgba(18,18,20,0.35)';
      g.beginPath();
      g.ellipse((cxw * 980 + wear * 17) % S, (cxw * 640 + wear * 29) % S, 18, 7, 0, 0, Math.PI * 2);
      g.fill();
    }

    function px(x, z) {
      return {
        x: (x - bounds.minX) / (bounds.maxX - bounds.minX) * S,
        y: (1 - (z - bounds.minZ) / (bounds.maxZ - bounds.minZ)) * S
      };
    }

    var ix;
    var iz;
    var tint = { beach: '#d9c39a', hills: '#5ea85a', grove: '#c9c3a4', downtown: '#8a8178', strip: '#c4b48a', industrial: '#7a7a80', harbor: '#8aa0a8', neighborhood: '#b7b1a4' };
    for (ix = 0; ix < COLS; ix++) {
      for (iz = 0; iz < ROWS; iz++) {
        g.fillStyle = tint[districtOf(ix, iz)] || '#b7b1a4';
        var c = blockCenter(ix, iz);
        var half = (CELL - ROAD) / 2;
        var a = px(c.x - half, c.z + half);
        var b = px(c.x + half, c.z - half);
        g.fillRect(a.x, a.y, b.x - a.x, b.y - a.y);
        g.strokeStyle = '#cfc6b0';
        g.lineWidth = 7;
        g.strokeRect(a.x, a.y, b.x - a.x, b.y - a.y);
      }
    }

    g.strokeStyle = '#f4f1ea';
    g.lineWidth = 3;
    g.setLineDash([]);
    var i;
    var edge = ROAD * 0.42;
    for (i = 0; i <= COLS; i++) {
      var topL = px(roadX(i) - edge, bounds.maxZ);
      var botL = px(roadX(i) - edge, bounds.minZ);
      var topR = px(roadX(i) + edge, bounds.maxZ);
      var botR = px(roadX(i) + edge, bounds.minZ);
      g.beginPath();
      g.moveTo(topL.x, topL.y);
      g.lineTo(botL.x, botL.y);
      g.moveTo(topR.x, topR.y);
      g.lineTo(botR.x, botR.y);
      g.stroke();
    }
    for (i = 0; i <= ROWS; i++) {
      var leftT = px(bounds.minX, roadZ(i) + edge);
      var rightT = px(bounds.maxX, roadZ(i) + edge);
      var leftB = px(bounds.minX, roadZ(i) - edge);
      var rightB = px(bounds.maxX, roadZ(i) - edge);
      g.beginPath();
      g.moveTo(leftT.x, leftT.y);
      g.lineTo(rightT.x, rightT.y);
      g.moveTo(leftB.x, leftB.y);
      g.lineTo(rightB.x, rightB.y);
      g.stroke();
    }
    g.strokeStyle = '#ffe14a';
    g.lineWidth = 5;
    g.setLineDash([22, 14]);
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

  function fillerHeight(kind, ix, iz) {
    var n = hash(ix * 19 + iz * 7);
    if (kind === 'downtown') return 24 + Math.floor(n * 5) * 6;
    if (kind === 'industrial' || kind === 'harbor') return n > 0.5 ? 8 : 6;
    if (kind === 'grove') return n > 0.5 ? 4.6 : 3.8;
    if (kind === 'strip') return 4.4;
    return n > 0.5 ? 7 : 5;
  }

  function fillerColor(kind, ix, iz) {
    if (kind === 'grove') return (ix + iz) % 2 === 0 ? 0x6f8b6c : 0xd8c7a2;
    if (kind === 'industrial') return 0x6e7278;
    if (kind === 'harbor') return 0x5c6a72;
    if (kind === 'downtown') return WALL_COLORS[Math.floor(hash(ix * 9 + iz) * WALL_COLORS.length)];
    return WALL_COLORS[Math.floor(hash(ix + iz * 5) * WALL_COLORS.length)];
  }

  function addFiller(scene, bag, x, z, w, d, h, color) {
    var mesh = box(w, h, d, color);
    mesh.position.set(x, h / 2, z);
    mesh.visible = false;
    mesh.userData.kind = 'building';
    if (bag.glassCity) mesh.userData.glass = 1;
    scene.add(mesh);
    bag.buildings.push(mesh);
    bag.fillers.push({ x: x, y: h / 2, z: z, w: w, h: h, d: d, color: color, glass: !!bag.glassCity });
  }

  function addBlock(scene, bag, ix, iz) {
    var c = blockCenter(ix, iz);
    var kind = districtOf(ix, iz);
    var span = CELL - ROAD - 0.3;
    var walkCol = kind === 'beach' ? 0xd9c39a : (kind === 'hills' ? 0x6ea35a : (kind === 'grove' ? 0xc8c2a8 : 0xb7b1a4));
    var walk = box(span, 0.1, span, walkCol);
    walk.position.set(c.x, 0.1, c.z);
    walk.userData.decorative = true;
    scene.add(walk);
    var rec = { x: c.x, z: c.z, w: span, d: span, district: kind };
    bag.glassCity = kind === 'downtown';
    if (ix === 3 && iz === 1) return rec;
    if (ix === 4 && iz === 1) {
      addHouseBox(scene, bag, c.x, c.z - 8.2, 8.2, 4.5, 3.35, 0xd8c7a2, true);
      addHouseBox(scene, bag, c.x - 1.6, c.z + 8.2, 7.2, 4.3, 3.5, 0x6f8b6c, true);
      return rec;
    }
    if (kind === 'hills') {
      var hillH = 5 + Math.floor(hash(ix * 3 + iz * 11) * 4) * 2;
      addFiller(scene, bag, c.x, c.z, 18, 18, hillH, 0x3f8f45);
      if (ix === 4 && iz === 8) addCrimeLetters(scene, c.x + 7.5, hillH + 0.2, c.z);
      return rec;
    }
    if (ix === 2 && iz === 1) {
      addCrewBlock(scene, bag, c);
      return rec;
    }
    if (kind === 'beach') {
      addBeachBlock(scene, bag, c, ix, iz);
      return rec;
    }

    var curb = (CELL - ROAD) / 2;
    var frontWalk = kind === 'downtown' ? 6.3 : 4.15;
    var depth = kind === 'downtown' ? 5.05 : 6.35;
    var width = (CELL - ROAD) - 6.1;
    var zSouth = c.z - curb + frontWalk + depth / 2;
    var zNorth = c.z + curb - frontWalk - depth / 2;
    var specs = SHOP_AT[ix + ',' + iz] || [];
    var usedSouth = false;
    var usedNorth = false;
    var s;
    for (s = 0; s < specs.length; s++) {
      bag.forceKind = specs[s].kind;
      var face = specs[s].face;
      var zz = face < 0 ? zSouth : zNorth;
      var shopX = c.x + (specs[s].xOff || 0);
      var shopW = specs[s].xOff ? 8 : width;
      addEnterable(scene, bag, shopX, zz, shopW, depth, kind === 'downtown' ? 7.2 : 5.4, fillerColor(kind, ix, iz + s), face);
      if (face < 0) usedSouth = true;
      else usedNorth = true;
    }
    if ((ix === 3 && iz === 4) || (ix === 5 && iz === 6)) usedSouth = true;
    if (!usedSouth) fillFace(scene, bag, kind, c.x, zSouth, width, depth, ix, iz, -1);
    if (!usedNorth) fillFace(scene, bag, kind, c.x, zNorth, width, depth, ix, iz + 3, 1);
    return rec;
  }

  function lotLook(kind, ix, iz, i) {
    var n = hash(ix * 17 + iz * 13 + i * 5 + 2);
    if (kind === 'downtown') {
      return { h: 28 + Math.floor(n * 6) * 8, color: 0x1c3144, dScale: 0.62 + n * 0.08, pieces: 3, crown: true };
    }
    if (kind === 'industrial') {
      var garage = n > 0.62;
      return { h: garage ? 3.15 : (n > 0.3 ? 5.4 : 7.6), color: garage ? 0x8d6a3e : (n > 0.3 ? 0x6a7076 : 0x5a4638), dScale: garage ? 0.72 : 0.96, pieces: 3, awning: garage ? 0xc0392b : 0 };
    }
    if (kind === 'harbor') {
      return { h: n > 0.5 ? 6.4 : 4.1, color: n > 0.5 ? 0x5c6a72 : 0x8a5a3a, dScale: 0.9, pieces: 2 };
    }
    if (kind === 'strip') {
      var shopColors = [0xc45a4a, 0xe0b03a, 0x3e6b8a, 0x6b3a5c, 0x2f8a6a];
      return { h: 3.5 + (i % 3) * 0.35, color: shopColors[(ix + iz + i) % shopColors.length], dScale: 0.92, pieces: 3, awning: 0xf4f1ea };
    }
    if (kind === 'grove' || kind === 'neighborhood') {
      var groveColors = [0x6f8b6c, 0xd8c7a2, 0xc4a574, 0x8d4b3c, 0xe7e0d2];
      return { h: 3.05 + (n > 0.55 ? 0.7 : 0), color: groveColors[Math.floor(n * groveColors.length)], dScale: 0.86, pieces: 2, pitch: true };
    }
    return { h: 5, color: 0x8d877c, dScale: 1, pieces: 2 };
  }

  function fillFace(scene, bag, kind, x, z, width, depth, ix, iz, face) {
    var sample = lotLook(kind, ix, iz, 0);
    var pieces = sample.pieces || 2;
    var gap = 0.42;
    var usable = width - gap * (pieces - 1);
    var seg = usable / pieces;
    var i;
    for (i = 0; i < pieces; i++) {
      var look = lotLook(kind, ix, iz, i);
      var ww = seg * 0.96;
      var dd = depth * look.dScale;
      var px = x - width / 2 + seg / 2 + i * (seg + gap);
      var zz = z + (face < 0 ? 1 : -1) * (depth - dd) / 2;
      addFiller(scene, bag, px, zz, ww, dd, look.h, look.color);
      if (look.pitch) queuePitch(bag, px, zz, ww, dd, look.h, 0x6e4032);
      else queueCap(bag, px, zz, ww, dd, look.h, look.color);
      if (look.crown) queueMast(bag, px, zz, look.h);
      if (look.awning) queueAwning(bag, px, zz, ww, dd, face, look.awning);
    }
  }

  function addHouseBox(scene, bag, x, z, w, d, h, color, pitch) {
    addFiller(scene, bag, x, z, w, d, h, color);
    if (pitch) queuePitch(bag, x, z, w, d, h, 0x6e4032);
  }

  function queuePitch(bag, x, z, w, d, h, color) {
    var rise = Math.min(1.55, h * 0.42);
    var run = d / 2 + 0.28;
    var slope = Math.sqrt(run * run + rise * rise);
    var pitch = Math.atan2(rise, run);
    var y = h + rise / 2;
    bag.roofBits.push({ w: w + 0.35, h: 0.14, d: slope, color: color, x: x, y: y, z: z - run / 2, rx: pitch, ry: 0, rz: 0 });
    bag.roofBits.push({ w: w + 0.35, h: 0.14, d: slope, color: color, x: x, y: y, z: z + run / 2, rx: -pitch, ry: 0, rz: 0 });
    bag.roofBits.push({ w: w + 0.15, h: 0.12, d: 0.22, color: 0x4a2c22, x: x, y: h + rise + 0.02, z: z, rx: 0, ry: 0, rz: 0 });
  }

  function queueCap(bag, x, z, w, d, h, color) {
    bag.roofBits.push({ w: w + 0.25, h: 0.16, d: d + 0.25, color: color, x: x, y: h + 0.08, z: z, rx: 0, ry: 0, rz: 0 });
  }

  function queueMast(bag, x, z, h) {
    bag.roofBits.push({ w: 0.18, h: 1.6, d: 0.18, color: 0xd5d0c6, x: x, y: h + 0.9, z: z, rx: 0, ry: 0, rz: 0 });
  }

  function queueAwning(bag, x, z, w, d, face, color) {
    var lip = z + (face < 0 ? -1 : 1) * (d / 2 + 0.35);
    bag.roofBits.push({ w: Math.min(w * 0.82, 5.5), h: 0.1, d: 0.7, color: color, x: x, y: 2.7, z: lip, rx: 0, ry: 0, rz: 0 });
  }

  function addBeachBlock(scene, bag, c, ix, iz) {
    if (ix === 0 && iz === 4) addPier(scene, bag, c);
    var stalls = [0xe23b3b, 0xf0c94a, 0x2f8a6a, 0x3d7ec4];
    var i;
    if (ix === 0) {
      for (i = 0; i < 3; i++) {
        addFiller(scene, bag, c.x + 6.2, c.z - 6 + i * 4.6, 3.1, 2.5, 2.3, stalls[(iz + i) % 4]);
        queueAwning(bag, c.x + 6.2, c.z - 6 + i * 4.6, 3.1, 2.5, 1, 0xf4f1ea);
      }
      if (iz !== 4 && hash(iz * 5 + 2) > 0.22) {
        var ch = 6.2 + Math.floor(hash(iz * 3) * 3) * 1.6;
        addFiller(scene, bag, c.x - 1.2, c.z + (hash(iz + 1) > 0.5 ? 3.2 : -3.2), 6.4, 5, ch, hash(iz) > 0.5 ? 0xf4efe6 : 0xe7d3b0);
        queueCap(bag, c.x - 1.2, c.z + (hash(iz + 1) > 0.5 ? 3.2 : -3.2), 6.4, 5, ch, 0xc8b89a);
      }
    } else {
      var condoH = 7 + Math.floor(hash(ix + iz * 4) * 3) * 2;
      addFiller(scene, bag, c.x - 1, c.z - 5.4, 8.5, 4.8, condoH, 0xf7f1e6);
      queueCap(bag, c.x - 1, c.z - 5.4, 8.5, 4.8, condoH, 0xd9cbb4);
      var shopFace = (ix === 1 && iz === 6) || (ix === 1 && iz === 2);
      if (!shopFace) {
        addFiller(scene, bag, c.x + 2.2, c.z + 5.3, 6.2, 4.2, 5.4, 0xd7c4a4);
        queueCap(bag, c.x + 2.2, c.z + 5.3, 6.2, 4.2, 5.4, 0xc4b08a);
      }
      addFiller(scene, bag, c.x - 6.4, c.z + 0.4, 3.2, 2.6, 2.25, stalls[iz % 4]);
      if (shopFace) {
        var curbB = (CELL - ROAD) / 2;
        var walkB = 4.15;
        var depthB = 6.35;
        var zNorthB = c.z + curbB - walkB - depthB / 2;
        var gas = iz === 2;
        bag.forceKind = gas ? 14 : 1;
        addEnterable(scene, bag, c.x + (gas ? -6.5 : 0), zNorthB, gas ? 8 : ((CELL - ROAD) - 6.1), depthB, 5.4, gas ? 0xf5c518 : 0x1f6b45, 1);
      }
    }
  }

  var CREW_DEF = [
    { id: 'damien', name: 'Damien', siding: 0x2f6b45, shirt: 0x1f8a4c, pants: 0x1a1a1a, hat: 'none', shades: false, chain: true, stocky: false, lines: ['Grove Street still holds.', 'Say the word. I am with you.', 'Cops do not run this block.'] },
    { id: 'lucky', name: 'Lucky', siding: 0xe4d3b0, shirt: 0xf4f1ea, pants: 0x1a3c86, hat: 'bandana', shades: false, chain: false, stocky: false, lines: ['You good, JJ?', 'I got the corner.', 'Let us ride.'] },
    { id: 'driver', name: 'Driver', siding: 0x4a6270, shirt: 0x243044, pants: 0x2c2c2c, hat: 'cap', shades: true, chain: false, stocky: false, lines: ['The car is hot if you need it.', 'I see them.', 'Stay low.'] },
    { id: 'smoke', name: 'Small Smoke', siding: 0x6d7348, shirt: 0x3d6b3a, pants: 0x3a2a22, hat: 'round', shades: true, chain: true, stocky: true, lines: ['Smoke is out.', 'They want smoke, they got it.', 'I am right behind you.'] }
  ];

  function addCrewBlock(scene, bag, c) {
    var curb = (CELL - ROAD) / 2;
    var frontWalk = 4.15;
    var depth = 6.35;
    var zNorth = c.z + curb - frontWalk - depth / 2;
    bag.forceKind = 1;
    addEnterable(scene, bag, c.x - 5, zNorth, 9, depth, 5.2, 0x1f6b45, 1);
    addFiller(scene, bag, c.x - 5, c.z - 6.2, 7.2, 4, 3.1, 0x8d6a3e);
    queueCap(bag, c.x - 5, c.z - 6.2, 7.2, 4, 3.1, 0x5c4030);
    var zs = [-7.35, -2.45, 2.45, 7.35];
    var i;
    for (i = 0; i < CREW_DEF.length; i++) {
      addBungalow(scene, bag, c.x + 5.4, c.z + zs[i], CREW_DEF[i]);
    }
  }

  function addEnterable(scene, bag, x, z, w, d, h, color, face) {
    var kind = KINDS[bag.forceKind != null ? bag.forceKind : (bag.n % KINDS.length)];
    if (bag.forceKind == null) bag.n += 1;
    bag.forceKind = null;
    bag.markers.push({ x: x, z: z, color: '#f3d36b', name: kind.sign });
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
      if (bag.glassCity) mesh.userData.glass = 1;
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
    ceil.material.emissiveIntensity = 0.72;
    if (kind.id === 'diner' || kind.id === 'barber' || kind.id === 'clothes' || kind.id === 'pizza') {
      var shopLamp = new T.PointLight(0xffe2b8, 2.6, 18, 1.35);
      shopLamp.position.set(x, 2.7, z);
      scene.add(shopLamp);
      var doorLamp = new T.PointLight(0xfff1d2, 1.35, 10, 1.4);
      doorLamp.position.set(x, 2.35, frontZ - face * 0.4);
      scene.add(doorLamp);
    }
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
    var room = {
      minX: x - w / 2 + 0.55,
      maxX: x + w / 2 - 0.55,
      minZ: z - d / 2 + 0.55,
      maxZ: z + d / 2 - 0.55,
      floorY: floorY,
      ceilingY: ceilY
    };
    bag.rooms.push(room);
    bag.shops.push({
      id: kind.id,
      sign: kind.sign,
      x: x,
      z: z,
      face: face,
      counter: { x: x, z: stand },
      clerk: { x: x, z: back },
      wall: { x: x, z: backZ - face * 0.15 },
      room: room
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
      bag.stations.push({
        x: x,
        z: stand,
        kind: kind.id,
        label: kind.id === 'diner' || kind.id === 'pizza' ? kind.sign + ' — meal $12' : (kind.id === 'barber' ? 'Barber — $20' : (kind.id === 'clothes' ? 'Clothes — $75' : kind.sign))
      });
    }
    if (kind.id === 'diner' || kind.id === 'barber' || kind.id === 'clothes' || kind.id === 'pizza') {
      var clerkLook = kind.id === 'barber' ? 0xf4f1ea : (kind.id === 'clothes' ? 0x2f6fad : 0xc0392b);
      var clerkBody = window.GameCharacters && window.GameCharacters.buildJJ ? window.GameCharacters.buildJJ() : null;
      if (clerkBody) {
        clerkBody.scale.setScalar(1.42);
        clerkBody.position.set(x, 0.3, back - face * 0.15);
        clerkBody.rotation.y = face > 0 ? 0 : Math.PI;
        clerkBody.traverse(function (obj) {
          if (!obj.isMesh || !obj.material || !obj.material.color) return;
          if (obj.material.color.getHex() === 0xf4f1ea) {
            obj.material = obj.material.clone();
            obj.material.color.setHex(clerkLook);
          }
          obj.userData.decorative = true;
        });
        scene.add(clerkBody);
      }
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
    } else if (id === 'gas') {
      decor(0.7, 1.5, 0.7, 0xf5c518, x - 1.4, y + 0.8, z);
      decor(0.7, 1.5, 0.7, 0xf5c518, x + 1.4, y + 0.8, z);
      decor(w * 0.4, 0.9, 0.45, 0x1c2430, x, y + 0.5, back);
    } else if (id === 'jewelry') {
      decor(1.2, 0.7, 0.55, 0xd8ecea, x - 1.2, y + 0.4, z);
      decor(1.2, 0.7, 0.55, 0xd8ecea, x + 1.2, y + 0.4, z);
      decor(w * 0.4, 0.35, 0.35, 0x5eead4, x, y + 1.15, back);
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
    var along = [];
    var across = [];
    var ix;
    var iz;
    var half = (CELL - ROAD) / 2;
    for (ix = 0; ix < COLS; ix++) {
      for (iz = 0; iz < ROWS; iz++) {
        var c = blockCenter(ix, iz);
        along.push(c.x, 0.16, c.z - half);
        along.push(c.x, 0.16, c.z + half);
        across.push(c.x - half, 0.16, c.z);
        across.push(c.x + half, 0.16, c.z);
      }
    }
    layInstances(scene, CELL - ROAD, 0.16, 0.35, 0xd9d3c6, along);
    layInstances(scene, 0.35, 0.16, CELL - ROAD, 0xd9d3c6, across);
  }

  function addStreetlights(scene) {
    var lamps = [];
    var i;
    for (i = 0; i < COLS; i++) {
      var x = ORIGIN_X + (i + 0.5) * CELL;
      lamps.push(lamp(scene, x + 8.4, ORIGIN_Z + 6));
      lamps.push(lamp(scene, x - 8.4, ORIGIN_Z + ROWS * CELL - 6));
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
    var bulb = new T.Mesh(new T.SphereGeometry(0.22, 8, 6), sharedMat(0xfff4cc));
    bulb.material = bulb.material.clone();
    bulb.material.emissive = new T.Color(0xffe7a0);
    bulb.material.emissiveIntensity = 0.7;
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
    var c = blockCenter(3, 1);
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
      spawn: { x: c.x - 14.5, y: 0.22, z: c.z, yaw: Math.PI / 2 },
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
      park: new T.Vector3(c.x - 14.5, 0.22, c.z),
      parkYaw: Math.PI / 2
    };
  }

  function buildGunShop(scene, city) {
    var c = blockCenter(4, 1);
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
    bike.name = 'bmx';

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
        new T.CylinderGeometry(0.34, 0.34, 0.12, 16),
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

    wheel(0.72, 'wheelF');
    wheel(-0.68, 'wheelR');
    part(0.12, 0.08, 1.15, 0x1f8a4c, 0, 0.62, 0.02);
    part(0.08, 0.08, 1.35, 0x1a1c20, 0, 0.7, 0.02);
    var tank = part(0.18, 0.12, 0.42, 0x1f8a4c, 0, 0.78, 0.18);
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
        var zone = districtOf(ix, iz);
        if (zone === 'hills') continue;
        if ((ix + iz * 3) % 2 !== 0) continue;
        var count = (zone === 'grove' || zone === 'downtown' || zone === 'strip' || zone === 'beach') ? 2 : 1;
        var k;
        for (k = 0; k < count; k++) {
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
      if (p.down > 0) {
        p.down -= dt;
        continue;
      }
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

  function layInstances(scene, w, h, d, color, coords) {
    var n = coords.length / 3;
    if (!n) return;
    var mesh = new T.InstancedMesh(sharedGeo(w, h, d), sharedMat(color), n);
    var dummy = new T.Object3D();
    var i;
    for (i = 0; i < n; i++) {
      dummy.position.set(coords[i * 3], coords[i * 3 + 1], coords[i * 3 + 2]);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    }
    mesh.userData.decorative = true;
    scene.add(mesh);
  }

  function flushRoofBits(scene, list) {
    var groups = {};
    var i;
    for (i = 0; i < list.length; i++) {
      var bit = list[i];
      var key = bit.color + ':' + bit.w + ':' + bit.h + ':' + bit.d;
      if (!groups[key]) groups[key] = [];
      groups[key].push(bit);
    }
    var key;
    for (key in groups) {
      if (!groups.hasOwnProperty(key)) continue;
      var arr = groups[key];
      var sample = arr[0];
      var mesh = new T.InstancedMesh(sharedGeo(sample.w, sample.h, sample.d), sharedMat(sample.color), arr.length);
      var dummy = new T.Object3D();
      for (i = 0; i < arr.length; i++) {
        dummy.position.set(arr[i].x, arr[i].y, arr[i].z);
        dummy.rotation.set(arr[i].rx || 0, arr[i].ry || 0, arr[i].rz || 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
      }
      mesh.userData.decorative = true;
      scene.add(mesh);
    }
  }

  var BUNGALOW_SHINGLES = null;
  function bungalowShingles() {
    if (!BUNGALOW_SHINGLES) BUNGALOW_SHINGLES = shingleMaterial();
    return BUNGALOW_SHINGLES;
  }

  function addBungalow(scene, bag, cx, cz, def) {
    var wX = 5;
    var wZ = 4.2;
    var H = 3.05;
    var tw = 0.22;
    var siding = def.siding;
    var trimC = 0xf4efe6;
    var westX = cx - wX / 2;
    var eastX = cx + wX / 2;
    var southZ = cz - wZ / 2;
    var northZ = cz + wZ / 2;
    var doorZ = cz - 0.15;
    var door0 = doorZ - 0.48;
    var door1 = doorZ + 0.48;

    function solid(w, height, d, x, y, z) {
      var mesh = box(w, height, d, siding);
      mesh.position.set(x, y, z);
      mesh.userData.kind = 'building';
      scene.add(mesh);
      bag.buildings.push(mesh);
      return mesh;
    }
    function decor(w, height, d, color, x, y, z) {
      var mesh = box(w, height, d, color);
      mesh.position.set(x, y, z);
      mesh.userData.decorative = true;
      scene.add(mesh);
      return mesh;
    }

    solid(tw, H, wZ, westX, H / 2, cz);
    solid(tw, H, northZ - door1, eastX, H / 2, (door1 + northZ) / 2);
    solid(tw, H, door0 - southZ, eastX, H / 2, (southZ + door0) / 2);
    solid(tw, H - 2.15, door1 - door0, eastX, 2.15 + (H - 2.15) / 2, doorZ);
    solid(wX, H, tw, cx, H / 2, southZ);
    solid(wX, H, tw, cx, H / 2, northZ);

    var rise = 1.45;
    var eave = 0.35;
    var run = wX / 2 + eave;
    var slope = Math.sqrt(run * run + rise * rise);
    var pitch = Math.atan2(rise, run);
    var roofLen = wZ + 0.7;
    var ridgeY = H + rise;
    function roofSide(sign) {
      var mesh = new T.Mesh(new T.BoxGeometry(slope, 0.14, roofLen), bungalowShingles());
      mesh.position.set(cx + sign * run / 2, H + rise / 2, cz);
      mesh.rotation.z = -sign * pitch;
      mesh.userData.decorative = true;
      scene.add(mesh);
    }
    roofSide(-1);
    roofSide(1);
    decor(0.28, 0.14, roofLen, 0x4a2c22, cx, ridgeY + 0.02, cz);
    (function sealGables() {
      var gableMat = sharedMat(siding).clone();
      gableMat.side = T.DoubleSide;
      function seal(gz) {
        var shape = new T.Shape();
        shape.moveTo(westX - 0.02, H - 0.02);
        shape.lineTo(cx, ridgeY + 0.04);
        shape.lineTo(eastX + 0.02, H - 0.02);
        shape.closePath();
        var cap = new T.Mesh(new T.ShapeGeometry(shape), gableMat);
        cap.position.set(0, 0, gz);
        cap.userData.decorative = true;
        scene.add(cap);
      }
      seal(southZ - 0.16);
      seal(northZ + 0.16);
    })();

    decor(0.9, 0.08, 1.7, 0x8d6844, eastX + 0.55, 0.28, doorZ);
    decor(1.5, 0.1, 2.5, 0x6e5340, eastX + 0.15, 2.45, doorZ);
    decor(0.12, 2.15, 0.12, trimC, eastX + 0.9, 1.2, doorZ - 1.15);
    decor(0.12, 2.15, 0.12, trimC, eastX + 0.9, 1.2, doorZ + 1.15);
    decor(0.1, 2.05, 0.7, 0x6b3a24, eastX + 0.16, 1.1, door0 - 0.2);
    decor(0.55, 0.7, 0.08, 0xffe2b0, eastX + 0.08, 1.7, cz + 1.35);
    decor(0.55, 0.7, 0.08, 0xffe2b0, eastX - wX + 0.08, 1.7, cz);

    var plate = labelPlane(def.name.toUpperCase(), 0.95, 0.28, '#f4efe6', '#2c241c');
    plate.position.set(eastX + 1.05, 1.15, doorZ - 1.35);
    plate.rotation.y = -Math.PI / 2;
    scene.add(plate);
    decor(0.1, 0.85, 0.1, 0x5a4636, eastX + 1.05, 0.55, doorZ - 1.35);

    var homeX = eastX + 0.85;
    var homeZ = cz + 1.72;
    var mate = makeCrewMate(scene, def, homeX, homeZ);
    bag.crew.push(mate);
    bag.stations.push({ x: homeX, z: homeZ, kind: 'crew', label: 'Talk to ' + def.name, mate: mate });
    bag.markers.push({ x: cx, z: cz, color: '#8fd18a', name: def.name });
  }

  function makeCrewMate(scene, def, x, z) {
    var g = null;
    var armL;
    var armR;
    var legL;
    var legR;
    if (window.GameCharacters && window.GameCharacters.buildJJ) {
      g = window.GameCharacters.buildJJ();
      g.scale.setScalar(def.stocky ? 1.68 : 1.48);
      g.traverse(function (obj) {
        if (!obj.isMesh || !obj.material || !obj.material.color) return;
        var hex = obj.material.color.getHex();
        if (hex === 0xf4f1ea) {
          obj.material = obj.material.clone();
          obj.material.color.setHex(def.shirt);
        } else if (hex === 0x1a3c86) {
          obj.material = obj.material.clone();
          obj.material.color.setHex(def.pants);
        }
      });
      armL = g.getObjectByName('armL');
      armR = g.getObjectByName('armR');
      legL = g.getObjectByName('legL');
      legR = g.getObjectByName('legR');
    } else {
      g = new T.Group();
      var skin = 0x5a3828;
      var wide = def.stocky ? 1.28 : 1;
      function part(w, h, d, color, px, py, pz) {
        var mesh = new T.Mesh(sharedGeo(w, h, d), sharedMat(color));
        mesh.position.set(px, py, pz);
        mesh.userData.decorative = true;
        g.add(mesh);
        return mesh;
      }
      function limb(name, w, h, d, color, px, py) {
        var pivot = new T.Group();
        pivot.name = name;
        pivot.position.set(px, py, 0);
        var mesh = new T.Mesh(sharedGeo(w, h, d), sharedMat(color));
        mesh.position.y = -h / 2;
        mesh.userData.decorative = true;
        pivot.add(mesh);
        g.add(pivot);
        return pivot;
      }
      part(0.5 * wide, 0.55, 0.28 * wide, def.shirt, 0, 1.28, 0);
      if (def.stocky) part(0.46 * wide, 0.22, 0.3, def.shirt, 0, 1.05, 0.02);
      part(0.28, 0.26, 0.26, skin, 0, 1.72, 0);
      part(0.42 * wide, 0.2, 0.24, def.pants, 0, 0.96, 0);
      legL = limb('legL', 0.16, 0.5, 0.16, def.pants, -0.12 * wide, 0.86);
      legR = limb('legR', 0.16, 0.5, 0.16, def.pants, 0.12 * wide, 0.86);
      armL = limb('armL', 0.13, 0.46, 0.13, def.shirt, -0.34 * wide, 1.42);
      armR = limb('armR', 0.13, 0.46, 0.13, def.shirt, 0.34 * wide, 1.42);
    }
    var tag = nameSprite(def.name);
    g.add(tag);
    g.position.set(x, 0.22, z);
    g.rotation.y = Math.PI / 2;
    g.traverse(function (obj) { obj.userData.decorative = true; obj.castShadow = false; });
    tag.userData.decorative = true;
    scene.add(g);
    return {
      id: def.id,
      name: def.name,
      lines: def.lines,
      lineI: 0,
      following: false,
      group: g,
      tag: tag,
      homeX: x,
      homeZ: z,
      armL: armL,
      armR: armR,
      legL: legL,
      legR: legR,
      phase: hash(x + z) * 6,
      cd: 0.4
    };
  }

  function nameSprite(text) {
    var canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 64;
    var g = canvas.getContext('2d');
    g.fillStyle = 'rgba(20, 28, 24, 0.82)';
    g.fillRect(8, 10, 240, 44);
    g.fillStyle = '#f4f1ea';
    g.font = '700 26px sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(text, 128, 32);
    var tex = new T.CanvasTexture(canvas);
    var sprite = new T.Sprite(new T.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
    sprite.position.y = 2.35;
    sprite.scale.set(1.15, 0.28, 1);
    sprite.visible = false;
    return sprite;
  }

  function flushFillers(scene, list) {
    var groups = {};
    var i;
    for (i = 0; i < list.length; i++) {
      var f = list[i];
      var key = f.color + ':' + f.w + ':' + f.h + ':' + f.d;
      if (!groups[key]) groups[key] = [];
      groups[key].push(f);
    }
    var key;
    for (key in groups) {
      if (!groups.hasOwnProperty(key)) continue;
      var arr = groups[key];
      var sample = arr[0];
      var mesh = new T.InstancedMesh(sharedGeo(sample.w, sample.h, sample.d), sharedMat(sample.color), arr.length);
      var dummy = new T.Object3D();
      for (i = 0; i < arr.length; i++) {
        dummy.position.set(arr[i].x, arr[i].y, arr[i].z);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
      }
      mesh.userData.decorative = true;
      mesh.userData.kind = 'building';
      if (sample.glass) mesh.userData.glass = 1;
      mesh.castShadow = true;
      scene.add(mesh);
    }
  }

  function addPier(scene, bag, c) {
    var deck = box(3.4, 0.35, 14, 0x8d6844);
    deck.position.set(c.x - 9, 0.4, c.z);
    deck.userData.kind = 'building';
    deck.userData.surfaceY = 0.58;
    scene.add(deck);
    bag.buildings.push(deck);
    bag.roofs.push(deck);
    bag.floors.push({ minX: c.x - 11, maxX: c.x - 7, minZ: c.z - 7, maxZ: c.z + 7, y: 0.58 });
  }

  function addWater(scene, bounds) {
    var west = new T.Mesh(new T.PlaneGeometry(80, bounds.maxZ - bounds.minZ + 30), sharedMat(0x1d6f98));
    west.rotation.x = -Math.PI / 2;
    west.position.set(bounds.minX - 34, 0.03, (bounds.minZ + bounds.maxZ) / 2);
    west.userData.decorative = true;
    scene.add(west);
    var south = new T.Mesh(new T.PlaneGeometry(180, 46), sharedMat(0x186488));
    south.rotation.x = -Math.PI / 2;
    south.position.set(bounds.maxX - 70, 0.03, bounds.minZ - 20);
    south.userData.decorative = true;
    scene.add(south);
  }

  function addCulDeSac(scene, c) {
    var pad = new T.Mesh(new T.CircleGeometry(9.2, 32), sharedMat(0x2f3338));
    pad.rotation.x = -Math.PI / 2;
    pad.position.set(c.x - 14.5, 0.05, c.z);
    pad.userData.decorative = true;
    scene.add(pad);
    var curb = new T.Mesh(new T.TorusGeometry(9.2, 0.28, 6, 32), sharedMat(0xe6d3a4));
    curb.rotation.x = Math.PI / 2;
    curb.position.set(c.x - 14.5, 0.16, c.z);
    curb.userData.decorative = true;
    scene.add(curb);
  }

  function addPalms(scene) {
    var trunks = [];
    var crowns = [];
    var ix;
    var iz;
    for (ix = 0; ix < COLS; ix++) {
      for (iz = 0; iz < ROWS; iz++) {
        var zone = districtOf(ix, iz);
        if (zone !== 'beach' && zone !== 'grove') continue;
        if ((ix === 3 && iz === 1) || (ix === 4 && iz === 1)) continue;
        if (hash(ix * 13 + iz * 4) < 0.45) continue;
        var c = blockCenter(ix, iz);
        var x = c.x + (hash(ix + 20 + iz) - 0.5) * 12;
        var z = c.z + (hash(iz * 9 + ix) - 0.5) * 12;
        trunks.push(x, 1.5, z);
        crowns.push(x, 3.3, z);
      }
    }
    var trunkGeo = new T.CylinderGeometry(0.16, 0.24, 2.6, 6);
    var crownGeo = new T.SphereGeometry(0.85, 7, 5);
    dropInstances(scene, trunkGeo, sharedMat(0x6b4a32), trunks);
    dropInstances(scene, crownGeo, sharedMat(0x2f8a45), crowns);
  }

  function dropInstances(scene, geo, mat, coords) {
    var n = coords.length / 3;
    if (!n) return;
    var mesh = new T.InstancedMesh(geo, mat, n);
    var dummy = new T.Object3D();
    var i;
    for (i = 0; i < n; i++) {
      dummy.position.set(coords[i * 3], coords[i * 3 + 1], coords[i * 3 + 2]);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    }
    mesh.userData.decorative = true;
    scene.add(mesh);
  }

  var GLYPH = {
    C: ['111', '100', '100', '100', '111'],
    R: ['110', '101', '110', '101', '101'],
    I: ['111', '010', '010', '010', '111'],
    M: ['101', '111', '101', '101', '101'],
    E: ['111', '100', '110', '100', '111'],
    T: ['111', '010', '010', '010', '010'],
    Y: ['101', '101', '010', '010', '010']
  };

  function addCrimeLetters(scene, x, y, z) {
    var lines = ['CRIME', 'CITY'];
    var cells = [];
    var row;
    for (row = 0; row < lines.length; row++) {
      var word = lines[row];
      var pen = 0;
      var ch;
      for (ch = 0; ch < word.length; ch++) {
        var rows = GLYPH[word.charAt(ch)];
        var r;
        for (r = 0; r < rows.length; r++) {
          var col;
          for (col = 0; col < 3; col++) {
            if (rows[r].charAt(col) === '1') cells.push(pen + col, r, row);
          }
        }
        pen += 4;
      }
    }
    var mesh = new T.InstancedMesh(sharedGeo(0.62, 0.72, 0.5), sharedMat(0xf7f4ee), cells.length / 3);
    var dummy = new T.Object3D();
    var i;
    for (i = 0; i < cells.length; i += 3) {
      dummy.position.set(x - cells[i] * 0.72, y + (4 - cells[i + 1]) * 0.78 + (1 - cells[i + 2]) * 4.4, z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      mesh.setMatrixAt(i / 3, dummy.matrix);
    }
    mesh.userData.decorative = true;
    scene.add(mesh);
  }

  function stopTexture(mirror) {
    var canvas = document.createElement('canvas');
    canvas.width = 128;
    canvas.height = 128;
    var g = canvas.getContext('2d');
    g.clearRect(0, 0, 128, 128);
    if (mirror) {
      g.translate(128, 0);
      g.scale(-1, 1);
    }
    g.fillStyle = '#e10600';
    g.beginPath();
    var i;
    for (i = 0; i < 8; i++) {
      var a = Math.PI / 8 + i * Math.PI / 4;
      var px = 64 + Math.cos(a) * 58;
      var py = 64 + Math.sin(a) * 58;
      if (i === 0) g.moveTo(px, py);
      else g.lineTo(px, py);
    }
    g.closePath();
    g.fill();
    g.fillStyle = '#ffffff';
    g.font = '700 28px sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText('STOP', 64, 66);
    var tex = new T.CanvasTexture(canvas);
    tex.needsUpdate = true;
    return tex;
  }

  function unmirrorBackFaces(mat) {
    mat.side = T.DoubleSide;
    mat.onBeforeCompile = function (shader) {
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <map_fragment>',
        [
          '#ifdef USE_MAP',
          'vec2 stopUv = vMapUv;',
          'if (!gl_FrontFacing) stopUv.x = 1.0 - stopUv.x;',
          'vec4 sampledDiffuseColor = texture2D(map, stopUv);',
          'diffuseColor *= sampledDiffuseColor;',
          '#endif'
        ].join('\n')
      );
    };
    mat.customProgramCacheKey = function () { return 'stop-unmirror'; };
    return mat;
  }

  function addStopSigns(scene) {
    var poles = [];
    var signs = [];
    var spots = [];
    var i;
    var j;
    for (i = 0; i <= COLS; i++) {
      for (j = 0; j <= ROWS; j++) {
        var x = roadX(i);
        var z = roadZ(j);
        poles.push(x + 3.4, 1.25, z - 6.4);
        signs.push(x + 3.4, 2.35, z - 6.4, Math.PI);
        spots.push({ x: x + 3.4, z: z - 6.4 });
        poles.push(x - 3.4, 1.25, z + 6.4);
        signs.push(x - 3.4, 2.35, z + 6.4, 0);
        spots.push({ x: x - 3.4, z: z + 6.4 });
        poles.push(x - 6.4, 1.25, z - 3.4);
        signs.push(x - 6.4, 2.35, z - 3.4, Math.PI / 2);
        spots.push({ x: x - 6.4, z: z - 3.4 });
        poles.push(x + 6.4, 1.25, z + 3.4);
        signs.push(x + 6.4, 2.35, z + 3.4, -Math.PI / 2);
        spots.push({ x: x + 6.4, z: z + 3.4 });
      }
    }
    layInstances(scene, 0.12, 2.5, 0.12, 0x8d9298, poles);
    var geo = new T.PlaneGeometry(0.92, 0.92);
    var mat = unmirrorBackFaces(new T.MeshLambertMaterial({ map: stopTexture(false), transparent: true, side: T.DoubleSide }));
    var n = signs.length / 4;
    var mesh = new T.InstancedMesh(geo, mat, n);
    var dummy = new T.Object3D();
    for (i = 0; i < n; i++) {
      dummy.position.set(signs[i * 4], signs[i * 4 + 1], signs[i * 4 + 2]);
      dummy.rotation.set(0, signs[i * 4 + 3], 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
    mesh.userData.decorative = true;
    scene.add(mesh);
    return spots;
  }

  function loopLanes(ix, iz) {
    var x0 = roadX(ix);
    var x1 = roadX(ix + 1);
    var z0 = roadZ(iz);
    var z1 = roadZ(iz + 1);
    return [
      { x: x0 + 2, z: z0 - 2.5 },
      { x: x1 - 2, z: z0 - 2.5 },
      { x: x1 + 2.5, z: z0 + 2 },
      { x: x1 + 2.5, z: z1 - 2 },
      { x: x1 - 2, z: z1 + 2.5 },
      { x: x0 + 2, z: z1 + 2.5 },
      { x: x0 - 2.5, z: z1 - 2 },
      { x: x0 - 2.5, z: z0 + 2 }
    ];
  }

  function addTraffic(scene) {
    var seeds = [[2, 3], [5, 5], [6, 2], [1, 5], [7, 5], [4, 6], [8, 3], [2, 5], [5, 2], [7, 3], [3, 6], [6, 6]];
    var paints = [0xc0392b, 0x1d4e89, 0xf0f2f4, 0x1a1a1a, 0xd4a017, 0x2e8b57, 0x6b3a8a, 0xe07a3d];
    var kinds = ['sports', 'lowrider', 'truck', 'junk', 'van', 'sports', 'lowrider', 'van', 'junk', 'truck', 'sports', 'lowrider'];
    var cars = [];
    var i;
    for (i = 0; i < seeds.length; i++) {
      var pts = loopLanes(seeds[i][0], seeds[i][1]);
      var kind = kinds[i % kinds.length];
      var group = trafficCar(scene, paints[i % paints.length], kind);
      var start = i % pts.length;
      group.position.set(pts[start].x, 0.22, pts[start].z);
      cars.push({
        group: group,
        pts: pts,
        i: (start + 1) % pts.length,
        pause: (i % 4) * 0.35,
        yaw: 0,
        bump: false,
        type: kind,
        hp: kind === 'truck' || kind === 'van' ? 120 : 70,
        cracked: false,
        held: false,
        occupied: false
      });
    }
    return cars;
  }

  function trafficCar(scene, color, kind) {
    var spec = {
      sports: [1.7, 0.4, 3.35, 0.55],
      lowrider: [1.92, 0.32, 4.15, 0.42],
      truck: [2.15, 0.85, 4.6, 0.9],
      van: [2.0, 0.95, 4.2, 0.95],
      junk: [1.65, 0.55, 3.2, 0.62]
    }[kind] || [1.7, 0.5, 3.2, 0.7];
    var g = new T.Group();
    var paint = new T.MeshPhongMaterial({ color: color, shininess: 180, specular: 0xffffff });
    var chrome = new T.MeshPhongMaterial({ color: 0xdde3ea, shininess: 140, specular: 0xffffff });
    var glass = new T.MeshPhongMaterial({ color: kind === 'lowrider' ? 0x1d4a62 : 0x1a3344, shininess: 180, specular: 0xffffff, transparent: true, opacity: kind === 'lowrider' ? 0.82 : 0.78 });
    var darkGlass = new T.MeshPhongMaterial({ color: 0x101820, shininess: 160, specular: 0xf4fbff });
    var low = kind === 'lowrider';
    var tall = kind === 'truck' || kind === 'van';
    var bodyH = low ? 0.28 : (tall ? spec[1] * 0.72 : 0.26);
    var bodyY = low ? 0.38 : (tall ? spec[3] * 0.72 : 0.4);
    var body = new T.Mesh(new T.BoxGeometry(spec[0] * (low ? 0.86 : 0.94), low ? 0.16 : bodyH, spec[2] * (low ? 0.94 : 0.9)), paint);
    body.position.y = low ? 0.30 : bodyY;
    body.userData.paint = true;
    g.add(body);
    var hood = new T.Mesh(new T.BoxGeometry(spec[0] * (low ? 0.74 : 0.9), low ? 0.06 : 0.12, spec[2] * (low ? 0.42 : 0.28)), paint);
    hood.position.set(0, low ? 0.50 : bodyY + bodyH * 0.52, spec[2] * (low ? 0.26 : 0.28));
    if (low) hood.rotation.x = 0.08;
    hood.userData.paint = true;
    g.add(hood);
    var trunk = new T.Mesh(new T.BoxGeometry(spec[0] * (low ? 0.80 : 0.88), low ? 0.16 : 0.16, spec[2] * (low ? 0.20 : 0.2)), paint);
    trunk.position.set(0, low ? 0.44 : bodyY + bodyH * 0.68, -spec[2] * (low ? 0.38 : 0.36));
    trunk.userData.paint = true;
    g.add(trunk);
    var cabinH = low ? 0.32 : (tall ? spec[1] * 0.95 : 0.46);
    if (!low) {
      var cabin = new T.Mesh(new T.BoxGeometry(spec[0] * 0.72, cabinH, spec[2] * 0.36), glass);
      cabin.position.set(0, bodyY + bodyH * 0.5 + cabinH * 0.5, -0.12);
      g.add(cabin);
      var roof = new T.Mesh(new T.BoxGeometry(spec[0] * 0.76, 0.05, spec[2] * 0.38), paint);
      roof.position.set(0, bodyY + bodyH * 0.5 + cabinH + 0.03, -0.12);
      roof.userData.paint = true;
      g.add(roof);
    } else {
      var seat = new T.Mesh(new T.BoxGeometry(spec[0] * 0.54, 0.08, spec[2] * 0.28), new T.MeshLambertMaterial({ color: 0x2a1a14 }));
      seat.position.set(0, 0.46, -0.42);
      g.add(seat);
      var cabinLow = new T.Mesh(new T.BoxGeometry(spec[0] * 0.58, 0.46, spec[2] * 0.26), glass);
      cabinLow.position.set(0, 0.80, -0.42);
      g.add(cabinLow);
      var roofLow = new T.Mesh(new T.BoxGeometry(spec[0] * 0.66, 0.08, spec[2] * 0.30), new T.MeshPhongMaterial({ color: 0xf3efe4, shininess: 80, specular: 0xffffff }));
      roofLow.position.set(0, 1.04, -0.42);
      g.add(roofLow);
      var pillarL = new T.Mesh(new T.BoxGeometry(0.07, 0.42, spec[2] * 0.26), paint);
      pillarL.position.set(-spec[0] * 0.31, 0.78, -0.42);
      pillarL.userData.paint = true;
      g.add(pillarL);
      var pillarR = pillarL.clone();
      pillarR.position.x = spec[0] * 0.31;
      g.add(pillarR);
    }
    var shield = new T.Mesh(new T.BoxGeometry(spec[0] * 0.64, low ? 0.4 : cabinH * 0.78, 0.05), darkGlass);
    shield.position.set(0, low ? 0.72 : bodyY + bodyH * 0.5 + cabinH * 0.46, (low ? -0.42 : -0.12) + spec[2] * 0.16);
    shield.rotation.x = low ? -0.52 : -0.18;
    g.add(shield);
    var bumper = new T.Mesh(new T.BoxGeometry(spec[0] * 1.06, 0.1, 0.18), chrome);
    bumper.position.set(0, 0.24, spec[2] * 0.5);
    g.add(bumper);
    var bumperR = bumper.clone();
    bumperR.position.z = -spec[2] * 0.5;
    g.add(bumperR);
    if (low) {
      var grille = new T.Mesh(new T.BoxGeometry(spec[0] * 0.58, 0.18, 0.07), chrome);
      grille.position.set(0, bodyY + 0.02, spec[2] * 0.51);
      g.add(grille);
    }
    var lampL = new T.Mesh(new T.BoxGeometry(0.22, 0.12, 0.08), new T.MeshLambertMaterial({ color: 0xfff1c2, emissive: 0xffe08a }));
    lampL.position.set(-spec[0] * 0.32, bodyY + 0.04, spec[2] * 0.48);
    g.add(lampL);
    var lampR = lampL.clone();
    lampR.position.x = spec[0] * 0.32;
    g.add(lampR);
    if (low) {
      var skirt = new T.Mesh(new T.BoxGeometry(spec[0] * 0.96, 0.05, spec[2] * 0.78), paint);
      skirt.position.set(0, 0.16, 0);
      g.add(skirt);
      var well;
      var wells = [
        [-spec[0] * 0.52, spec[2] * 0.32],
        [spec[0] * 0.52, spec[2] * 0.32],
        [-spec[0] * 0.52, -spec[2] * 0.32],
        [spec[0] * 0.52, -spec[2] * 0.32]
      ];
      for (well = 0; well < wells.length; well++) {
        var fender = new T.Mesh(new T.TorusGeometry(0.46, 0.10, 8, 18, Math.PI), paint);
        fender.rotation.y = Math.PI / 2;
        fender.rotation.z = wells[well][0] < 0 ? Math.PI : 0;
        fender.position.set(wells[well][0], 0.44, wells[well][1]);
        fender.userData.paint = true;
        g.add(fender);
      }
    }
    var wheelR = kind === 'lowrider' ? 0.42 : 0.34;
    var wheelW = kind === 'lowrider' ? 0.34 : 0.24;
    var wheelGeo = new T.CylinderGeometry(wheelR, wheelR, wheelW, 16);
    var wheelMat = new T.MeshLambertMaterial({ color: 0x1a1a1a });
    var rimMat = new T.MeshPhongMaterial({ color: 0xf0d36a, shininess: 120, specular: 0xfff4c8 });
    var wx = [-spec[0] * (kind === 'lowrider' ? 0.62 : 0.5), spec[0] * (kind === 'lowrider' ? 0.62 : 0.5)];
    var wz = [-spec[2] * 0.32, spec[2] * 0.32];
    var a;
    var b;
    for (a = 0; a < 2; a++) {
      for (b = 0; b < 2; b++) {
        var wheel = new T.Mesh(wheelGeo, wheelMat);
        wheel.rotation.z = Math.PI / 2;
        wheel.position.set(wx[a], wheelR, wz[b]);
        g.add(wheel);
        var rim = new T.Mesh(new T.CylinderGeometry(wheelR * 0.55, wheelR * 0.55, 0.24, 10), rimMat);
        rim.rotation.z = Math.PI / 2;
        rim.position.copy(wheel.position);
        g.add(rim);
        if (kind === 'lowrider') {
          var wall = new T.Mesh(new T.TorusGeometry(wheelR * 0.78, 0.07, 8, 18), new T.MeshLambertMaterial({ color: 0xf4f1ea }));
          wall.rotation.y = Math.PI / 2;
          wall.position.copy(wheel.position);
          g.add(wall);
          var hub = new T.Mesh(new T.CylinderGeometry(0.08, 0.08, 0.3, 10), chrome);
          hub.rotation.z = Math.PI / 2;
          hub.position.copy(wheel.position);
          g.add(hub);
          var spoke;
          for (spoke = 0; spoke < 12; spoke++) {
            var bar = new T.Mesh(new T.BoxGeometry(0.028, wheelR * 0.95, 0.028), rimMat);
            bar.position.copy(wheel.position);
            bar.rotation.z = Math.PI / 2;
            bar.rotation.y = spoke * Math.PI / 12;
            g.add(bar);
          }
        }
      }
    }
    g.traverse(function (obj) { obj.userData.decorative = true; obj.castShadow = true; });
    scene.add(g);
    return g;
  }

  function stepTraffic(cars, dt, focus) {
    var i;
    for (i = 0; i < cars.length; i++) {
      var car = cars[i];
      if (car.held || car.occupied) continue;
      if (car.pause > 0) {
        car.pause -= dt;
        continue;
      }
      var target = car.pts[car.i];
      var dx = target.x - car.group.position.x;
      var dz = target.z - car.group.position.z;
      var len = Math.sqrt(dx * dx + dz * dz) || 1;
      if (len < 1.4) {
        car.pause = 0.55;
        car.i = (car.i + 1) % car.pts.length;
        continue;
      }
      var nx = dx / len;
      var nz = dz / len;
      var blocked = false;
      if (focus && focus.active) {
        var fx = focus.x - car.group.position.x;
        var fz = focus.z - car.group.position.z;
        var fd = Math.sqrt(fx * fx + fz * fz);
        var ahead = fx * nx + fz * nz;
        if (fd < 5.2 && ahead > 0.4) blocked = true;
        if (fd < 2.35) car.bump = true;
      }
      var aim = Math.atan2(nx, nz);
      var turn = aim - car.yaw;
      while (turn > Math.PI) turn -= Math.PI * 2;
      while (turn < -Math.PI) turn += Math.PI * 2;
      car.yaw += turn * Math.min(1, dt * 3.2);
      car.group.rotation.y = car.yaw;
      if (blocked) continue;
      var step = Math.min(len, 8.5 * dt);
      car.group.position.x += nx * step;
      car.group.position.z += nz * step;
    }
  }

  window.GameMap = { build: build };
})();
