/* CPS3440 final-style paper engine: algorithms, generators, banks.
   Pure JS, no DOM. Exposes FinalCore (browser) / module.exports (node). */
(function (root) {
  'use strict';

  /* ---------- RNG ---------- */
  function mulberry32(a) {
    return function () {
      a |= 0; a = a + 0x6D2B79F5 | 0;
      var t = Math.imul(a ^ a >>> 15, 1 | a);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }
  function ri(r, a, b) { return a + Math.floor(r() * (b - a + 1)); }

  var ALPHA = 'abcdefghijklmnopqrstuvwxyz';

  /* ---------- graph building ---------- */
  function buildDAG(r, n) {
    var E = [], i, j;
    for (i = 0; i + 1 < n; i++) E.push([i, i + 1]);
    for (i = 0; i < n; i++) for (j = i + 2; j < n; j++) if (r() < 0.30) E.push([i, j]);
    E.sort(function (a, b) { return a[0] - b[0] || a[1] - b[1]; });
    return E;
  }

  /* keep the picture readable: a spanning chain plus a capped number of extra edges,
     and small distinct weights so hand calculation stays sane */
  function buildDigraph(r, n, p, extraCap) {
    var E = [], i, j, has = {}, extra = [];
    /* a directed cycle keeps every vertex reachable from every source, so no \u221e answers */
    for (i = 0; i < n; i++) { E.push([i, (i + 1) % n]); has[i + '>' + ((i + 1) % n)] = 1; }
    for (i = 0; i < n; i++) for (j = 0; j < n; j++) {
      if (i === j || has[i + '>' + j]) continue;
      if (r() < (p == null ? 0.3 : p)) extra.push([i, j]);
    }
    extra = shuffle(r, extra).slice(0, extraCap == null ? 5 : extraCap);
    var all = E.concat(extra), ws = weights(r, all.length, 2, 2 + all.length + 3);
    all.forEach(function (e, k) { e[2] = ws[k]; });
    return all;
  }

  function buildUndirected(r, n, p, extraCap) {
    var E = [], i, j, has = {}, extra = [];
    for (i = 1; i < n; i++) {
      var par = ri(r, 0, i - 1);
      E.push([par, i]);
      has[par + '-' + i] = has[i + '-' + par] = 1;
    }
    for (i = 0; i < n; i++) for (j = i + 1; j < n; j++) {
      if (has[i + '-' + j]) continue;
      if (r() < (p == null ? 0.42 : p)) extra.push([i, j]);
    }
    extra = shuffle(r, extra).slice(0, extraCap == null ? 5 : extraCap);
    var all = shuffle(r, E.concat(extra)), ws = weights(r, all.length, 1, all.length + 4);
    all.forEach(function (e, k) { e[2] = ws[k]; });
    all.sort(function (a, b) { return a[0] - b[0] || a[1] - b[1]; });
    return all;
  }

  function shuffle(r, arr) {
    var a = arr.slice(), i, j, t;
    for (i = a.length - 1; i > 0; i--) { j = Math.floor(r() * (i + 1)); t = a[i]; a[i] = a[j]; a[j] = t; }
    return a;
  }

  /* distinct weights: shuffle [lo..hi] and hand them out, so no ties */
  function weights(r, count, lo, hi) {
    var all = [], i, j, tmp;
    if (hi - lo + 1 < count) hi = lo + count - 1;
    for (i = lo; i <= hi; i++) all.push(i);
    for (i = all.length - 1; i > 0; i--) { j = Math.floor(r() * (i + 1)); tmp = all[i]; all[i] = all[j]; all[j] = tmp; }
    return all.slice(0, Math.max(count, 1));
  }

  function matrixOf(E, n) {
    var m = [], i, j;
    for (i = 0; i < n; i++) { m[i] = []; for (j = 0; j < n; j++) m[i][j] = Infinity; }
    E.forEach(function (e) { if (m[e[0]][e[1]] > e[2]) m[e[0]][e[1]] = e[2]; });
    for (i = 0; i < n; i++) m[i][i] = 0;
    return m;
  }

  /* ---------- algorithms ---------- */
  function dijkstra(E, n, src) {
    var d = [], pi = [], S = [], done = [], i, step;
    for (i = 0; i < n; i++) { d[i] = Infinity; pi[i] = -1; done[i] = 0; }
    d[src] = 0;
    for (step = 0; step < n; step++) {
      var u = -1;
      for (i = 0; i < n; i++) if (!done[i] && d[i] < Infinity && (u < 0 || d[i] < d[u] || (d[i] === d[u] && i < u))) u = i;
      if (u < 0) break;
      done[u] = 1; S.push(u);
      E.forEach(function (e) {
        if (e[0] !== u) return;
        if (d[u] + e[2] < d[e[1]]) { d[e[1]] = d[u] + e[2]; pi[e[1]] = u; }
      });
    }
    return { d: d, pi: pi, S: S };
  }

  function prim(E, n, start) {
    var inT = [], par = [], key = [], total = 0, order = [], i, step;
    for (i = 0; i < n; i++) { inT[i] = 0; par[i] = -1; key[i] = Infinity; }
    key[start] = 0;
    for (step = 0; step < n; step++) {
      var u = -1;
      for (i = 0; i < n; i++) if (!inT[i] && (u < 0 || key[i] < key[u] || (key[i] === key[u] && i < u))) u = i;
      if (u < 0) break;
      inT[u] = 1; total += key[u];
      if (u !== start) order.push(u);
      E.forEach(function (e) {
        var v = e[0] === u ? e[1] : (e[1] === u ? e[0] : -1);
        if (v < 0 || inT[v]) return;
        if (e[2] < key[v] || (e[2] === key[v] && (par[v] < 0 || u < par[v]))) { key[v] = e[2]; par[v] = u; }
      });
    }
    return { par: par, total: total, order: order, key: key };
  }

  function kruskal(E, n) {
    var p = [], i;
    for (i = 0; i < n; i++) p[i] = i;
    function find(x) { while (p[x] !== x) { p[x] = p[p[x]]; x = p[x]; } return x; }
    var es = E.slice().sort(function (a, b) { return a[2] - b[2] || a[0] - b[0] || a[1] - b[1]; });
    var order = [], total = 0;
    es.forEach(function (e) {
      var ra = find(e[0]), rb = find(e[1]);
      if (ra === rb) return;
      p[ra] = rb; total += e[2]; order.push(e);
    });
    return { order: order, total: total };
  }

  function floyd(m) {
    var n = m.length, D = [], PI = [], i, j, k;
    for (i = 0; i < n; i++) { D[i] = []; PI[i] = []; for (j = 0; j < n; j++) { D[i][j] = m[i][j]; PI[i][j] = (i === j || m[i][j] === Infinity) ? -1 : i; } }
    for (k = 0; k < n; k++) for (i = 0; i < n; i++) for (j = 0; j < n; j++) {
      if (D[i][k] === Infinity || D[k][j] === Infinity) continue;
      if (D[i][k] + D[k][j] < D[i][j]) { D[i][j] = D[i][k] + D[k][j]; PI[i][j] = PI[k][j]; }
    }
    return { D: D, PI: PI };
  }

  function floydPath(PI, i, j) {
    if (i === j) return [i];
    if (PI[i][j] < 0) return null;
    var head = floydPath(PI, i, PI[i][j]);
    if (!head) return null;
    return head.concat([j]);
  }

  function dfsTimes(E, n, start) {
    var adj = [], t = 0, d = [], f = [], pi = [], i;
    for (i = 0; i < n; i++) { adj[i] = []; d[i] = 0; f[i] = 0; pi[i] = -1; }
    E.forEach(function (e) { adj[e[0]].push(e[1]); });
    for (i = 0; i < n; i++) adj[i].sort(function (a, b) { return a - b; });
    (function go(u) {
      d[u] = ++t;
      adj[u].forEach(function (v) { if (!d[v]) { pi[v] = u; go(v); } });
      f[u] = ++t;
    })(start);
    return { d: d, f: f, pi: pi, adj: adj };
  }

  function topoOrder(f, n) {
    var idx = [];
    for (var i = 0; i < n; i++) idx.push(i);
    idx.sort(function (a, b) { return f[b] - f[a]; });
    return idx;
  }

  /* ---------- in-degree / DP ---------- */
  function inDegrees(M) {
    var n = M.length, deg = [], i, j;
    for (i = 0; i < n; i++) deg[i] = 0;
    for (i = 0; i < n; i++) for (j = 0; j < n; j++) if (M[i][j] > 0) deg[j]++;
    return deg;
  }

  function dpSeq(n) {
    var A = [1, 1], B = [2, 2], i;
    for (i = 2; i < n; i++) { A[i] = A[i - 2] + B[i - 1]; B[i] = B[i - 2] + A[i - 1]; }
    return A.slice(0, n);
  }

  /* ---------- banks ---------- */
  var TF_BANK = [
    { q: 'Let T be a minimum spanning tree of a connected weighted graph G. Then for any pair of vertices s and t, the shortest path from s to t in G is the path from s to t in T.', a: false, why: 'MST minimises total weight, not pairwise distance. A direct edge shorter than the tree path can exist.' },
    { q: 'If every edge weight is doubled to obtain G\u2032, then a shortest path p from s to t in G is still a shortest path from s to t in G\u2032.', a: true, why: 'Every path weight is multiplied by 2, so the ordering of path weights is unchanged.' },
    { q: 'Any subpath of a shortest path is itself a shortest path between its endpoints.', a: true, why: 'Optimal substructure: otherwise replacing the subpath would shorten the whole path.' },
    { q: "Dijkstra's algorithm works correctly on graphs with negative edge weights as long as there is no negative cycle.", a: false, why: 'Dijkstra is greedy on settled distances; a negative edge can improve an already settled vertex, so it is wrong. Use Bellman-Ford.' },
    { q: 'If all edge weights of a connected graph are distinct, the graph has a unique minimum spanning tree.', a: true, why: 'Distinct weights make every cut have a unique lightest edge, so the MST is unique (cycle/cut property).' },
    { q: 'Kruskal\u2019s algorithm needs a priority queue to be correct.', a: false, why: 'A single sort of the edge list is enough; the union-find structure handles cycle detection.' },
    { q: 'Floyd\u2013Warshall can detect a negative-weight cycle by checking whether some D[i][i] becomes negative.', a: true, why: 'A negative cycle through i makes the shortest i-to-i walk negative; the algorithm then sets D[i][i] < 0.' },
    { q: 'Running Prim\u2019s algorithm from two different start vertices may produce two different spanning trees, but their total weights are the same.', a: true, why: 'Both are minimum spanning trees, so both have the minimum total weight.' },
    { q: 'BFS computes shortest paths (fewest edges) from a source in an unweighted graph.', a: true, why: 'BFS explores vertices in nondecreasing distance layers.' },
    { q: 'A minimum spanning tree of a connected graph with V vertices always has exactly V \u2212 1 edges.', a: true, why: 'A spanning tree on V vertices has V-1 edges, by definition.' }
  ];

  var CMP_BANK = [
    { k: 'prim-heap', q: 'The running time of Prim\u2019s algorithm using a min-heap', a: 'O((V+E) lg V)', alts: ['O(E lg V)', 'O((V+E)logV)', 'O((V+E) log V)'], why: 'Each edge causes one decrease-key (or extra heap entry): O(E lg V); plus V extract-min: O((V+E) lg V).' },
    { k: 'kruskal', q: 'The running time of Kruskal\u2019s algorithm', a: 'O(E lg E)', alts: ['O(E lg V)', 'O(E log E)', 'O(E log V)'], why: 'Sorting dominates: O(E lg E), which equals O(E lg V) since E \u2264 V\u00b2.' },
    { k: 'floyd', q: 'The running time of Floyd\u2013Warshall for all-pairs shortest paths', a: 'O(V^3)', alts: ['\u0398(V^3)', 'O(V3)', 'Theta(V^3)'], why: 'Three nested loops over vertices.' },
    { k: 'johnson', q: 'The running time of Johnson\u2019s algorithm for all-pairs shortest paths', a: 'O(VE + V^2 lg V)', alts: ['O(V^2 lg V + VE)', 'O(VE+V^2logV)'], why: 'One Bellman-Ford O(VE), then V Dijkstras with a heap, O(V(V lg V + E)).' },
    { k: 'prim-array', q: 'The running time of Prim\u2019s algorithm using an array (linear scan for the minimum)', a: 'O(V^2)', alts: ['O(V2)'], why: 'V rounds, each scanning V keys.' },
    { k: 'dij-heap', q: 'The running time of Dijkstra\u2019s algorithm using a min-heap', a: 'O(E + V lg V)', alts: ['O((V+E) lg V)', 'O(E lg V)'], why: 'The exam\u2019s accepted forms are O(E + V lg V) or O((V+E) lg V).' },
    { k: 'dij-array', q: 'The running time of Dijkstra\u2019s algorithm using an array', a: 'O(V^2)', alts: ['O(V2)'], why: 'Same structure as array Prim.' },
    { k: 'bf', q: 'The running time of the Bellman-Ford algorithm', a: 'O(VE)', alts: ['O(V*E)'], why: 'V-1 rounds, each relaxing all E edges.' },
    { k: 'dag', q: 'The running time of DAG-Shortest-Paths', a: 'O(V+E)', alts: ['O(V + E)'], why: 'One topological pass over vertices and edges.' }
  ];

  var MCQ_BANK = [
    { q: 'Which algorithm finds a minimum spanning tree by repeatedly taking the lightest edge that does not form a cycle?', o: ['Prim', 'Kruskal', 'Dijkstra', 'Floyd\u2013Warshall'], a: 1, why: 'That is exactly Kruskal: global lightest-edge order plus union-find.' },
    { q: 'Prim\u2019s algorithm grows the MST by:', o: ['adding the globally lightest edge', 'adding the lightest edge crossing the cut (tree, rest)', 'adding edges in decreasing weight', 'running BFS and keeping tree edges'], a: 1, why: 'Prim is a cut-based, vertex-growing algorithm.' },
    { q: 'Dijkstra\u2019s algorithm fails when:', o: ['the graph is directed', 'there are negative edge weights', 'the graph is a tree', 'there are zero-weight edges'], a: 1, why: 'A settled vertex can later be improved through a negative edge.' },
    { q: 'Bellman-Ford can detect a negative-weight cycle because:', o: ['it sorts the edges', 'after V-1 rounds some edge can still be relaxed', 'it uses a heap', 'the graph becomes a DAG'], a: 1, why: 'A further relaxation after V-1 rounds implies a negative cycle.' },
    { q: 'In Floyd\u2013Warshall, D[i][j] after round k equals the shortest path using intermediate vertices from:', o: ['{1..k}', 'all vertices', 'only k', 'the neighbours of k'], a: 0, why: 'The k-th round allows vertices 1..k as intermediates.' },
    { q: 'A topological ordering of a DAG is used to compute single-source shortest paths in time:', o: ['O(V^2)', 'O(V+E)', 'O(E lg V)', 'O(VE)'], a: 1, why: 'Processing vertices in topological order relaxes each edge once.' },
    { q: 'In a DFS forest of a directed graph, an edge to an already finished vertex that is not an ancestor is a:', o: ['tree edge', 'back edge', 'forward edge', 'cross edge'], a: 3, why: 'Forward edges go to descendants; cross edges go to other finished subtrees.' },
    { q: 'The prefix function \u03c0 of KMP gives, for each prefix, the:', o: ['number of distinct characters', 'length of the longest proper prefix that is also a suffix', 'position of the first mismatch', 'hash of the prefix'], a: 1, why: 'That is the definition used for shifting the pattern.' },
    { q: 'Johnson\u2019s algorithm rewrites edge weights to:', o: ['make all weights positive while preserving shortest paths', 'make the graph a DAG', 'sort edges by weight', 'reduce V'], a: 0, why: 'w\u2032(u,v) = w(u,v) + h(u) - h(v) \u2265 0 and preserves path comparisons.' },
    { q: 'Rabin\u2013Karp\u2019s expected running time for pattern length m in text length n is:', o: ['O(nm)', 'O(n+m)', 'O(n lg m)', 'O(m^2)'], a: 1, why: 'Expected O(n+m) with rolling hash; worst case O((n-m+1)m) on repeated matches.' },
    { q: 'Which statement about MSTs is TRUE?', o: ['every MST is a shortest-path tree', 'an MST minimises the total edge weight', 'an MST has V edges', 'an MST is unique in every graph'], a: 1, why: 'Definition: minimum total weight among spanning trees.' },
    { q: 'Extracting the minimum from a binary min-heap of size n costs:', o: ['O(1)', 'O(lg n)', 'O(n)', 'O(n lg n)'], a: 1, why: 'Sift-down along one root-to-leaf path.' },
    { q: 'The number of edges in a spanning tree of a connected graph with V vertices is:', o: ['V', 'V-1', 'E-V', 'E'], a: 1, why: 'Tree on V vertices has V-1 edges.' },
    { q: 'Which is a valid reason that an MST may not be unique?', o: ['the graph is disconnected', 'two edges have the same weight', 'the graph is directed', 'the graph has a cycle'], a: 1, why: 'Equal weights allow different choices with the same total.' },
    { q: 'Relaxing edge (u,v) means:', o: ['delete the edge', 'if d[v] > d[u] + w(u,v) then update d[v] and \u03c0[v]', 'mark v as visited', 'add v to the queue always'], a: 1, why: 'That is the standard relaxation step.' },
    { q: 'In Dijkstra with a min-heap, the set S contains:', o: ['vertices still in the heap', 'vertices whose final distance is known', 'vertices with infinite distance', 'all vertices'], a: 1, why: 'S is the settled set; each round moves the closest unsettled vertex into S.' }
  ];

  var Core = {
    mulberry32: mulberry32, ri: ri, ALPHA: ALPHA,
    buildDAG: buildDAG, buildDigraph: buildDigraph, buildUndirected: buildUndirected, matrixOf: matrixOf, shuffle: shuffle,
    dijkstra: dijkstra, prim: prim, kruskal: kruskal, floyd: floyd, floydPath: floydPath,
    dfsTimes: dfsTimes, topoOrder: topoOrder, inDegrees: inDegrees, dpSeq: dpSeq,
    TF_BANK: TF_BANK, CMP_BANK: CMP_BANK, MCQ_BANK: MCQ_BANK
  };
  root.FinalCore = Core;
  if (typeof module !== 'undefined' && module.exports) module.exports = Core;
})(typeof window !== 'undefined' ? window : globalThis);
