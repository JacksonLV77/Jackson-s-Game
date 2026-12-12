/*
 * CitySwing — sunny pastel city and a gentle swing for a young kid.
 * Classic script. Load three.js first, then this file. It sets window.CitySwing.
 * No imports. Uses only THREE primitives (boxes, planes, cylinders, spheres, lights).
 *
 * Call findSwingAnchor once when a swing starts and keep that Vector3 until
 * the player lets go. Call swingStep only while the line is attached.
 * Copy the returned position and velocity back onto the player each frame.
 * Inputs are not changed.
 *
 * roofs[i] is the landing pad of buildings[i].
 * respawnPoints[i] sits just above that roof (feet on the pad).
 *
 * Tuning knobs -----------------------------------------------------------
 * GRAVITY       Downward pull. Applied along the arc, not as a straight drop.
 * SWING_RANGE   How far a grab can reach. Long on purpose.
 * WEB_UP        How high above the player the grab likes to sit.
 * MAX_SPEED     Speed cap so a swing stays fun, not scary.
 * MAX_SPIN      Fastest turn (radians/sec). A short line will not whirl.
 * MIN_ROPE      Preferred shortest line when choosing a grab.
 * MAX_DT        Longest step. A hitch will not throw the player.
 * BLOCK         Distance between building centers.
 * OVERHANG      Extra roof lip so landings are easy.
 */
(function () {
  "use strict";

  if (typeof THREE === "undefined") {
    throw new Error("CitySwing: load three.js before this script.");
  }

  var MAX_SPEED = 26;
  var MAX_SPIN = 2.15;
  var MIN_ROPE = 8;
  var MAX_DT = 0.05;

  var COLS = 6;
  var ROWS = 7;
  var BLOCK = 28;
  var OVERHANG = 2;
  var ROOF_T = 0.55;
  var ORIGIN_X = 20;

  var CitySwing = {
    GRAVITY: 24,
    SWING_RANGE: 110,
    WEB_UP: 18
  };

  var PASTELS = [
    0xf48fb8, 0xf6a15a, 0xf6d365, 0x7dcea0, 0x8eb4f0,
    0xf0946a, 0xc39bf0, 0x5ec4e0, 0xf7a8c4, 0xf2c14e
  ];

  function hash(n) {
    var x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
    return x - Math.floor(x);
  }

  function clamp(v, a, b) {
    var lo = a < b ? a : b;
    var hi = a < b ? b : a;
    if (v < lo) return lo;
    if (v > hi) return hi;
    return v;
  }

  function visualOnly(mesh) {
    mesh.raycast = function () {};
    mesh.userData = mesh.userData || {};
    mesh.userData.decorative = true;
    return mesh;
  }

  function addPalm(scene, x, z, scale, lean) {
    var group = new THREE.Group();
    var trunkH = 5.4;
    var trunk = new THREE.Mesh(
      new THREE.CylinderGeometry(0.18, 0.34, trunkH, 6),
      new THREE.MeshLambertMaterial({ color: 0xc4844a })
    );
    trunk.position.y = trunkH / 2;
    visualOnly(trunk);
    group.add(trunk);

    var leafMat = new THREE.MeshLambertMaterial({ color: 0x3aaa5a });
    var crownY = trunkH - 0.15;
    var i;
    for (i = 0; i < 5; i++) {
      var leaf = new THREE.Mesh(new THREE.SphereGeometry(1.05, 7, 5), leafMat);
      var ang = (i / 5) * Math.PI * 2;
      leaf.position.set(Math.cos(ang) * 1.15, crownY + (i % 2) * 0.2, Math.sin(ang) * 1.15);
      leaf.scale.set(1, 0.5, 1);
      visualOnly(leaf);
      group.add(leaf);
    }
    var top = new THREE.Mesh(new THREE.SphereGeometry(0.62, 7, 5), leafMat);
    top.position.y = crownY + 0.55;
    visualOnly(top);
    group.add(top);

    group.scale.set(scale, scale, scale);
    group.rotation.z = lean;
    group.position.set(x, 0, z);
    scene.add(group);
  }

  function addUmbrella(scene, x, z, color) {
    var pole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.07, 0.07, 2.1, 6),
      new THREE.MeshLambertMaterial({ color: 0xfff6ea })
    );
    pole.position.set(x, 1.15, z);
    visualOnly(pole);
    scene.add(pole);

    var canopy = new THREE.Mesh(
      new THREE.SphereGeometry(1.05, 8, 6),
      new THREE.MeshLambertMaterial({ color: color })
    );
    canopy.scale.y = 0.42;
    canopy.position.set(x, 2.15, z);
    visualOnly(canopy);
    scene.add(canopy);
  }

  function addCloud(scene, x, y, z, scale) {
    var mat = new THREE.MeshBasicMaterial({ color: 0xfffefe });
    var geo = new THREE.SphereGeometry(2.1, 7, 5);
    var group = new THREE.Group();
    var puffs = [
      [0, 0, 0, 1],
      [1.5, 0.15, 0.1, 0.72],
      [-1.35, 0.05, -0.15, 0.68],
      [0.35, 0.4, -0.35, 0.5]
    ];
    var i;
    for (i = 0; i < puffs.length; i++) {
      var puff = new THREE.Mesh(geo, mat);
      puff.position.set(puffs[i][0], puffs[i][1], puffs[i][2]);
      puff.scale.setScalar(puffs[i][3]);
      visualOnly(puff);
      group.add(puff);
    }
    group.position.set(x, y, z);
    group.scale.setScalar(scale);
    scene.add(group);
  }

  function buildingHeight(ix, iz) {
    var n = hash(ix * 17.0 + iz * 53.0 + 4.0);
    var inland = ix / (COLS - 1);
    var mid = 1 - Math.abs(iz - (ROWS - 1) / 2) / ((ROWS - 1) / 2);
    var h;
    if (ix === 0) {
      h = 10 + n * 12;
    } else {
      h = 14 + n * 20 + inland * 22 + mid * inland * 14;
    }
    if (ix === COLS - 2 && iz === 3) h = 68;
    if (ix === COLS - 1 && iz === 2) h = 56;
    h = Math.round(h);
    if (h < 9) h = 9;
    if (h > 72) h = 72;
    return h;
  }

  function channel(v) {
    v = Math.round(v);
    if (v < 0) return 0;
    if (v > 255) return 255;
    return v;
  }

  function rgba(color, alpha, scale) {
    var n = color >>> 0;
    var s = scale == null ? 1 : scale;
    return "rgba(" + channel(((n >> 16) & 255) * s) + "," + channel(((n >> 8) & 255) * s) + "," + channel((n & 255) * s) + "," + alpha + ")";
  }

  function canvasTexture(size, paint, repeatX, repeatY) {
    var canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    paint(canvas.getContext("2d"), size);
    var tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
    tex.generateMipmaps = false;
    if (THREE.LinearFilter) {
      tex.minFilter = THREE.LinearFilter;
      tex.magFilter = THREE.LinearFilter;
    }
    tex.needsUpdate = true;
    return tex;
  }

  function facadeTexture(color, variant, repeatX, repeatY) {
    return canvasTexture(160, function (g, size) {
      g.fillStyle = rgba(color, 1, 1);
      g.fillRect(0, 0, size, size);
      g.fillStyle = rgba(color, 0.7, 0.78);
      var i;
      if (variant % 2 === 0) {
        for (i = 0; i < size; i += 20) g.fillRect(0, i, size, 3);
      } else {
        for (i = 0; i < size; i += 22) g.fillRect(i, 0, 3, size);
      }
      var cols = variant % 3 === 2 ? 2 : 3;
      var rows = 3;
      var gap = 14;
      var ww = Math.floor((size - gap * (cols + 1)) / cols);
      var hh = Math.floor((size - gap * (rows + 1)) / rows);
      var r;
      var c;
      var x;
      var y;
      for (r = 0; r < rows; r++) {
        for (c = 0; c < cols; c++) {
          x = gap + c * (ww + gap);
          y = gap + r * (hh + gap);
          g.fillStyle = "#14324f";
          g.fillRect(x, y, ww, hh);
          g.fillStyle = variant % 3 === 1 ? "#8fd0ff" : "#e7f6ff";
          g.fillRect(x + 3, y + 3, Math.max(4, ww * 0.46), Math.max(4, hh * 0.48));
          g.strokeStyle = "#fff6e4";
          g.lineWidth = 3;
          g.strokeRect(x + 1.5, y + 1.5, ww - 3, hh - 3);
        }
      }
      g.fillStyle = rgba(color, 1, 1.15);
      g.fillRect(0, 0, size, 10);
      g.fillStyle = "rgba(24, 40, 64, 0.35)";
      g.fillRect(0, size - 12, size, 12);
    }, repeatX, repeatY);
  }

  function roofTexture(variant, repeatX, repeatY) {
    var paints = [0xf4e2c0, 0xf0c7a2, 0xdce8c8, 0xf7d78a, 0xe7b8a4];
    var color = paints[variant % paints.length];
    return canvasTexture(128, function (g, size) {
      g.fillStyle = rgba(color, 1, 1);
      g.fillRect(0, 0, size, size);
      g.strokeStyle = "rgba(92, 58, 32, 0.45)";
      g.lineWidth = 3;
      var i;
      for (i = 8; i < size; i += 18) {
        g.beginPath();
        g.moveTo(i, 0);
        g.lineTo(i, size);
        g.stroke();
      }
      for (i = 12; i < size; i += 16) {
        g.beginPath();
        g.moveTo(0, i);
        g.lineTo(size, i);
        g.stroke();
      }
      g.fillStyle = "#7a5434";
      g.fillRect(18, 20, 16, 12);
      g.fillRect(70, 46, 18, 14);
      g.fillStyle = "rgba(255,255,255,0.35)";
      g.fillRect(20, 22, 6, 4);
    }, repeatX, repeatY);
  }

  function buildCity(scene) {
    var buildings = [];
    var roofs = [];
    var respawnPoints = [];
    var oceanY = 0;

    scene.background = new THREE.Color(0x7ec8ff);
    scene.fog = new THREE.Fog(0xc5ecff, 240, 680);

    scene.add(new THREE.HemisphereLight(0xd7f2ff, 0xf3d7b0, 0.78));
    var sunLight = new THREE.DirectionalLight(0xfff3cf, 1.08);
    sunLight.position.set(30, 180, 10);
    sunLight.target.position.set(96, 12, 0);
    scene.add(sunLight);
    scene.add(sunLight.target);

    var sun = new THREE.Mesh(
      new THREE.SphereGeometry(9, 16, 12),
      new THREE.MeshBasicMaterial({ color: 0xffe14a })
    );
    sun.position.set(30, 180, 10);
    visualOnly(sun);
    scene.add(sun);

    var halo = new THREE.Mesh(
      new THREE.SphereGeometry(16, 14, 10),
      new THREE.MeshBasicMaterial({ color: 0xfff3b0, transparent: true, opacity: 0.28 })
    );
    halo.position.copy(sun.position);
    visualOnly(halo);
    scene.add(halo);

    addCloud(scene, -30, 96, -50, 3.2);
    addCloud(scene, 70, 108, 60, 2.6);
    addCloud(scene, 150, 92, -30, 2.2);
    addCloud(scene, 10, 88, 30, 1.7);

    var ocean = new THREE.Mesh(
      new THREE.PlaneGeometry(640, 520),
      new THREE.MeshLambertMaterial({ color: 0x1f8fd0, side: THREE.DoubleSide })
    );
    ocean.rotation.x = -Math.PI / 2;
    ocean.position.set(-300, oceanY, 0);
    ocean.userData.kind = "ocean";
    scene.add(ocean);

    var shallows = new THREE.Mesh(
      new THREE.PlaneGeometry(26, 240),
      new THREE.MeshLambertMaterial({ color: 0x49c8dc, transparent: true, opacity: 0.9 })
    );
    shallows.rotation.x = -Math.PI / 2;
    shallows.position.set(-60, 0.14, 0);
    shallows.userData.kind = "ocean";
    scene.add(shallows);

    var beach = new THREE.Mesh(
      new THREE.PlaneGeometry(48, 240),
      new THREE.MeshLambertMaterial({ color: 0xf0d7a4 })
    );
    beach.rotation.x = -Math.PI / 2;
    beach.position.set(-28, 0.4, 0);
    beach.userData.kind = "beach";
    scene.add(beach);

    var street = new THREE.Mesh(
      new THREE.PlaneGeometry(290, 270),
      new THREE.MeshLambertMaterial({ color: 0xf6edd9 })
    );
    street.rotation.x = -Math.PI / 2;
    street.position.set(115, 0.05, 0);
    street.userData.kind = "ground";
    scene.add(street);

    var roadMat = new THREE.MeshLambertMaterial({ color: 0xe4cfae });
    var originZ = -((ROWS - 1) * BLOCK) / 2;
    var road;
    var i;
    for (i = 0; i < COLS - 1; i++) {
      road = new THREE.Mesh(
        new THREE.BoxGeometry(7.5, 0.12, ROWS * BLOCK + 8),
        roadMat
      );
      road.position.set(ORIGIN_X + (i + 0.5) * BLOCK, 0.12, 0);
      road.userData.kind = "ground";
      scene.add(road);
    }
    for (i = 0; i < ROWS - 1; i++) {
      road = new THREE.Mesh(
        new THREE.BoxGeometry(COLS * BLOCK + 8, 0.12, 7.5),
        roadMat
      );
      road.position.set(ORIGIN_X + ((COLS - 1) * BLOCK) / 2, 0.12, originZ + (i + 0.5) * BLOCK);
      road.userData.kind = "ground";
      scene.add(road);
    }

    var glassMat = new THREE.MeshLambertMaterial({ color: 0xd9f4ff });
    var ix;
    var iz;
    for (ix = 0; ix < COLS; ix++) {
      for (iz = 0; iz < ROWS; iz++) {
        var n = ix * ROWS + iz + 1;
        var h = buildingHeight(ix, iz);
        var w = 12 + hash(n * 3.1) * 5;
        var d = 12 + hash(n * 5.7) * 5;
        var x = ORIGIN_X + ix * BLOCK;
        var z = originZ + iz * BLOCK;
        var color = PASTELS[n % PASTELS.length];

        var tower = new THREE.Mesh(
          new THREE.BoxGeometry(w, h, d),
          new THREE.MeshLambertMaterial({
            map: facadeTexture(color, n % 4, Math.max(1, w / 9), Math.max(1, h / 12))
          })
        );
        tower.position.set(x, h / 2, z);
        tower.userData.kind = "building";
        tower.name = "building";
        scene.add(tower);

        var glass = new THREE.Mesh(
          new THREE.BoxGeometry(0.45, h * 0.62, d * 0.5),
          glassMat
        );
        glass.position.set(x - w / 2 - 0.15, h * 0.58, z);
        visualOnly(glass);
        scene.add(glass);

        var surfaceY = h + ROOF_T;
        var roof = new THREE.Mesh(
          new THREE.BoxGeometry(w + OVERHANG * 2, ROOF_T, d + OVERHANG * 2),
          new THREE.MeshLambertMaterial({
            map: roofTexture(n % 5, Math.max(1, (w + OVERHANG * 2) / 6), Math.max(1, (d + OVERHANG * 2) / 6))
          })
        );
        roof.position.set(x, h + ROOF_T / 2, z);
        roof.userData.kind = "roof";
        roof.userData.surfaceY = surfaceY;
        roof.name = "roof";
        scene.add(roof);

        buildings.push(tower);
        roofs.push(roof);
        respawnPoints.push(new THREE.Vector3(x, surfaceY + 0.2, z));
      }
    }

    var zPalm;
    for (zPalm = -96; zPalm <= 96; zPalm += 16) {
      var leanA = -0.14 - hash(zPalm + 2) * 0.1;
      var leanB = -0.1 - hash(zPalm + 9) * 0.12;
      addPalm(scene, -16, zPalm, 0.95 + hash(zPalm) * 0.35, leanA);
      addPalm(scene, -36, zPalm + 8, 0.85 + hash(zPalm + 4) * 0.4, leanB);
    }

    var umbrellaColors = [0xf25c78, 0xffd15c, 0x3ec6c6, 0xff8a5b, 0xc9a0ff];
    for (i = 0; i < umbrellaColors.length; i++) {
      addUmbrella(scene, -22, -70 + i * 34, umbrellaColors[i]);
    }

    return {
      buildings: buildings,
      roofs: roofs,
      oceanY: oceanY,
      respawnPoints: respawnPoints
    };
  }

  function worldCenter(mesh) {
    if (mesh.getWorldPosition) return mesh.getWorldPosition(new THREE.Vector3());
    return mesh.position.clone();
  }

  function boundsOf(mesh) {
    var c = worldCenter(mesh);
    var params = (mesh.geometry && mesh.geometry.parameters) || {};
    var sx = Math.abs(mesh.scale && mesh.scale.x) || 1;
    var sy = Math.abs(mesh.scale && mesh.scale.y) || 1;
    var sz = Math.abs(mesh.scale && mesh.scale.z) || 1;
    var w = params.width != null ? params.width : 1;
    var h = params.height != null ? params.height : 1;
    var d = params.depth != null ? params.depth : 1;
    return {
      minX: c.x - (w * sx) / 2,
      maxX: c.x + (w * sx) / 2,
      minY: c.y - (h * sy) / 2,
      maxY: c.y + (h * sy) / 2,
      minZ: c.z - (d * sz) / 2,
      maxZ: c.z + (d * sz) / 2
    };
  }

  function flatForward(forward) {
    var x = forward && forward.x ? forward.x : 0;
    var z = forward && forward.z ? forward.z : 0;
    var len = Math.sqrt(x * x + z * z);
    if (len < 1e-6) return { x: 0, z: -1 };
    return { x: x / len, z: z / len };
  }

  function standingOn(box, playerPos) {
    var inside =
      playerPos.x >= box.minX && playerPos.x <= box.maxX &&
      playerPos.z >= box.minZ && playerPos.z <= box.maxZ;
    var onLip =
      playerPos.y >= box.maxY - 1 &&
      playerPos.x >= box.minX - OVERHANG && playerPos.x <= box.maxX + OVERHANG &&
      playerPos.z >= box.minZ - OVERHANG && playerPos.z <= box.maxZ + OVERHANG;
    return inside || onLip;
  }

function pointAhead(box, playerPos, forward) {
  var y = clamp(playerPos.y + CitySwing.WEB_UP, box.minY + 1.5, box.maxY - 0.35);
  // Look a block or so ahead and stick the grab where that look hits the building.
  var reach = Math.min(CitySwing.SWING_RANGE * 0.4, 42);
  var x = clamp(playerPos.x + forward.x * reach, box.minX, box.maxX);
  var z = clamp(playerPos.z + forward.z * reach, box.minZ, box.maxZ);
  var dx = x - playerPos.x;
  var dz = z - playerPos.z;
  // Too close to swing: use the far lip so the line has room.
  if (dx * dx + dz * dz < MIN_ROPE * MIN_ROPE) {
    if (Math.abs(forward.x) >= Math.abs(forward.z)) {
      x = forward.x >= 0 ? box.maxX : box.minX;
      z = clamp(playerPos.z, box.minZ, box.maxZ);
    } else {
      z = forward.z >= 0 ? box.maxZ : box.minZ;
      x = clamp(playerPos.x, box.minX, box.maxX);
    }
  }
  return new THREE.Vector3(x, y, z);
}

  function tallPoint(box, playerPos, forward) {
    var cx = (box.minX + box.maxX) * 0.5;
    var cz = (box.minZ + box.maxZ) * 0.5;
    var x = forward.x >= 0 ? box.maxX : box.minX;
    var z = forward.z >= 0 ? box.maxZ : box.minZ;
    x = x * 0.72 + cx * 0.28;
    z = z * 0.72 + cz * 0.28;
    var dx = x - playerPos.x;
    var dz = z - playerPos.z;
    if (dx * dx + dz * dz < MIN_ROPE * MIN_ROPE) {
      x = forward.x >= 0 ? box.minX : box.maxX;
      z = forward.z >= 0 ? box.minZ : box.maxZ;
      x = x * 0.72 + cx * 0.28;
      z = z * 0.72 + cz * 0.28;
    }
    return new THREE.Vector3(x, box.maxY - 0.35, z);
  }

  function findSwingAnchor(playerPos, playerForward, buildings) {
    if (!buildings || !buildings.length || !playerPos) return null;

    var forward = flatForward(playerForward);
    var best = null;
    var bestScore = -Infinity;
    var nearOther = null;
    var nearOtherDist = Infinity;
    var nearAny = null;
    var nearAnyDist = Infinity;
    var i;

    for (i = 0; i < buildings.length; i++) {
      var mesh = buildings[i];
      if (!mesh || !mesh.geometry) continue;
      var box = boundsOf(mesh);
      var cx = (box.minX + box.maxX) * 0.5;
      var cz = (box.minZ + box.maxZ) * 0.5;
      var toX = cx - playerPos.x;
      var toZ = cz - playerPos.z;
      var centerDist = Math.sqrt(toX * toX + toZ * toZ);
      if (centerDist < nearAnyDist) {
        nearAnyDist = centerDist;
        nearAny = box;
      }

      var onIt = standingOn(box, playerPos);
      if (!onIt && centerDist < nearOtherDist) {
        nearOtherDist = centerDist;
        nearOther = box;
      }
      if (onIt) continue;

      var anchor = pointAhead(box, playerPos, forward);
      var dx = anchor.x - playerPos.x;
      var dz = anchor.z - playerPos.z;
      var dist = Math.sqrt(dx * dx + dz * dz);
      if (dist < 0.001) dist = 0.001;
      var facing = (dx / dist) * forward.x + (dz / dist) * forward.z;
      if (dist > CitySwing.SWING_RANGE || facing < -0.25) continue;

      // Ahead and nearby beats a tall building off to the side.
      var lateral = Math.abs(dx * forward.z - dz * forward.x);
      var score = facing * 420 - dist * 2.2 - lateral * 2;
      var rise = anchor.y - playerPos.y;
      if (rise > 2) score += Math.min(rise, CitySwing.WEB_UP) * 3;
      if (dist < MIN_ROPE) score -= 250;
      if (dist > 16 && dist < 56) score += 36;

      if (score > bestScore) {
        bestScore = score;
        best = anchor;
      }
    }

    if (best) return best;
    if (nearOther) return tallPoint(nearOther, playerPos, forward);
    if (nearAny) return tallPoint(nearAny, playerPos, forward);
    return null;
  }

  function capSpeed(velocity, rope) {
    var limit = MAX_SPEED;
    if (rope && rope > 0) {
      var spinLimit = MAX_SPIN * rope;
      if (spinLimit < limit) limit = spinLimit;
    }
    var speed = velocity.length();
    if (speed > limit && speed > 0) velocity.multiplyScalar(limit / speed);
    return velocity;
  }

  function swingStep(player, anchor, dt, holding) {
    var position = player.position.clone();
    var velocity = player.velocity ? player.velocity.clone() : new THREE.Vector3();
    var step = typeof dt === "number" && isFinite(dt) && dt > 0 ? dt : 0;
    if (step > MAX_DT) step = MAX_DT;

    if (!holding || !anchor) {
      capSpeed(velocity, 0);
      return { position: position, velocity: velocity, flung: true };
    }

    var offset = position.clone().sub(anchor);
    var rope = offset.length();
    if (rope < 1e-4) {
      offset = new THREE.Vector3(0, -MIN_ROPE, 0);
      rope = MIN_ROPE;
      position.copy(anchor).add(offset);
    }

    var radial = offset.clone().multiplyScalar(1 / rope);
    var gravity = new THREE.Vector3(0, -CitySwing.GRAVITY, 0);
    var gAlong = gravity.dot(radial);
    var tangent = gravity.clone().add(radial.clone().multiplyScalar(-gAlong));

    velocity.add(tangent.multiplyScalar(step));
    var radialSpeed = velocity.dot(radial);
    velocity.add(radial.clone().multiplyScalar(-radialSpeed));
    capSpeed(velocity, rope);

    position.add(velocity.clone().multiplyScalar(step));

    var next = position.clone().sub(anchor);
    var nextLen = next.length();
    if (nextLen < 1e-4) next.set(0, -rope, 0);
    else next.multiplyScalar(rope / nextLen);
    position.copy(anchor).add(next);

    radial = next.clone().multiplyScalar(1 / rope);
    radialSpeed = velocity.dot(radial);
    velocity.add(radial.clone().multiplyScalar(-radialSpeed));
    capSpeed(velocity, rope);

    return { position: position, velocity: velocity, flung: false };
  }

  CitySwing.buildCity = buildCity;
  CitySwing.findSwingAnchor = findSwingAnchor;
  CitySwing.swingStep = swingStep;
  window.CitySwing = CitySwing;
})();
