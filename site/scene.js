/* HOLEM: one day over terraced hills, drawn live in 3D. Original scene, everything is computed here, no pictures or models are loaded.
   day: 0 dawn, .25 morning, .5 noon, .78 sunset, 1 night. render(day, seconds) is a pure function of both, so any moment can be redrawn. */
(function (root) {
'use strict';
root.HolemScene = async function (THREE, renderer, opt) {
  const rest = () => new Promise((r) => setTimeout(r)); // the build gives way between its parts, so that a tap is never kept waiting
  const low = opt.low, C = (h) => new THREE.Color(h);
  // ---------- numbers ----------
  const mix = (a, b, t) => a + (b - a) * t, clamp = (x, a, b) => Math.min(b, Math.max(a, x));
  const ss = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
  let seed = 7; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const hash = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };
  const noise = (x, y) => { const i = Math.floor(x), j = Math.floor(y), u = ss(0, 1, x - i), v = ss(0, 1, y - j);
    return mix(mix(hash(i, j), hash(i + 1, j), u), mix(hash(i, j + 1), hash(i + 1, j + 1), u), v); };
  const fbm = (x, y) => noise(x, y) * .55 + noise(x * 2.1 + 9, y * 2.1) * .3 + noise(x * 4.3, y * 4.3 + 5) * .15;
  // ---------- land: d = metres ahead, x = metres to the side ----------
  const pathX = (d) => 5 * Math.sin(d * .05) * ss(0, 30, d) + 15 * Math.sin(d * .019 + 1.2) * ss(20, 110, d);
  const smooth = (x, d) => {
    const dx = Math.abs(x - pathX(d));
    let h = ss(5, 75, dx) * (9 + 11 * fbm(x * .013 + 3, d * .013)) * ss(-20, 60, d + dx * .5);
    h += 17 * ss(48, 175, d) + 2.2 * (fbm(x * .03, d * .03) - .5) * ss(4, 20, dx);
    h += (20 + 26 * noise(x * .0065 + 4.2, 1.3)) * ss(190, 330, d) * (1 - .25 * ss(330, 420, d));
    h += (8 + 46 * noise(x * .0062 + 3.4, 5.3)) * ss(340, 520, d) + (14 + 84 * noise(x * .0040 + 6.7, 2.3)) * ss(560, 760, d);
    return h; };
  const STEP = 2.3;
  const terrMask = (x, d) => ss(7, 15, Math.abs(x - pathX(d))) * ss(.36, .5, fbm(x * .011 + 20, d * .011)) * (1 - ss(300, 420, d));
  const height = (x, d) => { const h = smooth(x, d), m = terrMask(x, d); if (!m) return h;
    const k = h / STEP, f = k - Math.floor(k); return mix(h, (Math.floor(k) + ss(mix(.72, .52, ss(45, 100, d)), .985, f) * .9 + f * .1) * STEP, m * (1 - .75 * ss(60, 130, d))); };
  // ---------- light of the day ----------
  const K = [ // t, sky top, sky middle, horizon, haze, sun colour, sun power, fill from above, fill from below, fill power
    [0,   '#FFF3E0', '#FFE0C2', '#FFC08C', '#F0B9A6', '#FFB066', 3.0, '#FFE9DC', '#9C8A74', 1.75],
    [.12, '#F2F2EA', '#FDEBD2', '#FFD6A2', '#E8C9B4', '#FFCB8A', 3.2, '#FFF3E6', '#9E9474', 1.7],
    [.3,  '#BFE0EC', '#DDEDE9', '#F7E8CC', '#D7DDCF', '#FFE9C4', 3.1, '#EAF6FA', '#9CA06F', 1.6],
    [.5,  '#93CBE6', '#C4E3EC', '#EDEFE0', '#CBDDDA', '#FFF6E2', 3.2, '#E3F4FB', '#9AA36C', 1.65],
    [.66, '#F0D9BE', '#F9D3A4', '#FBB673', '#E9BC96', '#FFC27A', 3.0, '#FFEBD2', '#A78B62', 1.5],
    [.78, '#9C86B4', '#E9A08E', '#FF9A5C', '#C98D90', '#FF8A4C', 2.6, '#E6BFC8', '#7E6272', 1.25],
    [.88, '#4B4580', '#8B6A9C', '#D98A86', '#7D6796', '#B78BC0', 1.1, '#A596CC', '#4F4668', 1.0],
    [1,   '#1E2149', '#33336A', '#5A548F', '#3E3E72', '#A9B4F0', 1.35, '#8088C8', '#30335C', .95]
  ].map((r) => r.map((v) => typeof v === 'string' ? C(v) : v));
  const now = K[0].map((v) => v.isColor ? v.clone() : v);
  const at = (t) => { let i = 0; while (i < K.length - 2 && t > K[i + 1][0]) i++; const a = K[i], b = K[i + 1], k = clamp((t - a[0]) / (b[0] - a[0]), 0, 1);
    a.forEach((v, n) => { if (v.isColor) now[n].copy(v).lerp(b[n], k); else now[n] = mix(v, b[n], k); }); };
  const U = { uSun: { value: new THREE.Vector3() }, uSunCol: { value: C('#fff') }, uHaze: { value: C('#fff') }, uHor: { value: C('#fff') }, uTime: { value: 0 }, uNight: { value: 0 },
    uLamp: { value: new THREE.Vector3() }, uTop: { value: C('#fff') }, uMid: { value: C('#fff') }, uMoon: { value: new THREE.Vector3() }, uAsp: { value: new THREE.Vector2(1, 1) } };
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(38, 1, .5, 1600);
  const sun = new THREE.DirectionalLight('#fff', 1), hemi = new THREE.HemisphereLight('#fff', '#888', 1);
  scene.add(sun, sun.target, hemi);
  sun.castShadow = true; sun.shadow.mapSize.setScalar(low ? 1024 : 2048);
  Object.assign(sun.shadow.camera, { left: -46, right: 46, top: 46, bottom: -46, near: 60, far: 190 }); sun.shadow.bias = -.0006; sun.shadow.normalBias = .05; sun.shadow.radius = 3;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.shadowMap.autoUpdate = true;

  // One material recipe for everything on the land: soft light, haze that warms towards the sun, a lantern at night.
  const NOISE = `float h2(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
    float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y);}`;
  const paint = (o, body, sway, vhead, vbody) => { const m = new THREE.MeshLambertMaterial(Object.assign({ vertexColors: true }, o));
    m.onBeforeCompile = (s) => { Object.assign(s.uniforms, U);
      s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
        varying vec3 vW; uniform float uTime; ${vhead || ''}`)
        .replace('#include <begin_vertex>', `#include <begin_vertex>
        ${vbody || ''}
        ${sway ? `{ vec3 o=vec3(0.); \n#ifdef USE_INSTANCING\n o=instanceMatrix[3].xyz; \n#endif\n float k=${sway}; transformed.x+=k*(sin(uTime*1.1+o.x*.35+o.z*.2)+.4*sin(uTime*2.7+o.x)); transformed.z+=k*.5*sin(uTime*.9+o.z*.4); }` : ''}`)
        .replace('#include <project_vertex>', `#include <project_vertex>
        { vec4 w=vec4(transformed,1.); \n#ifdef USE_INSTANCING\n w=instanceMatrix*w; \n#endif\n vW=(modelMatrix*w).xyz; }`);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
        varying vec3 vW; uniform vec3 uSun,uSunCol,uHaze,uHor,uLamp; uniform float uNight,uTime; ${NOISE} ${vhead || ''}`)
        .replace('#include <color_fragment>', `#include <color_fragment>\n vec3 glow=vec3(0.); ${body || ''}`)
        .replace('#include <opaque_fragment>', `
          float ld=distance(vW,uLamp); outgoingLight+=diffuseColor.rgb*vec3(1.,.62,.28)*uNight*1.5/(1.+ld*ld*.16)*smoothstep(16.,4.,ld);
          outgoingLight+=glow;
          vec3 ray=vW-cameraPosition; float dist=length(ray); ray/=dist;
          float toSun=pow(max(dot(ray,uSun),0.),5.);
          float haze=1.-exp(-pow(max(dist-22.,0.)*.0030,1.12)); haze=clamp(haze+.16*exp(-max(vW.y-6.,0.)*.09)*smoothstep(60.,190.,dist),0.,.97);
          outgoingLight=mix(outgoingLight,mix(uHaze,uHor,toSun*.85),haze);
          #include <opaque_fragment>`); };
    return m; };

  await rest();
  // ---------- ground: rings that get wider with distance, so detail is even on the screen ----------
  { const R = low ? 230 : 420, A = low ? 190 : 380, half = 1.02, d0 = -14, pos = new Float32Array((R + 1) * (A + 1) * 3), hh = new Float32Array((R + 1) * (A + 1) * 2), idx = []; let n = 0;
    for (let r = 0; r <= R; r++) { const rad = 5 * Math.pow(210, r / R); for (let a = 0; a <= A; a++) { const th = mix(-half, half, a / A), x = Math.sin(th) * rad, d = d0 + Math.cos(th) * rad;
      pos[n * 3] = x; pos[n * 3 + 1] = height(x, d); pos[n * 3 + 2] = -d; hh[n * 2] = smooth(x, d); hh[n * 2 + 1] = terrMask(x, d); n++;
      if (r < R && a < A) { const k = r * (A + 1) + a; idx.push(k, k + 1, k + A + 1, k + 1, k + A + 2, k + A + 1); } } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aH', new THREE.BufferAttribute(hh, 2)); g.setIndex(idx); g.computeVertexNormals();
    const m = paint({ vertexColors: false }, `
      float d=-vW.z, far=length(vW.xz);
      float px=5.*sin(d*.05)*smoothstep(0.,30.,d)+15.*sin(d*.019+1.2)*smoothstep(20.,110.,d);
      float n4=vn(vW.xz*13.)*(1.-smoothstep(12.,34.,far)); float n1=vn(vW.xz*.09), n2=vn(vW.xz*.55), n3=vn(vW.xz*3.1), fine=1.-smoothstep(30.,130.,far);
      vec3 grass=mix(vec3(.29,.43,.25),vec3(.52,.60,.33),n1*.65+n2*.35); grass=mix(grass,vec3(.66,.62,.38),smoothstep(.55,.9,vn(vW.xz*.045+7.))*.55);
      grass*=.80+.28*mix(.5,n3,fine)+.16*n4;
      float k=vH.x/${STEP.toFixed(2)}, f=fract(k), aa=fwidth(k)*1.2;
      float lo=mix(.72,.80,smoothstep(50.,140.,far)); float wall=smoothstep(lo-aa,lo+.03+aa,f)*(1.-smoothstep(.975-aa,.995,f))*smoothstep(.35,.8,vH.y);
      vec3 pp=vec3(vW.x,vH.x,vW.z), gn=normalize(cross(dFdx(pp),dFdy(pp))); wall*=mix(1.,smoothstep(.988,.955,abs(gn.y)),1.-smoothstep(60.,150.,far)); // stone only where the hill is steep
      float rows=.5+.5*sin(f*25.); grass=mix(grass,grass*vec3(.86,.80,.70),rows*.35*smoothstep(.4,.9,vH.y)*fine);
      vec3 stone=vec3(.86,.79,.67); if(wall>.01){ // dry stone wall: rough stones of different size
        vec2 st=vec2((vW.x+vW.z*.7)*1.25,vW.y*2.9), ci=floor(st); float f1=9.,f2=9.,id=0.;
        for(int i=-1;i<2;i++) for(int j=-1;j<2;j++){ vec2 c=ci+vec2(float(i),float(j)); vec2 o=c+.5+.72*(vec2(h2(c),h2(c+17.3))-.5)-st; float dd=dot(o,o); if(dd<f1){f2=f1;f1=dd;id=h2(c+5.1);} else if(dd<f2) f2=dd; }
        stone=mix(vec3(.74,.66,.54),vec3(.95,.89,.78),id)*mix(1.,.50+.50*smoothstep(.02,.16,sqrt(f2)-sqrt(f1)),fine); }
      vec3 col=mix(grass,stone,wall); col*=1.-.34*smoothstep(lo-.12,lo,f)*(1.-wall)*smoothstep(.35,.8,vH.y);
      float w=1.55+.35*(n2-.5)+.25*(n3-.5); float e=abs(vW.x-px); float path=1.-smoothstep(w-.10-.12*n4,w+.14+far*.006,e);
      vec3 dust=mix(vec3(.86,.75,.58),vec3(.95,.87,.72),n2*.6+n3*.4*fine); col=mix(col,col*vec3(.8,.78,.66),(1.-smoothstep(w,w+1.6,e))*.6*step(d,300.)); path*=1.-smoothstep(215.,262.,d); col=mix(col,dust,path);
      diffuseColor.rgb=col*col;`, 0, 'varying vec2 vH;', '');
    const obc = m.onBeforeCompile; m.onBeforeCompile = (s) => { obc(s); s.vertexShader = s.vertexShader.replace('varying vec2 vH;', 'varying vec2 vH; attribute vec2 aH;').replace('#include <project_vertex>', 'vH=aH;\n#include <project_vertex>'); };
    m.extensions = { derivatives: true };
    const ground = new THREE.Mesh(g, m); ground.receiveShadow = true; ground.castShadow = false; ground.frustumCulled = false; scene.add(ground); }

  // ---------- small shape kit: everything becomes one coloured geometry ----------
  const join = (parts) => { let n = 0; const P = [], N = [], Q = [], I = []; for (const [g, col, fn] of parts) { const p = g.attributes.position, m = g.attributes.normal, c = col.map ? col : [col, col];
      g.computeBoundingBox(); const y0 = g.boundingBox.min.y, y1 = g.boundingBox.max.y, a = C(c[0]), b = C(c[1]), o = new THREE.Color();
      for (let i = 0; i < p.count; i++) { P.push(p.getX(i), p.getY(i), p.getZ(i)); N.push(m.getX(i), m.getY(i), m.getZ(i)); o.copy(a).lerp(b, clamp((p.getY(i) - y0) / (y1 - y0 || 1), 0, 1)); if (fn) o.multiplyScalar(fn(p.getX(i), p.getY(i), p.getZ(i))); Q.push(o.r, o.g, o.b); }
      if (g.index) for (let i = 0; i < g.index.count; i++) I.push(n + g.index.getX(i)); else for (let i = 0; i < p.count; i++) I.push(n + i); n += p.count; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(Q, 3)); g.setIndex(I); return g; };
  const weld = (g) => { const map = new Map(), p = g.attributes.position, P = [], I = []; for (let i = 0; i < p.count; i++) { const k = [p.getX(i), p.getY(i), p.getZ(i)].map((v) => Math.round(v * 1e4)).join(); if (!map.has(k)) { map.set(k, P.length / 3); P.push(p.getX(i), p.getY(i), p.getZ(i)); } I.push(map.get(k)); }
    const o = new THREE.BufferGeometry(); o.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); o.setIndex(I); return o; };
  const blob = (x, y, z, rx, ry, rz, det, rough, fr) => { const g = weld(new THREE.IcosahedronGeometry(1, det)), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const a = p.getX(i), b = p.getY(i), c = p.getZ(i), k = 1 + rough * (noise(a * fr + x * 3 + 9, b * fr + c * fr * 1.7 + z * 5 + 9) - .5) * 2; p.setXYZ(i, x + a * rx * k, y + b * ry * k, z + c * rz * k); } g.computeVertexNormals(); return g; };
  const tube = (x0, y0, z0, r0, x1, y1, z1, r1, sg) => { const a = new THREE.Vector3(x0, y0, z0), b = new THREE.Vector3(x1, y1, z1), g = new THREE.CylinderGeometry(r1, r0, a.distanceTo(b), sg || 7, 1); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize())); g.translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2); return g; };
  const crown = ['#46623F', '#A6BB80'];
  // small leaves standing out of a crown, lit as the crown is
  const leaves = (list, n, len, cols) => { const P = [], N = [], a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(); for (const [x, y, z, rx, ry, rz] of list) for (let i = 0; i < n; i++) { a.set(rnd() - .5, rnd() - .42, rnd() - .5).normalize(); b.set(rnd() - .5, rnd() - .5, rnd() - .5).normalize().lerp(a, .28).normalize(); c.crossVectors(a, b).normalize(); const l = len * (.6 + rnd() * .8), w = l * .24, k = .97 + rnd() * .1, X = x + a.x * rx * k, Y = y + a.y * ry * k, Z = z + a.z * rz * k;
      P.push(X - c.x * w, Y - c.y * w, Z - c.z * w, X + c.x * w, Y + c.y * w, Z + c.z * w, X + b.x * l, Y + b.y * l, Z + b.z * l); for (let j = 0; j < 3; j++) N.push(a.x, a.y, a.z); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); return [g, cols, (x, y, z) => .8 + .45 * noise(x * 9 + 40, y * 9 + z * 11 + 40)]; };
  const olive = (det, n, lv, len) => { const s = [], speck = (x, y, z) => .84 + .34 * noise(x * 6 + 30, y * 6 + z * 9 + 30);
    s.push([tube(0, -.4, 0, .34, .12, .9, .05, .22), ['#54402F', '#7A614A']], [tube(.12, .85, .05, .2, -.75, 1.9, .2, .1), '#6E5743'], [tube(.12, .85, .05, .2, .85, 1.95, -.2, .1), '#6E5743'], [tube(.1, .85, 0, .16, .1, 2.1, -.5, .08), '#6E5743']);
    const puffs = [[-1, 2.35, .25, 1.05], [1.05, 2.4, -.25, 1.1], [.05, 2.75, -.55, 1.15], [.1, 2.55, .75, .95], [-.55, 3.1, -.1, .85], [.65, 3.15, .2, .85], [0, 3.45, 0, .7]].slice(0, n), A = []; puffs.forEach(([x, y, z, r]) => { s.push([blob(x, y, z, r, r * .74, r, det, .26, 3.4), crown, speck]); A.push([x, y, z, r, r * .74, r]); }); s.push(leaves(A, lv, len, ['#54704A', '#C3D3A0'])); return join(s); };
  const cypress = (det, lv) => { const g = blob(0, 3.4, 0, .78, 3.5, .78, det, .16, 3), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i), k = 1.12 - .75 * ss(2.4, 7, y); p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k); } g.computeVertexNormals(); const A = [[0, 1.6, 0, .82, 1.4, .82], [0, 3.2, 0, .72, 1.6, .72], [0, 5, 0, .42, 1.5, .42]]; return join([[tube(0, -.5, 0, .16, 0, .6, 0, .14), '#5C4836'], leaves(A, lv, .2, ['#2C5039', '#6E9670']), [g, ['#20402F', '#5E8560'], (x, y, z) => .85 + .3 * noise(x * 7 + 9, y * 4 + z * 7 + 9)]]); };
  const M = new THREE.Matrix4(), Q4 = new THREE.Quaternion(), V = new THREE.Vector3(), S = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
  const plant = (geo, mat, list, shadow) => { const m = new THREE.InstancedMesh(geo, mat, list.length), c = new THREE.Color(); list.forEach((o, i) => { Q4.setFromAxisAngle(UP, o.r); m.setMatrixAt(i, M.compose(V.set(o.x, height(o.x, o.d) - .08 * o.s, -o.d), Q4, S.set(o.s, o.s * (o.h || 1), o.s))); m.setColorAt(i, c.setScalar(.88 + .24 * hash(o.x, o.d))); });
    m.castShadow = !!shadow; m.receiveShadow = !!shadow; m.frustumCulled = false; scene.add(m); return m; };
  const leaf = paint({}, 'float lf=vn(vW.xy*4.+vW.z*3.)*.5+vn(vW.zy*9.+vW.x*5.)*.5; diffuseColor.rgb*=.55+.95*lf; diffuseColor.g*=1.+.08*lf;', '.012*position.y*position.y*.5'), leafFar = paint({}, 'diffuseColor.rgb*=diffuseColor.rgb*.25+.85;');
  await rest();
  // Near trees are placed by hand for the picture, far ones by rule.
  const near = [[-13, 26, 1.35], [12.5, 31, 1.25], [-21, 40, 1.4], [23, 44, 1.3], [-9.5, 52, 1.1], [15, 58, 1.2], [-28, 63, 1.4], [31, 66, 1.3], [-17, 76, 1.2], [10, 74, 1], [36, 30, 1.4], [-34, 27, 1.45], [5, 90, 1.1], [-24, 96, 1.2], [26, 92, 1.2], [44, 82, 1.2], [-46, 84, 1.3]].map(([x, d, s]) => ({ x: x + pathX(d), d, s, r: rnd() * 6.3 }));
  plant(olive(low ? 2 : 3, 7, low ? 260 : 620, .19), leaf, near, true);
  plant(cypress(low ? 2 : 3, low ? 200 : 520), leaf, [[-17.5, 58, 1.1], [-19.4, 60, 1.35], [-21, 58.5, .95], [19, 78, 1.2], [20.8, 80, 1.45], [17.2, 81, 1], [38, 52, 1.25], [40, 54, 1]].map(([x, d, s]) => ({ x: x + pathX(d), d, s, r: rnd() * 6 })), true);
  { const o = [], c = []; let guard = 0; while (o.length < (low ? 230 : 460) && guard++ < 9000) { const d = 85 + 330 * Math.pow(rnd(), 1.2), x = (rnd() - .5) * d * 1.9; if (Math.abs(x - pathX(d)) < 7 || (d > 128 && d < 196 && x < -26 && x > -84) || (d > 176 && d < 222 && x > 48 && x < 92)) continue; const k = smooth(x, d) / STEP, f = k - Math.floor(k); if (terrMask(x, d) > .5 ? f > .62 : rnd() > .35) continue; (rnd() < .16 ? c : o).push({ x, d, s: 1.1 + rnd() * .7, r: rnd() * 6 }); }
    plant(olive(1, 5, low ? 14 : 40, .42), leafFar, o); plant(cypress(1, low ? 12 : 30), leafFar, c); }
  await rest();
  // Red anemones and grass beside the path: the hills of Judea after the first rain.
  { const f = [], g = [], blade = join([0, 1, 2, 3, 4].map((i) => { const a = i * 1.26, t = new THREE.BufferGeometry(), c = Math.cos(a), s = Math.sin(a); t.setAttribute('position', new THREE.Float32BufferAttribute([c * .035, 0, s * .035, -c * .035, 0, -s * .035, s * .22, .5 + .1 * (i % 3), c * .22], 3)); t.setAttribute('normal', new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0], 3)); return [t, ['#56743E', '#BECB82']]; }));
    const flower = join([[tube(0, 0, 0, .012, .02, .3, 0, .012, 4), '#6E8A4A'], [blob(.02, .33, 0, .1, .05, .1, 1, .1, 2), ['#B3241E', '#E8483A']], [blob(.02, .365, 0, .035, .025, .035, 0, 0, 1), '#2B2233']]);
    for (let i = 0; i < (low ? 5200 : 15000); i++) { const d = 5 + 78 * Math.pow(rnd(), 1.15), side = rnd() < .5 ? -1 : 1, off = 1.75 + 24 * Math.pow(rnd(), 1.9), x = pathX(d) + side * off; if (noise(x * .22 + 50, d * .22) < .34) continue; g.push({ x, d, s: (.30 + rnd() * .46) * (1 - .4 * ss(6, 24, off)), r: rnd() * 6 }); if (noise(x * .35, d * .35) > .62 && f.length < (low ? 240 : 620)) f.push({ x: x + rnd() * .5, d: d + rnd() * .5, s: .75 + rnd() * .6, r: rnd() * 6 }); }
    plant(blade, paint({ side: THREE.DoubleSide }, '', '.10*position.y'), g).receiveShadow = true; plant(flower, paint({}, '', '.12*position.y'), f).receiveShadow = true; }
  { const o = [], rock = join([[blob(0, .1, 0, .6, .42, .5, 1, .5, 1.7), ['#A99C86', '#E6DBC5'], (x, y, z) => .85 + .3 * noise(x * 5 + 9, z * 5 + 9)]]); for (let i = 0; i < (low ? 90 : 220); i++) { const d = 6 + 90 * rnd(), side = rnd() < .5 ? -1 : 1, x = pathX(d) + side * (2.1 + 26 * Math.pow(rnd(), 1.7)); o.push({ x, d, s: .22 + .8 * Math.pow(rnd(), 3), r: rnd() * 6 }); } plant(rock, paint({}, 'diffuseColor.rgb*=.8;'), o, true); }
  await rest();
  // A few stone houses on the hill; their windows light up at dusk.
  { const lit = paint({}, 'float win=step(.985,vColor.r)*step(vColor.b,.02); diffuseColor.rgb=mix(diffuseColor.rgb,mix(vec3(.10,.11,.15),vec3(.05),uNight),win); glow=win*uNight*vec3(1.5,.95,.42);');
    const house = (w, h, l, dome) => { const s = [[new THREE.BoxGeometry(w, h + 2, l).translate(0, h / 2 - 1, 0), ['#CDBB9C', '#EADDC2']], [new THREE.BoxGeometry(w + .3, .25, l + .3).translate(0, h, 0), '#F1E6CF']]; if (dome) s.push([new THREE.SphereGeometry(w * .3, 14, 8, 0, 6.3, 0, 1.57).translate(0, h, 0), '#F1E6CF']);
      for (let i = 0; i < 3; i++) for (let j = 0; j < Math.floor(h / 2.6); j++) if (hash(i + w, j + l) > .25) s.push([new THREE.BoxGeometry(.75, 1.15, .1).translate(-w / 2 + (i + .5) * w / 3, 1.5 + j * 2.6, l / 2 + .04), '#FF8800', () => 1]); return join(s); };
    const spots = [[-52, 176, 7, 5.4, 7, 0, .5], [-62, 180, 6, 3.2, 6, 1, .4], [-44, 184, 6, 3.4, 6, 0, .6], [-55, 190, 7, 6, 6, 1, .45], [-70, 188, 7, 4, 6, 0, .3], [-38, 192, 6, 5.4, 6, 0, .5], [64, 214, 7, 5.4, 7, 0, -.4], [74, 218, 6, 3.4, 6, 1, -.4]];
    for (const [x, d, w, h, l, dome, r] of spots) { const m = new THREE.Mesh(house(w, h, l, dome), lit); m.position.set(x, height(x, d), -d); m.rotation.y = r; m.scale.setScalar(1.35); scene.add(m); } }

  await rest();
  // ---------- two people walking ----------
  const skin = paint({}, ''), walkers = [['#A8674A', '#7A4632', '#E9DFD0', 1, -.62, 0], ['#5F6C93', '#414B70', '', .93, .55, 1.3]].map(([coat, dark, hat, s, side, ph]) => { const g = new THREE.Group(), add = (geo, p) => { const m = new THREE.Mesh(geo, skin); m.castShadow = true; m.receiveShadow = true; (p || g).add(m); return m; };
    const man = side < 0, coatG = new THREE.LatheGeometry([[.0, 1.5], [.10, 1.49], [.19, 1.44], [.225, 1.34], [.21, 1.18], [.19, 1.05], [.22, .92], [.26, .76], [.24, .74], [0, .78]].reverse().map(([a, b]) => new THREE.Vector2(a, b)), 20); coatG.scale(1, 1, .72);
    const parts = [[coatG, [dark, coat]], [tube(0, 1.46, 0, .062, 0, 1.6, .01, .055, 10), '#B08058'], [blob(0, 1.68, -.01, .1, .13, .115, 2, 0, 1), '#BE8560'], [blob(0, 1.72, .012, .112, .1, .125, 2, .05, 3), man ? '#D9D4CB' : '#5A3E30']];
    if (hat) parts.push([new THREE.CylinderGeometry(.1, .118, .1, 18).translate(0, 1.8, 0), hat], [new THREE.CylinderGeometry(.185, .19, .016, 22).translate(0, 1.755, 0), hat]);
    if (man) parts.push([blob(0, 1.23, .185, .125, .165, .075, 2, .05, 2), ['#6B5A3E', '#A08A5F']], [tube(-.11, 1.44, .06, .018, -.11, 1.1, .17, .018, 5), '#5A4B34'], [tube(.11, 1.44, .06, .018, .11, 1.1, .17, .018, 5), '#5A4B34']);
    else parts.push([blob(0, 1.5, .02, .13, .06, .11, 2, .1, 3), '#D8A24A'], [blob(0, 1.71, .125, .062, .062, .06, 2, .05, 3), '#5A3E30']);
    add(join(parts));
    const limb = (x, y, cloth, end, len, r, foot) => { const h = new THREE.Group(); h.position.set(x, y, 0); const q = [[tube(0, 0, 0, r, 0, -len, 0, r * .74, 10), cloth], [blob(0, 0, 0, r * 1.02, r, r * 1.02, 1, 0, 1), cloth]]; q.push(foot ? [blob(0, -len - .02, -.045, r * .8, .045, .12, 1, 0, 1), end] : [blob(0, -len - .02, 0, .036, .05, .036, 1, 0, 1), end]); add(join(q), h); g.add(h); return h; };
    const L = limb(-.09, .84, '#5E5648', '#2E2823', .76, .075, 1), R = limb(.09, .84, '#5E5648', '#2E2823', .76, .075, 1), a = limb(-.225, 1.4, coat, '#BE8560', .52, .052), b = limb(.225, 1.4, coat, '#BE8560', .52, .052); a.rotation.z = -.1; b.rotation.z = .1;
    if (man) add(tube(0, -.5, -.16, .013, 0, -1.45, .1, .011, 6).translate(-.03, 0, 0) && join([[tube(-.02, -.46, -.1, .014, -.02, -1.36, -.02, .012, 6), '#6B4B32']]), a);
    g.scale.setScalar(s * 1.12); scene.add(g); return { g, L, R, a, b, side, ph }; });
  const lamp = new THREE.Group(); lamp.add(new THREE.Mesh(new THREE.SphereGeometry(.075, 12, 8), new THREE.MeshBasicMaterial({ color: '#FFE2A6' })));
  const halo = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 2.6), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: U, vertexShader: 'varying vec2 v;void main(){v=uv-.5;gl_Position=projectionMatrix*(modelViewMatrix*vec4(0.,0.,0.,1.)+vec4(position.xy,.2,0.));}', fragmentShader: 'varying vec2 v;uniform float uNight;void main(){float a=max(0.,1.-length(v)*2.);gl_FragColor=vec4(vec3(1.,.66,.3)*a*a*a*.9*uNight,1.);}' })); lamp.add(halo); scene.add(lamp);
  // ---------- birds ----------
  const birds = new THREE.Group(), wing = paint({ side: THREE.DoubleSide }, ''); for (let i = 0; i < 6; i++) { const b = new THREE.Group(); [-1, 1].forEach((s) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, -.35, 0, 0, .3, s * 1.5, .1, .15], 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0], 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(Array(9).fill(.09), 3)); b.add(new THREE.Mesh(g, wing)); }); birds.add(b); } scene.add(birds);

  // ---------- sky ----------
  const sky = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ depthWrite: false, depthTest: false, uniforms: Object.assign({ uInv: { value: new THREE.Matrix4() } }, U),
    vertexShader: 'varying vec3 vR;uniform mat4 uInv;void main(){vec4 p=uInv*vec4(position.xy,1.,1.);vR=p.xyz/p.w-cameraPosition;gl_Position=vec4(position.xy,1.,1.);}',
    fragmentShader: `precision highp float;varying vec3 vR;uniform vec3 uTop,uMid,uHor,uSun,uSunCol,uMoon;uniform float uTime,uNight;${NOISE}
      float fb(vec2 p){return vn(p)*.5+vn(p*2.03+3.1)*.27+vn(p*4.1+7.7)*.15+vn(p*8.3+1.3)*.08;}
      void main(){vec3 r=normalize(vR);float y=max(r.y,0.);vec3 c=mix(uHor,uMid,smoothstep(0.,.16,y));c=mix(c,uTop,smoothstep(.1,.46,y));
        float s=max(dot(r,uSun),0.),up=smoothstep(-.10,.02,uSun.y);c=mix(c,uHor*1.02+.05,pow(s,7.)*.55*up);c=mix(c,mix(vec3(1.,.95,.80),uSunCol,.30),(pow(s,70.)*.38+pow(s,600.)*.45)*up);
        vec2 q=r.xz/(r.y+.16)*1.15+vec2(uTime*.006,0.);float cl=smoothstep(.50,.82,fb(q*vec2(.8,1.7)))*smoothstep(.02,.16,y)*(1.-smoothstep(.45,.8,y));
        vec3 cc=mix(uHor*1.03+.03,vec3(1.),.35*(1.-uNight)*(1.-smoothstep(.5,.8,uNight)));c=mix(c,mix(cc,uMid*1.12,uNight),cl*.5*(1.-.55*uNight));
        float disc=smoothstep(.99915,.99940,dot(r,uSun))*step(-.2,uSun.y);c=mix(c,mix(vec3(1.,.985,.93),uSunCol,.12),disc);
        vec3 m=normalize(uMoon);float md=dot(r,m);vec3 rt=normalize(cross(vec3(0.,1.,0.),m));float cut=distance(r,normalize(m+rt*.0150+vec3(0.,.006,0.)));float mo=smoothstep(.0262,.0250,distance(r,m))*smoothstep(.0235,.0250,cut);
        c+=uNight*(vec3(.45,.48,.75)*pow(max(md,0.),90.)*.35);c=mix(c,vec3(1.,.96,.85),mo*uNight);
        vec2 g=vec2(atan(r.x,-r.z),asin(r.y))*62.;vec2 id=floor(g);float h=h2(id);vec2 o=vec2(h2(id+3.3),h2(id+8.1))*.7+.15;float st=step(.86,h)*smoothstep(.10*(.4+h2(id+1.7)),.0,length(fract(g)-o));
        c+=st*uNight*uNight*smoothstep(.05,.3,y)*(.65+.35*sin(uTime*1.6+h*90.))*vec3(1.,.95,.85);
        c+=(h2(gl_FragCoord.xy)-.5)/255.;gl_FragColor=vec4(c,1.);
        #include <colorspace_fragment>
      }` })); sky.frustumCulled = false; sky.renderOrder = -1; scene.add(sky);

  // ---------- a moment of the day ----------
  let W = 1, H = 1; const ground = (x, d) => height(x, d), VP = new THREE.Matrix4();
  const api = { scene, cam, resize(w, h) { W = w; H = h; },
    // walk: metres walked, eased by the caller so that people take real steps when the page moves
    render(day, time, walk, view) { // view: {y: where the skyline sits, 0 top .. 1 bottom, x: shift of the path to the side, z: closer (>1) or wider, up: metres above the usual height}
      view = view || { y: .4, x: 0 };
      at(day); const portrait = clamp(1.25 - W / H, 0, 1), night = ss(.8, .97, day); U.uTime.value = time; U.uNight.value = night;
      U.uTop.value.copy(now[1]); U.uMid.value.copy(now[2]); U.uHor.value.copy(now[3]); U.uHaze.value.copy(now[4]); U.uSunCol.value.copy(now[5]);
      // the sun rises on the right, passes overhead and sets on the left
      const s = clamp(day / .8, 0, 1.15), el = .185 + .95 * Math.pow(Math.sin(clamp(s, 0, 1) * Math.PI), 1.7) - .30 * ss(.95, 1.1, s), az = mix(.075, -.10, s);
      U.uSun.value.set(Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el)).normalize();
      U.uMoon.value.set(.21 - .11 * portrait, .15 + (.15 - .03 * portrait) * ss(.85, 1, day), -1).normalize();
      const lx = night > .5 ? .75 : mix(.95, -.95, s), ly = night > .5 ? .75 : Math.max(.26, Math.sin(clamp(s, 0, 1) * Math.PI) * 1.25), dim = 1 - .75 * ss(.44, .5, night) * (1 - ss(.5, .56, night));
      const cd = 2 + walk * .92, cx = pathX(cd + 10) * .55 + pathX(cd) * .45, cy = ground(pathX(cd), cd) + 4.3 + .8 * portrait + (view.up || 0);
      cam.fov = 2 * Math.atan(Math.tan(mix(38, 64, portrait) * Math.PI / 360) / (view.z || 1)) * 180 / Math.PI; cam.aspect = W / H; cam.position.set(cx + .15 * Math.sin(time * .13), cy + .06 * Math.sin(time * .21), -cd);
      cam.lookAt(pathX(cd + 46) * .6 + cx * .4, cy + 1.6 + 1.2 * night, -(cd + 46));
      // put the skyline exactly where the page asks for it
      cam.clearViewOffset(); cam.updateMatrixWorld(); V.copy(cam.position); V.y += 7; V.z -= 100; V.project(cam);
      cam.setViewOffset(W, H, -W * view.x, ((1 - V.y) / 2 - view.y) * H, W, H); cam.updateProjectionMatrix();
      sky.material.uniforms.uInv.value.copy(VP.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)).invert();
      sun.target.position.set(cx, cy - 3, -(cd + 36)); sun.position.copy(sun.target.position).add(V.set(lx, ly, -.55).normalize().multiplyScalar(120)); sun.target.updateMatrixWorld();
      sun.color.copy(now[5]); sun.intensity = now[6] * dim; hemi.color.copy(now[7]); hemi.groundColor.copy(now[8]); hemi.intensity = now[9];
      for (const w of walkers) { const d = 23 + walk + (w.side > 0 ? .25 : 0), x = pathX(d) + w.side * .95, y = ground(x, d), t = walk * 4.1 + w.ph, still = 1, sw = Math.sin(t) * .52 * still; w.g.position.set(x, y + .035 * Math.abs(Math.cos(t)), -d); w.g.rotation.y = Math.atan2(-(pathX(d + 1) - pathX(d)), 1); w.L.rotation.x = sw; w.R.rotation.x = -sw; w.a.rotation.x = -sw * .7; w.b.rotation.x = sw * .7; }
      const w1 = walkers[1].g.position; lamp.visible = night > .02; lamp.position.set(w1.x + .42, w1.y + .85 + .02 * Math.sin(time * 2), w1.z - .15); U.uLamp.value.copy(lamp.position); lamp.scale.setScalar(clamp(night * 1.5, .01, 1));
      birds.visible = day > .06 && day < .8; if (birds.visible) birds.children.forEach((b, i) => { const u = (time * .011 + i * .02 + day * 1.2 + .1) % 1; b.position.set(cx + mix(70, -70, u) + i * 2.2, cy + 20 + 3 * Math.sin(i * 2.1) + 4 * Math.sin(u * 5), -(cd + 105 + i * 5)); const f = Math.sin(time * 5 + i * 1.7) * .5 + .15; b.children[0].rotation.z = -f; b.children[1].rotation.z = f; b.rotation.y = Math.PI / 2; });
      renderer.render(scene, cam);
    } };
  return api;
};
})(typeof window !== 'undefined' ? window : globalThis);
