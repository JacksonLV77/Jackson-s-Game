/*
 * Store robberies for Crime City.
 * Classic script. No imports. Sets window.StoreRobbery.
 * Nothing here touches the scene. Load it next to store-icons.js.
 *
 * Doors sit on the original city grid (origin 18, -68, blocks of 34),
 * on the shop face the map already uses. kind is a StoreIcons id:
 * corner, liquor, gas, bank, jewelry. The gun store is not a robbery.
 * Harbor Liquor is the liquor shop on block 7,1. Pacific Bank is the
 * bank on block 6,6. The other doors are corner markets, liquor stores,
 * gas stations, and Lumen Jewelers, in grove, beach, the strip,
 * neighborhood, downtown, the harbor, and industrial.
 *
 * Yaw matches the rest of the game: 0 faces +Z.
 *   forward = (sin(yaw), cos(yaw))
 * A spot's yaw is the heading that looks at the door from the sidewalk.
 * registerYaw looks back out. The clerk stands on the register.
 *
 * Every list and spot this module returns is a new object.
 * The tables in this file stay fixed. Cooldowns are the only state.
 *
 * spots()
 *   Every door, in table order.
 * get(id) -> spot | null
 * nearest(x, z, maxDist) -> spot | null
 *   maxDist is meters. Omit it and the nearest door in the city is returned.
 * kinds()
 *   { id, bagFill, payout, cooldown, stars }, in StoreIcons order,
 *   without the gun store: corner, liquor, gas, bank, jewelry.
 *
 * Spot fields:
 *   id, name, kind, district, ix, iz
 *   x, z, yaw                     the door, and the heading that aims at it
 *   registerX, registerZ, registerYaw
 *   bagFill                       seconds to fill the bag
 *   payout                        cash when the bag is full
 *   cooldown                      seconds before this door can be hit again
 *   stars                         wanted stars if any witness sees the job
 *
 * Payouts, bag time, cooldown, and stars:
 *   corner     250     8s     90s     2 stars
 *   liquor     500    10s    120s     2
 *   gas        800    12s    150s     2
 *   jewelry   4000    18s    300s     4
 *   bank      9000    25s    420s     4
 * Bank and jewelry pay more, take longer, and draw more stars.
 *
 * bagFill(spotOrKind) -> seconds
 * payout(spotOrKind) -> cash
 * cooldown(spotOrKind) -> seconds
 *   spotOrKind is a spot, a spot id, or a kind name. Unknown is 0.
 *
 * aimToRob(player, now) -> attempt | null
 *   Aim at a door to start. player is {x, z, yaw} or {position, yaw}.
 *   A mesh or group position is fine. yaw also reads rotation.y.
 *   player.aim or player.aiming must be true (right mouse, LT).
 *   The second argument is the clock in seconds, or { now, aim }
 *   when the aim flag lives outside the player. Omit the clock and
 *   it is Date.now() / 1000. Use the same clock for the cooldown calls.
 *   The player has to be within 7 m of the door and facing it,
 *   32 degrees either side. The closest door in that cone wins.
 *   Returns null when the player is not aiming at a door.
 *   attempt:
 *     ok          false while that door is still cooling down
 *     reason      'aim', or 'cooldown'
 *     spot        spot copy
 *     bagFill, payout, cooldown
 *     remaining   seconds left on the cooldown, otherwise 0
 *     started     the clock, or null while cooling down
 *
 * bagProgress(attempt, now) -> 0..1
 *   How full the bag is. 1 when the clock is bagFill seconds after started.
 *
 * markRobbed(id, now) -> bool
 *   Start that door's cooldown. id is a spot id or a spot.
 *   Returns false when the id is unknown.
 * ready(id, now) -> bool
 * remaining(id, now) -> seconds
 * reset()
 *   Clear every cooldown.
 *
 * lineOfSight(from, to, walls) -> bool
 *   True when the eye-level segment is clear. from and to are {x, z},
 *   {position}, or a mesh or group with a position. This check is the
 *   segment only. Range and facing belong to witnessStars.
 *   walls are optional and axis-aligned, the same shapes CityCollide uses:
 *     {minX, maxX, minZ, maxZ}, plus optional minY and maxY
 *     {x, z, w, d} or {x, z, width, depth}, y the center, h the height
 *     a building mesh (geometry.parameters, position, scale)
 *   A missing height blocks at eye level (1.55 m). A lip under the eyes
 *   does not. A box the witness is standing in is not a wall.
 *   Decorative meshes are skipped.
 *
 * witnessStars(spot, witnesses, player, walls) -> 0..4
 *   spot is a spot, an id, or a kind name.
 *   witnesses are the people who might see the stickup:
 *     ped, customer, clerk, cop
 *   each is { kind or role, x, z, yaw, sees or los or lineOfSight, shown, dead }
 *   A position, mesh, or group is fine. shown false, dead, or alive false
 *   does not count. An explicit sees, los, or lineOfSight boolean is the
 *   whole check for that person. Otherwise they need a clear line of sight:
 *     ped       18 m, 50 degrees either side
 *     customer  12 m, 62 degrees
 *     clerk     14 m, 75 degrees
 *     cop       28 m, 40 degrees
 *   The look point is the player, or the door when the player is omitted.
 *   Nobody watching returns 0. One ped, customer, clerk, or cop who sees
 *   a corner, liquor, or gas job returns 2. The same witness on a bank
 *   or a jewelry job returns 4.
 */
(function () {
  'use strict';

  var OX = 18;
  var OZ = -68;
  var CELL = 34;
  var ROAD = 12;
  var FRONT_WALK = 4.15;
  var REGISTER = 2.2;
  var FACE_Z = (CELL - ROAD) / 2 - FRONT_WALK;
  var EYE = 1.55;
  var AIM_REACH = 7;
  var AIM_HALF = 32 * Math.PI / 180;
  var RAY_PAD = 0.35;

  var KIND = {
    corner: { bagFill: 8, payout: 250, cooldown: 90, stars: 2 },
    liquor: { bagFill: 10, payout: 500, cooldown: 120, stars: 2 },
    gas: { bagFill: 12, payout: 800, cooldown: 150, stars: 2 },
    jewelry: { bagFill: 18, payout: 4000, cooldown: 300, stars: 4 },
    bank: { bagFill: 25, payout: 9000, cooldown: 420, stars: 4 }
  };
  var KIND_ORDER = ['corner', 'liquor', 'gas', 'bank', 'jewelry'];

  var VIEW = {
    ped: { range: 18, half: 50 * Math.PI / 180 },
    customer: { range: 12, half: 62 * Math.PI / 180 },
    clerk: { range: 14, half: 75 * Math.PI / 180 },
    cop: { range: 28, half: 40 * Math.PI / 180 }
  };

  // face -1 is the south shopfront, face 1 the north one.
  // xOff slides a gas station toward a corner of that face.
  var PLACES = [
    { id: 'grove-market', name: 'Grove St Market', kind: 'corner', ix: 3, iz: 0, face: -1, xOff: 0 },
    { id: 'boardwalk-market', name: 'Boardwalk Market', kind: 'corner', ix: 1, iz: 6, face: 1, xOff: 0 },
    { id: 'strip-mart', name: 'Strip Blvd Mart', kind: 'corner', ix: 2, iz: 4, face: -1, xOff: 0 },
    { id: 'cedar-corner', name: 'Cedar St Corner', kind: 'corner', ix: 5, iz: 2, face: 1, xOff: 0 },
    { id: 'downtown-deli', name: 'Downtown Deli', kind: 'corner', ix: 7, iz: 5, face: -1, xOff: 0 },
    { id: 'harbor-liquor', name: 'Harbor Liquor', kind: 'liquor', ix: 7, iz: 1, face: -1, xOff: 0 },
    { id: 'union-liquor', name: 'Union Liquor', kind: 'liquor', ix: 4, iz: 4, face: -1, xOff: 0 },
    { id: 'palm-liquor', name: 'Palm Liquor', kind: 'liquor', ix: 5, iz: 0, face: 1, xOff: 0 },
    { id: 'dock-gas', name: 'Dock Gas', kind: 'gas', ix: 7, iz: 3, face: -1, xOff: 6.5 },
    { id: 'pier-gas', name: 'Pier Gas', kind: 'gas', ix: 1, iz: 2, face: 1, xOff: -6.5 },
    { id: 'market-gas', name: 'Market St Gas', kind: 'gas', ix: 5, iz: 1, face: -1, xOff: -6.5 },
    { id: 'pacific-bank', name: 'Pacific Bank', kind: 'bank', ix: 6, iz: 6, face: -1, xOff: 0 },
    { id: 'lumen-jewelry', name: 'Lumen Jewelers', kind: 'jewelry', ix: 5, iz: 6, face: 1, xOff: 0 }
  ];

  var SPOTS = [];
  var BY_ID = {};
  var lastRob = {};

  function num(v) {
    return typeof v === 'number' && isFinite(v) ? v : null;
  }

  function wrapYaw(yaw) {
    var turn = Math.PI * 2;
    var t = yaw % turn;
    if (t < 0) t += turn;
    return t;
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

  function blockCenter(ix, iz) {
    return {
      x: OX + (ix + 0.5) * CELL,
      z: OZ + (iz + 0.5) * CELL
    };
  }

  function buildSpots() {
    var i;
    for (i = 0; i < PLACES.length; i++) {
      var raw = PLACES[i];
      var tune = KIND[raw.kind];
      if (!tune) throw new Error('Bad robbery kind ' + raw.kind);
      if (BY_ID[raw.id]) throw new Error('Duplicate robbery id ' + raw.id);
      var face = raw.face < 0 ? -1 : 1;
      var center = blockCenter(raw.ix, raw.iz);
      var x = center.x + (raw.xOff || 0);
      var z = center.z + face * FACE_Z;
      var yaw = face < 0 ? 0 : Math.PI;
      var spot = {
        id: raw.id,
        name: raw.name,
        kind: raw.kind,
        district: districtOf(raw.ix, raw.iz),
        ix: raw.ix,
        iz: raw.iz,
        x: x,
        z: z,
        yaw: yaw,
        registerX: x,
        registerZ: z - face * REGISTER,
        registerYaw: wrapYaw(yaw + Math.PI),
        bagFill: tune.bagFill,
        payout: tune.payout,
        cooldown: tune.cooldown,
        stars: tune.stars
      };
      SPOTS.push(spot);
      BY_ID[raw.id] = spot;
    }
  }

  function copySpot(s) {
    return {
      id: s.id,
      name: s.name,
      kind: s.kind,
      district: s.district,
      ix: s.ix,
      iz: s.iz,
      x: s.x,
      z: s.z,
      yaw: s.yaw,
      registerX: s.registerX,
      registerZ: s.registerZ,
      registerYaw: s.registerYaw,
      bagFill: s.bagFill,
      payout: s.payout,
      cooldown: s.cooldown,
      stars: s.stars
    };
  }

  function findId(id) {
    if (id && typeof id === 'object') id = id.id;
    if (typeof id !== 'string') return null;
    return BY_ID[id] || null;
  }

  function tuning(spotOrKind) {
    if (!spotOrKind) return null;
    if (typeof spotOrKind === 'string') {
      if (KIND[spotOrKind]) return KIND[spotOrKind];
      var found = findId(spotOrKind);
      return found ? KIND[found.kind] : null;
    }
    if (spotOrKind.kind && KIND[spotOrKind.kind]) return KIND[spotOrKind.kind];
    return null;
  }

  function bagFill(spotOrKind) {
    if (spotOrKind && typeof spotOrKind === 'object' && num(spotOrKind.bagFill) != null) return spotOrKind.bagFill;
    var tune = tuning(spotOrKind);
    return tune ? tune.bagFill : 0;
  }

  function payout(spotOrKind) {
    if (spotOrKind && typeof spotOrKind === 'object' && num(spotOrKind.payout) != null) return spotOrKind.payout;
    var tune = tuning(spotOrKind);
    return tune ? tune.payout : 0;
  }

  function cooldown(spotOrKind) {
    if (spotOrKind && typeof spotOrKind === 'object' && num(spotOrKind.cooldown) != null) return spotOrKind.cooldown;
    var tune = tuning(spotOrKind);
    return tune ? tune.cooldown : 0;
  }

  function spots() {
    var out = [];
    var i;
    for (i = 0; i < SPOTS.length; i++) out.push(copySpot(SPOTS[i]));
    return out;
  }

  function get(id) {
    var spot = findId(id);
    return spot ? copySpot(spot) : null;
  }

  function kinds() {
    var out = [];
    var i;
    for (i = 0; i < KIND_ORDER.length; i++) {
      var id = KIND_ORDER[i];
      var tune = KIND[id];
      out.push({
        id: id,
        bagFill: tune.bagFill,
        payout: tune.payout,
        cooldown: tune.cooldown,
        stars: tune.stars
      });
    }
    return out;
  }

  function nearest(x, z, maxDist) {
    if (num(x) == null || num(z) == null) return null;
    var max = num(maxDist);
    if (max == null) max = Infinity;
    var best = null;
    var bestD = max;
    var i;
    for (i = 0; i < SPOTS.length; i++) {
      var dx = SPOTS[i].x - x;
      var dz = SPOTS[i].z - z;
      var dist = Math.sqrt(dx * dx + dz * dz);
      if (dist <= max && (best == null || dist < bestD)) {
        best = SPOTS[i];
        bestD = dist;
      }
    }
    return best ? copySpot(best) : null;
  }

  function clockOf(now) {
    return num(now) == null ? Date.now() / 1000 : now;
  }

  function readCall(player, nowOrOpts) {
    var now = null;
    var aim = null;
    if (typeof nowOrOpts === 'number') now = nowOrOpts;
    else if (nowOrOpts && typeof nowOrOpts === 'object') {
      if (num(nowOrOpts.now) != null) now = nowOrOpts.now;
      if (nowOrOpts.aim != null) aim = !!nowOrOpts.aim;
    }
    if (aim == null) aim = !!(player && (player.aim || player.aiming));
    return { now: clockOf(now), aim: aim };
  }

  function readPoint(obj) {
    if (!obj) return null;
    var p = obj.position || (obj.mesh && obj.mesh.position) || (obj.group && obj.group.position) || obj;
    var x = num(p.x);
    if (x == null) x = num(obj.x);
    if (x == null) x = num(obj.px);
    var z = num(p.z);
    if (z == null) z = num(obj.z);
    if (z == null) z = num(obj.pz);
    if (x == null || z == null) return null;
    return { x: x, z: z };
  }

  function readYaw(obj) {
    if (!obj) return null;
    var yaw = num(obj.yaw);
    if (yaw == null && obj.rotation) yaw = num(obj.rotation.y);
    return yaw;
  }

  function aimToRob(player, nowOrOpts) {
    var call = readCall(player, nowOrOpts);
    if (!call.aim) return null;
    var body = readPoint(player);
    var yaw = readYaw(player);
    if (!body || yaw == null) return null;
    var fx = Math.sin(yaw);
    var fz = Math.cos(yaw);
    var best = null;
    var bestD = 0;
    var i;
    for (i = 0; i < SPOTS.length; i++) {
      var spot = SPOTS[i];
      var dx = spot.x - body.x;
      var dz = spot.z - body.z;
      var dist = Math.sqrt(dx * dx + dz * dz);
      if (dist > AIM_REACH) continue;
      if (best != null && dist >= bestD) continue;
      if (dist > 0.05) {
        var dot = (fx * dx + fz * dz) / dist;
        if (dot < Math.cos(AIM_HALF)) continue;
      }
      best = spot;
      bestD = dist;
    }
    if (!best) return null;
    var copy = copySpot(best);
    var left = remaining(best.id, call.now);
    if (left > 0) {
      return {
        ok: false,
        reason: 'cooldown',
        spot: copy,
        bagFill: copy.bagFill,
        payout: copy.payout,
        cooldown: copy.cooldown,
        remaining: left,
        started: null
      };
    }
    return {
      ok: true,
      reason: 'aim',
      spot: copy,
      bagFill: copy.bagFill,
      payout: copy.payout,
      cooldown: copy.cooldown,
      remaining: 0,
      started: call.now
    };
  }

  function bagProgress(attempt, now) {
    if (!attempt || num(attempt.started) == null) return 0;
    var fill = bagFill(attempt);
    if (!(fill > 0)) return 1;
    var t = (clockOf(now) - attempt.started) / fill;
    if (t < 0) return 0;
    if (t > 1) return 1;
    return t;
  }

  function markRobbed(id, now) {
    var spot = findId(id);
    if (!spot) return false;
    lastRob[spot.id] = clockOf(now);
    return true;
  }

  function remaining(id, now) {
    var spot = findId(id);
    if (!spot || lastRob[spot.id] == null) return 0;
    var left = cooldown(spot) - (clockOf(now) - lastRob[spot.id]);
    return left > 0 ? left : 0;
  }

  function ready(id, now) {
    return remaining(id, now) <= 0;
  }

  function reset() {
    lastRob = {};
  }

  function asArray(value) {
    if (!value) return [];
    if (Object.prototype.toString.call(value) === '[object Array]') return value;
    return [value];
  }

  function wallBox(w) {
    if (!w) return null;
    if (num(w.minX) != null && num(w.maxX) != null && num(w.minZ) != null && num(w.maxZ) != null) {
      return {
        minX: w.minX,
        maxX: w.maxX,
        minZ: w.minZ,
        maxZ: w.maxZ,
        minY: num(w.minY),
        maxY: num(w.maxY)
      };
    }
    var params = w.geometry && w.geometry.parameters;
    if (params && num(params.width) != null && num(params.depth) != null) {
      if (w.userData && w.userData.decorative) return null;
      var c = w.position || {};
      var scale = w.scale || {};
      var sx = Math.abs(num(scale.x) == null ? 1 : scale.x);
      var sy = Math.abs(num(scale.y) == null ? 1 : scale.y);
      var sz = Math.abs(num(scale.z) == null ? 1 : scale.z);
      var hw = params.width * sx / 2;
      var hd = params.depth * sz / 2;
      var hh = num(params.height) == null ? null : params.height * sy / 2;
      var cy = num(c.y) == null ? 0 : c.y;
      var cx = num(c.x) == null ? 0 : c.x;
      var cz = num(c.z) == null ? 0 : c.z;
      return {
        minX: cx - hw,
        maxX: cx + hw,
        minZ: cz - hd,
        maxZ: cz + hd,
        minY: hh == null ? null : cy - hh,
        maxY: hh == null ? null : cy + hh
      };
    }
    var width = num(w.w);
    if (width == null) width = num(w.width);
    var depth = num(w.d);
    if (depth == null) depth = num(w.depth);
    var bx = num(w.x);
    var bz = num(w.z);
    if (width == null || depth == null || bx == null || bz == null) return null;
    var height = num(w.h);
    if (height == null) height = num(w.height);
    var y = num(w.y);
    var box = {
      minX: bx - width / 2,
      maxX: bx + width / 2,
      minZ: bz - depth / 2,
      maxZ: bz + depth / 2,
      minY: null,
      maxY: null
    };
    if (height != null) {
      var mid = y == null ? height / 2 : y;
      box.minY = mid - height / 2;
      box.maxY = mid + height / 2;
    }
    return box;
  }

  function blocksEye(box) {
    if (box.minY == null || box.maxY == null) return true;
    return box.minY < EYE && box.maxY > EYE;
  }

  function contains(box, x, z) {
    return x >= box.minX && x <= box.maxX && z >= box.minZ && z <= box.maxZ;
  }

  function clipRay(span, p, q) {
    if (p === 0) return q >= 0;
    var r = q / p;
    if (p < 0) {
      if (r > span.t1) return false;
      if (r > span.t0) span.t0 = r;
    } else {
      if (r < span.t0) return false;
      if (r < span.t1) span.t1 = r;
    }
    return true;
  }

  function hitsBox(x0, z0, x1, z1, box) {
    var span = { t0: 0, t1: 1 };
    var dx = x1 - x0;
    var dz = z1 - z0;
    if (!clipRay(span, -dx, x0 - box.minX)) return false;
    if (!clipRay(span, dx, box.maxX - x0)) return false;
    if (!clipRay(span, -dz, z0 - box.minZ)) return false;
    if (!clipRay(span, dz, box.maxZ - z0)) return false;
    return span.t0 <= span.t1;
  }

  function clearLine(x0, z0, x1, z1, walls) {
    var list = asArray(walls);
    var dx = x1 - x0;
    var dz = z1 - z0;
    var len = Math.sqrt(dx * dx + dz * dz);
    var sx = x0;
    var sz = z0;
    if (len > RAY_PAD) {
      sx = x0 + dx / len * RAY_PAD;
      sz = z0 + dz / len * RAY_PAD;
    }
    var i;
    for (i = 0; i < list.length; i++) {
      var box = wallBox(list[i]);
      if (!box || !blocksEye(box)) continue;
      if (contains(box, x0, z0)) continue;
      if (hitsBox(sx, sz, x1, z1, box)) return false;
    }
    return true;
  }

  function lineOfSight(from, to, walls) {
    var a = readPoint(from);
    var b = readPoint(to);
    if (!a || !b) return false;
    return clearLine(a.x, a.z, b.x, b.z, walls);
  }

  function witnessFlag(obj) {
    if (!obj) return null;
    if (typeof obj.sees === 'boolean') return obj.sees;
    if (typeof obj.los === 'boolean') return obj.los;
    if (typeof obj.lineOfSight === 'boolean') return obj.lineOfSight;
    return null;
  }

  function witnessKind(obj) {
    var kind = obj.kind || obj.role || obj.type;
    if (typeof kind !== 'string') return '';
    return kind.toLowerCase();
  }

  function personSees(raw, target, walls) {
    if (!raw || raw.shown === false || raw.dead === true || raw.alive === false) return false;
    var kind = witnessKind(raw);
    var view = VIEW[kind];
    if (!view) return false;
    var flag = witnessFlag(raw);
    if (flag === true) return true;
    if (flag === false || !target) return false;
    var where = readPoint(raw);
    var yaw = readYaw(raw);
    if (!where || yaw == null) return false;
    var dx = target.x - where.x;
    var dz = target.z - where.z;
    var dist = Math.sqrt(dx * dx + dz * dz);
    if (dist > view.range) return false;
    if (dist > 0.05) {
      var dot = (Math.sin(yaw) * dx + Math.cos(yaw) * dz) / dist;
      if (dot < Math.cos(view.half)) return false;
    }
    return clearLine(where.x, where.z, target.x, target.z, walls);
  }

  function lookPoint(spot, player) {
    var body = readPoint(player);
    if (body) return body;
    if (spot && num(spot.x) != null && num(spot.z) != null) return { x: spot.x, z: spot.z };
    return null;
  }

  function witnessStars(spot, witnesses, player, walls) {
    var place = null;
    if (typeof spot === 'string' && KIND[spot]) {
      place = { kind: spot, stars: KIND[spot].stars };
    } else {
      place = findId(spot) || (spot && spot.kind && KIND[spot.kind] ? spot : null);
    }
    if (!place || !KIND[place.kind]) return 0;
    var target = lookPoint(place, player);
    var list = asArray(witnesses);
    var i;
    var seen = false;
    for (i = 0; i < list.length; i++) {
      if (personSees(list[i], target, walls)) {
        seen = true;
        break;
      }
    }
    if (!seen) return 0;
    return KIND[place.kind].stars;
  }

  buildSpots();

  window.StoreRobbery = {
    spots: spots,
    get: get,
    nearest: nearest,
    kinds: kinds,
    bagFill: bagFill,
    payout: payout,
    cooldown: cooldown,
    aimToRob: aimToRob,
    bagProgress: bagProgress,
    markRobbed: markRobbed,
    ready: ready,
    remaining: remaining,
    reset: reset,
    lineOfSight: lineOfSight,
    witnessStars: witnessStars
  };
})();
