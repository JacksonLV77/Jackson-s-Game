/*
 * Drop-in heroes for Web Jack.
 * Classic script. Expects THREE, GameCharacters, and window.HERO_HEAD_PNG.
 * Public API: window.GameHeroes.build('street' | 'photo')
 * The photo head is a flat cutout. Edges stay jagged. Nothing here is stored remotely.
 */
(function () {
  'use strict';

  function attachPhoto(jack) {
    var head = jack.getObjectByName('head');
    if (!head || !window.THREE) return;
    var i;
    for (i = 0; i < head.children.length; i++) head.children[i].visible = false;

    var img = new Image();
    var tex = new window.THREE.Texture(img);
    tex.magFilter = window.THREE.NearestFilter;
    tex.minFilter = window.THREE.NearestFilter;
    tex.generateMipmaps = false;
    img.onload = function () { tex.needsUpdate = true; };
    img.src = window.HERO_HEAD_PNG || '';
    if (img.complete && img.naturalWidth) tex.needsUpdate = true;

    var mat = new window.THREE.MeshBasicMaterial({
      map: tex,
      transparent: true,
      alphaTest: 0.5,
      side: window.THREE.DoubleSide,
      depthWrite: true
    });
    var plane = new window.THREE.Mesh(new window.THREE.PlaneGeometry(0.36, 0.47), mat);
    plane.name = 'photoHead';
    plane.position.set(0.02, 0.17, 0.12);
    plane.rotation.z = 0.06;
    plane.rotation.y = -0.05;
    head.add(plane);
  }

  function build(which) {
    var jack = window.GameCharacters.buildWebJack();
    if (which === 'photo') attachPhoto(jack);
    return jack;
  }

  window.GameHeroes = { build: build };
})();
