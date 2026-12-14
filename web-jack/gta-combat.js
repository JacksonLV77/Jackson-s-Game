/*
 * GTA-style cover and combat for Crime City.
 * Classic script. No imports. Sets window.GtaCombat.
 * The page can load it next to collide.js. Nothing here touches the scene.
 *
 * Yaw matches the rest of the game: 0 faces +Z.
 *   forward = (sin(yaw), cos(yaw))
 *   right   = (cos(yaw), -sin(yaw))
 * Feet positions are {x, y, z}. A player record ({position, yaw}) is fine.
 * Walls are upright boxes, axis-aligned like CityCollide, or spun on yaw.
 * Cars use the body sizes from CityLife.makeCar.
 *
 * snapCover(player, covers) -> pose | null
 *   Pull the body onto the nearest wall or car that can hide it.
 *   covers is a list (or one item) of:
 *     a building mesh (geometry.parameters width, height, depth;
 *       decorative meshes are skipped, same rule as CityCollide)
 *     an AABB {minX, maxX, minY, maxY, minZ, maxZ}
 *     a wall {kind:'wall', x, y, z, yaw, width, height, depth}
 *       y is the box center, like a mesh position
 *     a car {kind:'car', x, y, z, yaw, width, length, height}
 *       y is the group origin, height is the roof above it
 *     a CityLife car {group, type}
 *   pose is the feet where the body should stand:
 *     x, y, z     feet, y copied from the player
 *     yaw         facing away from the cover, back to the surface
 *     side        'low' (crouch; lip under 1.35) or 'high'
 *     kind        'wall' or 'car'
 *     height      lip height above the feet, in meters
 *     along       meters from the face center; + is the player's right
 *     half        how far `along` can go before the corner
 *     atEdge      'left', 'right', or null (close enough to blind-peek)
 *     gap         meters between the feet and the surface
 *     midX, midZ  face center, used by slideCover
 *   null when nothing is within 1.6 m. Reach is measured to the face,
 *   then the feet are set 0.64 m off it so a 0.55 body (CityCollide
 *   on foot) still clears the surface.
 *
 * slideCover(pose, delta) -> pose | null
 *   Move along the face the snap already chose. delta is meters;
 *   positive slides to the player's right. Stops on the corner and
 *   sets atEdge. Does not search for a new wall.
 *
 * blindFire(pose, weapon) -> shot | null
 *   Fire without leaving cover. weapon is 'pistol', 'shotgun', 'rifle',
 *   or {id}. At a corner the shot goes around that edge. Otherwise it
 *   goes over the lip. A building (lip above 2.25, and the shortest
 *   block in the city is 3.8) cannot be fired over, so the shot is
 *   blocked unless the pose is at a corner.
 *   shot:
 *     x, y, z           muzzle
 *     yaw, pitch        direction; pitch + looks up
 *     dirX, dirY, dirZ  unit direction
 *     spread            half-angle in radians (pistol 0.16, rifle 0.20,
 *                       shotgun 0.42). The caller picks a point in the cone.
 *     exposed           false
 *     blocked           true when the cover eats the shot
 *     around            true when the shot goes around a corner
 *     side              'left', 'right', or 'over'
 *     weapon            id
 *
 * peekAim(pose, side, weapon) -> shot | null
 *   Lean out and aim. side is 'left', 'right', or 'over'.
 *   Omit side and a corner pose peeks that corner; otherwise it peeks
 *   over. Passing a weapon id as the second argument is fine.
 *   Same shot shape as blindFire, with exposed true and a tight spread
 *   (pistol 0.02, rifle 0.03, shotgun 0.11). clears is true when a
 *   side peek actually passes the corner. Over a lip taller than 2.25
 *   the peek is blocked.
 *
 * stealthCrouch(active, moving) -> stance
 *   active held means sneak. moving means the sticks are deflected.
 *   stance:
 *     crouch, moving
 *     speedScale   0.45 while crouched, else 1 (of the on-foot walk)
 *     eyeDrop      meters to lower a camera (0.62 crouched)
 *     muzzleDrop   meters to lower a gun (0.48 crouched)
 *     notice       same number noticeMultiplier returns for this crouch
 *
 * noticeMultiplier(stance) -> number
 *   How easy an NPC is to alert, relative to a standing player (1).
 *   Crouch still is 0.32. Crouch moving is 0.55. Sprint is 1.75.
 *   Cover multiplies by 0.4. A lit flashlight multiplies by 1.6.
 *   stance flags: crouch, moving, sprint (or sprinting), cover
 *   (or inCover), flashlight (or light). The game multiplies its
 *   notice radius or rate by the result.
 *
 * vault(player, obstacles) -> motion | null
 *   Climb or hop a low obstacle in front of the body. obstacles uses
 *   the same boxes as cover. Cars are skipped; those are cover.
 *   A lip from 0.4 to 1.15 and a thickness up to 1.3 is a vault
 *   (land on the far side). A thin lip up to 1.7 is still a vault.
 *   A lip up to 1.75 on something at least 0.6 thick is a climb
 *   (stand on top). Taller than that, including every city block,
 *   returns null. An upward speed above 4 (already jumping) returns
 *   null. Pass player.vy or player.velocity.y when you have it.
 *   motion:
 *     kind        'vault' or 'climb'
 *     from, apex, to    {x, y, z} feet along the hop
 *     duration    seconds (0.52 vault, 0.85 climb)
 *     yaw, lip, thick
 *
 * vaultPose(motion, t) -> {x, y, z, yaw, done} | null
 *   t is 0..1 over motion.duration. The hop passes through apex
 *   a bit before the middle.
 *
 * grenadeArc(origin, yaw, force) -> preview | null
 *   Lob preview. origin is the hand {x, y, z}. Passing the player
 *   record starts at the chest (feet + 1.45). yaw is the facing;
 *   origin.yaw is used when yaw is omitted. force is 0..1 (soft toss
 *   to a full throw). Pitch stays a lob (0.62 rad) unless origin.pitch
 *   is set. Gravity is 24, the same as the on-foot fall.
 *   The line ends on the ground. Set origin.groundY; otherwise a
 *   player record uses the feet, and a bare point uses origin.y - 1.45.
 *   preview:
 *     points    {x, y, z, t} about every 0.05 s, for a line
 *     landing   the point on the ground
 *     flight    seconds in the air
 *     fuse      4, the cook time from release; the game subtracts flight
 *     speed, pitch
 *   The arc does not test walls. Clip points with CityCollide if the
 *   throw should bounce.
 *
 * toggleFlashlight(on) -> light
 *   Flip the weapon light. Pass true/false, or the light object this
 *   function returned last time (that object is updated in place).
 *   light:
 *     on
 *     color       0xfff1c9
 *     intensity   2.4 when on, else 0
 *     distance    28 when on, else 0
 *     angle       cone in radians (0.62)
 *     penumbra    0.45
 *     forward     meters ahead of the muzzle to sit the spot
 *     up          meters above the muzzle
 *   Feed light.on into noticeMultiplier as flashlight.
 *
 * firstPersonOffset(where, carType) -> offset
 *   where is 'foot' or 'car'. carType is a CityLife type
 *   (sports, lowrider, truck, van, junk, super); unknown types use
 *   a mid-size cabin. Offset is in the facing frame, added to the
 *   feet (on foot) or the car group origin (in the car, the same
 *   point player.position uses while driving):
 *     x  right. The car seat is negative (left-hand drive).
 *     y  up. On foot this is JJ's eye at scale 1.48 (2.02).
 *        In a car it sits in that type's cabin, under the roof.
 *     z  forward
 *     fov, pitch (pitch + looks up), near
 *   While crouched, subtract stealthCrouch().eyeDrop from y.
 *
 * firstPersonPose(origin, yaw, where, carType) -> camera | null
 *   World placement of that offset:
 *     x, y, z                 camera position
 *     lookX, lookY, lookZ     a point one meter along the view
 *     fov, near, offset
 *   origin is a point, a player, or a car group position.
 *   yaw overrides origin.yaw. where defaults to 'car' when carType
 *   or origin.type is set, otherwise 'foot'.
 */
(function () {
  'use strict';

  var SNAP_REACH = 1.6;
  var COVER_GAP = 0.64;
  var EDGE_PAD = 0.3;
  var EDGE_MARK = 0.34;
  var LOW_LIP = 0.5;
  var HIGH_AT = 1.35;
  var OVER_REACH = 2.25;
  var GRAVITY = 24;
  var FUSE = 4;
  var NOTICE_CROUCH = 0.32;
  var NOTICE_CROUCH_MOVE = 0.55;
  var NOTICE_SPRINT = 1.75;
  var NOTICE_COVER = 0.4;
  var NOTICE_LIGHT = 1.6;

  // width, length, roof above the group origin. Roof is the cabin top
  // from CityLife.makeCar (body center + body height * 1.05).
  var CAR_SPEC = {
    sports: { w: 1.7, l: 3.35, roof: 0.97 },
    lowrider: { w: 1.85, l: 3.9, roof: 0.86 },
    truck: { w: 2.15, l: 4.6, roof: 1.79 },
    van: { w: 2.0, l: 4.2, roof: 1.95 },
    junk: { w: 1.65, l: 3.2, roof: 1.2 },
    super: { w: 1.9, l: 3.7, roof: 0.88 }
  };

  // Seated eye in the same group space. x is the left-hand seat.
  var CAR_FP = {
    sports: { x: -0.32, y: 0.84, z: 0.2 },
    lowrider: { x: -0.34, y: 0.72, z: 0.16 },
    truck: { x: -0.46, y: 1.42, z: 0.32 },
    van: { x: -0.42, y: 1.5, z: 0.18 },
    junk: { x: -0.3, y: 0.96, z: 0.16 },
    super: { x: -0.34, y: 0.78, z: 0.22 }
  };

  var SPREAD = {
    pistol: { blind: 0.16, aim: 0.02 },
    shotgun: { blind: 0.42, aim: 0.11 },
    rifle: { blind: 0.2, aim: 0.03 }
  };

  function finite(n, fallback) {
    return typeof n === 'number' && isFinite(n) ? n : fallback;
  }

  function clamp(v, a, b) {
    if (v < a) return a;
    if (v > b) return b;
    return v;
  }

  function hypot(x, z) {
    return Math.sqrt(x * x + z * z);
  }

  function readBody(body) {
    if (!body) return null;
    var p = body.position || body;
    if (p.x == null || p.z == null) return null;
    if (!isFinite(p.x) || !isFinite(p.z)) return null;
    var vy = body.vy;
    if (vy == null && body.velocity) vy = body.velocity.y;
    return {
      x: p.x,
      y: finite(p.y, 0),
      z: p.z,
      yaw: finite(body.yaw, 0),
      vy: finite(vy, 0)
    };
  }

  function worldCenter(mesh) {
    var p = mesh.position || {};
    var local = { x: finite(p.x, 0), y: finite(p.y, 0), z: finite(p.z, 0) };
    if (typeof mesh.getWorldPosition !== 'function') return local;
    var T = window.THREE;
    if (!T || typeof T.Vector3 !== 'function') return local;
    try {
      var w = mesh.getWorldPosition(new T.Vector3());
      if (w && isFinite(w.x) && isFinite(w.y) && isFinite(w.z)) return w;
    } catch (err) {
      return local;
    }
    return local;
  }

  function toWorld(lx, lz, box) {
    var c = Math.cos(box.yaw);
    var s = Math.sin(box.yaw);
    return {
      x: box.x + lx * c + lz * s,
      z: box.z - lx * s + lz * c
    };
  }

  function toLocal(px, pz, box) {
    var c = Math.cos(box.yaw);
    var s = Math.sin(box.yaw);
    var dx = px - box.x;
    var dz = pz - box.z;
    return {
      x: dx * c - dz * s,
      z: dx * s + dz * c
    };
  }

  function footInside(px, pz, box, pad) {
    var local = toLocal(px, pz, box);
    var extra = pad || 0;
    return Math.abs(local.x) <= box.hx + extra && Math.abs(local.z) <= box.hz + extra;
  }

  function coverSide(lip) {
    if (!(lip >= LOW_LIP)) return null;
    return lip < HIGH_AT ? 'low' : 'high';
  }

  function aabbBox(minX, maxX, minY, maxY, minZ, maxZ) {
    if (![minX, maxX, minY, maxY, minZ, maxZ].every(function (n) { return typeof n === 'number' && isFinite(n); })) {
      return null;
    }
    if (maxX <= minX || maxZ <= minZ || maxY <= minY) return null;
    return {
      kind: 'wall',
      x: (minX + maxX) / 2,
      z: (minZ + maxZ) / 2,
      yaw: 0,
      hx: (maxX - minX) / 2,
      hz: (maxZ - minZ) / 2,
      minY: minY,
      top: maxY
    };
  }

  function meshBox(mesh) {
    if (!mesh || !mesh.geometry || !mesh.geometry.parameters) return null;
    if (mesh.userData && mesh.userData.decorative) return null;
    var params = mesh.geometry.parameters;
    if (params.width == null || params.height == null || params.depth == null) return null;
    var c = worldCenter(mesh);
    var scale = mesh.scale || {};
    var hx = Math.abs(params.width * finite(scale.x, 1)) / 2;
    var hy = Math.abs(params.height * finite(scale.y, 1)) / 2;
    var hz = Math.abs(params.depth * finite(scale.z, 1)) / 2;
    if (hx < 0.05 || hz < 0.05 || hy < 0.05) return null;
    var yaw = mesh.rotation ? finite(mesh.rotation.y, 0) : 0;
    return {
      kind: 'wall',
      x: c.x,
      z: c.z,
      yaw: yaw,
      hx: hx,
      hz: hz,
      minY: c.y - hy,
      top: c.y + hy
    };
  }

  function carBox(entry) {
    var spec = CAR_SPEC[entry.type] || null;
    var w = finite(entry.width, spec ? spec.w : 1.8);
    var len = finite(entry.length, spec ? spec.l : 3.6);
    var roof = finite(entry.height, spec ? spec.roof : 1);
    if (w < 0.4 || len < 0.4 || roof < 0.3) return null;
    var originY = finite(entry.y, 0);
    return {
      kind: 'car',
      x: finite(entry.x, 0),
      z: finite(entry.z, 0),
      yaw: finite(entry.yaw, 0),
      hx: w / 2,
      hz: len / 2,
      minY: originY,
      top: originY + roof
    };
  }

  function lifeCar(entry) {
    var spec = CAR_SPEC[entry.type];
    if (!spec || !entry.group || !entry.group.position) return null;
    var g = entry.group;
    var yaw = entry.yaw;
    if (yaw == null && g.rotation) yaw = g.rotation.y;
    return carBox({
      type: entry.type,
      x: g.position.x,
      y: g.position.y,
      z: g.position.z,
      yaw: yaw,
      width: spec.w,
      length: spec.l,
      height: spec.roof
    });
  }

  function asBox(entry) {
    if (!entry) return null;
    if (entry.group && entry.type) return lifeCar(entry);
    if (entry.kind === 'car' || (entry.length != null && entry.kind !== 'wall' && !entry.geometry && entry.minX == null)) {
      return carBox(entry);
    }
    if (entry.minX != null && entry.maxX != null && entry.minZ != null && entry.maxZ != null) {
      return aabbBox(entry.minX, entry.maxX, finite(entry.minY, 0), finite(entry.maxY, entry.height || 0), entry.minZ, entry.maxZ);
    }
    if (entry.geometry) return meshBox(entry);
    if (entry.width != null && (entry.depth != null || entry.height != null)) {
      var width = finite(entry.width, 0);
      var depth = finite(entry.depth, width);
      var height = finite(entry.height, 0);
      var cy = finite(entry.y, height / 2);
      return aabbBox(
        finite(entry.x, 0) - width / 2,
        finite(entry.x, 0) + width / 2,
        cy - height / 2,
        cy + height / 2,
        finite(entry.z, 0) - depth / 2,
        finite(entry.z, 0) + depth / 2
      );
    }
    return null;
  }

  function orientedWall(entry) {
    if (!entry || entry.kind !== 'wall' || entry.yaw == null || entry.yaw === 0) return null;
    var width = finite(entry.width, 0);
    var depth = finite(entry.depth, 0);
    var height = finite(entry.height, 0);
    if (width < 0.1 || depth < 0.1 || height < 0.1) return null;
    var cy = finite(entry.y, height / 2);
    return {
      kind: 'wall',
      x: finite(entry.x, 0),
      z: finite(entry.z, 0),
      yaw: entry.yaw,
      hx: width / 2,
      hz: depth / 2,
      minY: cy - height / 2,
      top: cy + height / 2
    };
  }

  function eachCover(covers, fn) {
    var list = covers;
    if (!list) return;
    if (list.length == null || typeof list === 'string') list = [covers];
    var i;
    for (i = 0; i < list.length; i++) fn(list[i], i);
  }

  function boxesFrom(covers, wantCars) {
    var out = [];
    eachCover(covers, function (entry) {
      var spun = orientedWall(entry);
      var box = spun || asBox(entry);
      if (!box) return;
      if (!wantCars && box.kind === 'car') return;
      out.push(box);
    });
    return out;
  }

  // Four side faces, each running from the player's left to the right
  // when the body faces away from that face.
  function facesOf(box) {
    var raw = [
      { a: [box.hx, box.hz], b: [box.hx, -box.hz], spin: Math.PI / 2 },
      { a: [-box.hx, -box.hz], b: [-box.hx, box.hz], spin: -Math.PI / 2 },
      { a: [-box.hx, box.hz], b: [box.hx, box.hz], spin: 0 },
      { a: [box.hx, -box.hz], b: [-box.hx, -box.hz], spin: Math.PI }
    ];
    var faces = [];
    var i;
    for (i = 0; i < raw.length; i++) {
      var a = toWorld(raw[i].a[0], raw[i].a[1], box);
      var b = toWorld(raw[i].b[0], raw[i].b[1], box);
      var len = hypot(b.x - a.x, b.z - a.z);
      if (len < 0.2) continue;
      faces.push({
        ax: a.x,
        az: a.z,
        bx: b.x,
        bz: b.z,
        len: len,
        yaw: box.yaw + raw[i].spin,
        kind: box.kind,
        top: box.top,
        minY: box.minY
      });
    }
    return faces;
  }

  function coverPose(face, along) {
    var rx = Math.cos(face.yaw);
    var rz = -Math.sin(face.yaw);
    var fx = Math.sin(face.yaw);
    var fz = Math.cos(face.yaw);
    var atEdge = null;
    if (face.half <= 0.05) atEdge = along < 0 ? 'left' : 'right';
    else if (along <= -face.half + EDGE_MARK) atEdge = 'left';
    else if (along >= face.half - EDGE_MARK) atEdge = 'right';
    return {
      x: face.midX + rx * along + fx * face.gap,
      y: face.feetY,
      z: face.midZ + rz * along + fz * face.gap,
      yaw: face.yaw,
      side: face.side,
      kind: face.kind,
      height: face.height,
      along: along,
      half: face.half,
      atEdge: atEdge,
      gap: face.gap,
      midX: face.midX,
      midZ: face.midZ
    };
  }

  function snapCover(player, covers) {
    var body = readBody(player);
    if (!body) return null;
    var best = null;
    var boxes = boxesFrom(covers, true);
    var i;
    var f;
    for (i = 0; i < boxes.length; i++) {
      var box = boxes[i];
      var lip = box.top - body.y;
      var side = coverSide(lip);
      if (!side) continue;
      if (box.minY > body.y + 1.55) continue;
      var faces = facesOf(box);
      for (f = 0; f < faces.length; f++) {
        var face = faces[f];
        if (footInside(body.x, body.z, box, -0.02)) continue;
        var abx = face.bx - face.ax;
        var abz = face.bz - face.az;
        var t = ((body.x - face.ax) * abx + (body.z - face.az) * abz) / (face.len * face.len);
        var tc = clamp(t, 0, 1);
        var cx = face.ax + abx * tc;
        var cz = face.az + abz * tc;
        var dx = body.x - cx;
        var dz = body.z - cz;
        var dist = hypot(dx, dz);
        if (dist > SNAP_REACH) continue;
        var nx = Math.sin(face.yaw);
        var nz = Math.cos(face.yaw);
        if (dx * nx + dz * nz < -0.05) continue;
        var look = -(Math.sin(body.yaw) * nx + Math.cos(body.yaw) * nz);
        var score = dist - Math.max(0, look) * 0.5;
        if (best && score >= best.score) continue;
        var half = Math.max(0, face.len / 2 - EDGE_PAD);
        var alongRaw = t * face.len - face.len / 2;
        var along = clamp(alongRaw, -half, half);
        best = {
          score: score,
          face: {
            yaw: face.yaw,
            kind: face.kind,
            side: side,
            height: lip,
            feetY: body.y,
            gap: COVER_GAP,
            half: half,
            midX: (face.ax + face.bx) / 2,
            midZ: (face.az + face.bz) / 2
          },
          along: along
        };
      }
    }
    if (!best) return null;
    return coverPose(best.face, best.along);
  }

  function slideCover(pose, delta) {
    if (!pose || !isFinite(pose.half) || !isFinite(pose.midX) || !isFinite(pose.yaw)) return null;
    var along = clamp(finite(pose.along, 0) + finite(delta, 0), -pose.half, pose.half);
    return coverPose({
      yaw: pose.yaw,
      kind: pose.kind,
      side: pose.side,
      height: pose.height,
      feetY: pose.y,
      gap: finite(pose.gap, COVER_GAP),
      half: pose.half,
      midX: pose.midX,
      midZ: pose.midZ
    }, along);
  }

  function weaponId(weapon) {
    if (!weapon) return 'pistol';
    if (typeof weapon === 'string') return weapon;
    return weapon.id || 'pistol';
  }

  function spreadOf(id, aimed) {
    var row = SPREAD[id] || SPREAD.pistol;
    return aimed ? row.aim : row.blind;
  }

  function withDir(shot) {
    var cp = Math.cos(shot.pitch);
    shot.dirX = Math.sin(shot.yaw) * cp;
    shot.dirY = Math.sin(shot.pitch);
    shot.dirZ = Math.cos(shot.yaw) * cp;
    return shot;
  }

  function isSide(value) {
    return value === 'left' || value === 'right' || value === 'over';
  }

  function blindFire(pose, weapon) {
    if (!pose || !isFinite(pose.yaw)) return null;
    var id = weaponId(weapon);
    var around = !!pose.atEdge;
    var blocked = !around && !(pose.height <= OVER_REACH);
    var side = around ? pose.atEdge : 'over';
    var yaw = pose.yaw;
    var pitch = 0.08;
    var x = pose.x;
    var y = pose.y + Math.min(finite(pose.height, 1) + 0.05, 1.7);
    var z = pose.z;
    if (around) {
      var dir = pose.atEdge === 'left' ? -1 : 1;
      var rx = Math.cos(pose.yaw);
      var rz = -Math.sin(pose.yaw);
      x += rx * dir * 0.28;
      z += rz * dir * 0.28;
      yaw = pose.yaw + dir * 0.7;
      pitch = 0.02;
      y = pose.y + (pose.side === 'low' ? 1.0 : 1.45);
    } else {
      var fx = Math.sin(pose.yaw);
      var fz = Math.cos(pose.yaw);
      x -= fx * 0.08;
      z -= fz * 0.08;
    }
    return withDir({
      x: x,
      y: y,
      z: z,
      yaw: yaw,
      pitch: pitch,
      spread: spreadOf(id, false),
      exposed: false,
      blocked: blocked,
      around: around && !blocked,
      side: side,
      lean: 0,
      clears: false,
      weapon: id
    });
  }

  function peekAim(pose, side, weapon) {
    if (!pose || !isFinite(pose.yaw)) return null;
    var which = side;
    var gun = weapon;
    if (!isSide(which)) {
      gun = which;
      which = null;
    }
    if (!which) which = (pose.height > OVER_REACH && pose.atEdge) ? pose.atEdge : (pose.atEdge || 'over');
    var id = weaponId(gun);
    var blocked = which === 'over' && !(pose.height <= OVER_REACH);
    var fx = Math.sin(pose.yaw);
    var fz = Math.cos(pose.yaw);
    var rx = Math.cos(pose.yaw);
    var rz = -Math.sin(pose.yaw);
    var x = pose.x;
    var y = pose.y + 1.55;
    var z = pose.z;
    var lean = 0;
    var clears = false;
    if (!blocked && which === 'over') {
      lean = 0.12;
      y = pose.y + finite(pose.height, 1) + 0.22;
      x += fx * lean;
      z += fz * lean;
    } else if (!blocked) {
      var dir = which === 'left' ? -1 : 1;
      clears = pose.atEdge === which;
      lean = clears ? 0.62 : 0.34;
      x += rx * dir * lean + fx * 0.16;
      z += rz * dir * lean + fz * 0.16;
      y = pose.y + (pose.side === 'low' ? 1.2 : 1.65);
    }
    return withDir({
      x: x,
      y: y,
      z: z,
      yaw: pose.yaw,
      pitch: which === 'over' ? 0.04 : 0,
      spread: spreadOf(id, true),
      exposed: !blocked,
      blocked: blocked,
      around: false,
      side: which,
      lean: lean,
      clears: clears,
      weapon: id
    });
  }

  function noticeMultiplier(stance) {
    if (!stance) return 1;
    var notice;
    if (stance.crouch) notice = stance.moving ? NOTICE_CROUCH_MOVE : NOTICE_CROUCH;
    else if (stance.sprint || stance.sprinting) notice = NOTICE_SPRINT;
    else notice = 1;
    if (stance.cover || stance.inCover) notice *= NOTICE_COVER;
    if (stance.flashlight || stance.light) notice *= NOTICE_LIGHT;
    return notice;
  }

  function stealthCrouch(active, moving) {
    var crouch = !!active;
    var walk = !!moving;
    return {
      crouch: crouch,
      moving: walk,
      speedScale: crouch ? 0.45 : 1,
      eyeDrop: crouch ? 0.62 : 0,
      muzzleDrop: crouch ? 0.48 : 0,
      notice: noticeMultiplier({ crouch: crouch, moving: walk })
    };
  }

  function thickness(box, yaw) {
    var local = toLocal(box.x + Math.sin(yaw), box.z + Math.cos(yaw), box);
    var center = toLocal(box.x, box.z, box);
    var lfx = local.x - center.x;
    var lfz = local.z - center.z;
    return Math.abs(lfx) * box.hx * 2 + Math.abs(lfz) * box.hz * 2;
  }

  function vault(player, obstacles) {
    var body = readBody(player);
    if (!body || body.vy > 4) return null;
    var boxes = boxesFrom(obstacles, false);
    var fx = Math.sin(body.yaw);
    var fz = Math.cos(body.yaw);
    var best = null;
    var i;
    for (i = 0; i < boxes.length; i++) {
      var box = boxes[i];
      var lip = box.top - body.y;
      if (lip < 0.4 || lip > 1.8) continue;
      if (box.minY > body.y + 0.45) continue;
      var hit = null;
      var d;
      for (d = 0.25; d <= 1.15; d += 0.1) {
        if (footInside(body.x + fx * d, body.z + fz * d, box, 0.12)) {
          hit = d;
          break;
        }
      }
      if (hit == null) continue;
      var thick = thickness(box, body.yaw);
      var kind = null;
      if (thick <= 1.3 && lip <= 1.15) kind = 'vault';
      else if (thick <= 0.85 && lip <= 1.7) kind = 'vault';
      else if (lip <= 1.75 && thick >= 0.6) kind = 'climb';
      if (!kind) continue;
      if (best && hit >= best.hit) continue;
      best = { box: box, hit: hit, lip: lip, thick: thick, kind: kind };
    }
    if (!best) return null;

    var toX;
    var toY;
    var toZ;
    if (best.kind === 'climb') {
      var onto = best.hit + Math.min(0.4, best.thick * 0.45);
      toX = body.x + fx * onto;
      toY = best.box.top;
      toZ = body.z + fz * onto;
      if (!footInside(toX, toZ, best.box, 0)) {
        toX = best.box.x;
        toZ = best.box.z;
      }
    } else {
      var dist = best.hit;
      var guard = 0;
      while (guard < 48 && footInside(body.x + fx * dist, body.z + fz * dist, best.box, 0)) {
        dist += 0.1;
        guard += 1;
      }
      toX = body.x + fx * (dist + 0.5);
      toY = body.y;
      toZ = body.z + fz * (dist + 0.5);
    }
    return {
      kind: best.kind,
      from: { x: body.x, y: body.y, z: body.z },
      apex: {
        x: body.x + fx * best.hit,
        y: best.box.top + (best.kind === 'vault' ? 0.45 : 0.12),
        z: body.z + fz * best.hit
      },
      to: { x: toX, y: toY, z: toZ },
      duration: best.kind === 'vault' ? 0.52 : 0.85,
      yaw: body.yaw,
      lip: best.lip,
      thick: best.thick
    };
  }

  function lerpPoint(a, b, k) {
    return {
      x: a.x + (b.x - a.x) * k,
      y: a.y + (b.y - a.y) * k,
      z: a.z + (b.z - a.z) * k
    };
  }

  function smooth(k) {
    return k * k * (3 - 2 * k);
  }

  function vaultPose(motion, t) {
    if (!motion || !motion.from || !motion.apex || !motion.to) return null;
    var u = clamp(finite(t, 0), 0, 1);
    var split = 0.42;
    var point;
    if (u < split) point = lerpPoint(motion.from, motion.apex, smooth(u / split));
    else point = lerpPoint(motion.apex, motion.to, smooth((u - split) / (1 - split)));
    point.yaw = motion.yaw;
    point.done = u >= 1;
    return point;
  }

  function grenadeArc(origin, yaw, force) {
    var body = readBody(origin);
    if (!body) return null;
    var hand = body.y;
    var ground = null;
    if (origin && typeof origin.groundY === 'number' && isFinite(origin.groundY)) ground = origin.groundY;
    if (origin && origin.position) {
      hand = body.y + 1.45;
      if (ground == null) ground = body.y;
    } else if (ground == null) {
      ground = body.y - 1.45;
    }
    var facing = finite(yaw, body.yaw);
    var pitch = finite(origin && origin.pitch, 0.62);
    var power = clamp(finite(force, 0.65), 0, 1);
    var speed = 7 + power * 16;
    var cp = Math.cos(pitch);
    var vx = Math.sin(facing) * cp * speed;
    var vy = Math.sin(pitch) * speed;
    var vz = Math.cos(facing) * cp * speed;
    var x = body.x;
    var y = hand;
    var z = body.z;
    var points = [{ x: x, y: y, z: z, t: 0 }];
    if (y <= ground) {
      var sit = { x: x, y: ground, z: z, t: 0 };
      return { points: [sit], landing: sit, flight: 0, fuse: FUSE, speed: speed, pitch: pitch };
    }
    var t = 0;
    var step = 0.05;
    var n;
    var landing = null;
    for (n = 0; n < 80; n++) {
      var ny = y + vy * step - 0.5 * GRAVITY * step * step;
      var nv = vy - GRAVITY * step;
      if (ny <= ground) {
        var drop = y - ny;
        var u = drop > 1e-6 ? clamp((y - ground) / drop, 0, 1) : 1;
        landing = {
          x: x + vx * step * u,
          y: ground,
          z: z + vz * step * u,
          t: t + step * u
        };
        points.push(landing);
        break;
      }
      x += vx * step;
      y = ny;
      z += vz * step;
      vy = nv;
      t += step;
      points.push({ x: x, y: y, z: z, t: t });
    }
    if (!landing) landing = points[points.length - 1];
    return {
      points: points,
      landing: landing,
      flight: landing.t,
      fuse: FUSE,
      speed: speed,
      pitch: pitch
    };
  }

  function lightSpec(on) {
    return {
      on: !!on,
      color: 0xfff1c9,
      intensity: on ? 2.4 : 0,
      distance: on ? 28 : 0,
      angle: 0.62,
      penumbra: 0.45,
      forward: 0.35,
      up: 0.02
    };
  }

  function toggleFlashlight(on) {
    var next;
    if (on && typeof on === 'object') next = !on.on;
    else next = !on;
    var spec = lightSpec(next);
    if (on && typeof on === 'object') {
      var key;
      for (key in spec) if (spec.hasOwnProperty(key)) on[key] = spec[key];
      return on;
    }
    return spec;
  }

  function firstPersonOffset(where, carType) {
    if (where === 'car' || where === 'vehicle') {
      var seat = CAR_FP[carType] || { x: -0.36, y: 1.05, z: 0.22 };
      return {
        x: seat.x,
        y: seat.y,
        z: seat.z,
        fov: 68,
        pitch: -0.04,
        near: 0.06,
        where: 'car'
      };
    }
    return {
      x: 0,
      y: 2.02,
      z: 0.2,
      fov: 74,
      pitch: 0,
      near: 0.06,
      where: 'foot'
    };
  }

  function firstPersonPose(origin, yaw, where, carType) {
    var body = readBody(origin);
    if (!body) return null;
    if (typeof yaw === 'number' && isFinite(yaw)) body.yaw = yaw;
    var type = carType || (origin && origin.type);
    var mode = where || (type ? 'car' : 'foot');
    var offset = firstPersonOffset(mode, type);
    var fx = Math.sin(body.yaw);
    var fz = Math.cos(body.yaw);
    var rx = Math.cos(body.yaw);
    var rz = -Math.sin(body.yaw);
    var x = body.x + rx * offset.x + fx * offset.z;
    var y = body.y + offset.y;
    var z = body.z + rz * offset.x + fz * offset.z;
    var cp = Math.cos(offset.pitch);
    return {
      x: x,
      y: y,
      z: z,
      lookX: x + Math.sin(body.yaw) * cp,
      lookY: y + Math.sin(offset.pitch),
      lookZ: z + Math.cos(body.yaw) * cp,
      fov: offset.fov,
      near: offset.near,
      offset: offset
    };
  }

  window.GtaCombat = {
    snapCover: snapCover,
    slideCover: slideCover,
    blindFire: blindFire,
    peekAim: peekAim,
    stealthCrouch: stealthCrouch,
    noticeMultiplier: noticeMultiplier,
    vault: vault,
    vaultPose: vaultPose,
    grenadeArc: grenadeArc,
    toggleFlashlight: toggleFlashlight,
    firstPersonOffset: firstPersonOffset,
    firstPersonPose: firstPersonPose
  };
})();
