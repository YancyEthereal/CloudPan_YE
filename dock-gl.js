
(function (root) {
  'use strict';
  const SLOTS = 5, PLUS = 2;
  const LABELS = ['首页', '数码', '', '发现', '我的'];
  const GREEN = '#1DB86A';

  const VS = 'attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}';
  const FS = `precision highp float;
uniform sampler2D uFeed, uIcon;
uniform vec2 uView;      // 画面尺寸（CSS 像素）
uniform float uDpr, uFeedH, uScroll;
uniform vec4 uBar;       // 底栏：中心 x y，宽 高
uniform vec4 uBarP;      // 圆角，染色透明度，模糊半径，边缘折射
uniform vec3 uTint, uSelC;
uniform vec4 uSel;       // 选中胶囊：中心 x，宽，高，透明度
uniform vec4 uLens;      // 透镜：中心 x y，宽 高
uniform vec4 uLensP;     // 出现程度，放大倍数，边缘折射，彩边
uniform vec4 uIconR;     // 图标条：左边 x，每格宽，顶部 y，行高
uniform vec4 uSelW;      // 每格的“选中”程度（0..3）
uniform float uSelW4, uShadow, uRim, uLight;

float sdPill(vec2 p, vec2 hs, float r){ vec2 q = abs(p) - hs + r; return length(max(q, 0.)) + min(max(q.x, q.y), 0.) - r; }
vec3 feed(vec2 p){ return texture2D(uFeed, clamp(vec2(p.x / uView.x, (p.y + uScroll) / uFeedH), 0., 1.)).rgb; }
vec3 feedB(vec2 p, float b){
  if (b < .5) return feed(p);
  vec3 s = vec3(0.);
  for (int i = -2; i <= 2; i++) for (int j = -2; j <= 2; j++) s += feed(p + vec2(float(i), float(j)) * b * .6);
  return s / 25.;
}
float selW(float k){ return k < .5 ? uSelW.x : k < 1.5 ? uSelW.y : k < 2.5 ? uSelW.z : k < 3.5 ? uSelW.w : uSelW4; }
float barD(vec2 p){ vec2 h = uBar.zw * .5; return sdPill(p - uBar.xy, h, min(uBarP.x, h.y)); }

// 没有透镜时的画面：信息流 → 底栏玻璃 → 选中胶囊 → 图标
vec3 base(vec2 p){
  vec3 col = feed(p);
  vec2 h = uBar.zw * .5; float r = min(uBarP.x, h.y);
  float ds = sdPill(p - uBar.xy - vec2(0., 6.), h, r);
  col *= 1. - uShadow * (1. - smoothstep(-4., 20., ds));
  float d = barD(p);
  if (d < 1.) {
    vec2 e = vec2(.5, 0.);
    vec2 n = normalize(vec2(barD(p + e.xy) - barD(p - e.xy), barD(p + e.yx) - barD(p - e.yx)) + 1e-6);
    float t = clamp(-d / 12., 0., 1.);
    vec3 g = feedB(p - n * pow(1. - t, 2.) * uBarP.w, uBarP.z);
    g = mix(g, uTint, uBarP.y);
    float sd = sdPill(p - vec2(uSel.x, uBar.y), uSel.yz * .5, uSel.z * .5);
    g = mix(g, uSelC, uSel.w * (1. - smoothstep(-.7, .7, sd)));
    vec2 ip = vec2((p.x - uIconR.x) / (uIconR.y * 5.), (p.y - uIconR.z) / uIconR.w);
    if (ip.x > 0. && ip.x < 1. && ip.y > 0. && ip.y < 1.) {
      float w = selW(floor(ip.x * 5.));
      vec4 a0 = texture2D(uIcon, vec2(ip.x, ip.y * .5));
      vec4 a1 = texture2D(uIcon, vec2(ip.x, .5 + ip.y * .5));
      vec4 ic = mix(a0, a1, w);
      g = mix(g, ic.rgb, ic.a);
    }
    float rim = 1. - smoothstep(0., 1.4, -d);
    float lt = clamp(dot(n, normalize(vec2(-.4, -1.))), 0., 1.);
    g = mix(g, vec3(1.), rim * uRim * (.2 + .6 * lt));
    col = mix(col, g, clamp(.5 - d, 0., 1.));
  }
  return col;
}
float lensD(vec2 p){ vec2 h = uLens.zw * .5; return sdPill(p - uLens.xy, h, min(h.x, h.y)); }

void main(){
  vec2 p = vec2(gl_FragCoord.x, uView.y * uDpr - gl_FragCoord.y) / uDpr;
  vec3 col = base(p);
  float A = uLensP.x;
  if (A > .001) {
    vec2 h = uLens.zw * .5; float r = min(h.x, h.y);
    col *= 1. - .22 * A * (1. - smoothstep(-6., 18., sdPill(p - uLens.xy - vec2(0., 7.), h, r)));
    float d = lensD(p);
    if (d < 1.) {
      vec2 e = vec2(.5, 0.);
      vec2 n = normalize(vec2(lensD(p + e.xy) - lensD(p - e.xy), lensD(p + e.yx) - lensD(p - e.yx)) + 1e-6);
      float t = clamp(-d / (r * .42), 0., 1.), k = pow(1. - t, 2.5);
      // ① 放大：往透镜中心收着取色
      vec2 q = uLens.xy + (p - uLens.xy) / mix(1., uLensP.y, A);
      // ② 折射：越靠边，往里偏得越多
      vec2 off = -n * k * uLensP.z * A;
      // ③ 彩边：红绿蓝三个通道偏移量错开
      vec2 ca = -n * k * uLensP.w * A;
      vec3 g = vec3(base(q + off + ca).r, base(q + off).g, base(q + off - ca).b);
      g = g * 1.04 + .03 * A;
      float rim = 1. - smoothstep(0., 1.6, -d);
      float lt = clamp(dot(n, normalize(vec2(-.5, -1.))), 0., 1.), rb = clamp(dot(n, normalize(vec2(.5, 1.))), 0., 1.);
      g = mix(g, vec3(1.), rim * A * (.25 + .6 * lt + .35 * rb));
      g = mix(g, vec3(.35), uLight * A * .35 * (1. - smoothstep(0., 2.2, -d)) * (1. - lt));
      col = mix(col, g, clamp(.5 - d, 0., 1.) * smoothstep(0., .35, A));
    }
  }
  gl_FragColor = vec4(col, 1.);
}`;

  /* ───────── 贴图：信息流（长图）和图标条 ───────── */
  const POSTS = [
    ['阿青', '新机到手一周，说说续航', '白天重度使用到晚上还剩三成，充电二十分钟回到八成，比上一代稳。', 3],
    ['山海', '周末拍的城市夜景', '手持拍的，没带三脚架，暗部比想象中干净。', 3],
    ['小满', '桌面整理分享', '换了一套新的图标和壁纸，底栏也改成了悬浮的。', 2],
    ['木木', '耳机降噪对比', '地铁里实测，低频压得更狠，人声保留得还不错。', 3],
    ['橘子', '入坑机械键盘第一把', '线性轴，声音比想象中安静，手感很顺。', 2],
    ['北北', '旅行随手拍', '海边的风很大，天特别蓝，随手按了几张。', 3],
    ['老周', '平板当副屏用了一个月', '写代码查文档很方便，就是支架要选稳一点的。', 2],
    ['一一', '今天的晚霞', '下班路上抬头看见的，赶紧停下来拍。', 3],
  ];
  const PAL = [['#2F6F68', '#E8B04A', '#203A3A'], ['#3B4A5C', '#E07B4F', '#9FB7C8'], ['#56603A', '#D9C27A', '#2C3324'], ['#6B4E3A', '#F0C987', '#3A2A20'], ['#2D5D7B', '#F2E3C6', '#16323F'], ['#7A5A2E', '#9CC5A1', '#3E2E18']];
  function rr(c, x, y, w, h, r) { c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); }
  function pic(c, x, y, w, h, k) {
    const [a, b, d] = PAL[k % PAL.length];
    c.save(); rr(c, x, y, w, h, 10); c.clip();
    c.fillStyle = a; c.fillRect(x, y, w, h);
    const kind = k % 3;
    if (kind === 0) { // 太阳 + 山
      c.fillStyle = b; c.beginPath(); c.arc(x + w * .68, y + h * .36, h * .17, 0, 7); c.fill();
      c.fillStyle = d; c.beginPath(); c.moveTo(x, y + h); c.lineTo(x + w * .35, y + h * .45); c.lineTo(x + w * .6, y + h * .75); c.lineTo(x + w * .8, y + h * .55); c.lineTo(x + w, y + h * .8); c.lineTo(x + w, y + h); c.fill();
    } else if (kind === 1) { // 一台手机
      c.fillStyle = d; rr(c, x + w * .3, y + h * .12, w * .4, h * .76, 12); c.fill();
      c.fillStyle = b; rr(c, x + w * .34, y + h * .18, w * .32, h * .64, 8); c.fill();
      c.fillStyle = a; c.beginPath(); c.arc(x + w * .5, y + h * .5, h * .1, 0, 7); c.fill();
    } else { // 楼群
      c.fillStyle = d; for (let i = 0; i < 6; i++) { const bw = w / 6, bh = h * (.35 + ((i * 37) % 5) * .1); c.fillRect(x + i * bw + 2, y + h - bh, bw - 4, bh); }
      c.fillStyle = b; for (let i = 0; i < 14; i++) c.fillRect(x + ((i * 53) % 100) / 100 * w, y + h * (.55 + ((i * 29) % 40) / 100), 4, 5);
    }
    c.restore();
  }
  function makeFeed(vw, fh, dpr, light, font, plain) {
    const cv = document.createElement('canvas'); cv.width = Math.round(vw * dpr); cv.height = Math.round(fh * dpr);
    const c = cv.getContext('2d'); c.scale(dpr, dpr);
    const BG = light ? '#F1F1F4' : '#0D0D0F', CARD = light ? '#FFFFFF' : '#19191C', T1 = light ? '#17171A' : '#EDEDEF', T2 = light ? '#6E6E76' : '#8D8D95';
    c.fillStyle = BG; c.fillRect(0, 0, vw, fh);
    if (plain) return cv;
    // 顶部：搜索框 + 分类
    c.fillStyle = CARD; rr(c, 14, 52, vw - 28, 36, 18); c.fill();
    c.fillStyle = T2; c.font = `400 14px ${font}`; c.fillText('搜索你感兴趣的内容', 44, 75);
    c.strokeStyle = T2; c.lineWidth = 1.6; c.beginPath(); c.arc(29, 69, 6, 0, 7); c.stroke(); c.beginPath(); c.moveTo(33.5, 73.5); c.lineTo(37, 77); c.stroke();
    ['关注', '头条', '热榜', '数码', '摄影', '桌面'].forEach((s, i) => { c.fillStyle = i === 1 ? T1 : T2; c.font = `${i === 1 ? 700 : 400} ${i === 1 ? 17 : 15}px ${font}`; c.fillText(s, 16 + i * 56, 122); });
    c.fillStyle = GREEN; rr(c, 72 + 6, 130, 22, 3, 1.5); c.fill();
    // 横幅
    c.fillStyle = light ? '#DCE9E1' : '#16302A'; rr(c, 14, 146, vw - 28, 92, 14); c.fill();
    c.fillStyle = light ? '#1C5A45' : '#9FE0BE'; c.font = `700 22px ${font}`; c.fillText('液态玻璃底栏', 32, 186);
    c.font = `400 13px ${font}`; c.fillText('按住底栏，左右拖一拖', 32, 212);
    c.fillStyle = GREEN; c.beginPath(); c.arc(vw - 70, 192, 28, 0, 7); c.fill();
    c.fillStyle = '#fff'; c.fillRect(vw - 80, 190, 20, 4); c.fillRect(vw - 72, 182, 4, 20);
    // 帖子
    let y = 252, k = 0;
    while (y < fh - 40) {
      const [name, title, body, n] = POSTS[k % POSTS.length];
      const ph = (vw - 28 - 24 - 12) / 3, h = 150 + ph;
      c.fillStyle = CARD; rr(c, 14, y, vw - 28, h, 16); c.fill();
      c.fillStyle = PAL[k % PAL.length][0]; c.beginPath(); c.arc(42, y + 30, 15, 0, 7); c.fill();
      c.fillStyle = '#fff'; c.font = `700 13px ${font}`; c.fillText(name[0], 35.5, y + 35);
      c.fillStyle = T1; c.font = `700 14px ${font}`; c.fillText(name, 66, y + 26);
      c.fillStyle = T2; c.font = `400 11px ${font}`; c.fillText(`${(k % 5) + 1} 小时前 · 来自 画心人社区`, 66, y + 43);
      c.fillStyle = T1; c.font = `700 16px ${font}`; c.fillText(title, 26, y + 72);
      c.fillStyle = T2; c.font = `400 13px ${font}`;
      const line1 = body.slice(0, 24), line2 = body.slice(24);
      c.fillText(line1, 26, y + 94); if (line2) c.fillText(line2, 26, y + 112);
      for (let i = 0; i < n; i++) pic(c, 26 + i * (ph + 6), y + 124, ph, ph * .78, k * 3 + i);
      c.fillStyle = T2; c.font = `400 12px ${font}`; c.fillText(`赞 ${(k * 37) % 300 + 12}    评论 ${(k * 11) % 90 + 3}`, 26, y + h - 14);
      y += h + 12; k++;
    }
    return cv;
  }
  function icon(c, i, cx, cy, col, on) {
    c.strokeStyle = col; c.fillStyle = col; c.lineWidth = 2; c.lineJoin = 'round'; c.lineCap = 'round';
    c.beginPath();
    if (i === 0) { c.moveTo(cx - 9, cy - 1); c.lineTo(cx, cy - 9); c.lineTo(cx + 9, cy - 1); c.lineTo(cx + 9, cy + 9); c.lineTo(cx - 9, cy + 9); c.closePath(); }
    else if (i === 1) { rr(c, cx - 7, cy - 10, 14, 20, 3); }
    else if (i === 3) { c.arc(cx, cy, 9.5, 0, 7); }
    else if (i === 4) { c.arc(cx, cy - 4.5, 4.8, 0, 7); c.moveTo(cx + 9, cy + 9.5); c.arc(cx, cy + 9.5, 9, 0, Math.PI, true); }
    on ? c.fill() : c.stroke();
    const hole = on ? (cv) => { c.save(); c.globalCompositeOperation = 'destination-out'; cv(); c.restore(); } : (cv) => cv();
    if (i === 0) hole(() => { c.beginPath(); rr(c, cx - 2.5, cy + 2, 5, 7, 1.5); on ? c.fill() : c.stroke(); });
    if (i === 1) hole(() => { c.beginPath(); c.moveTo(cx - 2.5, cy + 6); c.lineTo(cx + 2.5, cy + 6); c.lineWidth = 2; c.stroke(); });
    if (i === 3) hole(() => { c.beginPath(); c.moveTo(cx + 4, cy - 4); c.lineTo(cx + 1.5, cy + 1.5); c.lineTo(cx - 4, cy + 4); c.lineTo(cx - 1.5, cy - 1.5); c.closePath(); c.fill(); });
  }
  function makeIcons(slotW, rowH, dpr, light, font) {
    const cv = document.createElement('canvas'); cv.width = Math.round(slotW * SLOTS * dpr); cv.height = Math.round(rowH * 2 * dpr);
    const c = cv.getContext('2d'); c.scale(dpr, dpr);
    const N = light ? '#55555C' : '#C9C9CF';
    for (let row = 0; row < 2; row++) for (let i = 0; i < SLOTS; i++) {
      const cx = slotW * (i + .5), cy = row * rowH + rowH * .5;
      if (i === PLUS) {
        c.fillStyle = GREEN; rr(c, cx - 26, cy - 17, 52, 34, 17); c.fill();
        c.fillStyle = '#fff'; c.fillRect(cx - 8, cy - 1.5, 16, 3); c.fillRect(cx - 1.5, cy - 8, 3, 16);
        continue;
      }
      const col = row ? GREEN : N;
      icon(c, i, cx, cy - 7, col, row === 1);
      c.fillStyle = col; c.font = `${row ? 700 : 400} 10.5px ${font}`; c.textAlign = 'center'; c.fillText(LABELS[i], cx, cy + 17);
      c.textAlign = 'left';
    }
    return cv;
  }

  /* ───────── 布局：悬浮 / 贴底 ───────── */
  /** o.centerY: 垂直居中（不再贴底）；o.maxW: 底栏最大宽度，页面很宽时保持居中不变形 */
  function layout(vw, vh, float, o) {
    const opt = o || {};
    const H = 62, m = 14 * float, bottom = 22 * float + 0 * (1 - float);
    const h = H + (1 - float) * 26; // 贴底时多出一截安全区
    const maxW = opt.maxW > 0 ? opt.maxW : 1e4;
    const w = Math.min(vw - 2 * m, maxW);
    const cy = opt.centerY ? vh / 2 : vh - bottom - h / 2;
    const iconTop = cy - h / 2;
    return {cx: vw / 2, cy, w, h, r: 31 * float + 0.01, rowH: H, iconTop, x0: (vw - w) / 2, slotW: w / SLOTS, barCy: iconTop + H / 2};
  }

  function DockGL(canvas, opt) {
    const o = Object.assign({vw: 390, vh: 844, dpr: 2, feedH: 2600, font: "'PingFang SC','Microsoft YaHei',sans-serif"}, opt || {});
    canvas.width = Math.round(o.vw * o.dpr); canvas.height = Math.round(o.vh * o.dpr);
    const gl = canvas.getContext('webgl', {preserveDrawingBuffer: true, antialias: false});
    if (!gl) throw new Error('WebGL 不可用');
    const sh = (t, s) => { const x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(x)); return x; };
    const pg = gl.createProgram(); gl.attachShader(pg, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(pg, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(pg); gl.useProgram(pg);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const al = gl.getAttribLocation(pg, 'a'); gl.enableVertexAttribArray(al); gl.vertexAttribPointer(al, 2, gl.FLOAT, false, 0, 0);
    const U = {}; ['uFeed', 'uIcon', 'uView', 'uDpr', 'uFeedH', 'uScroll', 'uBar', 'uBarP', 'uTint', 'uSelC', 'uSel', 'uLens', 'uLensP', 'uIconR', 'uSelW', 'uSelW4', 'uShadow', 'uRim', 'uLight'].forEach((n) => (U[n] = gl.getUniformLocation(pg, n)));
    const tex = (unit, cv) => {
      const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, cv); return t;
    };
    let light = -1, fl = -1, pl = -1, tF = null, tI = null;
    const lay = (f) => layout(o.vw, o.vh, f, {centerY: o.centerY, maxW: o.maxW});
    const ensure = (lt, float, plain) => {
      if (lt !== light || plain !== pl) { if (tF) gl.deleteTexture(tF); tF = tex(0, makeFeed(o.vw, o.feedH, o.dpr, lt, o.font, plain)); pl = plain; }
      if (lt !== light || Math.abs(float - fl) > 1e-3) { const L = lay(float); if (tI) gl.deleteTexture(tI); tI = tex(1, makeIcons(L.slotW, L.rowH, o.dpr, lt, o.font)); fl = float; }
      light = lt;
    };
    /** s: 由 DockSim.view() 给出 */
    this.render = (s) => {
      const lt = s.light ? 1 : 0; ensure(lt, s.float, s.plain ? 1 : 0);
      const L = lay(s.float);
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tF); gl.uniform1i(U.uFeed, 0);
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, tI); gl.uniform1i(U.uIcon, 1);
      gl.uniform2f(U.uView, o.vw, o.vh); gl.uniform1f(U.uDpr, o.dpr); gl.uniform1f(U.uFeedH, o.feedH);
      gl.uniform1f(U.uScroll, Math.max(0, Math.min(o.feedH - o.vh, s.scroll || 0)));
      gl.uniform4f(U.uBar, L.cx, L.cy, L.w, L.h);
      gl.uniform4f(U.uBarP, L.r, lt ? 0.66 : 0.66, s.blur == null ? 4 : s.blur, s.barRefr == null ? 6 : s.barRefr);
      if (lt) { gl.uniform3f(U.uTint, 0.97, 0.97, 0.98); gl.uniform3f(U.uSelC, 0.84, 0.84, 0.87); } else { gl.uniform3f(U.uTint, 0.09, 0.09, 0.1); gl.uniform3f(U.uSelC, 0.27, 0.27, 0.29); }
      gl.uniform4f(U.uSel, s.selX, s.selW, s.selH, s.selA);
      gl.uniform4f(U.uLens, s.lensX, L.barCy, s.lensW, s.lensH);
      gl.uniform4f(U.uLensP, s.lensA, s.mag, s.refr, s.disp);
      gl.uniform4f(U.uIconR, L.x0, L.slotW, L.iconTop, L.rowH);
      gl.uniform4f(U.uSelW, s.sw[0], s.sw[1], s.sw[2], s.sw[3]); gl.uniform1f(U.uSelW4, s.sw[4]);
      gl.uniform1f(U.uShadow, (lt ? 0.14 : 0.4) * s.float); gl.uniform1f(U.uRim, lt ? 0.55 : 0.4); gl.uniform1f(U.uLight, lt);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    };
    this.layout = (float) => lay(float);
    this.opt = o;
  }

  /* ───────── 手势物理：五件事都能单独开关 ───────── */
  const DEF = {
    float: true,   // ① 悬浮胶囊
    lens: true,    // ② 按住冒出透镜
    optics: true,  // ③ 放大 + 折射 + 彩边
    follow: true,  // ④ 跟手 + 拉伸 + 过冲吸附
    skip: true,    // ⑤ 跳过中间的加号
    light: false, plain: false,
    centerY: false, maxW: 380,   // 垂直居中 / 最大宽度（页面只放导航栏时用）
    lensW: 96, lensH: 84, selW: 64, selH: 50,
    mag: 1.28, refr: 9, disp: 1.6,
    stiff: 260, damp: 0.55,    // 吸附弹簧：刚度、阻尼比（越小越弹）
    stretch: 0.00042,
  };
  function DockSim(vw, vh, opts) {
    const P = Object.assign({}, DEF, opts || {});
    const S = {idx: 0, x: 0, v: 0, amt: 0, amtV: 0, down: false, fx: 0, vel: 0, sw: [1, 0, 0, 0, 0], fl: P.float ? 1 : 0, lx: 0};
    const L = () => layout(vw, vh, S.fl, {centerY: P.centerY, maxW: P.maxW});
    const slotX = (i) => { const l = L(); return l.x0 + l.slotW * (i + .5); };
    S.x = slotX(0);
    const nearest = (x) => {
      let best = 0, bd = 1e9;
      for (let i = 0; i < SLOTS; i++) { if (P.skip && i === PLUS) continue; const d = Math.abs(slotX(i) - x); if (d < bd) { bd = d; best = i; } }
      return best;
    };
    this.P = P; this.S = S;
    this.set = (o) => Object.assign(P, o);
    this.press = (x) => { S.down = true; S.fx = x; S.lx = x; S.vel = 0; if (!P.follow) S.tap = x; };
    this.move = (x) => { if (S.down) S.fx = x; };
    this.release = () => {
      if (!S.down) return; S.down = false;
      S.idx = nearest(P.follow ? S.x : S.fx);
      S.v = P.follow ? S.vel * 0.6 : 0; // 保留一部分手指速度，甩出去会多冲一点
    };
    this.select = (i) => { S.idx = i; };
    this.step = (dt) => {
      S.fl += ((P.float ? 1 : 0) - S.fl) * Math.min(1, dt * 10);
      const l = L(), lo = l.x0 + P.lensW * .32, hi = l.x0 + l.w - P.lensW * .32;
      const tx = slotX(S.idx);
      if (S.down && P.follow) {
        const nx = Math.max(lo, Math.min(hi, S.fx));
        const v = (nx - S.x) / Math.max(dt, 1e-3); S.vel += (v - S.vel) * Math.min(1, dt * 18);
        S.x = nx; S.v = 0;
      } else {
        if (P.follow) { // 带过冲的弹簧：冲过头一点再回来
          const k = P.stiff, c = 2 * P.damp * Math.sqrt(k);
          const n = Math.max(1, Math.ceil(dt / (1 / 240))), h = dt / n;
          for (let i = 0; i < n; i++) { S.v += (-k * (S.x - tx) - c * S.v) * h; S.x += S.v * h; }
        } else { S.x += (tx - S.x) * Math.min(1, dt * 14); S.v = 0; } // 普通缓动，不过冲
        S.vel *= Math.exp(-dt * 12);
      }
      // 透镜出现 / 缩回：弹簧
      const ta = S.down && P.lens ? 1 : 0, ka = 420, ca = 2 * 0.62 * Math.sqrt(ka);
      const n = Math.max(1, Math.ceil(dt / (1 / 240))), h = dt / n;
      for (let i = 0; i < n; i++) { S.amtV += (-ka * (S.amt - ta) - ca * S.amtV) * h; S.amt += S.amtV * h; }
      // 图标变绿：松手后才切过去
      for (let i = 0; i < SLOTS; i++) { const t = i === S.idx && !(S.down && P.follow) ? 1 : (S.down && P.follow ? (i === S.idx ? 1 : 0) : 0); S.sw[i] += (t - S.sw[i]) * Math.min(1, dt * 12); }
    };
    this.view = (scroll) => {
      const a = Math.max(0, S.amt), st = P.follow ? Math.min(0.35, Math.abs(S.vel) * P.stretch) * Math.min(1, a * 1.5) : 0;
      const lw = (P.selW + (P.lensW - P.selW) * a) * (1 + st), lh = (P.selH + (P.lensH - P.selH) * a) * (1 - st * 0.45);
      const o = P.optics ? 1 : 0;
      return {
        light: P.light, plain: P.plain, float: S.fl, scroll: scroll || 0,
        selX: S.x, selW: P.selW, selH: P.selH, selA: Math.max(0, 1 - a * 1.6),
        lensX: S.x, lensW: lw, lensH: lh, lensA: Math.min(1, a), mag: o ? P.mag : 1, refr: o ? P.refr : 0, disp: o ? P.disp : 0,
        sw: S.sw.slice(), blur: 4, barRefr: 6,
      };
    };
    this.slotX = slotX; this.nearest = nearest;
  }
  DockSim.DEF = DEF;

  const api = {DockGL, DockSim, layout, SLOTS, PLUS, LABELS, GREEN};
  root.GlassDock = api;
})(typeof window !== 'undefined' ? window : globalThis);
