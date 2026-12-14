/*
 * Return shape of window.MapMakerOriginal():
 *
 * An array of new objects, one for every original Crime City piece.
 * The city tables this reads are not modified. Each call returns its own
 * objects, so the editor can move, delete, recolor, resize, and undo them.
 *
 * {
 *   id: number,         stable unique id, starting at 1
 *   type: string,       palette piece (straight, corner, t, cross, house,
 *                       tower, warehouse, bike, grocery, gun, laundry,
 *                       clothes, diner, safehouse, garage, mission, car,
 *                       ped, cop, gang, tree, lamp, fence, bench, water, hill)
 *   kind: string,       road, building, shop, safehouse, garage, mission,
 *                       car, ped, cop, purple, tree, prop, or terrain
 *   x: number,          world position in the original city
 *   z: number,
 *   y: number,          base height, 0 when the piece sits on the ground
 *   rot: number,        quarter turns, 0 through 3
 *   sx: number,         size relative to that palette piece
 *   sy: number,
 *   sz: number,
 *   color: number,      hex color
 *   missionId: string   mission markers only, "mission-0" through "mission-8"
 *                       (the same index the story save uses)
 * }
 *
 * Ids run through roads, terrain, buildings, shops, the safehouse, the
 * garage, mission markers, cars, pedestrians, cops, purple spawns, trees,
 * then props.
 */
(function () {
  'use strict';

  var OX = 18;
  var OZ = -68;
  var CELL = 34;
  var COLS = 9;
  var ROWS = 9;
  var ROAD = 12;

  var BASE = {
    straight: [15.8, 0.24, 15.8], corner: [15.8, 0.24, 15.8], t: [15.8, 0.24, 15.8], cross: [15.8, 0.24, 15.8],
    house: [8, 5, 8], tower: [7, 14, 7], warehouse: [14, 6, 10],
    bike: [9, 5, 8], grocery: [9, 5, 8], gun: [9, 5, 8], laundry: [9, 5, 8],
    clothes: [9, 5, 8], diner: [9, 5, 8], safehouse: [10, 5, 9], garage: [12, 4.2, 8],
    hill: [14, 5, 14], fence: [8, 1.3, 0.45], bench: [1.8, 0.35, 0.6], water: [16, 0.2, 16],
    tree: [2.6, 2.6, 2.6], lamp: [0.8, 4, 0.8],
    car: [2.2, 0.25, 4], ped: [0.6, 1.7, 0.6], cop: [0.6, 1.7, 0.6], gang: [0.6, 1.7, 0.6],
    mission: [0.7, 2.6, 0.7]
  };

  var WALL_COLORS = [0x8d4b3c, 0x6d655c, 0xc4a574, 0x3e5c56, 0x5c3a48, 0xd5cfc2, 0x4a5568, 0xa36b45];
  var KINDS = ['bike', 'grocery', 'laundry', 'diner', 'cafe', 'clothes', 'arcade', 'gym', 'pawn', 'bank', 'barber', 'liquor', 'pizza', 'motel', 'gas', 'jewelry'];
  var SHOP_TYPE = {
    bike: 'bike', grocery: 'grocery', laundry: 'laundry', diner: 'diner', cafe: 'diner',
    clothes: 'clothes', pizza: 'diner', liquor: 'grocery', barber: 'clothes', pawn: 'gun',
    arcade: 'diner', gym: 'warehouse', bank: 'tower', motel: 'house',
    gas: 'grocery', jewelry: 'clothes'
  };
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
  var STALLS = [0xe23b3b, 0xf0c94a, 0x2f8a6a, 0x3d7ec4];
  var CREW = [
    { siding: 0x2f6b45, shirt: 0x1f8a4c },
    { siding: 0xe4d3b0, shirt: 0xf4f1ea },
    { siding: 0x4a6270, shirt: 0x243044 },
    { siding: 0x6d7348, shirt: 0x3d6b3a }
  ];
  var CREW_Z = [-7.35, -2.45, 2.45, 7.35];
  var SHIRTS = [0xc23b3b, 0x2f6fad, 0xf2f2f2, 0x2e8b57, 0xf0c94a, 0x6b3a8a, 0xe07a3d, 0x1c2430];
  var MISSIONS = [
    { kind: 'fight', at: [7, 5], count: 4 },
    { kind: 'steal', car: 'lowrider' },
    { kind: 'race' },
    { kind: 'protect', count: 5 },
    { kind: 'fight', at: [8, 4], count: 6 },
    { kind: 'steal', car: 'sports' },
    { kind: 'race' },
    { kind: 'protect', count: 7 },
    { kind: 'boss', at: [6, 6] }
  ];
  var PARKED = [
    ['junk', 0xb7a48a, 4, 2, -5],
    ['van', 0xd8d2c4, 1, 3, 0],
    ['truck', 0x6e5344, 7, 3, 4],
    ['lowrider', 0xd4a017, 5, 2, 0],
    ['sports', 0xc0392b, 6, 5, -4],
    ['sports', 0x1d4e89, 8, 5, 4]
  ];
  var CAR_SIZE = {
    junk: [1.65, 0.55, 3.2],
    van: [2, 0.95, 4.2],
    truck: [2.15, 0.85, 4.6],
    lowrider: [1.85, 0.36, 3.9],
    sports: [1.7, 0.4, 3.35]
  };
  var TRAFFIC_SEEDS = [[2, 3], [5, 5], [6, 2], [1, 5], [7, 5], [4, 6], [8, 3], [2, 5], [5, 2], [7, 3], [3, 6], [6, 6]];
  var TRAFFIC_PAINTS = [0xc0392b, 0x1d4e89, 0xf0f2f4, 0x1a1a1a, 0xd4a017, 0x2e8b57, 0x6b3a8a, 0xe07a3d];
  var TRAFFIC_KINDS = ['sports', 'lowrider', 'truck', 'junk', 'van', 'sports', 'lowrider', 'van', 'junk', 'truck', 'sports', 'lowrider'];
  var SIGNALS = [[1, 1], [2, 1], [2, 2], [3, 2]];
  var CASH = [[2, 4], [5, 6], [8, 2], [1, 6], [4, 0]];
  var BASE_MASK = { straight: 5, corner: 3, t: 7, cross: 15 };

  function deepFreeze(obj) {
    if (!obj || typeof obj !== 'object' || Object.isFrozen(obj)) return obj;
    var keys = Object.getOwnPropertyNames(obj);
    var i;
    for (i = 0; i < keys.length; i++) deepFreeze(obj[keys[i]]);
    return Object.freeze(obj);
  }

  deepFreeze(BASE);
  deepFreeze(WALL_COLORS);
  deepFreeze(KINDS);
  deepFreeze(SHOP_TYPE);
  deepFreeze(SHOP_AT);
  deepFreeze(STALLS);
  deepFreeze(CREW);
  deepFreeze(CREW_Z);
  deepFreeze(SHIRTS);
  deepFreeze(MISSIONS);
  deepFreeze(PARKED);
  deepFreeze(CAR_SIZE);
  deepFreeze(TRAFFIC_SEEDS);
  deepFreeze(TRAFFIC_PAINTS);
  deepFreeze(TRAFFIC_KINDS);
  deepFreeze(SIGNALS);
  deepFreeze(CASH);
  deepFreeze(BASE_MASK);

  function hash(n) {
    var x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
    return x - Math.floor(x);
  }

  function roadX(i) { return OX + i * CELL; }
  function roadZ(j) { return OZ + j * CELL; }

  function blockCenter(ix, iz) {
    return { x: OX + (ix + 0.5) * CELL, z: OZ + (iz + 0.5) * CELL };
  }

  function lane(ix, iz, along) {
    return { x: OX + (ix + 0.5) * CELL + (along || 0), z: OZ + iz * CELL + 3.15 };
  }

  function walk(ix, iz, along) {
    return { x: OX + (ix + 0.5) * CELL + (along || 0), z: OZ + iz * CELL + 8.1 };
  }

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

  function fillerColor(kind, ix, iz) {
    if (kind === 'grove') return (ix + iz) % 2 === 0 ? 0x6f8b6c : 0xd8c7a2;
    if (kind === 'industrial') return 0x6e7278;
    if (kind === 'harbor') return 0x5c6a72;
    if (kind === 'downtown') return WALL_COLORS[Math.floor(hash(ix * 9 + iz) * WALL_COLORS.length)];
    return WALL_COLORS[Math.floor(hash(ix + iz * 5) * WALL_COLORS.length)];
  }

  function lotLook(kind, ix, iz, i) {
    var n = hash(ix * 17 + iz * 13 + i * 5 + 2);
    if (kind === 'downtown') {
      return { h: 9 + Math.floor(n * 5) * 3, color: WALL_COLORS[Math.floor(n * WALL_COLORS.length)], dScale: 0.82 + n * 0.16, pieces: 3 };
    }
    if (kind === 'industrial') {
      var garage = n > 0.62;
      return { h: garage ? 3.15 : (n > 0.3 ? 5.4 : 7.6), color: garage ? 0x8d6a3e : (n > 0.3 ? 0x6a7076 : 0x5a4638), dScale: garage ? 0.72 : 0.96, pieces: 3 };
    }
    if (kind === 'harbor') {
      return { h: n > 0.5 ? 6.4 : 4.1, color: n > 0.5 ? 0x5c6a72 : 0x8a5a3a, dScale: 0.9, pieces: 2 };
    }
    if (kind === 'strip') {
      var shopColors = [0xc45a4a, 0xe0b03a, 0x3e6b8a, 0x6b3a5c, 0x2f8a6a];
      return { h: 3.5 + (i % 3) * 0.35, color: shopColors[(ix + iz + i) % shopColors.length], dScale: 0.92, pieces: 3 };
    }
    if (kind === 'grove' || kind === 'neighborhood') {
      var groveColors = [0x6f8b6c, 0xd8c7a2, 0xc4a574, 0x8d4b3c, 0xe7e0d2];
      return { h: 3.05 + (n > 0.55 ? 0.7 : 0), color: groveColors[Math.floor(n * groveColors.length)], dScale: 0.86, pieces: 2 };
    }
    return { h: 5, color: 0x8d877c, dScale: 1, pieces: 2 };
  }

  function buildingType(district, h, w) {
    if (district === 'downtown' || h >= 8) return 'tower';
    if (district === 'industrial' || district === 'harbor' || w >= 12) return 'warehouse';
    return 'house';
  }

  function rotMask(mask) {
    var next = 0;
    if (mask & 1) next |= 2;
    if (mask & 2) next |= 4;
    if (mask & 4) next |= 8;
    if (mask & 8) next |= 1;
    return next;
  }

  function roadFromMask(mask) {
    var types = ['cross', 'corner', 't', 'straight'];
    var t;
    var r;
    for (t = 0; t < types.length; t++) {
      var spun = BASE_MASK[types[t]];
      for (r = 0; r < 4; r++) {
        if (spun === mask) return { type: types[t], rot: r };
        spun = rotMask(spun);
      }
    }
    return { type: 'cross', rot: 0 };
  }

  function rotFromYaw(yaw) {
    var turns = Math.round(yaw / (Math.PI / 2));
    return ((turns % 4) + 4) % 4;
  }

  function piece(list, spec) {
    var base = BASE[spec.type];
    var obj = {
      type: spec.type,
      kind: spec.kind,
      x: spec.x,
      z: spec.z,
      y: spec.y === undefined ? 0 : spec.y,
      rot: spec.rot === undefined ? 0 : spec.rot,
      sx: spec.w / base[0],
      sy: spec.h / base[1],
      sz: spec.d / base[2],
      color: spec.color
    };
    if (spec.missionId !== undefined) obj.missionId = spec.missionId;
    if (spec.car) obj.car = spec.car;
    if (!isFinite(obj.x) || !isFinite(obj.z) || !isFinite(obj.sx) || !isFinite(obj.sy) || !isFinite(obj.sz)) {
      throw new Error('Bad map piece ' + spec.kind + ' ' + spec.type);
    }
    list.push(obj);
  }

  function groveHouse() {
    var c = blockCenter(3, 1);
    var westX = c.x - 6.1;
    var eastX = c.x + 5.5;
    var southZ = c.z - 6.8;
    var northZ = c.z + 6.8;
    var doorZ = c.z + 0.15;
    return {
      westX: westX,
      eastX: eastX,
      southZ: southZ,
      northZ: northZ,
      midX: (westX + eastX) / 2,
      midZ: (southZ + northZ) / 2,
      doorZ: doorZ,
      spawnX: westX - 2.55 - 1.7,
      spawnZ: doorZ
    };
  }

  function cityBounds() {
    return {
      minX: OX - 10,
      maxX: OX + COLS * CELL + 10,
      minZ: OZ - 10,
      maxZ: OZ + ROWS * CELL + 10
    };
  }

  function addRoads(list) {
    var i;
    var j;
    var span = CELL - ROAD;
    for (i = 0; i <= COLS; i++) {
      for (j = 0; j <= ROWS; j++) {
        var mask = 0;
        if (j < ROWS) mask |= 1;
        if (i < COLS) mask |= 2;
        if (j > 0) mask |= 4;
        if (i > 0) mask |= 8;
        var road = roadFromMask(mask);
        piece(list, {
          type: road.type, kind: 'road', x: roadX(i), z: roadZ(j), rot: road.rot,
          w: ROAD, h: 0.24, d: ROAD, color: 0x3a3e44
        });
      }
    }
    for (i = 0; i <= COLS; i++) {
      for (j = 0; j < ROWS; j++) {
        piece(list, {
          type: 'straight', kind: 'road', x: roadX(i), z: roadZ(j) + CELL / 2, rot: 0,
          w: ROAD, h: 0.24, d: span, color: 0x3a3e44
        });
      }
    }
    for (j = 0; j <= ROWS; j++) {
      for (i = 0; i < COLS; i++) {
        piece(list, {
          type: 'straight', kind: 'road', x: roadX(i) + CELL / 2, z: roadZ(j), rot: 1,
          w: ROAD, h: 0.24, d: span, color: 0x3a3e44
        });
      }
    }
  }

  function addGround(list) {
    var box = cityBounds();
    piece(list, {
      type: 'hill', kind: 'terrain',
      x: (box.minX + box.maxX) / 2, z: (box.minZ + box.maxZ) / 2,
      w: box.maxX - box.minX, h: 0.04, d: box.maxZ - box.minZ, color: 0x3a3e44
    });
  }

  function addCurbs(list, c) {
    var half = (CELL - ROAD) / 2;
    var len = CELL - ROAD;
    piece(list, { type: 'fence', kind: 'terrain', x: c.x, z: c.z - half, rot: 0, w: len, h: 0.16, d: 0.35, color: 0xd9d3c6 });
    piece(list, { type: 'fence', kind: 'terrain', x: c.x, z: c.z + half, rot: 0, w: len, h: 0.16, d: 0.35, color: 0xd9d3c6 });
    piece(list, { type: 'fence', kind: 'terrain', x: c.x - half, z: c.z, rot: 1, w: len, h: 0.16, d: 0.35, color: 0xd9d3c6 });
    piece(list, { type: 'fence', kind: 'terrain', x: c.x + half, z: c.z, rot: 1, w: len, h: 0.16, d: 0.35, color: 0xd9d3c6 });
  }

  function addSidewalk(list, c, district) {
    var span = CELL - ROAD - 0.3;
    var color = district === 'beach' ? 0xd9c39a : (district === 'hills' ? 0x6ea35a : (district === 'grove' ? 0xc8c2a8 : 0xb7b1a4));
    piece(list, { type: 'hill', kind: 'terrain', x: c.x, z: c.z, w: span, h: 0.1, d: span, color: color });
  }

  function fillFace(list, district, x, z, width, depth, ix, iz, face) {
    var sample = lotLook(district, ix, iz, 0);
    var pieces = sample.pieces || 2;
    var gap = 0.42;
    var usable = width - gap * (pieces - 1);
    var seg = usable / pieces;
    var i;
    for (i = 0; i < pieces; i++) {
      var look = lotLook(district, ix, iz, i);
      var ww = seg * 0.96;
      var dd = depth * look.dScale;
      var px = x - width / 2 + seg / 2 + i * (seg + gap);
      var zz = z + (face < 0 ? 1 : -1) * (depth - dd) / 2;
      piece(list, {
        type: buildingType(district, look.h, ww), kind: 'building',
        x: px, z: zz, rot: face < 0 ? 2 : 0,
        w: ww, h: look.h, d: dd, color: look.color
      });
    }
  }

  function addShop(list, x, z, face, kindIndex, w, d, h, color) {
    var shopId = KINDS[kindIndex];
    piece(list, {
      type: SHOP_TYPE[shopId] || 'house', kind: 'shop',
      x: x, z: z, rot: face < 0 ? 2 : 0,
      w: w, h: h, d: d, color: color
    });
  }

  function addBeach(list, c, ix, iz) {
    var i;
    if (ix === 0 && iz === 4) {
      piece(list, {
        type: 'house', kind: 'building', x: c.x - 9, z: c.z,
        w: 3.4, h: 0.35, d: 14, color: 0x8d6844
      });
    }
    if (ix === 0) {
      for (i = 0; i < 3; i++) {
        piece(list, {
          type: 'house', kind: 'building', x: c.x + 6.2, z: c.z - 6 + i * 4.6, rot: 0,
          w: 3.1, h: 2.3, d: 2.5, color: STALLS[(iz + i) % 4]
        });
      }
      if (iz !== 4 && hash(iz * 5 + 2) > 0.22) {
        var ch = 6.2 + Math.floor(hash(iz * 3) * 3) * 1.6;
        var zOff = hash(iz + 1) > 0.5 ? 3.2 : -3.2;
        piece(list, {
          type: buildingType('beach', ch, 6.4), kind: 'building',
          x: c.x - 1.2, z: c.z + zOff,
          w: 6.4, h: ch, d: 5, color: hash(iz) > 0.5 ? 0xf4efe6 : 0xe7d3b0
        });
      }
      return;
    }
    var condoH = 7 + Math.floor(hash(ix + iz * 4) * 3) * 2;
    piece(list, {
      type: buildingType('beach', condoH, 8.5), kind: 'building',
      x: c.x - 1, z: c.z - 5.4, w: 8.5, h: condoH, d: 4.8, color: 0xf7f1e6
    });
    var shopFace = ix === 1 && (iz === 6 || iz === 2);
    if (!shopFace) {
      piece(list, {
        type: 'house', kind: 'building', x: c.x + 2.2, z: c.z + 5.3,
        w: 6.2, h: 5.4, d: 4.2, color: 0xd7c4a4
      });
    } else {
      var curbB = (CELL - ROAD) / 2;
      var walkB = 4.15;
      var depthB = 6.35;
      var zNorthB = c.z + curbB - walkB - depthB / 2;
      var gas = iz === 2;
      addShop(list, c.x + (gas ? -6.5 : 0), zNorthB, 1, gas ? 14 : 1, gas ? 8 : ((CELL - ROAD) - 6.1), depthB, 5.4, gas ? 0xf5c518 : 0x1f6b45);
    }
    piece(list, {
      type: 'house', kind: 'building', x: c.x - 6.4, z: c.z + 0.4,
      w: 3.2, h: 2.25, d: 2.6, color: STALLS[iz % 4]
    });
  }

  function addCrew(buildings, shops, c) {
    var curb = (CELL - ROAD) / 2;
    var frontWalk = 4.15;
    var depth = 6.35;
    var zNorth = c.z + curb - frontWalk - depth / 2;
    addShop(shops, c.x - 5, zNorth, 1, 1, 9, depth, 5.2, 0x1f6b45);
    piece(buildings, {
      type: 'house', kind: 'building', x: c.x - 5, z: c.z - 6.2,
      w: 7.2, h: 3.1, d: 4, color: 0x8d6a3e
    });
    var i;
    for (i = 0; i < CREW.length; i++) {
      piece(buildings, {
        type: 'house', kind: 'building', x: c.x + 5.4, z: c.z + CREW_Z[i], rot: 1,
        w: 4.2, h: 3.05, d: 5, color: CREW[i].siding
      });
    }
  }

  function addBlocks(terrain, buildings, shops, props) {
    var ix;
    var iz;
    var curb = (CELL - ROAD) / 2;
    var frontWalk = 4.15;
    var depth = 6.35;
    var width = (CELL - ROAD) - 6.1;
    for (ix = 0; ix < COLS; ix++) {
      for (iz = 0; iz < ROWS; iz++) {
        var c = blockCenter(ix, iz);
        var district = districtOf(ix, iz);
        addSidewalk(terrain, c, district);
        addCurbs(terrain, c);
        if (ix === 3 && iz === 1) continue;
        if (ix === 4 && iz === 1) {
          piece(buildings, { type: 'house', kind: 'building', x: c.x, z: c.z - 8.2, w: 8.2, h: 3.35, d: 4.5, color: 0xd8c7a2 });
          piece(buildings, { type: 'house', kind: 'building', x: c.x - 1.6, z: c.z + 8.2, w: 7.2, h: 3.5, d: 4.3, color: 0x6f8b6c });
          continue;
        }
        if (district === 'hills') {
          var hillH = 5 + Math.floor(hash(ix * 3 + iz * 11) * 4) * 2;
          piece(terrain, { type: 'hill', kind: 'terrain', x: c.x, z: c.z, w: 18, h: hillH, d: 18, color: 0x3f8f45 });
          if (ix === 4 && iz === 8) {
            piece(props, {
              type: 'fence', kind: 'prop', x: c.x + 7.5, z: c.z, y: hillH + 0.2,
              w: 14, h: 8, d: 0.5, color: 0xf7f4ee
            });
          }
          continue;
        }
        if (ix === 2 && iz === 1) {
          addCrew(buildings, shops, c);
          continue;
        }
        if (district === 'beach') {
          addBeach(buildings, c, ix, iz);
          continue;
        }
        var zSouth = c.z - curb + frontWalk + depth / 2;
        var zNorth = c.z + curb - frontWalk - depth / 2;
        var specs = SHOP_AT[ix + ',' + iz] || [];
        var usedSouth = false;
        var usedNorth = false;
        var s;
        for (s = 0; s < specs.length; s++) {
          var face = specs[s].face;
          var zz = face < 0 ? zSouth : zNorth;
          var shopH = district === 'downtown' ? 7.2 : 5.4;
          var shopX = c.x + (specs[s].xOff || 0);
          var shopW = specs[s].xOff ? 8 : width;
          addShop(shops, shopX, zz, face, specs[s].kind, shopW, depth, shopH, fillerColor(district, ix, iz + s));
          if (face < 0) usedSouth = true;
          else usedNorth = true;
        }
        if ((ix === 3 && iz === 4) || (ix === 5 && iz === 6)) usedSouth = true;
        if (!usedSouth) fillFace(buildings, district, c.x, zSouth, width, depth, ix, iz, -1);
        if (!usedNorth) fillFace(buildings, district, c.x, zNorth, width, depth, ix, iz + 3, 1);
      }
    }
  }

  function addSafehouse(list) {
    var house = groveHouse();
    piece(list, {
      type: 'safehouse', kind: 'safehouse',
      x: house.midX, z: house.midZ, rot: 3,
      w: house.northZ - house.southZ, h: 3.72, d: house.eastX - house.westX,
      color: 0x6f8b6c
    });
  }

  function addGarage(list) {
    var pin = lane(3, 1, 7);
    piece(list, {
      type: 'garage', kind: 'garage', x: pin.x, z: pin.z, rot: 2,
      w: 9.2, h: 4.2, d: 3.4, color: 0x8e9296
    });
  }

  function addCulDeSac(list) {
    var c = blockCenter(3, 1);
    piece(list, {
      type: 'hill', kind: 'terrain', x: c.x - 14.5, z: c.z,
      w: 14.4, h: 0.05, d: 14.4, color: 0x3a3e44
    });
  }

  function addWater(list) {
    var box = cityBounds();
    piece(list, {
      type: 'water', kind: 'terrain',
      x: box.minX - 34, z: (box.minZ + box.maxZ) / 2,
      w: 80, h: 0.2, d: box.maxZ - box.minZ + 30, color: 0x1d6f98
    });
    piece(list, {
      type: 'water', kind: 'terrain',
      x: box.maxX - 70, z: box.minZ - 20,
      w: 180, h: 0.2, d: 46, color: 0x186488
    });
  }

  function missionSpot(def) {
    if (def.kind === 'protect') return walk(3, 1, 0);
    if (def.kind === 'steal') return walk(def.car === 'sports' ? 6 : 5, def.car === 'sports' ? 5 : 2, 0);
    if (def.kind === 'race') return walk(4, 4, 0);
    if (def.at) return walk(def.at[0], def.at[1], 0);
    return walk(3, 2, 0);
  }

  function addMissions(list) {
    var i;
    for (i = 0; i < MISSIONS.length; i++) {
      var spot = missionSpot(MISSIONS[i]);
      piece(list, {
        type: 'mission', kind: 'mission', x: spot.x, z: spot.z,
        w: 0.7, h: 2.6, d: 0.7, color: 0xf3d36b, missionId: 'mission-' + i
      });
    }
  }

  function addCar(list, carKind, color, x, z, rot) {
    var size = CAR_SIZE[carKind];
    piece(list, {
      type: 'car', kind: 'car', x: x, z: z, rot: rot,
      w: size[0], h: size[1], d: size[2], color: color, car: carKind
    });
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

  function addCars(list) {
    var i;
    for (i = 0; i < PARKED.length; i++) {
      var row = PARKED[i];
      var curb = lane(row[2], row[3], row[4]);
      addCar(list, row[0], row[1], curb.x, curb.z, 1);
    }
    for (i = 0; i < TRAFFIC_SEEDS.length; i++) {
      var pts = loopLanes(TRAFFIC_SEEDS[i][0], TRAFFIC_SEEDS[i][1]);
      var start = pts[i % pts.length];
      addCar(list, TRAFFIC_KINDS[i], TRAFFIC_PAINTS[i % TRAFFIC_PAINTS.length], start.x, start.z, 0);
    }
    var house = groveHouse();
    piece(list, {
      type: 'car', kind: 'car', x: house.midX - 0.3, z: house.northZ + 2.45, rot: 3,
      w: 0.78, h: 1.22, d: 2.5, color: 0xb4232a
    });
  }

  function addCrewPeds(list) {
    var c = blockCenter(2, 1);
    var i;
    for (i = 0; i < CREW.length; i++) {
      var cx = c.x + 5.4;
      var cz = c.z + CREW_Z[i];
      piece(list, {
        type: 'ped', kind: 'ped', x: cx + 3.35, z: cz + 1.72, rot: 1,
        w: 0.6, h: 1.7, d: 0.6, color: CREW[i].shirt
      });
    }
  }

  function addPeds(list) {
    var pathHalf = (CELL - ROAD) / 2 - 1.65;
    var n = 0;
    var ix;
    var iz;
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
          var side = Math.sqrt(Math.pow(pts[1].x - pts[0].x, 2) + Math.pow(pts[1].z - pts[0].z, 2));
          var start = hash(n * 17 + 3) * 4;
          var legI = Math.floor(start) % 4;
          var along = (start - legI) * side;
          var a = loop[legI];
          var b = loop[(legI + 1) % loop.length];
          var dx = b.x - a.x;
          var dz = b.z - a.z;
          var len = Math.sqrt(dx * dx + dz * dz) || 1;
          var t = along / len;
          piece(list, {
            type: 'ped', kind: 'ped',
            x: a.x + dx * t, z: a.z + dz * t, rot: rotFromYaw(Math.atan2(dx, dz)),
            w: 0.6, h: 1.7, d: 0.6, color: SHIRTS[n % SHIRTS.length]
          });
          n += 1;
        }
      }
    }
  }

  function addCops(list) {
    var house = groveHouse();
    var i;
    for (i = 0; i < 4; i++) {
      var ang = i * 1.4 + 0.6;
      var x = house.spawnX + Math.cos(ang) * 14;
      var z = house.spawnZ + Math.sin(ang) * 14;
      piece(list, {
        type: 'cop', kind: 'cop', x: x, z: z,
        rot: rotFromYaw(Math.atan2(house.spawnX - x, house.spawnZ - z)),
        w: 0.6, h: 1.7, d: 0.6, color: 0x1d4e89
      });
    }
  }

  function addPurple(list) {
    var i;
    var k;
    for (i = 0; i < MISSIONS.length; i++) {
      var def = MISSIONS[i];
      if (def.kind === 'fight' || def.kind === 'boss') {
        var spot = lane(def.at[0], def.at[1], 0);
        var count = def.kind === 'boss' ? 4 : def.count;
        for (k = 0; k < count; k++) {
          piece(list, {
            type: 'gang', kind: 'purple',
            x: spot.x + (k - count / 2) * 2.2, z: spot.z + 4,
            w: 0.6, h: 1.7, d: 0.6, color: 0x6a2ca8
          });
        }
      } else if (def.kind === 'protect') {
        for (k = 0; k < def.count; k++) {
          var rush = lane(5, 1, k * 3.2);
          piece(list, {
            type: 'gang', kind: 'purple', x: rush.x, z: rush.z,
            w: 0.6, h: 1.7, d: 0.6, color: 0x6a2ca8
          });
        }
      }
    }
  }

  function addPalms(list) {
    var ix;
    var iz;
    for (ix = 0; ix < COLS; ix++) {
      for (iz = 0; iz < ROWS; iz++) {
        var zone = districtOf(ix, iz);
        if (zone !== 'beach' && zone !== 'grove') continue;
        if ((ix === 3 && iz === 1) || (ix === 4 && iz === 1)) continue;
        if (hash(ix * 13 + iz * 4) < 0.45) continue;
        var c = blockCenter(ix, iz);
        piece(list, {
          type: 'tree', kind: 'tree',
          x: c.x + (hash(ix + 20 + iz) - 0.5) * 12,
          z: c.z + (hash(iz * 9 + ix) - 0.5) * 12,
          w: 1.7, h: 2.6, d: 1.7, color: 0x2f8a45
        });
      }
    }
  }

  function addBushes(list) {
    var house = groveHouse();
    var spots = [
      [house.westX - 0.7, house.southZ + 1.1, 0.42],
      [house.westX - 0.85, house.northZ - 1.3, 0.48],
      [house.westX - 1.5, house.doorZ - 2.5, 0.36],
      [house.eastX + 0.8, house.midZ + 1.5, 0.5]
    ];
    var i;
    for (i = 0; i < spots.length; i++) {
      var s = spots[i][2] * 2;
      piece(list, {
        type: 'tree', kind: 'tree', x: spots[i][0], z: spots[i][1],
        w: s, h: s, d: s, color: 0x2f6a3c
      });
    }
  }

  function addLamps(list) {
    var i;
    for (i = 0; i < COLS; i++) {
      var x = OX + (i + 0.5) * CELL;
      piece(list, { type: 'lamp', kind: 'prop', x: x, z: OZ + 6, w: 0.8, h: 4.4, d: 0.8, color: 0xfff4cc });
      piece(list, { type: 'lamp', kind: 'prop', x: x, z: OZ + ROWS * CELL - 6, w: 0.8, h: 4.4, d: 0.8, color: 0xfff4cc });
    }
    for (i = 0; i < ROWS; i++) {
      var z = OZ + (i + 0.5) * CELL;
      piece(list, { type: 'lamp', kind: 'prop', x: OX + 6, z: z, w: 0.8, h: 4.4, d: 0.8, color: 0xfff4cc });
      piece(list, { type: 'lamp', kind: 'prop', x: OX + COLS * CELL - 6, z: z, w: 0.8, h: 4.4, d: 0.8, color: 0xfff4cc });
    }
  }

  function addSignals(list) {
    var i;
    for (i = 0; i < SIGNALS.length; i++) {
      piece(list, {
        type: 'lamp', kind: 'prop',
        x: roadX(SIGNALS[i][0]) + 4.2, z: roadZ(SIGNALS[i][1]) + 4.2,
        w: 0.8, h: 4.2, d: 0.8, color: 0x1a1d22
      });
    }
  }

  function addStops(list) {
    var i;
    var j;
    for (i = 0; i <= COLS; i++) {
      for (j = 0; j <= ROWS; j++) {
        var x = roadX(i);
        var z = roadZ(j);
        piece(list, { type: 'lamp', kind: 'prop', x: x + 3.4, z: z - 6.4, rot: rotFromYaw(Math.PI), w: 0.8, h: 2.5, d: 0.8, color: 0xe10600 });
        piece(list, { type: 'lamp', kind: 'prop', x: x - 3.4, z: z + 6.4, rot: 0, w: 0.8, h: 2.5, d: 0.8, color: 0xe10600 });
        piece(list, { type: 'lamp', kind: 'prop', x: x - 6.4, z: z - 3.4, rot: rotFromYaw(Math.PI / 2), w: 0.8, h: 2.5, d: 0.8, color: 0xe10600 });
        piece(list, { type: 'lamp', kind: 'prop', x: x + 6.4, z: z + 3.4, rot: rotFromYaw(-Math.PI / 2), w: 0.8, h: 2.5, d: 0.8, color: 0xe10600 });
      }
    }
  }

  function addGunShop(list) {
    var c = blockCenter(4, 1);
    piece(list, {
      type: 'gun', kind: 'shop', x: c.x + 4, z: c.z, rot: 1,
      w: 8.8, h: 5.6, d: 10, color: 0x1d4e89
    });
    var strip = blockCenter(3, 4);
    piece(list, {
      type: 'gun', kind: 'shop', x: strip.x, z: strip.z - 6.8, rot: 2,
      w: 8, h: 4.2, d: 8, color: 0x1d4e89
    });
    var down = blockCenter(5, 6);
    piece(list, {
      type: 'gun', kind: 'shop', x: down.x, z: down.z - 6.8, rot: 2,
      w: 8, h: 4.2, d: 8, color: 0x1d4e89
    });
  }

  function addGunProps(list) {
    var c = blockCenter(4, 1);
    var guns = [
      [c.z - 1.4, 0x2a2a2a],
      [c.z, 0x6b3a1f],
      [c.z + 1.4, 0x1c2a22]
    ];
    var i;
    for (i = 0; i < guns.length; i++) {
      piece(list, {
        type: 'bench', kind: 'prop', x: c.x + 6.2, z: guns[i][0],
        w: 0.35, h: 0.2, d: 0.7, color: guns[i][1]
      });
    }
  }

  function addCash(list) {
    var i;
    for (i = 0; i < CASH.length; i++) {
      var spot = walk(CASH[i][0], CASH[i][1], 5);
      piece(list, {
        type: 'bench', kind: 'prop', x: spot.x, z: spot.z,
        w: 0.45, h: 0.2, d: 0.28, color: 0x3ddc6a
      });
    }
  }

  function stamp(groups) {
    var all = [];
    var g;
    var i;
    for (g = 0; g < groups.length; g++) {
      for (i = 0; i < groups[g].length; i++) all.push(groups[g][i]);
    }
    for (i = 0; i < all.length; i++) all[i].id = i + 1;
    return all;
  }

  function pieces() {
    var roads = [];
    var terrain = [];
    var buildings = [];
    var shops = [];
    var special = [];
    var missions = [];
    var cars = [];
    var peds = [];
    var cops = [];
    var purple = [];
    var trees = [];
    var props = [];
    addRoads(roads);
    addGround(terrain);
    addBlocks(terrain, buildings, shops, props);
    addCulDeSac(terrain);
    addWater(terrain);
    addSafehouse(special);
    addGarage(special);
    addGunShop(shops);
    addMissions(missions);
    addCars(cars);
    addPeds(peds);
    addCrewPeds(peds);
    addCops(cops);
    addPurple(purple);
    addPalms(trees);
    addBushes(trees);
    addLamps(props);
    addSignals(props);
    addStops(props);
    addGunProps(props);
    addCash(props);
    return stamp([roads, terrain, buildings, shops, special, missions, cars, peds, cops, purple, trees, props]);
  }

  window.MapMakerOriginal = pieces;
})();
