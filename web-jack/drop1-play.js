/*
 * Drop 1 play: spray tags, recruit homies, turf, BMX hop, nitro, shops.
 * Classic script. Public API: window.Drop1Play
 */
(function () {
  'use strict';

  var T = window.THREE;
  var scene = null;
  var world = null;
  var tags = [];
  var homies = [];
  var hop = 0;
  var nitro = 0;
  var sprayCd = 0;
  var turf = {
    grove: 0.72,
    downtown: 0.28,
    strip: 0.4,
    beach: 0.5
  };

  function load() {
    try {
      var raw = localStorage.getItem('crimeCityDrop1');
      if (!raw) return;
      var data = JSON.parse(raw);
      if (data && data.turf) turf = data.turf;
    } catch (err) {}
  }

  function save() {
    try { localStorage.setItem('crimeCityDrop1', JSON.stringify({ turf: turf })); } catch (err) {}
  }

  function tagMesh(x, z, color) {
    var c = document.createElement('canvas');
    c.width = 128;
    c.height = 64;
    var g = c.getContext('2d');
    g.fillStyle = color;
    g.font = '900 28px sans-serif';
    g.fillText(color === '#3ddc6a' ? 'GROVE' : 'VIOLET', 8, 42);
    var tex = new T.CanvasTexture(c);
    var mesh = new T.Mesh(
      new T.PlaneGeometry(1.8, 0.9),
      new T.MeshBasicMaterial({ map: tex, transparent: true })
    );
    mesh.position.set(x, 1.4, z);
    scene.add(mesh);
    return mesh;
  }

  function seedTags() {
    var spots = [
      [18 + 7.2 * 34, -68 + 5.2 * 34, '#c45cff'],
      [18 + 6.4 * 34, -68 + 6.1 * 34, '#c45cff'],
      [18 + 5.6 * 34, -68 + 4.4 * 34, '#c45cff'],
      [18 + 3.2 * 34, -68 + 1.2 * 34, '#3ddc6a']
    ];
    var i;
    for (i = 0; i < spots.length; i++) {
      tags.push({
        x: spots[i][0],
        z: spots[i][1],
        color: spots[i][2],
        mesh: tagMesh(spots[i][0], spots[i][1], spots[i][2]),
        grove: spots[i][2] === '#3ddc6a'
      });
    }
  }

  function makeHomie(x, z) {
    var g = new T.Group();
    function part(w, h, d, col, y) {
      var m = new T.Mesh(new T.BoxGeometry(w, h, d), new T.MeshLambertMaterial({ color: col }));
      m.position.y = y;
      g.add(m);
    }
    part(0.48, 0.52, 0.26, 0x1f8a4c, 1.26);
    part(0.26, 0.24, 0.24, 0x5a3828, 1.68);
    part(0.38, 0.42, 0.2, 0x1a1a1a, 0.7);
    g.position.set(x, 0.22, z);
    scene.add(g);
    return { group: g, following: false, homeX: x, homeZ: z };
  }

  function seedHomies() {
    var spots = [
      [18 + 3.15 * 34, -68 + 1.15 * 34],
      [18 + 2.7 * 34, -68 + 1.55 * 34],
      [18 + 3.55 * 34, -68 + 0.7 * 34]
    ];
    var i;
    for (i = 0; i < spots.length; i++) homies.push(makeHomie(spots[i][0], spots[i][1]));
  }

  function boot(nextScene, nextWorld) {
    scene = nextScene;
    world = nextWorld;
    load();
    seedTags();
    seedHomies();
  }

  function nearestTag(x, z) {
    var best = null;
    var bestD = 9;
    var i;
    for (i = 0; i < tags.length; i++) {
      var dx = tags[i].x - x;
      var dz = tags[i].z - z;
      var d = dx * dx + dz * dz;
      if (d < bestD) { bestD = d; best = tags[i]; }
    }
    return best;
  }

  function nearestHomie(x, z) {
    var best = null;
    var bestD = 10;
    var i;
    for (i = 0; i < homies.length; i++) {
      var dx = homies[i].group.position.x - x;
      var dz = homies[i].group.position.z - z;
      var d = dx * dx + dz * dz;
      if (d < bestD) { bestD = d; best = homies[i]; }
    }
    return best;
  }

  function prompt(x, z) {
    var tag = nearestTag(x, z);
    if (tag && !tag.grove) return 'E — Spray over the purple tag';
    var pal = nearestHomie(x, z);
    if (pal && !pal.following) return 'E — Recruit Grove homie';
    return '';
  }

  function use(x, z, api) {
    if (sprayCd > 0) return false;
    var tag = nearestTag(x, z);
    if (tag && !tag.grove) {
      tag.grove = true;
      tag.color = '#3ddc6a';
      scene.remove(tag.mesh);
      tag.mesh = tagMesh(tag.x, tag.z, '#3ddc6a');
      turf.grove = Math.min(1, turf.grove + 0.08);
      turf.downtown = Math.max(0, turf.downtown - 0.05);
      save();
      sprayCd = 0.6;
      if (api && api.popup) api.popup('Grove tag. Turf is turning green.', '#3ddc6a');
      if (window.CityLife && window.CityLife.payIn) window.CityLife.payIn(40);
      return true;
    }
    var pal = nearestHomie(x, z);
    if (pal && !pal.following) {
      pal.following = true;
      sprayCd = 0.4;
      if (api && api.popup) api.popup('Homie rides with you.', '#8fd18a');
      return true;
    }
    return false;
  }

  function step(dt, api) {
    sprayCd = Math.max(0, sprayCd - dt);
    hop = Math.max(0, hop - dt);
    nitro = Math.max(0, nitro - dt);
    var i;
    var px = api && api.x;
    var pz = api && api.z;
    for (i = 0; i < homies.length; i++) {
      var h = homies[i];
      var tx = h.following ? px - 1.6 - i * 0.4 : h.homeX;
      var tz = h.following ? pz + 1.2 : h.homeZ;
      var dx = tx - h.group.position.x;
      var dz = tz - h.group.position.z;
      var len = Math.sqrt(dx * dx + dz * dz) || 1;
      if (len > 0.4) {
        h.group.position.x += dx / len * (h.following ? 7.4 : 1.2) * dt;
        h.group.position.z += dz / len * (h.following ? 7.4 : 1.2) * dt;
        h.group.rotation.y = Math.atan2(dx, dz);
      }
    }
    if (api && api.fire && api.homieFight) {
      for (i = 0; i < homies.length; i++) {
        if (homies[i].following) api.homieFight(homies[i].group.position.x, homies[i].group.position.z);
      }
    }
  }

  function bunnyHop() {
    hop = 0.42;
    return hop;
  }

  function hopY() {
    return hop > 0 ? Math.sin((0.42 - hop) / 0.42 * Math.PI) * 0.85 : 0;
  }

  function fireNitro() {
    nitro = 1.4;
  }

  function nitroOn() {
    return nitro > 0;
  }

  function mapTint(district) {
    if (district === 'grove') return turf.grove >= 0.55 ? 'rgba(46, 196, 92, 0.72)' : 'rgba(168, 72, 230, 0.62)';
    var g = turf[district];
    if (g != null && g >= 0.55) return 'rgba(46, 196, 92, 0.62)';
    return 'rgba(168, 72, 230, 0.62)';
  }

  function turfState() {
    return turf;
  }

  window.Drop1Play = {
    boot: boot,
    step: step,
    prompt: prompt,
    use: use,
    bunnyHop: bunnyHop,
    hopY: hopY,
    fireNitro: fireNitro,
    nitroOn: nitroOn,
    mapTint: mapTint,
    turf: turfState,
    homies: function () { return homies; },
    driving: function () { return !!window.__crimeDriving; }
  };
})();
