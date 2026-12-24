/*
 * Placeable definitions for the Crime City map maker.
 * Contract: window.MapMakerPalette
 * categories, names, cap, colors, origin, bounds, isRoad, maskOf,
 * front, snap, defaultColor, blank, build(obj, root, colliders)
 */
(function () {
  'use strict';

  var T = window.THREE;
  var OX = 4000;
  var OZ = 4000;
  var CELL = 16;
  var GRID = 16;
  var ROADS = { straight: 1, corner: 1, t: 1, cross: 1 };
  var BASE_MASK = { straight: 5, corner: 3, t: 7, cross: 15 };
  var COLORS = [0xf4f1ea, 0xc23b3b, 0x1d4e89, 0x2e8b57, 0xf0c94a, 0x6b3a8a, 0x111111, 0xc4a574, 0x3a7ca5, 0x8d877c];
  var DEFAULT_COLOR = {
    straight: 0x2a2e32, corner: 0x2a2e32, t: 0x2a2e32, cross: 0x2a2e32,
    house: 0xc4a574, tower: 0x6a625c, warehouse: 0x5c5c62,
    bike: 0x1d4e89, grocery: 0x3d8f4a, gun: 0x8a3a2a, laundry: 0x4a6a9a,
    clothes: 0x6b3a8a, diner: 0xc23b3b, safehouse: 0x2e8b57, garage: 0x555555,
    mission: 0xf3d36b, car: 0xc0392b, ped: 0xf4f1ea, cop: 0x1d4e89, gang: 0x6a2ca8,
    tree: 0x2f6b32, ramp: 0x8d877c, water: 0x3a7ca5, hill: 0x3d8f4a, lamp: 0xf0c94a,
    fence: 0x8a8175, bench: 0x6e5344
  };
  var NAMES = {
    straight: 'Straight', corner: 'Corner', t: 'T-junction', cross: 'Cross',
    house: 'House', tower: 'Tower', warehouse: 'Warehouse',
    bike: 'Bike shop', grocery: 'Grocery', gun: 'Gun shop', laundry: 'Laundry',
    clothes: 'Clothes', diner: 'Diner',
    safehouse: 'Safehouse', garage: 'Garage', mission: 'Story marker',
    car: 'Car spawn', ped: 'Pedestrian', cop: 'Cop spawn', gang: 'Purple gang',
    tree: 'Tree', ramp: 'Ramp', water: 'Water', hill: 'Hill', lamp: 'Lamp',
    fence: 'Fence', bench: 'Bench'
  };
  var geos = {};
  var mats = {};
  var space = null;

  function geo(w, h, d) {
    var key = w + 'x' + h + 'x' + d;
    if (!geos[key]) geos[key] = new T.BoxGeometry(w, h, d);
    return geos[key];
  }

  function lambert(color) {
    var key = String(color >>> 0);
    if (!mats[key]) mats[key] = new T.MeshLambertMaterial({ color: color });
    return mats[key];
  }

  function glowMat(color) {
    var mat = new T.MeshLambertMaterial({ color: color, emissive: color, emissiveIntensity: 0.45 });
    return mat;
  }

  function addBox(parent, w, h, d, color, x, y, z) {
    var mesh = new T.Mesh(geo(w, h, d), lambert(color));
    mesh.position.set(x, y, z);
    parent.add(mesh);
    return mesh;
  }

  function rotMask(mask) {
    var next = 0;
    if (mask & 1) next |= 2;
    if (mask & 2) next |= 4;
    if (mask & 4) next |= 8;
    if (mask & 8) next |= 1;
    return next;
  }

  function maskOf(obj) {
    var mask = BASE_MASK[obj.type] || 0;
    var n = ((obj.rot % 4) + 4) % 4;
    var i;
    for (i = 0; i < n; i++) mask = rotMask(mask);
    return mask;
  }

  function front(obj, dist) {
    var yaw = obj.rot * Math.PI / 2;
    return { x: obj.x + Math.sin(yaw) * dist, z: obj.z + Math.cos(yaw) * dist };
  }

  function worldOff(obj, lx, lz) {
    var yaw = obj.rot * Math.PI / 2;
    return {
      x: lx * Math.cos(yaw) + lz * Math.sin(yaw),
      z: -lx * Math.sin(yaw) + lz * Math.cos(yaw)
    };
  }

  function addSolid(obj, root, colliders, w, h, d, lx, lz) {
    var swap = (obj.rot % 2) === 1;
    var mw = (swap ? d : w) * (swap ? obj.sz : obj.sx);
    var md = (swap ? w : d) * (swap ? obj.sx : obj.sz);
    var mh = h * obj.sy;
    var off = worldOff(obj, lx || 0, lz || 0);
    var mesh = new T.Mesh(geo(Math.max(0.2, mw), Math.max(0.2, mh), Math.max(0.2, md)), lambert(0x000000));
    mesh.position.set(obj.x + off.x, mh / 2, obj.z + off.z);
    mesh.visible = false;
    root.add(mesh);
    colliders.push(mesh);
  }

  function build(obj, root, colliders) {
    var g = new T.Group();
    g.position.set(obj.x, 0, obj.z);
    g.rotation.y = obj.rot * Math.PI / 2;
    g.userData.oid = obj.id;
    var type = obj.type;
    var sx = obj.sx;
    var sy = obj.sy;
    var sz = obj.sz;
    var color = obj.color;
    if (ROADS[type]) {
      addBox(g, 15.8 * sx, 0.24, 15.8 * sz, color, 0, 0.14, 0);
      var mask = maskOf(obj);
      var halfZ = 7.9 * sz;
      var halfX = 7.9 * sx;
      if (mask & 1) addBox(g, 0.4, 0.06, halfZ, 0xf0c94a, 0, 0.3, halfZ / 2);
      if (mask & 4) addBox(g, 0.4, 0.06, halfZ, 0xf0c94a, 0, 0.3, -halfZ / 2);
      if (mask & 2) addBox(g, halfX, 0.06, 0.4, 0xf0c94a, halfX / 2, 0.3, 0);
      if (mask & 8) addBox(g, halfX, 0.06, 0.4, 0xf0c94a, -halfX / 2, 0.3, 0);
    } else if (type === 'tree') {
      addBox(g, 0.7, 2.6 * sy, 0.7, 0x6e5344, 0, 1.3 * sy, 0);
      addBox(g, 2.6 * sx, 2.4 * sy, 2.6 * sz, color, 0, 2.8 * sy, 0);
    } else if (type === 'lamp') {
      addBox(g, 0.25, 4 * sy, 0.25, 0x222222, 0, 2 * sy, 0);
      addBox(g, 0.8, 0.35, 0.8, color, 0, 4.1 * sy, 0);
    } else if (type === 'bench') {
      addBox(g, 1.8 * sx, 0.35 * sy, 0.6 * sz, color, 0, 0.45, 0);
      addBox(g, 1.8 * sx, 0.7 * sy, 0.15, color, 0, 0.8, -0.25 * sz);
    } else if (type === 'water') {
      var water = addBox(g, 16 * sx, 0.2, 16 * sz, color, 0, 0.08, 0);
      water.material = lambert(color).clone();
      water.userData.ownMat = 1;
      water.material.transparent = true;
      water.material.opacity = 0.85;
    } else if (type === 'mission') {
      var pole = addBox(g, 0.7, 2.6 * sy, 0.7, color, 0, 1.3 * sy, 0);
      pole.material = glowMat(color);
      pole.userData.ownMat = 1;
    } else if (type === 'car' || type === 'ped' || type === 'cop' || type === 'gang') {
      addBox(g, type === 'car' ? 2.2 * sx : 0.6, type === 'car' ? 0.25 : 1.7 * sy, type === 'car' ? 4 * sz : 0.6, color, 0, type === 'car' ? 0.2 : 0.85 * sy, 0);
    } else if (type === 'ramp') {
      var step;
      for (step = 0; step < 4; step++) {
        var rise = (step + 1) * 0.45 * sy;
        addBox(g, 4 * sx, rise, 2.2 * sz, color, 0, rise / 2, -4 + step * 2.2);
      }
      var s;
      for (s = 0; s < 4; s++) addSolid(obj, root, colliders, 4, (s + 1) * 0.45, 2.2, 0, -4 + s * 2.2);
    } else {
      var spec = {
        house: [8, 5, 8], tower: [7, 14, 7], warehouse: [14, 6, 10],
        bike: [9, 5, 8], grocery: [9, 5, 8], gun: [9, 5, 8], laundry: [9, 5, 8],
        clothes: [9, 5, 8], diner: [9, 5, 8], safehouse: [10, 5, 9], garage: [12, 4.2, 8],
        hill: [14, 5, 14], fence: [8, 1.3, 0.45]
      }[type] || [8, 4, 8];
      var bw = spec[0] * sx;
      var bh = spec[1] * sy;
      var bd = spec[2] * sz;
      addBox(g, bw, bh, bd, color, 0, bh / 2, 0);
      if (type !== 'hill' && type !== 'fence') addBox(g, 1.5, 2.2, 0.2, 0x1a1a1a, 0, 1.15, bd / 2 + 0.08);
      addSolid(obj, root, colliders, spec[0], spec[1], spec[2], 0, 0);
    }
    root.add(g);
    return g;
  }

  var BULK_SIZE = {
    straight: [15.8, 0.24, 15.8], corner: [15.8, 0.24, 15.8], t: [15.8, 0.24, 15.8], cross: [15.8, 0.24, 15.8],
    house: [8, 5, 8], tower: [7, 14, 7], warehouse: [14, 6, 10],
    bike: [9, 5, 8], grocery: [9, 5, 8], gun: [9, 5, 8], laundry: [9, 5, 8],
    clothes: [9, 5, 8], diner: [9, 5, 8], safehouse: [10, 5, 9], garage: [12, 4.2, 8],
    hill: [14, 5, 14], fence: [8, 1.3, 0.45], bench: [1.8, 0.35, 0.6], water: [16, 0.2, 16],
    tree: [2.6, 2.6, 2.6], lamp: [0.8, 4, 0.8], ramp: [8, 1.2, 8],
    car: [2.2, 0.25, 4], ped: [0.6, 1.7, 0.6], cop: [0.6, 1.7, 0.6], gang: [0.6, 1.7, 0.6],
    mission: [0.7, 2.6, 0.7]
  };
  var BULK_SOLID = {
    house: 1, tower: 1, warehouse: 1, bike: 1, grocery: 1, gun: 1, laundry: 1,
    clothes: 1, diner: 1, safehouse: 1, garage: 1, hill: 1, fence: 1
  };

  function addBulkCollider(obj, root, colliders, w, h, d) {
    var mesh = new T.Mesh(geo(w, h, d), lambert(0x111111));
    mesh.position.set(obj.x, h / 2 + (obj.y || 0), obj.z);
    mesh.visible = false;
    mesh.raycast = function () {};
    root.add(mesh);
    colliders.push(mesh);
  }

  function buildBulk(objects, root, colliders) {
    var groups = {};
    var i;
    for (i = 0; i < objects.length; i++) {
      var type = objects[i].type;
      if (!groups[type]) groups[type] = [];
      groups[type].push(objects[i]);
    }
    var dummy = new T.Object3D();
    var color = new T.Color();
    var key;
    for (key in groups) {
      if (!groups.hasOwnProperty(key)) continue;
      var list = groups[key];
      var mat;
      if (key === 'water') {
        mat = lambert(0xffffff).clone();
        mat.transparent = true;
        mat.opacity = 0.72;
      } else if (key === 'mission') {
        mat = glowMat(0xffffff);
      } else {
        mat = lambert(0xffffff);
      }
      var mesh = new T.InstancedMesh(new T.BoxGeometry(1, 1, 1), mat, list.length);
      mesh.userData.ids = [];
      mesh.userData.disposeGeo = 1;
      if (key === 'water' || key === 'mission') mesh.userData.ownMat = 1;
      if (key === 'car' || key === 'ped') mesh.userData.actor = key;
      mesh.frustumCulled = false;
      var n;
      for (n = 0; n < list.length; n++) {
        var obj = list[n];
        var spec = BULK_SIZE[obj.type] || [8, 4, 8];
        var w = Math.max(0.2, spec[0] * (obj.sx || 1));
        var h = Math.max(0.15, spec[1] * (obj.sy || 1));
        var d = Math.max(0.2, spec[2] * (obj.sz || 1));
        var swap = obj.rot % 2 !== 0;
        dummy.position.set(obj.x, (obj.y || 0) + h / 2, obj.z);
        dummy.rotation.set(0, (obj.rot || 0) * Math.PI / 2, 0);
        dummy.scale.set(w, h, d);
        dummy.updateMatrix();
        mesh.setMatrixAt(n, dummy.matrix);
        color.setHex((obj.color == null ? 0x888888 : obj.color) >>> 0);
        mesh.setColorAt(n, color);
        mesh.userData.ids.push(obj.id);
        if (BULK_SOLID[obj.type] && h > 0.4) addBulkCollider(obj, root, colliders, swap ? d : w, h, swap ? w : d);
      }
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      root.add(mesh);
    }
  }

  function cityBox() {
    if (space && space.bounds) return space.bounds;
    return {
      minX: OX - 16,
      maxX: OX + GRID * CELL + 16,
      minZ: OZ - 16,
      maxZ: OZ + GRID * CELL + 16
    };
  }

  function snap(type, x, z) {
    if (!space && ROADS[type]) {
      var i = Math.round((x - OX) / CELL - 0.5);
      var j = Math.round((z - OZ) / CELL - 0.5);
      if (i < 0) i = 0;
      if (j < 0) j = 0;
      if (i > GRID - 1) i = GRID - 1;
      if (j > GRID - 1) j = GRID - 1;
      return { x: OX + (i + 0.5) * CELL, z: OZ + (j + 0.5) * CELL };
    }
    var g = 4;
    var sx = Math.round(x / g) * g;
    var szn = Math.round(z / g) * g;
    var box = cityBox();
    var minX = box.minX + 4;
    var maxX = box.maxX - 4;
    var minZ = box.minZ + 4;
    var maxZ = box.maxZ - 4;
    if (sx < minX) sx = minX;
    if (sx > maxX) sx = maxX;
    if (szn < minZ) szn = minZ;
    if (szn > maxZ) szn = maxZ;
    return { x: sx, z: szn };
  }

  window.MapMakerPalette = {
    categories: [
      { id: 'roads', name: 'Roads', items: ['straight', 'corner', 't', 'cross'] },
      { id: 'buildings', name: 'Buildings', items: ['house', 'tower', 'warehouse'] },
      { id: 'shops', name: 'Shops', items: ['bike', 'grocery', 'gun', 'laundry', 'clothes', 'diner'] },
      { id: 'special', name: 'Special', items: ['safehouse', 'garage', 'mission'] },
      { id: 'spawns', name: 'Spawns', items: ['car', 'ped', 'cop', 'gang'] },
      { id: 'nature', name: 'Nature', items: ['tree', 'ramp', 'water', 'hill', 'lamp', 'fence', 'bench'] }
    ],
    names: NAMES,
    cap: 2200,
    colors: COLORS,
    origin: { x: OX, z: OZ, cell: CELL, grid: GRID },
    isRoad: function (type) { return !!ROADS[type]; },
    maskOf: maskOf,
    front: front,
    snap: snap,
    defaultColor: function (type) { return DEFAULT_COLOR[type] || 0x888888; },
    blank: function (type, x, z, id) {
      var spot = snap(type, x, z);
      return {
        id: id,
        type: type,
        x: spot.x,
        z: spot.z,
        rot: 0,
        sx: 1,
        sy: 1,
        sz: 1,
        color: DEFAULT_COLOR[type] || 0x888888,
        y: 0
      };
    },
    bounds: cityBox,
    useBlank: function () { space = null; },
    useCity: function (bounds) { space = { bounds: bounds }; },
    build: build,
    buildBulk: buildBulk
  };
})();
