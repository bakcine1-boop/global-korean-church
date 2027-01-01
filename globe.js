/* 신앙의 유산 글로벌판 · 한국의 등불에서 바다 건너 교회까지 (WebGL2, 외부 라이브러리 없음)
   지형: Terrain Tiles 고도 자료, 해안선과 호수: Natural Earth. 한국의 등불은 시·군·구 안에 흩어 놓은 대략의 자리다. */
(function () {
  'use strict';
  var RAD = Math.PI / 180, FOV = 30 * RAD, TF = Math.tan(FOV / 2);
  var G = window.Globe = { ok: false, cam: { lon: 127.8, lat: 36.3, d: .4, el: 48, sx: 0, sy: 0 }, head: 0, kr: 1, dest: 0, time: 0, port: 0, world: 0, send: 0, lamps: [], arcs: [] };
  var v = function (lon, lat, r) { r = r || 1; var a = lon * RAD, b = lat * RAD, c = Math.cos(b); return [Math.sin(a) * c * r, Math.sin(b) * r, Math.cos(a) * c * r]; };
  var dot = function (a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }, add = function (a, b, k) { return [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k]; };
  var nrm = function (a) { var l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }, crs = function (a, b) { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; };
  var slerp = function (a, b, t) { var w = Math.acos(Math.max(-1, Math.min(1, dot(a, b)))), s = Math.sin(w); if (s < 1e-5) return a.slice(); var p = Math.sin((1 - t) * w) / s, q = Math.sin(t * w) / s; return [a[0] * p + b[0] * q, a[1] * p + b[1] * q, a[2] * p + b[2] * q]; };
  G.vec = v; G.slerp = slerp; G.ll = function (p) { return [Math.atan2(p[0], p[2]) / RAD, Math.asin(Math.max(-1, Math.min(1, p[1]))) / RAD]; };

  function sh(gl, t, s) { var o = gl.createShader(t); gl.shaderSource(o, '#version 300 es\nprecision highp float;precision highp sampler2D;\n' + s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(o)); return o; }
  function prog(gl, a, b, at) { var p = gl.createProgram(); gl.attachShader(p, sh(gl, gl.VERTEX_SHADER, a)); gl.attachShader(p, sh(gl, gl.FRAGMENT_SHADER, b)); at.forEach(function (n, i) { gl.bindAttribLocation(p, i, n); }); gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p)); var u = {}, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); for (var i = 0; i < n; i++) { var k = gl.getActiveUniform(p, i).name; u[k] = gl.getUniformLocation(p, k); } return { p: p, u: u }; }

  var CAM = 'uniform vec3 uC,uR,uU,uF;uniform vec4 uV;'; // uV: 가로비, tan(fov/2), 화면 밀기 x·y
  var PROJ = CAM + 'vec4 pj(vec3 p){vec3 q=p-uC;float z=dot(q,uF);return vec4((dot(q,uR)/(uV.y*uV.x)+uV.z*z),(dot(q,uU)/uV.y+uV.w*z),z*.999-.0005,z);}float vis(vec3 p){vec3 e=normalize(uC-p);return smoothstep(-.01,.05,dot(normalize(p),e));}';

  var EARTH_F = CAM + 'uniform sampler2D uT,uK,uM,uH,uA,uE;uniform vec2 uZ;uniform float uTi;in vec2 vP;out vec4 o;const float PI=3.14159265;' +
    'float h1(vec3 p){p=fract(p*.3183099+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}' +
    'vec3 pat(sampler2D t,vec2 ll,vec4 b,vec3 c){vec2 q=vec2((ll.x-b.x)/(b.z-b.x),(b.w-ll.y)/(b.w-b.y));vec2 g=fwidth(q);if(q.x<0.||q.y<0.||q.x>1.||q.y>1.)return c;vec2 e=smoothstep(0.,.16,q)*smoothstep(0.,.16,1.-q);return mix(c,textureGrad(t,q,vec2(g.x,0.)*.8,vec2(0.,g.y)*.8).rgb,e.x*e.y);}' +
    'void main(){vec2 s=vP-uV.zw;vec3 D=normalize(uF+uR*s.x*uV.x*uV.y+uU*s.y*uV.y);float b=dot(uC,D),c=dot(uC,uC)-1.,q=b*b-c;' +
    'vec3 sun=normalize(uR*.86+uU*.5+uF*.34);vec3 col;vec3 near=uC-D*b;float lim=length(near);vec3 ln=near/lim;float w=smoothstep(-.35,.95,dot(ln,sun));vec3 air=mix(vec3(.17,.30,.52),vec3(.98,.62,.42),w);' +
    '{float h=max(0.,lim-1.);float sc=mix(26.,60.,uZ.x);float a=exp(-h*sc)*mix(.62,.9,w)+exp(-h*sc*.22)*.17;' +
      'vec3 sd=floor(D*190.);float r=h1(sd);vec3 f=fract(D*190.)-.5;float st=step(.9952,r)*smoothstep(.34,.0,length(f))*(.35+.65*fract(r*913.));col=vec3(.018,.027,.046)+vec3(.8,.86,1.)*st*.75*(1.-min(1.,a*2.));col+=air*a*(b<0.?1.:0.);}' +
    'float ed=b<0.?clamp(q/max(fwidth(q),1e-7),0.,1.):0.;vec3 sky=col;if(q>0.&&b<0.){float t=-b-sqrt(q);vec3 p=uC+D*t;vec3 n=normalize(p);float la=asin(clamp(n.y,-1.,1.)),lo=atan(n.x,n.z);vec2 u=vec2(lo/(2.*PI)+.5,.5-la/PI);float u2=fract(u.x+.5)-.5;vec2 gx=vec2(dFdx(u.x),dFdx(u.y)),gy=vec2(dFdy(u.x),dFdy(u.y));float a2=dFdx(u2),b2=dFdy(u2);if(abs(a2)+abs(b2)<abs(gx.x)+abs(gy.x)){gx.x=a2;gy.x=b2;}' +
      'vec3 c0=textureGrad(uT,u,gx,gy).rgb;vec2 ll=vec2(lo,la)*180./PI;c0=pat(uA,ll,vec4(98.,20.,152.,54.),c0);c0=pat(uE,ll,vec4(-14.,36.,32.,62.),c0);c0=pat(uK,ll,vec4(121.,31.,135.,44.),c0);c0=pat(uM,ll,vec4(-84.,33.5,-70.,44.5),c0);c0=pat(uH,ll,vec4(-162.,17.5,-153.5,23.5),c0);' +
      'float sea=smoothstep(.02,-.02,c0.r-c0.b*.62);c0=mix(c0,vec3(.034,.062,.1),sea*.72);float fr=1.-max(0.,dot(n,-D));float dy=smoothstep(-.1,1.,dot(n,sun));' +
      'col=c0*c0*1.55+c0*.36;col*=mix(vec3(.76,.86,1.),vec3(1.65,1.14,.86),dy*.85);' +
      'vec3 hv=normalize(sun-D);col+=vec3(.95,.56,.36)*sea*pow(max(0.,dot(n,hv)),22.)*.2;' +
      'float hz=pow(fr,mix(3.2,4.6,uZ.x));col=mix(col,air*mix(.5,.82,w),hz*.78);col=mix(sky,col,ed);}' +
    'col=mix(col,col*col*(3.-2.*col),.12);col+=(fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453)-.5)/255.;o=vec4(col,1.);}';

  G.init = function (cv, im, lamps, dest) {
    var gl = cv.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance' }); if (!gl) return false;
    G.gl = gl; G.cv = cv;
    var an = gl.getExtension('EXT_texture_filter_anisotropic');
    var tex = function (i, m, rep) { var t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, m); gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, rep ? gl.REPEAT : gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); if (an) gl.texParameterf(gl.TEXTURE_2D, an.TEXTURE_MAX_ANISOTROPY_EXT, 8); };
    var mx = gl.getParameter(gl.MAX_TEXTURE_SIZE); if (mx < 4096) return false;
    [im.earth, im.kr, im.md, im.hi, im.ea, im.eu].forEach(function (m, i) { tex(i, m, !i); });
    var E = prog(gl, 'in vec2 aP;out vec2 vP;void main(){vP=aP;gl_Position=vec4(aP,0.,1.);}', EARTH_F, ['aP']);
    var L = prog(gl, PROJ + 'in vec3 aP;in vec4 aS;uniform float uPx,uTi,uKr,uD,uBl;out float vA;void main(){vec4 q=pj(aP);gl_Position=q;float z=q.w;float s=clamp(uPx*.00125/z,uPx*.00095,uPx*.0042)*aS.x;gl_PointSize=(uBl>.5?s*8.:s*1.35);float tw=.82+.18*sin(uTi*aS.z+aS.y*40.);vA=vis(aP)*tw*uKr*(uBl>.5?.0085:.3)*min(1.6,pow(.5/uD,1.2))*smoothstep(0.,.01,z);}',
      'in float vA;uniform float uBl;out vec4 o;void main(){vec2 p=gl_PointCoord*2.-1.;float r=dot(p,p);if(r>1.)discard;float a=uBl>.5?pow(1.-r,2.):smoothstep(1.,.1,r);vec3 c=uBl>.5?vec3(1.,.66,.3):mix(vec3(1.,.66,.28),vec3(1.,.88,.62),smoothstep(.5,0.,r));o=vec4(c*a*vA,1.);}', ['aP', 'aS']);
    var T = prog(gl, PROJ + 'in vec3 aA,aB;in vec2 aK;uniform vec2 uW;uniform float uHe;out float vS,vT,vV;void main(){vec4 a=pj(aA),b=pj(aB);vec2 d=(b.xy/b.w-a.xy/a.w)*vec2(uV.x,1.);d=length(d)>1e-6?normalize(d):vec2(1.,0.);float g=smoothstep(.09,0.,uHe-aK.y)*step(aK.y,uHe);float w=mix(uW.x,uW.x*2.1,g);vec2 n=vec2(-d.y/uV.x,d.x)*aK.x*w*2./uW.y;a.xy+=n*a.w;gl_Position=a;vS=aK.x;vT=aK.y;vV=vis(aA*.985)*smoothstep(0.,.03,a.w);}',
      'in float vS,vT,vV;uniform float uHe,uFd,uAl;out vec4 o;void main(){if(vT>uHe)discard;float e=1.-abs(vS);float tr=exp(-(uHe-vT)*17.);float a=uAl*(smoothstep(0.,.75,e)*(.34+tr*.9*uFd))*vV*smoothstep(0.,.012,vT);o=vec4(mix(vec3(1.,.70,.36),vec3(1.,.93,.78),tr)*a,1.);}', ['aA', 'aB', 'aK']);
    var S1 = prog(gl, PROJ + 'uniform vec3 uP;uniform float uSz;void main(){vec4 q=pj(uP);gl_Position=q;gl_PointSize=uSz;}', 'uniform float uA,uTi,uRg;out vec4 o;void main(){vec2 p=gl_PointCoord*2.-1.;float r=length(p);if(r>1.)discard;float a=exp(-r*r*70.)*1.5+exp(-r*r*14.)*.55+pow(1.-r,3.)*.34;float f=fract(uTi*.23);a+=uRg*smoothstep(.018,.0,abs(r-f*.92))*(1.-f)*.5;o=vec4(mix(vec3(1.,.69,.33),vec3(1.,.97,.88),exp(-r*r*40.))*a*uA,1.);}', []);

    var W = prog(gl, PROJ + 'in vec3 aP,aS;uniform float uDp;out float vA,vK;void main(){vec4 q=pj(aP);gl_Position=q;gl_PointSize=min(aS.x*uDp,500.);vA=aS.y*vis(aP);vK=aS.z;}', 'in float vA,vK;out vec4 o;void main(){vec2 p=gl_PointCoord*2.-1.;float r=length(p);if(r>1.||vA<.004)discard;float a=mix(exp(-r*r*46.)*1.2+exp(-r*r*10.)*.34+pow(1.-r,3.)*.2,exp(-r*r*70.)*1.5+exp(-r*r*14.)*.55+pow(1.-r,3.)*.34,vK);o=vec4(mix(vec3(1.,.66,.3),mix(vec3(1.,.86,.62),vec3(1.,.97,.88),vK),exp(-r*r*40.))*a*vA,1.);}', ['aP', 'aS']);
    var vao = function (f) { var a = gl.createVertexArray(); gl.bindVertexArray(a); f(); return a; }, bf = function (l, d, n, st, of) { if (d) { gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, d, gl.STATIC_DRAW); } gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, n, gl.FLOAT, false, st || 0, of || 0); };
    var vE = vao(function () { bf(0, new Float32Array([-1, -1, 3, -1, -1, 3]), 2); }), N = lamps.length / 2, A = new Float32Array(N * 7);
    for (var i = 0; i < N; i++) { var p = v(121 + lamps[i * 2] / 65535 * 14, 31 + lamps[i * 2 + 1] / 65535 * 13, 1.0006), r = (i * 0.61803398875) % 1; A.set([p[0], p[1], p[2], .72 + r * r * .7, r, .5 + ((i * .4142) % 1) * 1.6, 0], i * 7); }
    var vL = vao(function () { bf(0, A, 3, 28, 0); bf(1, null, 4, 28, 12); });
    // 빛의 길: 인천 → 호놀룰루 → 교회. 대권을 따라 가운데가 살짝 떠오른다
    var way = [[126.62, 37.46], [-157.87, 21.31], [dest.lon, dest.lat]], M = 220, PT = [];
    G.pathAt = function (t) { t = Math.max(0, Math.min(1, t)); var s = t < .5 ? 0 : 1, k = s ? t * 2 - 1 : t * 2, a = v(way[s][0], way[s][1]), b = v(way[s + 1][0], way[s + 1][1]), w = Math.acos(dot(a, b)), q = slerp(a, b, k), h = 1.0012 + Math.sin(Math.PI * k) * w * .085; return [q[0] * h, q[1] * h, q[2] * h]; };
    for (i = 0; i <= M * 2; i++) PT.push(G.pathAt(i / (M * 2)));
    var R = new Float32Array(PT.length * 2 * 8); PT.forEach(function (p, i) { var a = i < PT.length - 1 ? PT[i + 1] : add(p, add(p, PT[i - 1], -1), 1); [1, -1].forEach(function (s, k) { R.set([p[0], p[1], p[2], a[0], a[1], a[2], s, i / (M * 2)], (i * 2 + k) * 8); }); });
    var vT = vao(function () { bf(0, R, 3, 32, 0); bf(1, null, 3, 32, 12); bf(2, null, 2, 32, 24); }), v0 = gl.createVertexArray(), dP = v(dest.lon, dest.lat, 1.0006), hP = v(way[1][0], way[1][1], 1.0006);

    // 나라와 교회의 등불은 한 번에 그린다. 파송의 빛은 한국에서 각 대륙으로 뻗는다
    var wB = gl.createBuffer(), wD = new Float32Array(6 * 640), vW = gl.createVertexArray(); gl.bindVertexArray(vW); gl.bindBuffer(gl.ARRAY_BUFFER, wB); gl.bufferData(gl.ARRAY_BUFFER, wD.byteLength, gl.DYNAMIC_DRAW); [0, 1].forEach(function (l) { gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, 3, gl.FLOAT, false, 24, l * 12); });
    var arcs = G.arcs.map(function (r) { var a = v(127.3, 36.6), b = v(r.lon, r.lat), w = Math.acos(dot(a, b)), n = 90, P = [], D = new Float32Array((n + 1) * 16); for (var i = 0; i <= n; i++) { var k = i / n, q = slerp(a, b, k), h = 1.0012 + Math.sin(Math.PI * k) * w * .11; P.push([q[0] * h, q[1] * h, q[2] * h]); } P.forEach(function (p, i) { var z = i < n ? P[i + 1] : add(p, add(p, P[i - 1], -1), 1); [1, -1].forEach(function (s, j) { D.set([p[0], p[1], p[2], z[0], z[1], z[2], s, i / n], (i * 2 + j) * 8); }); }); r.p = v(r.lon, r.lat, 1.0006); r.w = w / Math.PI; r.v = vao(function () { bf(0, D, 3, 32, 0); bf(1, null, 3, 32, 12); bf(2, null, 2, 32, 24); }); r.n = (n + 1) * 2; return r; });

    G.basis = function () { var c = G.cam, T0 = v(c.lon, c.lat), no = nrm(add([0, 1, 0], T0, -T0[1])), e = c.el * RAD, C = add(add(T0, T0, c.d * Math.sin(e)), no, -c.d * Math.cos(e)), F = nrm(add(T0, C, -1)), Rr = nrm(crs(F, T0)), U = crs(Rr, F); if (c.el > 88) { Rr = nrm(crs(no, T0)); U = crs(Rr, F); } return { C: C, F: F, R: Rr, U: U }; };
    G.project = function (p) { if (!G.B) G.B = G.basis(); var b = G.B, q = add(p, b.C, -1), z = dot(q, b.F), a = cv.width / cv.height; var e = nrm(add(b.C, p, -1)); return { x: (dot(q, b.R) / (TF * a * z) + G.cam.sx + 1) / 2, y: (1 - (dot(q, b.U) / (TF * z) + G.cam.sy)) / 2, v: z > 0 && dot(nrm(p), e) > .03 }; };
    var cam = function (P) { var u = P.u, b = G.B; gl.useProgram(P.p); gl.uniform3fv(u.uC, b.C); gl.uniform3fv(u.uR, b.R); gl.uniform3fv(u.uU, b.U); gl.uniform3fv(u.uF, b.F); gl.uniform4f(u.uV, cv.width / cv.height, TF, G.cam.sx, G.cam.sy); };
    gl.useProgram(E.p);[['uT', 0], ['uK', 1], ['uM', 2], ['uH', 3], ['uA', 4], ['uE', 5]].forEach(function (a) { gl.uniform1i(E.u[a[0]], a[1]); });
    G.draw = function () {
      var H = cv.height, d = G.cam.d; G.B = G.basis(); gl.viewport(0, 0, cv.width, H); gl.disable(gl.BLEND); cam(E); gl.uniform2f(E.u.uZ, Math.max(0, Math.min(1, 1 - (d - .2) / 1.6)), 0); gl.uniform1f(E.u.uTi, G.time); gl.bindVertexArray(vE); gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
      if (G.kr > .01) { cam(L); gl.uniform1f(L.u.uPx, H); gl.uniform1f(L.u.uTi, G.time); gl.uniform1f(L.u.uKr, G.kr); gl.uniform1f(L.u.uD, d); gl.bindVertexArray(vL); [1, 0].forEach(function (b) { gl.uniform1f(L.u.uBl, b); gl.drawArrays(gl.POINTS, 0, N); }); }
      if (G.head > .001 && G.world < .99) { cam(T); gl.uniform2f(T.u.uW, G.dpr * 1.5, H); gl.uniform1f(T.u.uHe, G.head); gl.uniform1f(T.u.uAl, 1 - G.world); gl.uniform1f(T.u.uFd, 1 - Math.max(G.dest, G.port * (G.head < .505 ? .6 : 0))); gl.bindVertexArray(vT); gl.drawArrays(gl.TRIANGLE_STRIP, 0, PT.length * 2); }
      var spot = function (p, sz, a, rg) { if (a < .01) return; var q = G.project(p); if (!q.v) return; cam(S1); gl.bindVertexArray(v0); gl.uniform3fv(S1.u.uP, p); gl.uniform1f(S1.u.uSz, Math.min(sz * G.dpr, 500)); gl.uniform1f(S1.u.uA, a); gl.uniform1f(S1.u.uTi, G.time); gl.uniform1f(S1.u.uRg, rg); gl.drawArrays(gl.POINTS, 0, 1); };
      if (G.head > .002 && G.head < .999) spot(G.pathAt(G.head), 74, .95 * (1 - G.world), 0);
      if (G.world > .01) {
        var n = 0; G.lamps.forEach(function (l) { var a = l.a * G.world; if (a < .01 || n >= 640) return; wD.set([l.p[0], l.p[1], l.p[2], l.s * (l.hot ? 1.45 : 1), a, l.k], n++ * 6); });
        if (n) { cam(W); gl.uniform1f(W.u.uDp, G.dpr); gl.bindBuffer(gl.ARRAY_BUFFER, wB); gl.bufferSubData(gl.ARRAY_BUFFER, 0, wD, 0, n * 6); gl.bindVertexArray(vW); gl.drawArrays(gl.POINTS, 0, n); }
        if (G.send > .01) arcs.forEach(function (r) { var h = Math.max(0, Math.min(1, G.send * 1.5 - r.w * .5)); if (h < .002) return; cam(T); gl.uniform2f(T.u.uW, G.dpr * r.t, H); gl.uniform1f(T.u.uHe, h * 1.0001); gl.uniform1f(T.u.uFd, 1 - h); gl.uniform1f(T.u.uAl, G.world * r.a); gl.bindVertexArray(r.v); gl.drawArrays(gl.TRIANGLE_STRIP, 0, r.n); spot(r.p, r.z, G.world * r.a * Math.max(0, h * 6 - 5) * .8, 0); });
      }
      spot(hP, 90, G.port, 0); spot(dP, 210, G.dest, 1);
    };
    G.size = function (w, h, dpr) { G.dpr = dpr; var a = Math.round(w * dpr), b = Math.round(h * dpr); if (cv.width !== a || cv.height !== b) { cv.width = a; cv.height = b; } };
    return G.ok = true;
  };
})();
