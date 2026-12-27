/*
 * Round heading-up radar, north-up city map, and road GPS.
 * Classic script. Public API: window.CityMap
 */
(function () {
  'use strict';

  var OX = 18;
  var OZ = -68;
  var CELL = 34;
  var N = 9;
  var bounds = { minX: 8, maxX: 334, minZ: -78, maxZ: 248 };
  var blocks = [];
  var labels = [];
  var base = null;
  var waypoint = null;
  var cursor = { x: 0, z: 0 };
  var savedView = null;
  var graph = null;
  var LABEL = {
    beach: 'Beach',
    hills: 'Hills',
    harbor: 'Harbor',
    industrial: 'Industrial',
    downtown: 'Downtown',
    strip: 'The Strip',
    grove: 'Grove Street',
    neighborhood: 'Neighborhood'
  };

  function roadX(i) { return OX + i * CELL; }
  function roadZ(j) { return OZ + j * CELL; }

  function init(nextBounds, nextBlocks) {
    bounds = nextBounds;
    blocks = nextBlocks || [];
    labels = labelSpots(blocks);
    base = document.createElement('canvas');
    base.width = 512;
    base.height = 512;
    paintBase(base.getContext('2d'));
    cursor.x = (bounds.minX + bounds.maxX) / 2;
    cursor.z = (bounds.minZ + bounds.maxZ) / 2;
  }

  function labelSpots(list) {
    var groups = {};
    var i;
    for (i = 0; i < list.length; i++) {
      var name = list[i].district || 'neighborhood';
      if (!groups[name]) groups[name] = [];
      groups[name].push(list[i]);
    }
    var spots = [];
    var key;
    for (key in groups) {
      if (!groups.hasOwnProperty(key)) continue;
      var pack = groups[key];
      var ax = 0;
      var az = 0;
      for (i = 0; i < pack.length; i++) { ax += pack[i].x; az += pack[i].z; }
      ax /= pack.length;
      az /= pack.length;
      var best = pack[0];
      var bestD = 1e9;
      for (i = 0; i < pack.length; i++) {
        var dx = pack[i].x - ax;
        var dz = pack[i].z - az;
        var d = dx * dx + dz * dz;
        if (d < bestD) { bestD = d; best = pack[i]; }
      }
      spots.push({ name: LABEL[key] || key, x: best.x, z: best.z });
    }
    return spots;
  }

  var DISTRICT_FILL = {
    beach: '#d9c39a', hills: '#3d8f4a', grove: '#7ea36e', downtown: '#6d675f',
    strip: '#c4a574', industrial: '#5c5c62', harbor: '#4a6a78', neighborhood: '#8d877c'
  };

  function paintRoads(g, project, thick, lane) {
    var i;
    g.lineCap = 'butt';
    g.strokeStyle = '#2a3038';
    g.lineWidth = thick;
    for (i = 0; i <= N; i++) {
      var hz = project(roadX(0), roadZ(i));
      var he = project(roadX(N), roadZ(i));
      g.beginPath();
      g.moveTo(hz.x, hz.y);
      g.lineTo(he.x, he.y);
      g.stroke();
      var vx = project(roadX(i), roadZ(N));
      var vb = project(roadX(i), roadZ(0));
      g.beginPath();
      g.moveTo(vx.x, vx.y);
      g.lineTo(vb.x, vb.y);
      g.stroke();
    }
    if (!lane) return;
    g.strokeStyle = 'rgba(243, 211, 107, 0.55)';
    g.lineWidth = Math.max(1, thick * 0.12);
    g.setLineDash([Math.max(4, thick * 0.7), Math.max(3, thick * 0.45)]);
    for (i = 0; i <= N; i++) {
      var hz2 = project(roadX(0), roadZ(i));
      var he2 = project(roadX(N), roadZ(i));
      g.beginPath();
      g.moveTo(hz2.x, hz2.y);
      g.lineTo(he2.x, he2.y);
      g.stroke();
      var vx2 = project(roadX(i), roadZ(N));
      var vb2 = project(roadX(i), roadZ(0));
      g.beginPath();
      g.moveTo(vx2.x, vx2.y);
      g.lineTo(vb2.x, vb2.y);
      g.stroke();
    }
    g.setLineDash([]);
  }

  function paintBase(g) {
    var w = base.width;
    var h = base.height;
    g.fillStyle = '#243028';
    g.fillRect(0, 0, w, h);
    var i;
    for (i = 0; i < blocks.length; i++) {
      var block = blocks[i];
      var a = worldToBase(block.x - CELL / 2, block.z + CELL / 2, w, h);
      var c = worldToBase(block.x + CELL / 2, block.z - CELL / 2, w, h);
      var x = Math.min(a.x, c.x);
      var y = Math.min(a.y, c.y);
      var bw = Math.abs(c.x - a.x);
      var bh = Math.abs(c.y - a.y);
      g.fillStyle = DISTRICT_FILL[block.district] || '#8d877c';
      g.fillRect(x, y, bw + 0.6, bh + 0.6);
    }
    for (i = 0; i < blocks.length; i++) {
      var lot = blocks[i];
      var la = worldToBase(lot.x - lot.w / 2, lot.z + lot.d / 2, w, h);
      var lc = worldToBase(lot.x + lot.w / 2, lot.z - lot.d / 2, w, h);
      var lx = Math.min(la.x, lc.x);
      var ly = Math.min(la.y, lc.y);
      var lw = Math.abs(lc.x - la.x);
      var lh = Math.abs(lc.y - la.y);
      g.fillStyle = 'rgba(28, 34, 40, 0.22)';
      g.fillRect(lx + lw * 0.16, ly + lh * 0.16, lw * 0.3, lh * 0.28);
      g.fillRect(lx + lw * 0.54, ly + lh * 0.2, lw * 0.28, lh * 0.3);
      g.fillRect(lx + lw * 0.22, ly + lh * 0.56, lw * 0.52, lh * 0.24);
    }
    paintRoads(g, function (x, z) { return worldToBase(x, z, w, h); }, Math.max(4, Math.abs(worldToBase(0, 0, w, h).y - worldToBase(0, 5.4, w, h).y)), true);
  }

  function worldToBase(x, z, w, h) {
    // +X is west: the player's left while facing +Z. North stays up.
    return {
      x: (bounds.maxX - x) / (bounds.maxX - bounds.minX) * w,
      y: (1 - (z - bounds.minZ) / (bounds.maxZ - bounds.minZ)) * h
    };
  }

  function fullLayout(w, h) {
    var pad = Math.round(Math.min(w, h) * 0.03);
    var spanX = bounds.maxX - bounds.minX;
    var spanZ = bounds.maxZ - bounds.minZ;
    var scale = Math.min((w - pad * 2) / spanX, (h - pad * 2) / spanZ);
    return {
      scale: scale,
      ox: (w - spanX * scale) / 2,
      oy: (h - spanZ * scale) / 2
    };
  }

  function fullPoint(layout, x, z) {
    return {
      x: layout.ox + (bounds.maxX - x) * layout.scale,
      y: layout.oy + (bounds.maxZ - z) * layout.scale
    };
  }

  function pointerWorld(canvas, clientX, clientY) {
    var rect = canvas.getBoundingClientRect();
    var u = ((clientX - rect.left) / Math.max(1, rect.width)) * canvas.width;
    var v = ((clientY - rect.top) / Math.max(1, rect.height)) * canvas.height;
    var layout = fullLayout(canvas.width, canvas.height);
    var x = bounds.maxX - (u - layout.ox) / layout.scale;
    var z = bounds.maxZ - (v - layout.oy) / layout.scale;
    if (x < bounds.minX) x = bounds.minX;
    if (x > bounds.maxX) x = bounds.maxX;
    if (z < bounds.minZ) z = bounds.minZ;
    if (z > bounds.maxZ) z = bounds.maxZ;
    return { x: x, z: z };
  }

  function nearestOnSegment(px, pz, ax, az, bx, bz) {
    var dx = bx - ax;
    var dz = bz - az;
    var len2 = dx * dx + dz * dz || 1;
    var t = ((px - ax) * dx + (pz - az) * dz) / len2;
    if (t < 0) t = 0;
    if (t > 1) t = 1;
    var x = ax + dx * t;
    var z = az + dz * t;
    var ex = px - x;
    var ez = pz - z;
    return { x: x, z: z, d: ex * ex + ez * ez };
  }

  function nearestRoad(px, pz) {
    var best = null;
    var i;
    var j;
    for (j = 0; j <= N; j++) {
      var hit = nearestOnSegment(px, pz, roadX(0), roadZ(j), roadX(N), roadZ(j));
      var ix = (hit.x - OX) / CELL;
      hit.horiz = true;
      hit.line = j;
      hit.a = { i: clampNode(Math.floor(ix + 1e-4)), j: j };
      hit.b = { i: clampNode(Math.ceil(ix - 1e-4)), j: j };
      if (!best || hit.d < best.d) best = hit;
    }
    for (i = 0; i <= N; i++) {
      var vhit = nearestOnSegment(px, pz, roadX(i), roadZ(0), roadX(i), roadZ(N));
      var iz = (vhit.z - OZ) / CELL;
      vhit.horiz = false;
      vhit.line = i;
      vhit.a = { i: i, j: clampNode(Math.floor(iz + 1e-4)) };
      vhit.b = { i: i, j: clampNode(Math.ceil(iz - 1e-4)) };
      if (!best || vhit.d < best.d) best = vhit;
    }
    return best;
  }

  function clampNode(n) {
    if (n < 0) return 0;
    if (n > N) return N;
    return n;
  }

  function astar(si, sj, gi, gj) {
    if (si === gi && sj === gj) return [{ i: si, j: sj }];
    var start = si + ',' + sj;
    var goal = gi + ',' + gj;
    var open = [start];
    var gscore = {};
    var prev = {};
    gscore[start] = 0;
    var guard = 0;
    while (open.length && guard < 400) {
      guard += 1;
      var bi = 0;
      var bf = 1e9;
      var k;
      for (k = 0; k < open.length; k++) {
        var parts = open[k].split(',');
        var f = gscore[open[k]] + Math.abs(+parts[0] - gi) + Math.abs(+parts[1] - gj);
        if (f < bf) { bf = f; bi = k; }
      }
      var cur = open.splice(bi, 1)[0];
      if (cur === goal) {
        var path = [];
        var walk = cur;
        while (walk) {
          var p = walk.split(',');
          path.push({ i: +p[0], j: +p[1] });
          walk = prev[walk];
        }
        path.reverse();
        return path;
      }
      var cp = cur.split(',');
      var ci = +cp[0];
      var cj = +cp[1];
      var neigh = [[ci + 1, cj], [ci - 1, cj], [ci, cj + 1], [ci, cj - 1]];
      var n;
      for (n = 0; n < 4; n++) {
        var ni = neigh[n][0];
        var nj = neigh[n][1];
        if (ni < 0 || nj < 0 || ni > N || nj > N) continue;
        var nk = ni + ',' + nj;
        var ng = gscore[cur] + 1;
        if (gscore[nk] == null || ng < gscore[nk]) {
          gscore[nk] = ng;
          prev[nk] = cur;
          if (open.indexOf(nk) < 0) open.push(nk);
        }
      }
    }
    return [{ i: si, j: sj }, { i: gi, j: gj }];
  }

  function nodePoint(node) {
    return { x: roadX(node.i), z: roadZ(node.j) };
  }

  function buildGraph(roads) {
    var nodes = [];
    var links = [];
    var i;
    var j;
    for (i = 0; i < roads.length; i++) {
      nodes.push({ x: roads[i].x, z: roads[i].z, mask: roads[i].mask || 15 });
      links.push([]);
    }
    for (i = 0; i < nodes.length; i++) {
      for (j = i + 1; j < nodes.length; j++) {
        var dx = nodes[j].x - nodes[i].x;
        var dz = nodes[j].z - nodes[i].z;
        var near = dx * dx + dz * dz;
        var open = false;
        if (near > 0.25 && near < 196) open = true;
        else if (Math.abs(dx) < 4 && dz > 12 && dz < 22) open = (nodes[i].mask & 1) && (nodes[j].mask & 4);
        else if (Math.abs(dx) < 4 && dz < -12 && dz > -22) open = (nodes[i].mask & 4) && (nodes[j].mask & 1);
        else if (Math.abs(dz) < 4 && dx > 12 && dx < 22) open = (nodes[i].mask & 2) && (nodes[j].mask & 8);
        else if (Math.abs(dz) < 4 && dx < -12 && dx > -22) open = (nodes[i].mask & 8) && (nodes[j].mask & 2);
        else if (Math.abs(dx) < 6 && dz > 28 && dz < 42) open = (nodes[i].mask & 1) && (nodes[j].mask & 4);
        else if (Math.abs(dx) < 6 && dz < -28 && dz > -42) open = (nodes[i].mask & 4) && (nodes[j].mask & 1);
        else if (Math.abs(dz) < 6 && dx > 28 && dx < 42) open = (nodes[i].mask & 2) && (nodes[j].mask & 8);
        else if (Math.abs(dz) < 6 && dx < -28 && dx > -42) open = (nodes[i].mask & 8) && (nodes[j].mask & 2);
        if (open) {
          links[i].push(j);
          links[j].push(i);
        }
      }
    }
    return { nodes: nodes, links: links };
  }

  function routeGraph(px, pz, wx, wz) {
    if (!graph.nodes.length) return [{ x: px, z: pz }, { x: wx, z: wz }];
    function nearest(x, z) {
      var best = 0;
      var bestD = 1e12;
      var n;
      for (n = 0; n < graph.nodes.length; n++) {
        var ddx = graph.nodes[n].x - x;
        var ddz = graph.nodes[n].z - z;
        var d = ddx * ddx + ddz * ddz;
        if (d < bestD) { bestD = d; best = n; }
      }
      return best;
    }
    var start = nearest(px, pz);
    var goal = nearest(wx, wz);
    if (start === goal) {
      return dedupe([
        { x: px, z: pz },
        { x: graph.nodes[start].x, z: graph.nodes[start].z },
        { x: wx, z: wz }
      ]);
    }
    var prev = {};
    var gscore = {};
    var open = [start];
    gscore[start] = 0;
    prev[start] = -1;
    var guard = 0;
    while (open.length && guard < 4000) {
      guard += 1;
      var bi = 0;
      var bk = open[0];
      var bcost = gscore[bk];
      var n;
      for (n = 1; n < open.length; n++) {
        if (gscore[open[n]] < bcost) { bcost = gscore[open[n]]; bi = n; bk = open[n]; }
      }
      open.splice(bi, 1);
      if (bk === goal) break;
      var nbrs = graph.links[bk];
      for (n = 0; n < nbrs.length; n++) {
        var nk = nbrs[n];
        var ng = gscore[bk] + 1;
        if (gscore[nk] == null || ng < gscore[nk]) {
          gscore[nk] = ng;
          prev[nk] = bk;
          if (open.indexOf(nk) < 0) open.push(nk);
        }
      }
    }
    if (prev[goal] == null) return [{ x: px, z: pz }, { x: wx, z: wz }];
    var chain = [];
    var cur = goal;
    var safety = 0;
    while (cur != null && cur >= 0 && safety < 500) {
      chain.push(graph.nodes[cur]);
      cur = prev[cur];
      safety += 1;
    }
    chain.reverse();
    var pts = [{ x: px, z: pz }];
    for (n = 0; n < chain.length; n++) pts.push({ x: chain[n].x, z: chain[n].z });
    pts.push({ x: wx, z: wz });
    return dedupe(pts);
  }

  function route(px, pz, wx, wz) {
    if (graph) return routeGraph(px, pz, wx, wz);
    var a = nearestRoad(px, pz);
    var b = nearestRoad(wx, wz);
    var pts = [{ x: a.x, z: a.z }];
    var same = a.horiz === b.horiz && a.line === b.line;
    if (!same) {
      var pairs = [[a.a, b.a], [a.a, b.b], [a.b, b.a], [a.b, b.b]];
      var best = null;
      var bestCost = 1e9;
      var p;
      for (p = 0; p < pairs.length; p++) {
        var path = astar(pairs[p][0].i, pairs[p][0].j, pairs[p][1].i, pairs[p][1].j);
        var start = nodePoint(path[0]);
        var end = nodePoint(path[path.length - 1]);
        var cost = path.length + Math.hypot(a.x - start.x, a.z - start.z) + Math.hypot(b.x - end.x, b.z - end.z);
        if (cost < bestCost) { bestCost = cost; best = path; }
      }
      var n;
      for (n = 0; n < best.length; n++) pts.push(nodePoint(best[n]));
    }
    pts.push({ x: b.x, z: b.z });
    if (Math.hypot(b.x - wx, b.z - wz) > 2) pts.push({ x: wx, z: wz });
    return dedupe(pts);
  }

  function dedupe(pts) {
    var out = [];
    var i;
    for (i = 0; i < pts.length; i++) {
      if (!out.length || Math.hypot(out[out.length - 1].x - pts[i].x, out[out.length - 1].z - pts[i].z) > 0.4) out.push(pts[i]);
    }
    return out;
  }

  function toggle(x, z) {
    if (waypoint && Math.hypot(waypoint.x - x, waypoint.z - z) < 16) {
      waypoint = null;
      return;
    }
    waypoint = { x: x, z: z };
  }

  function clearWaypoint() { waypoint = null; }

  function arrive(px, pz) {
    if (waypoint && Math.hypot(waypoint.x - px, waypoint.z - pz) < 10) waypoint = null;
  }

  function placeCursor(x, z) {
    cursor.x = x;
    cursor.z = z;
  }

  function nudge(x, y, dt) {
    // Stick right is +x. East (smaller world X) is the right side of the map.
    cursor.x -= x * 140 * dt;
    cursor.z -= y * 140 * dt;
    if (cursor.x < bounds.minX) cursor.x = bounds.minX;
    if (cursor.x > bounds.maxX) cursor.x = bounds.maxX;
    if (cursor.z < bounds.minZ) cursor.z = bounds.minZ;
    if (cursor.z > bounds.maxZ) cursor.z = bounds.maxZ;
  }

  function confirmCursor() { toggle(cursor.x, cursor.z); }

  function activeRoute(px, pz) {
    if (!waypoint) return [];
    return route(px, pz, waypoint.x, waypoint.z);
  }

  function drawRoute(g, pts, project, width) {
    if (!pts || pts.length < 2) return;
    g.beginPath();
    var i;
    for (i = 0; i < pts.length; i++) {
      var p = project(pts[i].x, pts[i].z);
      if (i === 0) g.moveTo(p.x, p.y);
      else g.lineTo(p.x, p.y);
    }
    g.strokeStyle = '#2a1028';
    g.lineWidth = width + 3;
    g.lineJoin = 'round';
    g.lineCap = 'round';
    g.stroke();
    g.strokeStyle = '#e85cff';
    g.lineWidth = width;
    g.stroke();
  }

  function icon(g, kind, x, y, s, pulse, name, labelOn) {
    g.save();
    g.translate(x, y);
    g.lineWidth = Math.max(1.5, s * 0.18);
    g.strokeStyle = '#12161c';
    g.fillStyle = '#f4f1ea';
    if (kind === 'mission') {
      var r = s * (pulse || 1);
      g.fillStyle = '#f3d36b';
      star(g, 0, 0, r, r * 0.45);
      g.fill();
      g.stroke();
    } else if (kind === 'bike') {
      g.fillStyle = '#f3d36b';
      g.beginPath();
      g.arc(0, 0, s, 0, Math.PI * 2);
      g.fill();
      g.stroke();
      g.strokeStyle = '#1c2430';
      g.beginPath();
      g.arc(-s * 0.38, s * 0.15, s * 0.28, 0, Math.PI * 2);
      g.stroke();
      g.beginPath();
      g.arc(s * 0.38, s * 0.15, s * 0.28, 0, Math.PI * 2);
      g.stroke();
    } else if (kind === 'grocery') {
      g.fillStyle = '#3ddc6a';
      roundRect(g, -s, -s * 0.7, s * 2, s * 1.5, s * 0.25);
      g.fill();
      g.stroke();
    } else if (kind === 'gun') {
      g.fillStyle = '#e23b3b';
      g.beginPath();
      g.arc(0, 0, s, 0, Math.PI * 2);
      g.fill();
      g.stroke();
      g.strokeStyle = '#fff';
      g.beginPath();
      g.moveTo(-s * 0.45, s * 0.15);
      g.lineTo(s * 0.55, -s * 0.2);
      g.stroke();
    } else if (kind === 'laundry') {
      g.fillStyle = '#7ec8e3';
      g.beginPath();
      g.moveTo(0, -s);
      g.lineTo(s, s * 0.85);
      g.lineTo(-s, s * 0.85);
      g.closePath();
      g.fill();
      g.stroke();
    } else if (kind === 'clothes') {
      g.fillStyle = '#e36ad4';
      g.beginPath();
      g.arc(0, -s * 0.15, s * 0.55, Math.PI, 0);
      g.lineTo(s * 0.85, s * 0.7);
      g.lineTo(-s * 0.85, s * 0.7);
      g.closePath();
      g.fill();
      g.stroke();
    } else if (kind === 'diner') {
      g.fillStyle = '#e07a3d';
      g.beginPath();
      g.arc(0, 0, s, 0, Math.PI * 2);
      g.fill();
      g.stroke();
      g.beginPath();
      g.arc(0, 0, s * 0.45, 0, Math.PI * 2);
      g.stroke();
    } else if (kind === 'safe' || kind === 'house') {
      g.fillStyle = kind === 'safe' ? '#8fd18a' : '#7dffe1';
      g.fillRect(-s * 0.8, -s * 0.15, s * 1.6, s * 0.95);
      g.strokeRect(-s * 0.8, -s * 0.15, s * 1.6, s * 0.95);
      g.beginPath();
      g.moveTo(-s, -s * 0.05);
      g.lineTo(0, -s);
      g.lineTo(s, -s * 0.05);
      g.closePath();
      g.fill();
      g.stroke();
    } else if (kind === 'garage') {
      g.fillStyle = '#d7deea';
      g.fillRect(-s, -s * 0.7, s * 2, s * 1.45);
      g.strokeRect(-s, -s * 0.7, s * 2, s * 1.45);
      g.strokeStyle = '#1c2430';
      g.strokeRect(-s * 0.55, -s * 0.15, s * 1.1, s * 0.75);
    } else if (kind === 'crew') {
      g.fillStyle = name === 'Damien' ? '#1f8a4c' : (name === 'Lucky' ? '#f4f1ea' : (name === 'Driver' ? '#8aa4b8' : '#c4a574'));
      g.beginPath();
      g.arc(0, 0, s, 0, Math.PI * 2);
      g.fill();
      g.stroke();
      g.fillStyle = '#12161c';
      g.font = '700 ' + Math.round(s * 1.1) + 'px sans-serif';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText((name || '?').charAt(0), 0, 1);
    } else if (kind === 'cop') {
      g.fillStyle = '#4aa3ff';
      star(g, 0, 0, s, s * 0.5);
      g.fill();
      g.stroke();
    } else if (kind === 'corner' || kind === 'liquor' || kind === 'gas' || kind === 'bank' || kind === 'jewelry') {
      var fill = { corner: '#3ddc6a', liquor: '#c084fc', gas: '#f5c518', bank: '#5b9dff', jewelry: '#5eead4' };
      g.fillStyle = fill[kind];
      g.beginPath();
      g.arc(0, 0, s, 0, Math.PI * 2);
      g.fill();
      g.stroke();
      g.strokeStyle = '#f4f1ea';
      g.lineWidth = Math.max(1.25, s * 0.16);
      g.beginPath();
      if (kind === 'corner') g.rect(-s * 0.32, -s * 0.15, s * 0.64, s * 0.5);
      else if (kind === 'liquor') {
        g.moveTo(0, -s * 0.5);
        g.lineTo(0, s * 0.1);
        g.moveTo(-s * 0.2, s * 0.1);
        g.lineTo(s * 0.2, s * 0.42);
        g.lineTo(-s * 0.2, s * 0.42);
        g.closePath();
      } else if (kind === 'gas') {
        g.moveTo(0, -s * 0.45);
        g.lineTo(0, s * 0.05);
        g.moveTo(-s * 0.32, 0);
        g.lineTo(s * 0.32, 0);
      } else if (kind === 'bank') {
        g.moveTo(-s * 0.38, s * 0.35);
        g.lineTo(-s * 0.38, -s * 0.12);
        g.moveTo(0, s * 0.35);
        g.lineTo(0, -s * 0.12);
        g.moveTo(s * 0.38, s * 0.35);
        g.lineTo(s * 0.38, -s * 0.12);
      } else {
        g.moveTo(0, -s * 0.5);
        g.lineTo(s * 0.38, 0);
        g.lineTo(0, s * 0.5);
        g.lineTo(-s * 0.38, 0);
        g.closePath();
      }
      g.stroke();
    } else if (kind === 'waypoint') {
      g.fillStyle = '#e85cff';
      g.beginPath();
      g.moveTo(0, -s);
      g.lineTo(s * 0.72, 0);
      g.lineTo(0, s);
      g.lineTo(-s * 0.72, 0);
      g.closePath();
      g.fill();
      g.stroke();
    }
    if (labelOn && name) {
      g.fillStyle = '#f4f1ea';
      g.font = '700 ' + Math.round(Math.max(11, s * 0.75)) + 'px sans-serif';
      g.textAlign = 'center';
      g.textBaseline = 'top';
      g.fillText(name, 0, s + 4);
    }
    g.restore();
  }

  function star(g, x, y, outer, inner) {
    var i;
    g.beginPath();
    for (i = 0; i < 10; i++) {
      var r = i % 2 === 0 ? outer : inner;
      var a = -Math.PI / 2 + i * Math.PI / 5;
      var px = x + Math.cos(a) * r;
      var py = y + Math.sin(a) * r;
      if (i === 0) g.moveTo(px, py);
      else g.lineTo(px, py);
    }
    g.closePath();
  }

  function roundRect(g, x, y, w, h, r) {
    g.beginPath();
    g.moveTo(x + r, y);
    g.arcTo(x + w, y, x + w, y + h, r);
    g.arcTo(x + w, y + h, x, y + h, r);
    g.arcTo(x, y + h, x, y, r);
    g.arcTo(x, y, x + w, y, r);
    g.closePath();
  }

  function drawIcons(g, icons, project, size, clampR, now, labels) {
    var i;
    for (i = 0; i < icons.length; i++) {
      var item = icons[i];
      var p = project(item.x, item.z);
      if (clampR) {
        var len = Math.hypot(p.x, p.y);
        if (len > clampR) {
          p.x = p.x / len * clampR;
          p.y = p.y / len * clampR;
        }
      }
      var pulse = item.pulse ? (1 + Math.sin(now * 0.006) * 0.28) : 1;
      icon(g, item.kind, p.x, p.y, size * (item.pulse ? pulse : 1), item.pulse ? pulse : 1, item.name, !!(labels && item.name));
    }
  }

  function drawRadar(canvas, px, pz, yaw, icons, pts, now) {
    var g = canvas.getContext('2d');
    var w = canvas.width;
    var h = canvas.height;
    var cx = w / 2;
    var cy = h / 2;
    var radius = Math.min(cx, cy) - 2;
    g.clearRect(0, 0, w, h);
    g.save();
    g.beginPath();
    g.arc(cx, cy, radius, 0, Math.PI * 2);
    g.clip();
    g.translate(cx, cy);
    // +yaw is a left turn. Rotate the sheet clockwise so forward stays up.
    g.rotate(yaw);
    var scale = (radius - 10) / 78;
    function project(x, z) {
      return { x: -(x - px) * scale, y: -(z - pz) * scale };
    }
    var spanX = bounds.maxX - bounds.minX;
    var spanZ = bounds.maxZ - bounds.minZ;
    g.drawImage(
      base,
      -(bounds.maxX - px) * scale,
      -(bounds.maxZ - pz) * scale,
      spanX * scale,
      spanZ * scale
    );
    if (window.Drop1Play && window.Drop1Play.mapTint) {
      var ri;
      for (ri = 0; ri < blocks.length; ri++) {
        var rtint = window.Drop1Play.mapTint(blocks[ri].district, blocks[ri]);
        if (!rtint) continue;
        var ra = project(blocks[ri].x - CELL / 2, blocks[ri].z + CELL / 2);
        var rc = project(blocks[ri].x + CELL / 2, blocks[ri].z - CELL / 2);
        g.fillStyle = rtint.replace('0.72', '0.38').replace('0.62', '0.32');
        g.fillRect(Math.min(ra.x, rc.x), Math.min(ra.y, rc.y), Math.abs(rc.x - ra.x) + 1, Math.abs(rc.y - ra.y) + 1);
      }
    }
    drawRoute(g, pts, project, 4);
    drawIcons(g, icons, project, 7, radius - 12, now);
    var north = project(px, pz + 200);
    var nlen = Math.hypot(north.x, north.y) || 1;
    g.fillStyle = '#f4f1ea';
    g.font = '700 14px sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText('N', north.x / nlen * (radius - 16), north.y / nlen * (radius - 16));
    g.restore();
    g.fillStyle = '#f4f1ea';
    g.strokeStyle = '#12161c';
    g.lineWidth = 3;
    g.beginPath();
    g.moveTo(cx, cy - 12);
    g.lineTo(cx + 8, cy + 9);
    g.lineTo(cx, cy + 4);
    g.lineTo(cx - 8, cy + 9);
    g.closePath();
    g.fill();
    g.stroke();
  }

  function fit(canvas) {
    var rect = canvas.getBoundingClientRect();
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    var w = Math.max(2, Math.round(rect.width * dpr));
    var h = Math.max(2, Math.round(rect.height * dpr));
    if (w < 8 || h < 8) return false;
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    return true;
  }

  function drawFull(canvas, icons, pts, now) {
    if (!fit(canvas)) return;
    var g = canvas.getContext('2d');
    var w = canvas.width;
    var h = canvas.height;
    var layout = fullLayout(w, h);
    g.fillStyle = '#12161c';
    g.fillRect(0, 0, w, h);
    var spanX = bounds.maxX - bounds.minX;
    var spanZ = bounds.maxZ - bounds.minZ;
    g.drawImage(base, layout.ox, layout.oy, spanX * layout.scale, spanZ * layout.scale);
    function project(x, z) { return fullPoint(layout, x, z); }
    var i;
    if (window.Drop1Play && window.Drop1Play.mapTint) {
      var di;
      for (di = 0; di < blocks.length; di++) {
        var tint = window.Drop1Play.mapTint(blocks[di].district, blocks[di]);
        if (!tint) continue;
        var a2 = project(blocks[di].x - CELL / 2, blocks[di].z + CELL / 2);
        var c2 = project(blocks[di].x + CELL / 2, blocks[di].z - CELL / 2);
        g.fillStyle = tint.replace('0.72', '0.42').replace('0.62', '0.36');
        g.fillRect(Math.min(a2.x, c2.x), Math.min(a2.y, c2.y), Math.abs(c2.x - a2.x) + 1, Math.abs(c2.y - a2.y) + 1);
      }
    }
    paintRoads(g, project, Math.max(4, layout.scale * 5.2), true);
    drawRoute(g, pts, project, Math.max(4, layout.scale * 5));
    var iconSize = Math.max(7, layout.scale * 5.2);
    var kept = [];
    var taken = [];
    var rank = { mission: 0, player: 1, waypoint: 2, crew: 3, safe: 4, house: 5 };
    var sorted = icons.slice().sort(function (a, b) {
      return (rank[a.kind] == null ? 9 : rank[a.kind]) - (rank[b.kind] == null ? 9 : rank[b.kind]);
    });
    for (i = 0; i < sorted.length; i++) {
      var ip = project(sorted[i].x, sorted[i].z);
      var clash = false;
      var t;
      for (t = 0; t < taken.length; t++) {
        if (Math.abs(taken[t].x - ip.x) < iconSize * 3.2 && Math.abs(taken[t].y - ip.y) < iconSize * 3.2) clash = true;
      }
      if (clash && sorted[i].kind !== 'mission' && sorted[i].kind !== 'player') continue;
      kept.push(sorted[i]);
      taken.push(ip);
    }
    drawIcons(g, kept, project, iconSize, 0, now, false);
    g.font = '700 ' + Math.round(Math.max(13, layout.scale * 11)) + 'px sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    var placed = [];
    for (i = 0; i < labels.length; i++) {
      var lp = project(labels[i].x, labels[i].z);
      var bump = 0;
      var hit;
      do {
        hit = false;
        for (var p = 0; p < placed.length; p++) {
          if (Math.abs(placed[p].x - lp.x) < 70 && Math.abs(placed[p].y - (lp.y + bump)) < 18) hit = true;
        }
        for (t = 0; t < taken.length; t++) {
          if (Math.abs(taken[t].x - lp.x) < 28 && Math.abs(taken[t].y - (lp.y + bump)) < 18) hit = true;
        }
        if (hit) bump += 16;
      } while (hit && bump < 64);
      placed.push({ x: lp.x, y: lp.y + bump });
      g.lineWidth = 4;
      g.strokeStyle = 'rgba(18, 22, 28, 0.85)';
      g.strokeText(labels[i].name, lp.x, lp.y + bump);
      g.fillStyle = '#f4f1ea';
      g.fillText(labels[i].name, lp.x, lp.y + bump);
    }
    var c = project(cursor.x, cursor.z);
    g.strokeStyle = '#f4f1ea';
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(c.x - 10, c.y);
    g.lineTo(c.x + 10, c.y);
    g.moveTo(c.x, c.y - 10);
    g.lineTo(c.x, c.y + 10);
    g.stroke();
  }

  window.CityMap = {
    init: init,
    drawRadar: drawRadar,
    drawFull: drawFull,
    pointerWorld: pointerWorld,
    toggle: toggle,
    clearWaypoint: clearWaypoint,
    arrive: arrive,
    placeCursor: placeCursor,
    nudge: nudge,
    confirmCursor: confirmCursor,
    activeRoute: activeRoute,
    route: route,
    radarOffset: function (px, pz, yaw, x, z) {
      var scale = 1;
      var sx = -(x - px) * scale;
      var sy = -(z - pz) * scale;
      var c = Math.cos(yaw);
      var s = Math.sin(yaw);
      return { x: sx * c - sy * s, y: sx * s + sy * c };
    },
    state: function () {
      return { waypoint: waypoint, cursor: { x: cursor.x, z: cursor.z } };
    },
    setView: function (spec) {
      if (!savedView) {
        savedView = { bounds: bounds, blocks: blocks, labels: labels, base: base };
      }
      bounds = spec.bounds;
      blocks = spec.blocks || [];
      labels = spec.labels && spec.labels.length ? spec.labels : [{
        name: 'Your city',
        x: (bounds.minX + bounds.maxX) / 2,
        z: (bounds.minZ + bounds.maxZ) / 2
      }];
      graph = buildGraph(spec.roads || []);
      base = document.createElement('canvas');
      base.width = 512;
      base.height = 512;
      paintBase(base.getContext('2d'));
      cursor.x = (bounds.minX + bounds.maxX) / 2;
      cursor.z = (bounds.minZ + bounds.maxZ) / 2;
    },
    useOriginal: function () {
      if (!savedView) return;
      bounds = savedView.bounds;
      blocks = savedView.blocks;
      labels = savedView.labels;
      base = savedView.base;
      graph = null;
    }
  };
})();
