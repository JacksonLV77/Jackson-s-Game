/*
 * Free-fly camera for the Crime City map maker.
 * Contract: window.MapMakerCamera
 * boot(camera), begin(), step(dt, input) -> {place, del, prev, next},
 * focus(), aim(), pick(root), ghost(mesh, type)
 * Keyboard and touch come in through input. Sticks, triggers, and bumpers
 * are read here so play-mode gamepad mapping stays put.
 */
(function () {
  'use strict';

  var T = window.THREE;
  var camera = null;
  var cam = { x: 4128, y: 28, z: 4152, yaw: Math.PI, pitch: -0.7 };
  var padPrev = {};
  var active = false;

  function boot(next) { camera = next; }

  function begin(at) {
    if (at && isFinite(at.x) && isFinite(at.z)) {
      cam.x = at.x;
      cam.y = at.y || 64;
      cam.z = at.z;
      cam.yaw = at.yaw != null ? at.yaw : 0.35;
      cam.pitch = -0.95;
    } else {
      var origin = window.MapMakerPalette ? window.MapMakerPalette.origin : { x: 4000, z: 4000, cell: 16, grid: 16 };
      var span = origin.cell * origin.grid;
      cam.x = origin.x + span / 2;
      cam.y = 28;
      cam.z = origin.z + span / 2 + 24;
      cam.yaw = Math.PI;
      cam.pitch = -0.7;
    }
    active = true;
    apply();
  }

  function end() { active = false; }

  function apply() {
    if (!camera) return;
    var cp = Math.cos(cam.pitch);
    camera.position.set(cam.x, cam.y, cam.z);
    camera.up.set(0, 1, 0);
    camera.lookAt(cam.x + Math.sin(cam.yaw) * cp, cam.y + Math.sin(cam.pitch), cam.z + Math.cos(cam.yaw) * cp);
    camera.updateMatrixWorld(true);
  }

  function readPad() {
    var out = { x: 0, y: 0, look: 0, lookY: 0, up: 0, down: 0, place: false, del: false, prev: false, next: false };
    var list = [];
    try { list = (navigator.getGamepads && navigator.getGamepads()) || []; } catch (err) { list = []; }
    var pad = null;
    var i;
    for (i = 0; i < list.length; i++) if (list[i] && list[i].connected) { pad = list[i]; break; }
    if (!pad) return out;
    function axis(n) {
      var v = pad.axes && pad.axes[n] ? pad.axes[n] : 0;
      return Math.abs(v) < 0.28 ? 0 : v;
    }
    function pressed(n) {
      var b = pad.buttons && pad.buttons[n];
      return !!(b && (b.pressed || b.value > 0.45));
    }
    function edge(n) {
      var now = pressed(n);
      var was = !!padPrev[n];
      padPrev[n] = now;
      return now && !was;
    }
    out.x = axis(0);
    out.y = axis(1);
    out.look = axis(2);
    out.lookY = axis(3);
    if (pressed(0)) out.up = 1;
    if (pressed(1)) out.down = 1;
    out.place = edge(7);
    out.del = edge(6);
    out.prev = edge(4);
    out.next = edge(5);
    return out;
  }

  function step(dt, input) {
    input = input || {};
    var pad = readPad();
    var strafe = (input.strafe || 0) - pad.x;
    var forward = (input.forward || 0) + (-pad.y);
    var vertical = (input.up || 0) + pad.up - pad.down;
    if (strafe > 1) strafe = 1;
    if (strafe < -1) strafe = -1;
    if (forward > 1) forward = 1;
    if (forward < -1) forward = -1;
    cam.yaw -= (input.lookX || 0) * 0.0045;
    cam.yaw -= pad.look * dt * 1.8;
    cam.pitch -= (input.lookY || 0) * 0.0035;
    cam.pitch -= pad.lookY * dt * 1.4;
    if (cam.pitch < -1.25) cam.pitch = -1.25;
    if (cam.pitch > 1.15) cam.pitch = 1.15;
    var fx = Math.sin(cam.yaw);
    var fz = Math.cos(cam.yaw);
    var rx = Math.cos(cam.yaw);
    var rz = -Math.sin(cam.yaw);
    cam.x += (fx * forward + rx * strafe) * 26 * dt;
    cam.z += (fz * forward + rz * strafe) * 26 * dt;
    cam.y += vertical * 16 * dt;
    if (cam.y < 1.2) cam.y = 1.2;
    if (cam.y > 80) cam.y = 80;
    apply();
    return { place: pad.place, del: pad.del, prev: pad.prev, next: pad.next };
  }

  function aim() {
    if (!camera) return null;
    camera.updateMatrixWorld(true);
    var ray = new T.Raycaster();
    ray.setFromCamera(new T.Vector2(0, 0), camera);
    var hit = new T.Vector3();
    if (!ray.ray.intersectPlane(new T.Plane(new T.Vector3(0, 1, 0), 0), hit)) return null;
    return { x: hit.x, z: hit.z };
  }

  function pick(root) {
    if (!camera || !root) return 0;
    camera.updateMatrixWorld(true);
    var ray = new T.Raycaster();
    ray.setFromCamera(new T.Vector2(0, 0), camera);
    var hits = ray.intersectObjects(root.children, true);
    var i;
    for (i = 0; i < hits.length; i++) {
      var node = hits[i].object;
      if (hits[i].instanceId != null && node.userData && node.userData.ids) {
        return node.userData.ids[hits[i].instanceId] || 0;
      }
      while (node) {
        if (node.userData && node.userData.oid) return node.userData.oid;
        node = node.parent;
      }
    }
    return 0;
  }

  function ghost(mesh, type) {
    if (!mesh) return;
    var hit = aim();
    var palette = window.MapMakerPalette;
    if (!hit || !palette) {
      mesh.visible = false;
      return;
    }
    var spot = palette.snap(type, hit.x, hit.z);
    mesh.visible = true;
    mesh.position.set(spot.x, 1.2, spot.z);
    if (mesh.material && mesh.material.color) mesh.material.color.setHex(palette.defaultColor(type));
  }

  window.MapMakerCamera = {
    boot: boot,
    begin: begin,
    end: end,
    step: step,
    focus: function () {
      if (!active) return null;
      return { x: cam.x, z: cam.z, yaw: cam.yaw };
    },
    aim: aim,
    pick: pick,
    ghost: ghost
  };
})();
