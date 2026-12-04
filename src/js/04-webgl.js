/* ===================================================================
   04 · HERO GLOBE — raw WebGL, no libraries, no network
   =================================================================== */
(function () {
  'use strict';

  var canvas = document.getElementById('hero-globe');
  if (!canvas) return;

  var reduced = window.RT && window.RT.reduced;
  var gl = null;
  try {
    gl = canvas.getContext('webgl', { alpha: true, antialias: true, premultipliedAlpha: false, powerPreference: 'low-power' }) ||
         canvas.getContext('experimental-webgl', { alpha: true, antialias: true });
  } catch (e) { gl = null; }
  if (!gl) { canvas.style.display = 'none'; return; }

  var VS = [
    'attribute vec3 aPos;',
    'attribute float aHot;',
    'uniform mat4 uProj;',
    'uniform mat4 uView;',
    'uniform float uDpr;',
    'uniform float uSize;',
    'varying float vHot;',
    'varying float vDepth;',
    'void main(){',
    '  vec4 mv = uView * vec4(aPos, 1.0);',
    '  gl_Position = uProj * mv;',
    '  vDepth = clamp((-mv.z - 1.6) / 2.4, 0.0, 1.0);',
    '  float s = (1.0 + aHot * 2.2) * uSize * uDpr * (1.0 - vDepth * 0.42);',
    '  gl_PointSize = max(s, 1.0);',
    '  vHot = aHot;',
    '}'
  ].join('\n');

  var FS = [
    'precision mediump float;',
    'varying float vHot;',
    'varying float vDepth;',
    'uniform float uMode;',
    'void main(){',
    '  float a = 1.0;',
    '  if (uMode < 0.5) {',
    '    vec2 c = gl_PointCoord - vec2(0.5);',
    '    float d = length(c);',
    '    if (d > 0.5) discard;',
    '    a = smoothstep(0.5, 0.02, d);',
    '  }',
    '  vec3 base = mix(vec3(0.55, 0.58, 0.70), vec3(1.0, 0.23, 0.31), vHot);',
    '  vec3 cool = mix(base, vec3(0.49, 0.30, 1.0), step(0.88, vHot));',
    '  float fade = 1.0 - vDepth * 0.62;',
    '  gl_FragColor = vec4(cool, a * (0.34 + vHot * 0.66) * fade);',
    '}'
  ].join('\n');

  function compile(type, src) {
    var s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
      if (window.console) console.warn('[globe] shader', gl.getShaderInfoLog(s));
      return null;
    }
    return s;
  }

  var vs = compile(gl.VERTEX_SHADER, VS), fs = compile(gl.FRAGMENT_SHADER, FS);
  if (!vs || !fs) { canvas.style.display = 'none'; return; }
  var prog = gl.createProgram();
  gl.attachShader(prog, vs); gl.attachShader(prog, fs); gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) { canvas.style.display = 'none'; return; }
  gl.useProgram(prog);

  var aPos = gl.getAttribLocation(prog, 'aPos');
  var aHot = gl.getAttribLocation(prog, 'aHot');
  var uProj = gl.getUniformLocation(prog, 'uProj');
  var uView = gl.getUniformLocation(prog, 'uView');
  var uDpr = gl.getUniformLocation(prog, 'uDpr');
  var uSize = gl.getUniformLocation(prog, 'uSize');
  var uMode = gl.getUniformLocation(prog, 'uMode');

  /* ---------- geometry: point sphere + grid lines ---------- */
  var pts = [], linePts = [];

  function buildSphere(n, radius) {
    var ga = Math.PI * (3 - Math.sqrt(5));
    for (var i = 0; i < n; i++) {
      var y = 1 - (i / (n - 1)) * 2;
      var r = Math.sqrt(Math.max(0, 1 - y * y));
      var th = ga * i;
      var hot = Math.random() < 0.14 ? 1 : (Math.random() < 0.34 ? 0.45 : 0.12);
      pts.push([Math.cos(th) * r * radius, y * radius, Math.sin(th) * r * radius, hot]);
    }
  }

  function pushLine(a, b, hot) {
    linePts.push([a[0], a[1], a[2], hot], [b[0], b[1], b[2], hot]);
  }

  function ring(axis, angle, radius, segs, hot) {
    var prev = null;
    for (var i = 0; i <= segs; i++) {
      var t = (i / segs) * Math.PI * 2;
      var p;
      if (axis === 'y') p = [Math.cos(t) * Math.cos(angle) * radius, Math.sin(angle) * radius, Math.sin(t) * Math.cos(angle) * radius];
      else if (axis === 'x') p = [Math.sin(angle) * radius, Math.cos(t) * Math.cos(angle) * radius, Math.sin(t) * Math.cos(angle) * radius];
      else p = [Math.cos(t) * Math.cos(angle) * radius, Math.sin(t) * Math.cos(angle) * radius, Math.sin(angle) * radius];
      if (prev) pushLine(prev, p, hot);
      prev = p;
    }
  }

  function slerp(a, b, t) {
    var dot = a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
    dot = Math.max(-1, Math.min(1, dot));
    var th = Math.acos(dot), s = Math.sin(th) || 1e-6;
    var w1 = Math.sin((1 - t) * th) / s, w2 = Math.sin(t * th) / s;
    return [a[0] * w1 + b[0] * w2, a[1] * w1 + b[1] * w2, a[2] * w1 + b[2] * w2];
  }

  function buildArc(a, b, radius, steps, hot) {
    var pa = [a[0] * radius, a[1] * radius, a[2] * radius];
    var pb = [b[0] * radius, b[1] * radius, b[2] * radius];
    var prev = null;
    for (var i = 0; i <= steps; i++) {
      var p = slerp(pa, pb, i / steps);
      var lift = 1 + 0.11 * Math.sin(Math.PI * (i / steps));
      var v = [p[0] * lift, p[1] * lift, p[2] * lift];
      if (prev) pushLine(prev, v, hot);
      prev = v;
    }
  }

  function randDir() {
    var u = Math.random() * 2 - 1, th = Math.random() * Math.PI * 2, r = Math.sqrt(1 - u * u);
    return [Math.cos(th) * r, u, Math.sin(th) * r];
  }

  var wide = window.innerWidth > 900;
  buildSphere(wide ? 900 : 420, 1);

  var gridHot = 0.42;
  [-60, -30, 0, 30, 60].forEach(function (lat) { ring('y', lat * Math.PI / 180, 1, wide ? 84 : 48, gridHot); });
  [0, 30, 60, 90, 120, 150].forEach(function (lon) { ring('z', lon * Math.PI / 180, 1, wide ? 84 : 48, gridHot); });
  for (var k = 0; k < (wide ? 7 : 4); k++) buildArc(randDir(), randDir(), 1.004, wide ? 54 : 34, 0.95);

  function toArray(list) {
    var a = new Float32Array(list.length * 4);
    for (var i = 0; i < list.length; i++) {
      a[i * 4] = list[i][0]; a[i * 4 + 1] = list[i][1];
      a[i * 4 + 2] = list[i][2]; a[i * 4 + 3] = list[i][3];
    }
    return a;
  }

  var data = toArray(pts);
  var ldata = toArray(linePts);

  function bindBuf(arr) {
    var buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, arr, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(aPos);
    gl.vertexAttribPointer(aPos, 3, gl.FLOAT, false, 16, 0);
    gl.enableVertexAttribArray(aHot);
    gl.vertexAttribPointer(aHot, 1, gl.FLOAT, false, 16, 12);
    return buf;
  }

  var pointBuf = bindBuf(data);
  var lineBuf = bindBuf(ldata);

  gl.disable(gl.DEPTH_TEST);
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
  gl.clearColor(0, 0, 0, 0);

  /* ---------- matrices ---------- */
  function perspective(fovy, aspect, near, far) {
    var f = 1 / Math.tan(fovy / 2), nf = 1 / (near - far);
    return new Float32Array([
      f / aspect, 0, 0, 0,
      0, f, 0, 0,
      0, 0, (far + near) * nf, -1,
      0, 0, 2 * far * near * nf, 0
    ]);
  }
  function rotY(a) { var c = Math.cos(a), s = Math.sin(a); return new Float32Array([c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, 0, 0, 0, 0, 1]); }
  function rotX(a) { var c = Math.cos(a), s = Math.sin(a); return new Float32Array([1, 0, 0, 0, 0, c, s, 0, 0, -s, c, 0, 0, 0, 0, 1]); }
  function mul(a, b) {
    var o = new Float32Array(16);
    for (var i = 0; i < 4; i++) {
      for (var j = 0; j < 4; j++) {
        var s = 0;
        for (var n = 0; n < 4; n++) s += a[n * 4 + j] * b[i * 4 + n];
        o[i * 4 + j] = s;
      }
    }
    return o;
  }
  function translateZ(z) { return new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, z, 1]); }

  /* ---------- sizing + state ---------- */
  var dpr = Math.min(window.devicePixelRatio || 1, 1.75);
  var W = 1, H = 1, visible = true, running = true;

  function size() {
    var r = canvas.getBoundingClientRect();
    W = Math.max(1, Math.round(r.width));
    H = Math.max(1, Math.round(r.height));
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    gl.viewport(0, 0, canvas.width, canvas.height);
  }
  size();
  var rz;
  window.addEventListener('resize', function () { clearTimeout(rz); rz = setTimeout(size, 160); });

  if ('IntersectionObserver' in window) {
    new IntersectionObserver(function (en) { visible = en[0].isIntersecting; }, { threshold: 0.02 }).observe(canvas);
  }
  document.addEventListener('visibilitychange', function () { running = !document.hidden; });

  var yaw = 0.4, pitch = -0.18, tYaw = 0, tPitch = 0, scrollBoost = 0;
  window.addEventListener('pointermove', function (e) {
    if (window.RT && window.RT.coarse) return;
    tYaw = (e.clientX / window.innerWidth - 0.5) * 0.55;
    tPitch = (e.clientY / window.innerHeight - 0.5) * 0.32;
  }, { passive: true });

  var lastScroll = window.scrollY;
  window.addEventListener('scroll', function () {
    var y = window.scrollY;
    scrollBoost += (y - lastScroll) * 0.0022;
    lastScroll = y;
  }, { passive: true });

  var started = false;

  function draw(now) {
    now = now || 0;
    if (visible && running) {
      yaw += 0.0016 + scrollBoost * 0.02;
      scrollBoost *= 0.9;
      pitch += ((tPitch - pitch) * 0.045);
      var view = mul(rotX(pitch), mul(rotY(yaw + tYaw), translateZ(-2.85)));
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.uniformMatrix4fv(uProj, false, perspective(0.95, W / H, 0.1, 12));
      gl.uniformMatrix4fv(uView, false, view);
      gl.uniform1f(uDpr, dpr);
      gl.uniform1f(uSize, W < 520 ? 2.4 : 3.2);
      gl.uniform1f(uMode, 0);
      gl.bindBuffer(gl.ARRAY_BUFFER, pointBuf);
      gl.vertexAttribPointer(aPos, 3, gl.FLOAT, false, 16, 0);
      gl.vertexAttribPointer(aHot, 1, gl.FLOAT, false, 16, 12);
      gl.drawArrays(gl.POINTS, 0, data.length / 4);
      gl.uniform1f(uMode, 1);
      gl.bindBuffer(gl.ARRAY_BUFFER, lineBuf);
      gl.vertexAttribPointer(aPos, 3, gl.FLOAT, false, 16, 0);
      gl.vertexAttribPointer(aHot, 1, gl.FLOAT, false, 16, 12);
      gl.drawArrays(gl.LINES, 0, ldata.length / 4);
      if (!started) { started = true; canvas.classList.add('is-on'); }
    }
    requestAnimationFrame(draw);
  }

  if (reduced) {
    draw(0);
    canvas.classList.add('is-on');
    return;
  }
  requestAnimationFrame(draw);
})();
