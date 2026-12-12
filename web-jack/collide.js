/*
 * CityCollide — solid building walls for the Web Jack city.
 * Classic script. Load after three.js if meshes use world matrices.
 * Sets window.CityCollide. No imports.
 *
 * collide(playerPos, radius, buildings) -> playerPos
 *   playerPos   Feet position {x, y, z}. A THREE.Vector3 is fine.
 *               x and z are written when the body is inside a wall.
 *               y is only read, so a landing or a swing keeps its height.
 *   radius      Horizontal body radius in world units. The disk around
 *               (x, z) is pushed until it no longer overlaps a solid
 *               footprint. Missing or negative becomes 0.
 *   buildings   The buildings array from CitySwing.buildCity. Each entry
 *               is a box mesh: geometry.parameters width, height, depth,
 *               centered on the mesh position (scale included).
 *
 * A building is solid only inside its box (x/z footprint and height).
 * Feet on or above the top are a rooftop or open sky and are not moved.
 * Feet below the box are open air (a web swing under a high volume)
 * and are not moved. A short dip into the top of a tower, while the
 * player is still over that footprint, is left in place so one falling
 * frame cannot shove a landing off the pad. A sideways overlap is
 * pushed out on x/z even near the top of the wall.
 */
(function () {
  "use strict";

  // Deepest a landing may sink into the tower top and still be left for
  // the roof snap. Side hits are resolved whenever the center is outside
  // the footprint, so this does not open a hole in the wall.
  var LANDING_SINK = 3.5;
  var SKIN = 0.0001;

  function finite(n, fallback) {
    return typeof n === "number" && isFinite(n) ? n : fallback;
  }

  function worldCenter(mesh) {
    var p = mesh.position || {};
    var local = {
      x: finite(p.x, 0),
      y: finite(p.y, 0),
      z: finite(p.z, 0)
    };
    if (typeof mesh.getWorldPosition !== "function") return local;
    if (typeof THREE === "undefined" || typeof THREE.Vector3 !== "function") return local;
    try {
      var w = mesh.getWorldPosition(new THREE.Vector3());
      if (w && isFinite(w.x) && isFinite(w.y) && isFinite(w.z)) return w;
    } catch (err) {
      return local;
    }
    return local;
  }

  function boundsOf(mesh) {
    if (!mesh || !mesh.geometry || !mesh.geometry.parameters) return null;
    if (mesh.userData && mesh.userData.decorative) return null;
    var params = mesh.geometry.parameters;
    if (params.width == null || params.height == null || params.depth == null) return null;
    var c = worldCenter(mesh);
    var scale = mesh.scale || {};
    var sx = Math.abs(finite(scale.x, 1));
    var sy = Math.abs(finite(scale.y, 1));
    var sz = Math.abs(finite(scale.z, 1));
    var hw = (params.width * sx) / 2;
    var hh = (params.height * sy) / 2;
    var hd = (params.depth * sz) / 2;
    return {
      minX: c.x - hw,
      maxX: c.x + hw,
      minY: c.y - hh,
      maxY: c.y + hh,
      minZ: c.z - hd,
      maxZ: c.z + hd
    };
  }

  function clamp(v, a, b) {
    if (v < a) return a;
    if (v > b) return b;
    return v;
  }

  // Move the disk at (px, pz) out of the footprint. Null when it already clears.
  function separate(px, pz, radius, box) {
    var cx = clamp(px, box.minX, box.maxX);
    var cz = clamp(pz, box.minZ, box.maxZ);
    var dx = px - cx;
    var dz = pz - cz;
    var distSq = dx * dx + dz * dz;
    var reach = radius + SKIN;

    if (distSq > 1e-12) {
      if (distSq >= radius * radius) return null;
      var dist = Math.sqrt(distSq);
      var push = (reach - dist) / dist;
      return { x: px + dx * push, z: pz + dz * push };
    }

    var left = px - box.minX;
    var right = box.maxX - px;
    var front = pz - box.minZ;
    var back = box.maxZ - pz;
    var minPen = left;
    var axis = "left";
    if (right < minPen) {
      minPen = right;
      axis = "right";
    }
    if (front < minPen) {
      minPen = front;
      axis = "front";
    }
    if (back < minPen) {
      axis = "back";
    }
    if (axis === "left") return { x: box.minX - reach, z: pz };
    if (axis === "right") return { x: box.maxX + reach, z: pz };
    if (axis === "front") return { x: px, z: box.minZ - reach };
    return { x: px, z: box.maxZ + reach };
  }

  function overlapsHeight(py, box) {
    if (py >= box.maxY) return false;
    if (py < box.minY) return false;
    return true;
  }

  function collide(playerPos, radius, buildings) {
    if (!playerPos) return playerPos;
    if (!isFinite(playerPos.x) || !isFinite(playerPos.z)) return playerPos;
    if (!buildings || !buildings.length) return playerPos;

    var r = finite(radius, 0);
    if (r < 0) r = -r;
    var px = playerPos.x;
    var py = finite(playerPos.y, 0);
    var pz = playerPos.z;
    var pass;
    var i;

    for (pass = 0; pass < 4; pass++) {
      var moved = false;
      for (i = 0; i < buildings.length; i++) {
        var box = boundsOf(buildings[i]);
        if (!box) continue;
        if (!overlapsHeight(py, box)) continue;

        var overFootprint =
          px >= box.minX && px <= box.maxX &&
          pz >= box.minZ && pz <= box.maxZ;
        if (overFootprint && py >= box.maxY - LANDING_SINK) continue;

        var next = separate(px, pz, r, box);
        if (!next) continue;
        if (next.x !== px || next.z !== pz) moved = true;
        px = next.x;
        pz = next.z;
      }
      if (!moved) break;
    }

    playerPos.x = px;
    playerPos.z = pz;
    return playerPos;
  }

  window.CityCollide = {
    collide: collide
  };
})();
