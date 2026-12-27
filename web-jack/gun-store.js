/*
 * Gun stores for Crime City.
 * Classic script. No imports. Public API: window.GunStore
 * Nothing here spends CityLife cash or touches the scene.
 * Pass the dollars on hand. When a buy is ok, keep result.cash.
 *
 * Three counters. Grove Guns is the blue shop one block east of
 * JJ's porch, the gun shop map-v3 builds on block (4, 1), door on
 * the east wall. Strip Guns and Downtown Guns stand on the south
 * sidewalk of their blocks, the same walk CityLife uses.
 *
 * Interior, in local meters. +Z faces the door, +X is the clerk's
 * right, +Y is up. A prop yaw of 0 faces +Z. w runs along X, d along
 * Z, h along Y. Box y is the center above the floor. Clerk y is the
 * feet. World yaw is that local yaw plus the store's.
 *
 * spots()          [{ id, name, district, near, blurb, x, z, yaw, floorY }]
 *                  x, z, yaw is the door, where the menu opens.
 * nearest(x, z)    The door within reach, or null. Reach is dist
 *                  squared under 20, the same as CityLife services.
 * get(id)          The spot plus room and anchor, or null.
 *                  room is { minX, maxX, minZ, maxZ, floorY, ceilingY }.
 *                  anchor is the interior origin { x, y, z, yaw }.
 * props(id)        { counter, clerk, gunWall } in world space, or null.
 *                  gunWall.pegs is the seven guns on the wall.
 * catalog()        The seven guns. Prices run $50 to $1000.
 * weapon(id)       One catalog row, or null. slot matches category.
 * categories()     Wheel ids these guns use, clockwise from pistol:
 *                  pistol, smg, shotgun, rifle, sniper, heavy.
 *                  The RPG and the minigun share heavy.
 *
 * open(id)         Open that counter. Returns menu(), or null.
 * close()          Close it. The clerk puts the shotgun away.
 * menu()           The open menu, or null.
 *                  { storeId, name, open, locked, index, items, clerk, prompt }
 *                  Each item carries owned, price, refill, cost, mag,
 *                  magSize, reserve, reserveMax, full, category, slot.
 * highlight(n)     Highlight an index or a weapon id. Returns the index.
 * cycle(dir)       Move the highlight. Negative goes backward. Wraps.
 * prompt()         The E line for the highlight, or ''.
 * quote(id)        Price check. No sale. cost is the gun price, the
 *                  refill price, or 0 when that gun is already full.
 * buy(cash)        Buy or refill the highlighted gun.
 * buy(id, cash)    Buy or refill that gun. The menu has to be open.
 *                  A new gun comes with a full magazine and full reserve.
 *                  An owned gun refills both to full for the refill price.
 *                  cash is the dollars on hand. This leaves CityLife alone.
 *                  When ok is true, result.cash is the wallet to keep.
 *                  result is { ok, reason, cost, cash, owned, refilled,
 *                    weapon, slot, storeId }.
 *                  reason is buy, refill, closed, locked, unknown,
 *                    broke, or full.
 * aim(on)          Clerk shotgun reaction. With the menu open, aim(true)
 *                  makes the clerk draw a pump shotgun and locks the sale.
 *                  aim(false) leaves the shotgun drawn. close() clears it.
 *                  Returns reaction().
 * reaction()       The clerk right now, or null when the menu is closed.
 *                  Calm: pose 'idle', weapon null, hostile false.
 *                  Shotgun: pose 'shotgun', weapon 'pump-shotgun',
 *                  hostile true, locked true, plus the gun's world point.
 * owned()          Map of owned weapon ids.
 * owned(id)        True when that gun has been bought.
 * ammo(id)         { mag, reserve, magSize, reserveMax, full } or null.
 * noteAmmo(id, mag, reserve)
 *                  Report counts the game already tracked. Clamped to
 *                  a full load. Refused until the gun is owned.
 * slots()          Wheel rows for GtaHud.set({ slots }), keyed by
 *                  category id: { id, name, ammo, reserve, owned, weapon }.
 *                  ammo is the magazine. Heavy shows the last heavy
 *                  bought, or the one equip() picked.
 * equip(id)        Show this owned gun on its wheel category.
 * reset()          Clear owned guns, ammo, the menu, and the clerk.
 */
(function () {
  'use strict';

  var ORIGIN_X = 18;
  var ORIGIN_Z = -68;
  var CELL = 34;
  var REACH2 = 36;
  var DOOR_Z = 6.35;
  var FLOOR_Y = 0.36;
  var CEILING = 2.92;

  var WHEEL = ['pistol', 'smg', 'shotgun', 'rifle', 'sniper', 'heavy'];
  var WHEEL_LABEL = {
    pistol: 'Pistol',
    smg: 'SMG',
    shotgun: 'Shotgun',
    rifle: 'Rifle',
    sniper: 'Sniper',
    heavy: 'Heavy'
  };

  // Cheap wall. $50 at the pistol, $1000 at the minigun.
  // mag is a full magazine. reserve is the full spare ammo.
  var WEAPONS = [
    { id: 'combat-pistol', name: 'Combat Pistol', category: 'pistol', price: 280, refill: 40, mag: 12, reserve: 48 },
    { id: 'micro-smg', name: 'Micro SMG', category: 'smg', price: 640, refill: 70, mag: 16, reserve: 96 },
    { id: 'pump-shotgun', name: 'Pump Shotgun', category: 'shotgun', price: 980, refill: 90, mag: 8, reserve: 32 },
    { id: 'carbine', name: 'Carbine', category: 'rifle', price: 1600, refill: 120, mag: 30, reserve: 90 },
    { id: 'sniper', name: 'Sniper', category: 'sniper', price: 2400, refill: 160, mag: 6, reserve: 24 },
    { id: 'rpg', name: 'RPG', category: 'heavy', price: 4800, refill: 220, mag: 1, reserve: 6 },
    { id: 'minigun', name: 'Minigun', category: 'heavy', price: 7200, refill: 280, mag: 200, reserve: 400 }
  ];

  // Clerk faces +Z, toward the door. The counter is between the clerk and the door.
  // The gun wall is on the back wall behind the clerk.
  var LOCAL = {
    counter: {
      id: 'counter',
      kind: 'counter',
      x: 0, y: 0.45, z: -0.55, yaw: 0,
      w: 3.2, h: 0.9, d: 0.62,
      color: 0x1a3048
    },
    clerk: {
      id: 'clerk',
      kind: 'clerk',
      name: 'Clerk',
      x: 0, y: 0, z: -1.85, yaw: 0,
      h: 1.8,
      shirt: 0xf4f1ea,
      vest: 0x1d4e89,
      pants: 0x2a241c,
      skin: 0xe4d3b0,
      shotgun: { x: 0.12, y: 1.35, z: 0.42, yaw: 0 }
    },
    gunWall: {
      id: 'gunwall',
      kind: 'gunwall',
      name: 'Gun wall',
      x: 0, y: 1.35, z: -3.15, yaw: 0,
      w: 4.4, h: 2.4, d: 0.16,
      color: 0x14181f,
      trim: 0x6b4428
    }
  };

  var ROOM = { minX: -3.4, maxX: 3.4, minZ: -3.7, maxZ: 4.6 };

  function blockX(ix) {
    return ORIGIN_X + (ix + 0.5) * CELL;
  }

  function sidewalkZ(iz) {
    return ORIGIN_Z + iz * CELL + 8.1;
  }

  // map-v3 gun shop on block (4, 1): center x 171, east wall at center + 9.
  // The door stands just outside that wall. Local +Z lands on it when the
  // anchor sits DOOR_Z meters back, which puts the counter inside the room.
  var groveCenterZ = ORIGIN_Z + 1.5 * CELL;
  var groveDoorX = blockX(4) + 9 + 0.95;

  var DEFS = [
    {
      id: 'grove',
      name: 'Grove Guns',
      district: 'grove',
      near: 'JJ',
      blurb: 'Blue gun shop one block east of JJ\'s porch.',
      greet: 'Grove price. Cheap.',
      threat: 'Not in my shop.',
      x: groveDoorX - DOOR_Z,
      z: groveCenterZ,
      yaw: Math.PI / 2,
      floorY: FLOOR_Y
    },
    {
      id: 'strip',
      name: 'Strip Guns',
      district: 'strip',
      near: 'Strip',
      blurb: 'South sidewalk of the Strip.',
      greet: 'Cash on the counter.',
      threat: 'Put it down.',
      x: blockX(3),
      z: sidewalkZ(4) + DOOR_Z,
      yaw: Math.PI,
      floorY: FLOOR_Y
    },
    {
      id: 'downtown',
      name: 'Downtown Guns',
      district: 'downtown',
      near: 'Downtown',
      blurb: 'South sidewalk off Downtown.',
      greet: 'Look. Do not touch.',
      threat: 'Back up off my counter.',
      x: blockX(5),
      z: sidewalkZ(6) + DOOR_Z,
      yaw: Math.PI,
      floorY: FLOOR_Y
    }
  ];

  function wrapYaw(yaw) {
    var y = yaw;
    var turn = Math.PI * 2;
    while (y > Math.PI) y -= turn;
    while (y < -Math.PI) y += turn;
    return y;
  }

  function worldOf(anchor, lx, ly, lz) {
    var c = Math.cos(anchor.yaw);
    var s = Math.sin(anchor.yaw);
    return {
      x: anchor.x + lx * c + lz * s,
      y: anchor.floorY + ly,
      z: anchor.z - lx * s + lz * c
    };
  }

  function buildRoom(anchor) {
    var corners = [
      [ROOM.minX, ROOM.minZ],
      [ROOM.maxX, ROOM.minZ],
      [ROOM.maxX, ROOM.maxZ],
      [ROOM.minX, ROOM.maxZ]
    ];
    var minX = Infinity;
    var maxX = -Infinity;
    var minZ = Infinity;
    var maxZ = -Infinity;
    var i;
    for (i = 0; i < corners.length; i++) {
      var p = worldOf(anchor, corners[i][0], 0, corners[i][1]);
      if (p.x < minX) minX = p.x;
      if (p.x > maxX) maxX = p.x;
      if (p.z < minZ) minZ = p.z;
      if (p.z > maxZ) maxZ = p.z;
    }
    return {
      minX: minX,
      maxX: maxX,
      minZ: minZ,
      maxZ: maxZ,
      floorY: anchor.floorY,
      ceilingY: anchor.floorY + CEILING
    };
  }

  function makeStore(def) {
    var anchor = { x: def.x, y: def.floorY, z: def.z, yaw: def.yaw, floorY: def.floorY };
    var door = worldOf(anchor, 0, 0, DOOR_Z);
    return {
      id: def.id,
      name: def.name,
      district: def.district,
      near: def.near,
      blurb: def.blurb,
      greet: def.greet,
      threat: def.threat,
      x: door.x,
      z: door.z,
      yaw: wrapYaw(def.yaw + Math.PI),
      floorY: def.floorY,
      anchor: { x: def.x, y: def.floorY, z: def.z, yaw: def.yaw },
      room: buildRoom(anchor)
    };
  }

  var STORES = [];
  var storeI;
  for (storeI = 0; storeI < DEFS.length; storeI++) STORES.push(makeStore(DEFS[storeI]));

  var have = {};
  var stock = {};
  var wheelPick = {};
  var openId = null;
  var cursor = 0;
  var locked = false;

  function findStore(id) {
    var i;
    for (i = 0; i < STORES.length; i++) if (STORES[i].id === id) return STORES[i];
    return null;
  }

  function findWeapon(id) {
    var i;
    for (i = 0; i < WEAPONS.length; i++) if (WEAPONS[i].id === id) return WEAPONS[i];
    return null;
  }

  function weaponIndex(id) {
    var i;
    for (i = 0; i < WEAPONS.length; i++) if (WEAPONS[i].id === id) return i;
    return -1;
  }

  function clamp(n, lo, hi) {
    if (n < lo) return lo;
    if (n > hi) return hi;
    return n;
  }

  function counts(w) {
    var held = stock[w.id];
    if (!have[w.id] || !held) return { mag: 0, reserve: 0 };
    return { mag: held.mag, reserve: held.reserve };
  }

  function isFull(w) {
    var ammo = counts(w);
    return !!have[w.id] && ammo.mag >= w.mag && ammo.reserve >= w.reserve;
  }

  function costOf(w) {
    if (!have[w.id]) return w.price;
    if (isFull(w)) return 0;
    return w.refill;
  }

  function copyWeapon(w) {
    var ammo = counts(w);
    return {
      id: w.id,
      name: w.name,
      category: w.category,
      slot: w.category,
      price: w.price,
      refill: w.refill,
      mag: ammo.mag,
      magSize: w.mag,
      reserve: ammo.reserve,
      reserveMax: w.reserve,
      owned: !!have[w.id],
      full: isFull(w),
      cost: costOf(w)
    };
  }

  function copySpot(s) {
    return {
      id: s.id,
      name: s.name,
      district: s.district,
      near: s.near,
      blurb: s.blurb,
      x: s.x,
      z: s.z,
      yaw: s.yaw,
      floorY: s.floorY
    };
  }

  function fillWeapon(w) {
    have[w.id] = true;
    stock[w.id] = { mag: w.mag, reserve: w.reserve };
    wheelPick[w.category] = w.id;
  }

  function slotRow(category) {
    var id = wheelPick[category];
    var w = id ? findWeapon(id) : null;
    if (!w || !have[w.id]) {
      return {
        id: category,
        name: WHEEL_LABEL[category],
        ammo: 0,
        reserve: 0,
        owned: false,
        weapon: null
      };
    }
    var ammo = counts(w);
    return {
      id: category,
      name: w.name,
      ammo: ammo.mag,
      reserve: ammo.reserve,
      owned: true,
      weapon: w.id
    };
  }

  function pegsFor(anchor) {
    var list = [];
    var span = 3.6;
    var step = span / (WEAPONS.length - 1);
    var x0 = -span / 2;
    var i;
    for (i = 0; i < WEAPONS.length; i++) {
      var w = WEAPONS[i];
      var p = worldOf(anchor, x0 + step * i, 1.5, -3.02);
      list.push({
        id: w.id,
        name: w.name,
        category: w.category,
        slot: w.category,
        x: p.x,
        y: p.y,
        z: p.z
      });
    }
    return list;
  }

  function placeProps(store) {
    var anchor = {
      x: store.anchor.x,
      z: store.anchor.z,
      yaw: store.anchor.yaw,
      floorY: store.floorY
    };
    var counterP = worldOf(anchor, LOCAL.counter.x, LOCAL.counter.y, LOCAL.counter.z);
    var clerkP = worldOf(anchor, LOCAL.clerk.x, LOCAL.clerk.y, LOCAL.clerk.z);
    var wallP = worldOf(anchor, LOCAL.gunWall.x, LOCAL.gunWall.y, LOCAL.gunWall.z);
    var gunLocal = LOCAL.clerk.shotgun;
    var gunP = worldOf(anchor, LOCAL.clerk.x + gunLocal.x, LOCAL.clerk.y + gunLocal.y, LOCAL.clerk.z + gunLocal.z);
    return {
      counter: {
        id: 'counter',
        kind: 'counter',
        x: counterP.x,
        y: counterP.y,
        z: counterP.z,
        yaw: wrapYaw(store.anchor.yaw + LOCAL.counter.yaw),
        w: LOCAL.counter.w,
        h: LOCAL.counter.h,
        d: LOCAL.counter.d,
        color: LOCAL.counter.color
      },
      clerk: {
        id: 'clerk',
        kind: 'clerk',
        name: LOCAL.clerk.name,
        x: clerkP.x,
        y: clerkP.y,
        z: clerkP.z,
        yaw: wrapYaw(store.anchor.yaw + LOCAL.clerk.yaw),
        h: LOCAL.clerk.h,
        shirt: LOCAL.clerk.shirt,
        vest: LOCAL.clerk.vest,
        pants: LOCAL.clerk.pants,
        skin: LOCAL.clerk.skin,
        shotgun: {
          x: gunP.x,
          y: gunP.y,
          z: gunP.z,
          yaw: wrapYaw(store.anchor.yaw + gunLocal.yaw)
        }
      },
      gunWall: {
        id: 'gunwall',
        kind: 'gunwall',
        name: LOCAL.gunWall.name,
        x: wallP.x,
        y: wallP.y,
        z: wallP.z,
        yaw: wrapYaw(store.anchor.yaw + LOCAL.gunWall.yaw),
        w: LOCAL.gunWall.w,
        h: LOCAL.gunWall.h,
        d: LOCAL.gunWall.d,
        color: LOCAL.gunWall.color,
        trim: LOCAL.gunWall.trim,
        pegs: pegsFor(anchor)
      }
    };
  }

  function clerkState(store) {
    if (!store) return null;
    var props = placeProps(store);
    var body = props.clerk;
    if (locked && openId === store.id) {
      return {
        pose: 'shotgun',
        weapon: 'pump-shotgun',
        name: 'Pump Shotgun',
        category: 'shotgun',
        slot: 'shotgun',
        ammo: 8,
        reserve: 0,
        hostile: true,
        locked: true,
        line: store.threat,
        x: body.x,
        y: body.y,
        z: body.z,
        yaw: body.yaw,
        gun: body.shotgun
      };
    }
    return {
      pose: 'idle',
      weapon: null,
      name: body.name,
      category: null,
      slot: null,
      ammo: null,
      reserve: null,
      hostile: false,
      locked: false,
      line: store.greet,
      x: body.x,
      y: body.y,
      z: body.z,
      yaw: body.yaw,
      gun: null
    };
  }

  function menuItems() {
    var list = [];
    var i;
    for (i = 0; i < WEAPONS.length; i++) list.push(copyWeapon(WEAPONS[i]));
    return list;
  }

  function promptLine() {
    if (!openId) return '';
    var store = findStore(openId);
    if (locked) return 'The clerk has a shotgun on you';
    var w = WEAPONS[cursor];
    if (!w) return '';
    if (have[w.id] && isFull(w)) return w.name + ' is full';
    if (have[w.id]) return 'E — ' + w.name + ' ammo $' + w.refill;
    return 'E — ' + w.name + ' $' + w.price;
  }

  function menuState() {
    if (!openId) return null;
    var store = findStore(openId);
    if (!store) return null;
    return {
      storeId: store.id,
      name: store.name,
      open: true,
      locked: locked,
      index: cursor,
      items: menuItems(),
      clerk: clerkState(store),
      prompt: promptLine()
    };
  }

  function saleResult(reason, cash, id, refilled) {
    var w = id ? findWeapon(id) : null;
    var ok = reason === 'buy' || reason === 'refill';
    return {
      ok: ok,
      reason: reason,
      cost: ok ? (reason === 'refill' ? w.refill : w.price) : (reason === 'broke' && w ? costOf(w) : 0),
      cash: cash,
      owned: !!(w && have[w.id]),
      refilled: !!refilled,
      weapon: w ? copyWeapon(w) : null,
      slot: w ? slotRow(w.category) : null,
      storeId: openId
    };
  }

  function spots() {
    var list = [];
    var i;
    for (i = 0; i < STORES.length; i++) list.push(copySpot(STORES[i]));
    return list;
  }

  function nearest(x, z) {
    var best = null;
    var bestD = REACH2;
    var i;
    for (i = 0; i < STORES.length; i++) {
      var s = STORES[i];
      var dx = s.x - x;
      var dz = s.z - z;
      var d = dx * dx + dz * dz;
      if (d < bestD) {
        bestD = d;
        best = s;
      }
    }
    return best ? copySpot(best) : null;
  }

  function get(id) {
    var s = findStore(id);
    if (!s) return null;
    var spot = copySpot(s);
    spot.room = {
      minX: s.room.minX,
      maxX: s.room.maxX,
      minZ: s.room.minZ,
      maxZ: s.room.maxZ,
      floorY: s.room.floorY,
      ceilingY: s.room.ceilingY
    };
    spot.anchor = { x: s.anchor.x, y: s.anchor.y, z: s.anchor.z, yaw: s.anchor.yaw };
    return spot;
  }

  function props(id) {
    var s = findStore(id);
    if (!s) return null;
    return placeProps(s);
  }

  function catalog() {
    var list = [];
    var i;
    for (i = 0; i < WEAPONS.length; i++) list.push(copyWeapon(WEAPONS[i]));
    return list;
  }

  function weapon(id) {
    var w = findWeapon(id);
    return w ? copyWeapon(w) : null;
  }

  function categories() {
    return WHEEL.slice();
  }

  function open(id) {
    var s = findStore(id);
    if (!s) return null;
    openId = s.id;
    cursor = 0;
    locked = false;
    return menuState();
  }

  function close() {
    var was = openId != null;
    openId = null;
    cursor = 0;
    locked = false;
    return was;
  }

  function highlight(n) {
    if (!openId) return -1;
    var i;
    if (typeof n === 'string') {
      i = weaponIndex(n);
      if (i < 0) return -1;
    } else {
      i = Number(n);
      if (!isFinite(i) || i < 0 || i >= WEAPONS.length) return -1;
    }
    cursor = i;
    return cursor;
  }

  function cycle(dir) {
    if (!openId) return -1;
    var step = dir < 0 ? -1 : 1;
    var n = WEAPONS.length;
    cursor = (cursor + step + n) % n;
    return cursor;
  }

  function quote(id) {
    var w = findWeapon(id);
    return w ? copyWeapon(w) : null;
  }

  function buy(idOrCash, maybeCash) {
    var id;
    var cash;
    if (typeof idOrCash === 'string') {
      id = idOrCash;
      cash = Number(maybeCash);
    } else {
      cash = Number(idOrCash);
      id = openId ? WEAPONS[cursor].id : '';
    }
    if (!isFinite(cash)) cash = 0;
    if (!openId) return saleResult('closed', cash, id, false);
    if (locked) return saleResult('locked', cash, id, false);
    var w = findWeapon(id);
    if (!w) return saleResult('unknown', cash, id, false);
    if (typeof idOrCash === 'string') cursor = weaponIndex(id);
    if (have[w.id]) {
      if (isFull(w)) return saleResult('full', cash, id, false);
      if (cash < w.refill) return saleResult('broke', cash, id, false);
      fillWeapon(w);
      return saleResult('refill', cash - w.refill, id, true);
    }
    if (cash < w.price) return saleResult('broke', cash, id, false);
    fillWeapon(w);
    return saleResult('buy', cash - w.price, id, false);
  }

  function aim(on) {
    if (!openId) return null;
    if (on) locked = true;
    return reaction();
  }

  function reaction() {
    if (!openId) return null;
    return clerkState(findStore(openId));
  }

  function owned(id) {
    if (arguments.length === 0) {
      var map = {};
      var i;
      for (i = 0; i < WEAPONS.length; i++) {
        if (have[WEAPONS[i].id]) map[WEAPONS[i].id] = true;
      }
      return map;
    }
    return !!have[id];
  }

  function ammo(id) {
    var w = findWeapon(id);
    if (!w || !have[w.id]) return null;
    var held = counts(w);
    return {
      mag: held.mag,
      reserve: held.reserve,
      magSize: w.mag,
      reserveMax: w.reserve,
      full: isFull(w)
    };
  }

  function noteAmmo(id, mag, reserve) {
    var w = findWeapon(id);
    if (!w || !have[w.id]) return null;
    var nextMag = clamp(Number(mag) || 0, 0, w.mag);
    var nextReserve = clamp(Number(reserve) || 0, 0, w.reserve);
    stock[w.id] = { mag: nextMag, reserve: nextReserve };
    return ammo(id);
  }

  function slots() {
    var out = {};
    var i;
    for (i = 0; i < WHEEL.length; i++) out[WHEEL[i]] = slotRow(WHEEL[i]);
    return out;
  }

  function equip(id) {
    var w = findWeapon(id);
    if (!w || !have[w.id]) return false;
    wheelPick[w.category] = w.id;
    return true;
  }

  function reset() {
    have = {};
    stock = {};
    wheelPick = {};
    openId = null;
    cursor = 0;
    locked = false;
  }

  window.GunStore = {
    spots: spots,
    nearest: nearest,
    get: get,
    props: props,
    catalog: catalog,
    weapon: weapon,
    categories: categories,
    open: open,
    close: close,
    menu: menuState,
    highlight: highlight,
    cycle: cycle,
    prompt: promptLine,
    quote: quote,
    buy: buy,
    aim: aim,
    reaction: reaction,
    owned: owned,
    grant: function (id) {
      var w = findWeapon(id);
      if (!w) return false;
      fillWeapon(w);
      return true;
    },
    ammo: ammo,
    noteAmmo: noteAmmo,
    slots: slots,
    equip: equip,
    reset: reset
  };
})();
