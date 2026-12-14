/* CPS3440 final-style paper: build / render / grade / review.
   Depends on final-core.js (FinalCore). */
(function (root) {
  'use strict';
  var C = root.FinalCore;
  var ALPHA = C.ALPHA;

  /* ---------------- helpers ---------------- */
  function esc(s) {
    return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
  /* bilingual: english visible by default, chinese when <html class="zh"> */
  function T(en, zh) {
    return '<span class="en">' + esc(en) + '</span><span class="zh">' + esc(zh || en) + '</span>';
  }
  function num(s) {
    s = String(s == null ? '' : s).trim();
    if (!s) return NaN;
    if (/^(inf|infinity|\u221e|\+\u221e)$/i.test(s)) return Infinity;
    var v = parseFloat(s.replace(/\s+/g, ''));
    return isNaN(v) ? NaN : v;
  }
  function eqNum(a, b) { return a === b || (isFinite(a) && isFinite(b) && Math.abs(a - b) < 1e-9); }
  function toks(s) {
    return String(s == null ? '' : s).toUpperCase().replace(/[^A-Z0-9]+/g, ' ').trim().split(' ').filter(Boolean);
  }
  function lc(s) { return String(s == null ? '' : s).trim().toLowerCase(); }
  function cn(s) {
    return lc(s).replace(/\s+/g, '').replace(/\u03b8|theta/g, 'o').replace(/log/g, 'lg')
      .replace(/\u00b2/g, '^2').replace(/\u00b3/g, '^3').replace(/\*\*/g, '^')
      .replace(/v([23])/g, 'v^$1').replace(/e([23])/g, 'e^$1');
  }
  function sameCmp(user, item) {
    var u = cn(user);
    if (!u) return false;
    if (u === cn(item.a)) return true;
    return (item.alts || []).some(function (x) { return cn(x) === u; });
  }
  function sameSeq(user, expect) {
    var u = toks(user), e = expect.map(function (x) { return String(x).toUpperCase(); });
    return u.length === e.length && u.every(function (x, i) { return x === e[i]; });
  }
  /* edge lists: "1-2, 3-4" -> ["1-2","3-4"]; each pair may be reversed or use any separator */
  function edgePairs(s) {
    var out = [], re = /([A-Za-z0-9]+)\s*[^A-Za-z0-9,\s;|]*\s*([A-Za-z0-9]+)/g, m;
    s = String(s == null ? '' : s);
    while ((m = re.exec(s))) out.push([m[1].toUpperCase(), m[2].toUpperCase()]);
    return out;
  }
  function sameEdgeSeq(user, expectStr) {
    var u = edgePairs(user), e = edgePairs(expectStr);
    if (!u.length || u.length !== e.length) return false;
    return u.every(function (pair, i) {
      var a = pair[0], b = pair[1], c = e[i][0], d = e[i][1];
      return (a === c && b === d) || (a === d && b === c);
    });
  }
  function in_(id, size, ph) {
    return '<input class="bk" name="' + id + '" size="' + (size || 6) + '" autocomplete="off" spellcheck="false"' + (ph ? ' placeholder="' + esc(ph) + '"' : '') + '>';
  }
  function cell(id) { return '<input class="bk bkcell" name="' + id + '" autocomplete="off" spellcheck="false">'; }

  /* ---------------- svg ---------------- */
  function svg(labels, edges, opts) {
    opts = opts || {};
    var n = labels.length, W = opts.w || 460, H = opts.h || 340, R = Math.min(W, H) / 2 - 52;
    var pos = [], i;
    for (i = 0; i < n; i++) {
      var ang = -Math.PI / 2 + i * 2 * Math.PI / n;
      pos.push([W / 2 + R * Math.cos(ang), H / 2 + R * Math.sin(ang)]);
    }
    var dir = !!opts.directed, s = '<svg class="graph" viewBox="0 0 ' + W + ' ' + H + '" xmlns="http://www.w3.org/2000/svg">';
    if (dir) s += '<defs><marker id="ar" markerWidth="9" markerHeight="7" refX="8" refY="3.5" orient="auto"><path d="M0,0 L9,3.5 L0,7 z" fill="#8fb4d9"/></marker></defs>';
    var has = {};
    edges.forEach(function (e) { has[e[0] + '>' + e[1]] = 1; });
    edges.forEach(function (e) {
      var a = e[0], b = e[1], w = e[2];
      var p1 = pos[a], p2 = pos[b];
      var dx = p2[0] - p1[0], dy = p2[1] - p1[1], L = Math.sqrt(dx * dx + dy * dy) || 1;
      var ux = dx / L, uy = dy / L, rr = 19;
      var off = 0;
      if (dir && has[b + '>' + a]) { off = 7; }
      var ox = -uy * off, oy = ux * off;
      var x1 = p1[0] + ux * rr + ox, y1 = p1[1] + uy * rr + oy;
      var x2 = p2[0] - ux * (rr + (dir ? 7 : 0)) + ox, y2 = p2[1] - uy * (rr + (dir ? 7 : 0)) + oy;
      s += '<line x1="' + x1.toFixed(1) + '" y1="' + y1.toFixed(1) + '" x2="' + x2.toFixed(1) + '" y2="' + y2.toFixed(1) + '" stroke="#7d9cbd" stroke-width="1.8"' + (dir ? ' marker-end="url(#ar)"' : '') + '/>';
      if (w != null) {
        var mx = p1[0] + dx * 0.42, my = p1[1] + dy * 0.42;
        var px = -uy, py = ux, cxm = W / 2, cym = H / 2;
        if (Math.pow(mx + px - cxm, 2) + Math.pow(my + py - cym, 2) < Math.pow(mx - cxm, 2) + Math.pow(my - cym, 2)) { px = -px; py = -py; }
        mx += px * 15; my += py * 15;
        s += '<rect x="' + (mx - 16) + '" y="' + (my - 10) + '" width="32" height="19" rx="5" fill="#0d1620" opacity="0.92"/>';
        s += '<text x="' + mx + '" y="' + (my + 5) + '" fill="#d6e6ff" font-size="12.5" text-anchor="middle" font-family="Consolas,monospace">' + w + '</text>';
      }
    });
    labels.forEach(function (t, k) {
      var p = pos[k], isSrc = opts.src === k;
      s += '<circle cx="' + p[0].toFixed(1) + '" cy="' + p[1].toFixed(1) + '" r="19" fill="' + (isSrc ? '#2b4a6e' : '#1d2f42') + '" stroke="' + (isSrc ? '#5ec8ff' : '#7d9cbd') + '" stroke-width="2"/>';
      s += '<text x="' + p[0].toFixed(1) + '" y="' + (p[1] + 5.5).toFixed(1) + '" fill="#ffffff" font-size="15" font-weight="700" text-anchor="middle" font-family="Consolas,monospace">' + esc(t) + '</text>';
    });
    if (opts.caption) s += '<text x="' + (W / 2) + '" y="' + (H - 8) + '" fill="#8ea7c1" font-size="12" text-anchor="middle">' + esc(opts.caption) + '</text>';
    return s + '</svg>';
  }

  function dmatTable(D, labels) {
    var s = '<table class="mx"><tr><th>D</th>';
    labels.forEach(function (l) { s += '<th>' + esc(l) + '</th>'; });
    s += '</tr>';
    D.forEach(function (row, i) {
      s += '<tr><th>' + esc(labels[i]) + '</th>';
      row.forEach(function (v) {
        s += '<td>' + (v === Infinity ? '\u221e' : v) + '</td>';
      });
      s += '</tr>';
    });
    return s + '</table>';
  }
  function pmatTable(PI, labels) {
    var s = '<table class="mx"><tr><th>\u03c0</th>';
    labels.forEach(function (l) { s += '<th>' + esc(l) + '</th>'; });
    s += '</tr>';
    PI.forEach(function (row, i) {
      s += '<tr><th>' + esc(labels[i]) + '</th>';
      row.forEach(function (v) { s += '<td>' + (v < 0 ? 'NIL' : esc(labels[v])) + '</td>'; });
      s += '</tr>';
    });
    return s + '</table>';
  }

  /* ---------------- paper build ---------------- */
  var DIR_LAB = ['s', 't', 'x', 'y', 'z', 'r'];
  var DIR_LAB2 = ['C', 'D', 'E', 'A', 'B', 'F'];

  function pickDistinct(r, arr, k) {
    var idx = arr.map(function (_, i) { return i; }), out = [], i, j, t;
    for (i = idx.length - 1; i > 0; i--) { j = Math.floor(r() * (i + 1)); t = idx[i]; idx[i] = idx[j]; idx[j] = t; }
    for (i = 0; i < k && i < idx.length; i++) out.push(arr[idx[i]]);
    return out;
  }

  function buildPaper(seed) {
    var r = C.mulberry32(seed >>> 0);
    var p = { seed: seed, at: new Date().toISOString() };

    /* P1 */
    var tfs = pickDistinct(r, C.TF_BANK, 2);
    p.p1 = { pts: 4, items: tfs.map(function (x) { return { q: x.q, zh: x.zh, a: x.a, why: x.why }; }) };

    /* P2: MST + all pairs */
    var p2pool = C.CMP_BANK.filter(function (x) { return ['prim-heap', 'prim-array', 'kruskal', 'floyd', 'johnson'].indexOf(x.k) >= 0; });
    p.p2 = { pts: 4, items: pickDistinct(r, p2pool, 4).map(function (x) { return { q: x.q, zq: x.zq, a: x.a, alts: x.alts, why: x.why }; }) };

    /* P3: single source */
    var p3pool = C.CMP_BANK.filter(function (x) { return ['dij-heap', 'dij-array', 'bf', 'dag'].indexOf(x.k) >= 0; });
    p.p3 = { pts: 4, items: pickDistinct(r, p3pool, 4).map(function (x) { return { q: x.q, zq: x.zq, a: x.a, alts: x.alts, why: x.why }; }) };

    /* P4: code */
    var n4 = 5, M = [], i, j;
    for (i = 0; i < n4; i++) { M.push([]); for (j = 0; j < n4; j++) M[i][j] = 0; }
    for (i = 0; i < n4; i++) for (j = 0; j < n4; j++) if (i !== j && r() < 0.35) M[i][j] = 1 + Math.floor(r() * 3);
    p.p4 = { pts: 10, n: n4, matrix: M, indeg: C.inDegrees(M), dpN: 8, dp: C.dpSeq(8) };

    /* P5: DAG */
    var n5 = 7, E5 = C.buildDAG(r, n5), T5 = C.dfsTimes(E5, n5, 0), topo5 = C.topoOrder(T5.f, n5);
    p.p5 = { pts: 10, n: n5, labels: ALPHA.slice(0, n5).split(''), edges: E5, d: T5.d, f: T5.f, pi: T5.pi, topo: topo5 };

    /* P6: Dijkstra, source s */
    var E6 = C.buildDigraph(r, 6, 0.42), dj6 = C.dijkstra(E6, 6, 0);
    p.p6 = { pts: 10, labels: DIR_LAB.slice(), edges: E6, src: 0, d: dj6.d, pi: dj6.pi, S: dj6.S };

    /* P7: Floyd */
    var n7 = 7, E7 = C.buildDigraph(r, n7, 0.45);
    var F7 = C.floyd(C.matrixOf(E7, n7));
    var qs = [], cand = [];
    for (i = 0; i < n7; i++) for (j = 0; j < n7; j++) if (i !== j && F7.D[i][j] < Infinity) cand.push([i, j]);
    var pick7 = pickDistinct(r, cand, 5);
    pick7.forEach(function (pair) {
      var path = C.floydPath(F7.PI, pair[0], pair[1]);
      qs.push({ from: pair[0], to: pair[1], path: path, dist: F7.D[pair[0]][pair[1]] });
    });
    p.p7 = { pts: 10, n: n7, labels: '1234567'.split(''), edges: E7, D: F7.D, PI: F7.PI, qs: qs };

    /* P8: Kruskal */
    var n8 = 7, E8 = C.buildUndirected(r, n8, 0.55), K8 = C.kruskal(E8, n8);
    p.p8 = { pts: 10, n: n8, labels: '1234567'.split(''), edges: E8, total: K8.total, order: K8.order };

    /* P9: Dijkstra, another source */
    var E9 = C.buildDigraph(r, 6, 0.42), dj9 = C.dijkstra(E9, 6, 4);
    p.p9 = { pts: 10, labels: DIR_LAB2.slice(), edges: E9, src: 4, d: dj9.d, pi: dj9.pi, S: dj9.S };

    /* P10: Prim */
    var n10 = 7, E10 = C.buildUndirected(r, n10, 0.55), PR = C.prim(E10, n10, 6);
    p.p10 = { pts: 10, n: n10, labels: '1234567'.split(''), edges: E10, start: 6, pi: PR.par, total: PR.total, order: PR.order };

    /* P11: MCQ */
    p.p11 = { pts: 18, items: pickDistinct(r, C.MCQ_BANK, 9).map(function (x) { return { q: x.q, zq: x.zq, o: x.o, zo: x.zo, a: x.a, why: x.why }; }) };

    return p;
  }

  /* ---------------- render ---------------- */
  function L(labels, i) { return labels[i]; }

  function renderPaper(p) {
    var h = '', i;
    /* P1 */
    h += '<section class="qcard" id="qp1"><h2><span class="no">Problem 1</span> ' + T('True / False', '判断题') + ' <span class="pts">4 pts</span></h2>';
    p.p1.items.forEach(function (it, k) {
      h += '<div class="stmt"><p class="qq">(' + (k + 1) + ') ' + T(it.q, it.zh) + '</p><div class="opts">'
        + radio('tf' + k, 'T', T('True', '正确')) + radio('tf' + k, 'F', T('False', '错误')) + '</div></div>';
    });
    h += '</section>';

    /* P2 */
    h += '<section class="qcard" id="qp2"><h2><span class="no">Problem 2</span> ' + T('Fill in the running times (MST & all-pairs)', '填运行时间（MST 与全源最短路）') + ' <span class="pts">4 pts</span></h2><ol class="fill">';
    p.p2.items.forEach(function (it, k) {
      h += '<li>' + T(it.q, it.zq) + ' &nbsp;' + in_('c2_' + k, 20, 'O(...)') + '</li>';
    });
    h += '</ol></section>';

    /* P3 */
    h += '<section class="qcard" id="qp3"><h2><span class="no">Problem 3</span> ' + T('Fill in the running times (single source)', '填运行时间（单源最短路）') + ' <span class="pts">4 pts</span></h2><ol class="fill">';
    p.p3.items.forEach(function (it, k) {
      h += '<li>' + T(it.q, it.zq) + ' &nbsp;' + in_('c3_' + k, 20, 'O(...)') + '</li>';
    });
    h += '</ol></section>';

    /* P4 */
    h += '<section class="qcard" id="qp4"><h2><span class="no">Problem 4</span> ' + T('Java coding', 'Java 编程') + ' <span class="pts">10 pts</span></h2>';
    h += '<p class="qq">' + T('(a) Given the adjacency matrix M below (M[i][j] > 0 means an edge Vi -> Vj), the in-degree of every vertex is:',
      '(a) 给定下面的邻接矩阵 M（M[i][j] > 0 表示有一条 Vi -> Vj 的边），求每个顶点的入度：') + '</p>';
    var mh = '<table class="mx"><tr><th></th>';
    for (i = 0; i < p.p4.n; i++) mh += '<th>V' + (i + 1) + '</th>';
    mh += '</tr>';
    p.p4.matrix.forEach(function (row, ri) {
      mh += '<tr><th>V' + (ri + 1) + '</th>';
      row.forEach(function (v) { mh += '<td>' + v + '</td>'; });
      mh += '</tr>';
    });
    h += mh + '</table>';
    h += '<p>' + T('in-degree of each vertex (V1...V' + p.p4.n + '):', '每个顶点的入度（V1…V' + p.p4.n + '）：') + ' ';
    for (i = 0; i < p.p4.n; i++) h += cell('ig' + i) + ' ';
    h += '<span class="hint">' + T('running time?', '运行时间？') + '</span> ' + in_('igT', 12, 'O(...)') + '</p>';
    h += '<p class="qq">' + T('(b) A[1]=A[2]=1, B[1]=B[2]=2; for n>2: A[n]=B[n-1]+A[n-2], B[n]=A[n-1]+B[n-2]. Write the DP code and give A[1..8].',
      '(b) A[1]=A[2]=1，B[1]=B[2]=2；当 n>2 时 A[n]=B[n-1]+A[n-2]，B[n]=A[n-1]+B[n-2]。写出 DP 代码并给出 A[1..8]。') + '</p>';
    h += '<p>A[1..8] = ' + in_('dpseq', 34, '1,1,3,...') + '</p>';
    h += '<textarea class="code" name="dpcode" rows="8" spellcheck="false" placeholder="public static int[] DP(int n){ ... }"></textarea>';
    h += '</section>';

    /* P5 */
    h += '<section class="qcard" id="qp5"><h2><span class="no">Problem 5</span> ' + T('DFS times and topological order', 'DFS 时间戳与拓扑序') + ' <span class="pts">10 pts</span></h2>';
    h += '<p class="qq">' + T('Run DFS on the DAG below starting from ', '对下面的 DAG 做 DFS，起点是 ') + '<b>' + esc(p.p5.labels[0]) + '</b>'
      + T('; each adjacency list is in alphabetical order. Fill d/f, then give the topological order.', '；每个邻接表按字母序排列。填 d/f，再写出拓扑序。') + '</p>';
    h += svg(p.p5.labels, p.p5.edges, { directed: true, src: 0, h: 300 });
    h += '<table class="bk"><tr><th>' + T('vertex', '顶点') + '</th>';
    p.p5.labels.forEach(function (l) { h += '<th>' + esc(l) + '</th>'; });
    h += '</tr><tr><th>d</th>';
    p.p5.labels.forEach(function (_, k) { h += '<td>' + cell('d' + k) + '</td>'; });
    h += '</tr><tr><th>f</th>';
    p.p5.labels.forEach(function (_, k) { h += '<td>' + cell('f' + k) + '</td>'; });
    h += '</tr></table>';
    h += '<p>' + T('Topological order:', '拓扑序：') + ' ' + in_('topo', 36, 'a,b,c,...') + '</p></section>';

    /* P6 */
    h += '<section class="qcard" id="qp6"><h2><span class="no">Problem 6</span> ' + T('Dijkstra from ', 'Dijkstra（源点 ') + '<b>' + esc(p.p6.labels[p.p6.src]) + '</b>' + T('', '）') + ' <span class="pts">10 pts</span></h2>';
    h += '<p class="qq">' + T('Run Dijkstra on the directed graph below. Give the final d and \u03c0 values and the vertices in set S (in the order they are added).',
      '对下面的有向图运行 Dijkstra，给出最终的 d 和 \u03c0，以及集合 S 中各顶点被加入的顺序。') + '</p>';
    h += svg(p.p6.labels, p.p6.edges, { directed: true, src: p.p6.src, h: 320 });
    h += dpiTable('p6', p.p6.labels);
    h += '<p>' + T('Set S:', '集合 S：') + ' ' + in_('S6', 30, p.p6.labels[p.p6.src] + ',...') + '</p></section>';

    /* P7 */
    h += '<section class="qcard" id="qp7"><h2><span class="no">Problem 7</span> ' + T('Read paths out of D and \u03c0', '从 D 和 \u03c0 里读路径') + ' <span class="pts">10 pts</span></h2>';
    h += '<p class="qq">' + T('D and \u03c0 below come from EXTEND-FLOYD-WARSHALL on a directed graph with vertices 1..7. Give each shortest path and its distance.',
      '下面的 D 和 \u03c0 是对一个 7 个顶点（1..7）的有向图跑 EXTEND-FLOYD-WARSHALL 得到的。写出每对顶点的最短路径与距离。') + '</p>';
    h += '<div class="mxwrap">' + dmatTable(p.p7.D, p.p7.labels) + pmatTable(p.p7.PI, p.p7.labels) + '</div><ol class="fill">';
    p.p7.qs.forEach(function (q, k) {
      h += '<li>' + T('from ', '从 ') + esc(p.p7.labels[q.from]) + T(' to ', ' 到 ') + esc(p.p7.labels[q.to])
        + T(': path ', '：路径 ') + in_('fp' + k, 18, '1-2-3') + T(' distance ', ' 距离 ') + in_('fd' + k, 4) + '</li>';
    });
    h += '</ol></section>';

    /* P8 */
    h += '<section class="qcard" id="qp8"><h2><span class="no">Problem 8</span> ' + T('Kruskal', 'Kruskal 求最小生成树') + ' <span class="pts">10 pts</span></h2>';
    h += '<p class="qq">' + T('Run Kruskal on the undirected graph below. Give the total weight of the MST and the edges in the order they are added (write each edge as a-b).',
      '对下面的无向图运行 Kruskal。给出 MST 的总权重，以及各条边被加入的顺序（每条边写成 a-b）。') + '</p>';
    h += svg(p.p8.labels, p.p8.edges, { directed: false, h: 320 });
    h += '<p>' + T('Total weight:', '总权重：') + ' ' + in_('kwt', 5) + ' &nbsp; ' + T('Edge order:', '加边顺序：') + ' ' + in_('korder', 40, '1-2, 3-4, ...') + '</p></section>';

    /* P9 */
    h += '<section class="qcard" id="qp9"><h2><span class="no">Problem 9</span> ' + T('Dijkstra from ', 'Dijkstra（源点 ') + '<b>' + esc(p.p9.labels[p.p9.src]) + '</b>' + T('', '）') + ' <span class="pts">10 pts</span></h2>';
    h += '<p class="qq">' + T('Same task on a different graph and source: final d, \u03c0 and the order of vertices added to S.',
      '换一张图、换一个源点，做同样的任务：最终的 d、\u03c0 以及 S 的加入顺序。') + '</p>';
    h += svg(p.p9.labels, p.p9.edges, { directed: true, src: p.p9.src, h: 320 });
    h += dpiTable('p9', p.p9.labels);
    h += '<p>' + T('Set S:', '集合 S：') + ' ' + in_('S9', 30, p.p9.labels[p.p9.src] + ',...') + '</p></section>';

    /* P10 */
    h += '<section class="qcard" id="qp10"><h2><span class="no">Problem 10</span> ' + T('Prim from vertex ', 'Prim（起点 ') + esc(p.p10.labels[p.p10.start]) + T('', '）') + ' <span class="pts">10 pts</span></h2>';
    h += '<p class="qq">' + T('Run Prim from the marked vertex. Give \u03c0 for every vertex, the total weight, and the order in which vertices join the tree.',
      '从标记的顶点开始运行 Prim。给出每个顶点的 \u03c0、总权重，以及顶点加入树的顺序。') + '</p>';
    h += svg(p.p10.labels, p.p10.edges, { directed: false, src: p.p10.start, h: 320 });
    h += '<table class="bk"><tr><th>' + T('vertex', '顶点') + '</th>';
    p.p10.labels.forEach(function (l) { h += '<th>' + esc(l) + '</th>'; });
    h += '</tr><tr><th>\u03c0</th>';
    p.p10.labels.forEach(function (_, k) { h += '<td>' + cell('pp' + k) + '</td>'; });
    h += '</tr></table>';
    h += '<p>' + T('Total weight:', '总权重：') + ' ' + in_('pwt', 5) + ' &nbsp; ' + T('Join order:', '加入顺序：') + ' ' + in_('porder', 28, '7, ...') + '</p></section>';

    /* P11 */
    h += '<section class="qcard" id="qp11"><h2><span class="no">Problem 11</span> ' + T('Multiple choice', '选择题（9 题 × 2 分）') + ' <span class="pts">18 pts</span></h2><ol class="mcq">';
    p.p11.items.forEach(function (it, k) {
      h += '<li><p class="qq">' + T(it.q, it.zq) + '</p><div class="opts col">';
      it.o.forEach(function (o, oi) {
        h += radio('mcq' + k, String(oi), 'ABCD'.charAt(oi) + '. ' + T(o, it.zo && it.zo[oi]));
      });
      h += '</div></li>';
    });
    h += '</ol></section>';
    return h;
  }

  function radio(name, val, label) {
    return '<label class="rd"><input type="radio" name="' + name + '" value="' + val + '"> ' + label + '</label>';
  }
  function dpiTable(prefix, labels) {
    var h = '<table class="bk"><tr><th>' + T('vertex', '顶点') + '</th>';
    labels.forEach(function (l) { h += '<th>' + esc(l) + '</th>'; });
    h += '</tr><tr><th>d</th>';
    labels.forEach(function (_, k) { h += '<td>' + cell(prefix + 'd' + k) + '</td>'; });
    h += '</tr><tr><th>\u03c0</th>';
    labels.forEach(function (_, k) { h += '<td>' + cell(prefix + 'p' + k) + '</td>'; });
    h += '</tr></table>';
    return h;
  }

  /* ---------------- grading ---------------- */
  function fmtV(v, labels) {
    if (v === Infinity) return '\u221e';
    if (v === -1) return 'NIL';
    return labels ? labels[v] : String(v);
  }
  function seqLabels(arr, labels) { return arr.map(function (x) { return labels[x]; }); }
  function edgeStr(e, labels) {
    var a = labels[e[0]], b = labels[e[1]];
    return a + '-' + b;
  }

  function gradePaper(p, get) {
    var out = { parts: [], score: 0, max: 0 };
    function part(no, title, pts) { var o = { no: no, title: title, max: pts, rows: [], got: 0 }; out.parts.push(o); return o; }
    function row(o, w, label, user, correct, ok, why) {
      o.rows.push({ label: label, user: user, correct: correct, ok: !!ok, w: w, why: why || '' });
      if (ok) o.got += w;
    }
    function finish(o) { o.max = o.rows.reduce(function (a, r) { return a + r.w; }, 0); out.score += o.got; out.max += o.max; }

    /* P1 */
    var a1 = part(1, 'True / False', 4);
    p.p1.items.forEach(function (it, k) {
      var u = get('tf' + k), mine = u === 'T' ? true : (u === 'F' ? false : null);
      row(a1, 2, 'Statement ' + (k + 1), mine === null ? '(blank)' : (mine ? 'True' : 'False'), it.a ? 'True' : 'False', mine === it.a, it.why);
    });
    finish(a1);

    /* P2 */
    var a2 = part(2, 'Running times I', 4);
    p.p2.items.forEach(function (it, k) {
      var u = get('c2_' + k);
      row(a2, 1, it.q, u || '(blank)', it.a, sameCmp(u, it), it.why);
    });
    finish(a2);

    /* P3 */
    var a3 = part(3, 'Running times II', 4);
    p.p3.items.forEach(function (it, k) {
      var u = get('c3_' + k);
      row(a3, 1, it.q, u || '(blank)', it.a, sameCmp(u, it), it.why);
    });
    finish(a3);

    /* P4 */
    var a4 = part(4, 'Java coding', 10), k4;
    for (k4 = 0; k4 < p.p4.n; k4++) {
      var uv = num(get('ig' + k4));
      row(a4, 0.8, 'in-degree V' + (k4 + 1), get('ig' + k4) || '(blank)', String(p.p4.indeg[k4]), eqNum(uv, p.p4.indeg[k4]), 'Count the non-zero entries in column ' + (k4 + 1) + '.');
    }
    row(a4, 1, 'running time of in-degree code', get('igT') || '(blank)', 'O(V^2)', sameCmp(get('igT'), { a: 'O(V^2)', alts: ['O(V2)'] }), 'Two nested loops over the matrix.');
    var dpu = get('dpseq') || '';
    var dpt = toks(dpu).map(Number);
    var dpok = dpt.length === p.p4.dp.length && dpt.every(function (x, i2) { return x === p.p4.dp[i2]; });
    row(a4, 3, 'A[1..8]', dpu || '(blank)', p.p4.dp.join(', '), dpok, 'A = [1,1,3,4,8,11,21,29].');
    var code = String(get('dpcode') || '').toLowerCase().replace(/\s+/g, '');
    row(a4, 0.5, 'code: a loop (for / while)', code.indexOf('for') >= 0 || code.indexOf('while') >= 0 ? 'yes' : 'no', 'yes', code.indexOf('for') >= 0 || code.indexOf('while') >= 0, 'The DP must iterate n>2.');
    row(a4, 0.5, 'code: returns the array', code.indexOf('return') >= 0 ? 'yes' : 'no', 'yes', code.indexOf('return') >= 0, 'Return A.');
    row(a4, 0.5, 'code: reuses A[i-2] / A[i-1]', /a\[i-?[12]\]/.test(code) ? 'yes' : 'no', 'yes', /a\[i-?[12]\]/.test(code), 'Reuse earlier A values.');
    row(a4, 0.5, 'code: keeps a B array', code.indexOf('b[') >= 0 ? 'yes' : 'no', 'yes', code.indexOf('b[') >= 0, 'B is part of the recurrence.');
    finish(a4);

    /* P5 */
    var a5 = part(5, 'DFS times + topological order', 10), lb5 = p.p5.labels;
    for (k4 = 0; k4 < p.p5.n; k4++) {
      row(a5, 4 / 7, 'd(' + lb5[k4] + ')', get('d' + k4) || '(blank)', String(p.p5.d[k4]), eqNum(num(get('d' + k4)), p.p5.d[k4]), '');
      row(a5, 4 / 7, 'f(' + lb5[k4] + ')', get('f' + k4) || '(blank)', String(p.p5.f[k4]), eqNum(num(get('f' + k4)), p.p5.f[k4]), '');
    }
    row(a5, 2, 'topological order', get('topo') || '(blank)', seqLabels(p.p5.topo, lb5).join(', '), sameSeq(get('topo'), seqLabels(p.p5.topo, lb5)), 'Sort vertices by decreasing finish time.');
    finish(a5);

    /* P6 / P9 */
    [['p6', 6, 'Dijkstra I'], ['p9', 9, 'Dijkstra II']].forEach(function (spec) {
      var key = spec[0], no = spec[1], data = p[key], a = part(no, spec[2], 10), lbs = data.labels;
      for (var k = 0; k < lbs.length; k++) {
        var du = num(get(key + 'd' + k));
        row(a, 2 / 3, 'd(' + lbs[k] + ')', get(key + 'd' + k) || '(blank)', String(data.d[k] === Infinity ? '\u221e' : data.d[k]), eqNum(du, data.d[k]), '');
      }
      for (k = 0; k < lbs.length; k++) {
        var pu = lc(get(key + 'p' + k)), pc = data.pi[k] < 0 ? 'nil' : lbs[data.pi[k]].toLowerCase();
        row(a, 2 / 3, '\u03c0(' + lbs[k] + ')', get(key + 'p' + k) || '(blank)', fmtV(data.pi[k], lbs), pu === pc || (pc === 'nil' && ['nil', 'none', 'null', '-', '\u2014'].indexOf(pu) >= 0), 'Predecessor on the shortest path (NIL for the source).');
      }
      var expectS = seqLabels(data.S, lbs);
      row(a, 2, 'set S (in order)', get(key === 'p6' ? 'S6' : 'S9') || '(blank)', expectS.join(', '), sameSeq(get(key === 'p6' ? 'S6' : 'S9'), expectS), 'S holds settled vertices, in the order they are extracted.');
      finish(a);
    });

    /* P7 */
    var a7 = part(7, 'Floyd paths', 10), lb7 = p.p7.labels;
    p.p7.qs.forEach(function (q, k) {
      var expPath = q.path.map(function (x) { return lb7[x]; }).join('-');
      row(a7, 1, lb7[q.from] + '\u2192' + lb7[q.to] + ' path', get('fp' + k) || '(blank)', expPath, sameSeq(get('fp' + k), expPath.split('-')), 'Follow \u03c0 backwards from the target.');
      row(a7, 1, lb7[q.from] + '\u2192' + lb7[q.to] + ' distance', get('fd' + k) || '(blank)', String(q.dist), eqNum(num(get('fd' + k)), q.dist), 'Read D[' + lb7[q.from] + '][' + lb7[q.to] + '].');
    });
    finish(a7);

    /* P8 */
    var a8 = part(8, 'Kruskal', 10), lb8 = p.p8.labels;
    row(a8, 4, 'MST total weight', get('kwt') || '(blank)', String(p.p8.total), eqNum(num(get('kwt')), p.p8.total), 'Sum of the ' + (p.p8.n - 1) + ' chosen edges.');
    var expOrder = p.p8.order.map(function (e) { return edgeStr(e, lb8); }).join(', ');
    row(a8, 6, 'edge order', get('korder') || '(blank)', expOrder, sameEdgeSeq(get('korder'), expOrder), 'Sort edges by weight; skip the ones that close a cycle.');
    finish(a8);

    /* P10 */
    var a10 = part(10, 'Prim', 10), lb10 = p.p10.labels;
    for (k4 = 0; k4 < p.p10.n; k4++) {
      var pu2 = lc(get('pp' + k4)), pc2 = p.p10.pi[k4] < 0 ? 'nil' : lb10[p.p10.pi[k4]].toLowerCase();
      row(a10, 5 / 7, '\u03c0(' + lb10[k4] + ')', get('pp' + k4) || '(blank)', fmtV(p.p10.pi[k4], lb10), pu2 === pc2 || (pc2 === 'nil' && ['nil', 'none', 'null', '-', '\u2014'].indexOf(pu2) >= 0), 'Parent in the growing tree.');
    }
    row(a10, 2, 'MST total weight', get('pwt') || '(blank)', String(p.p10.total), eqNum(num(get('pwt')), p.p10.total), 'Sum of the keys that were added.');
    var expJoin = seqLabels(p.p10.order, lb10).join(', ');
    row(a10, 3, 'join order', get('porder') || '(blank)', expJoin, sameSeq(get('porder'), seqLabels(p.p10.order, lb10)), 'Vertices enter the tree in increasing key order.');
    finish(a10);

    /* P11 */
    var a11 = part(11, 'Multiple choice', 18);
    p.p11.items.forEach(function (it, k) {
      var u = get('mcq' + k), mine = (u === '' || u == null) ? -1 : parseInt(u, 10);
      row(a11, 2, it.q, mine < 0 ? '(blank)' : 'ABCD'.charAt(mine), 'ABCD'.charAt(it.a), mine === it.a, it.why);
    });
    finish(a11);

    out.score = Math.round(out.score * 10) / 10;
    out.max = 100;
    out.pct = Math.round(out.score);
    return out;
  }

  function renderReview(p, res) {
    var h = '<div class="reviewhead"><b>总分 ' + res.score + ' / 100</b> <span class="dim">（' + res.parts.map(function (x) { return 'P' + x.no + ' ' + (Math.round(x.got * 10) / 10) + '/' + (Math.round(x.max * 10) / 10); }).join('　') + '）</span></div>';
    res.parts.forEach(function (o) {
      h += '<section class="qcard rv"><h3>Problem ' + o.no + ' · ' + esc(o.title) + ' <span class="pts">' + (Math.round(o.got * 10) / 10) + ' / ' + (Math.round(o.max * 10) / 10) + '</span></h3>';
      h += '<table class="rvtab"><tr><th>blank</th><th>your answer</th><th>correct</th><th></th></tr>';
      o.rows.forEach(function (r) {
        h += '<tr class="' + (r.ok ? 'okr' : 'badr') + '"><td>' + esc(r.label) + '</td><td class="ua">' + esc(r.user) + '</td><td class="ca">' + esc(r.correct) + '</td><td>' + (r.ok ? '\u2713' : '\u2717') + '</td></tr>';
        if (!r.ok && r.why) h += '<tr class="whyr"><td colspan="4">' + esc(r.why) + '</td></tr>';
      });
      h += '</table></section>';
    });
    return h;
  }

  var API = { buildPaper: buildPaper, renderPaper: renderPaper, gradePaper: gradePaper, renderReview: renderReview, num: num, toks: toks };
  root.FinalPaper = API;
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
})(typeof window !== 'undefined' ? window : globalThis);
