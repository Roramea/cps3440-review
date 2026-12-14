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
    { q: "Let T be a minimum spanning tree of a connected weighted graph G. Then for any pair of vertices s and t, the shortest path from s to t in G is the path from s to t in T.", zh: "设 T 是连通带权图 G 的一棵最小生成树，则任意两点 s、t 在 G 中的最短路，就是它们在 T 中的那条路径。", a: false, why: "MST 只让总权重最小，不管两点之间的距离；可能存在比树上路径更短的直连边。" },
    { q: "If every edge weight is doubled to obtain G′, then a shortest path p from s to t in G is still a shortest path from s to t in G′.", zh: "把每条边的权都翻倍得到图 G′，则 G 中 s 到 t 的最短路 p，在 G′ 中仍然是最短路。", a: true, why: "每条路径的权都乘 2，大小关系不变：2p ≤ 2q。" },
    { q: "Any subpath of a shortest path is itself a shortest path between its endpoints.", zh: "最短路的任意一段子路径，也是该子路径两端点之间的最短路。", a: true, why: "最优子结构：否则把子路径换掉会得到更短的整条路。" },
    { q: "Dijkstra’s algorithm works correctly on graphs with negative edge weights as long as there is no negative cycle.", zh: "只要没有负权环，Dijkstra 在带负权边的图上也是正确的。", a: false, why: "Dijkstra 一旦确定某点就再不回改，负权边可以改进已确定的点，所以会错，要用 Bellman-Ford。" },
    { q: "If all edge weights of a connected graph are distinct, the graph has a unique minimum spanning tree.", zh: "如果一个连通图的所有边权互不相同，那么它的最小生成树唯一。", a: true, why: "边权互不相同时每条割的最轻边唯一，由割性质知 MST 唯一。" },
    { q: "Kruskal’s algorithm needs a priority queue to be correct.", zh: "Kruskal 算法必须用优先队列才正确。", a: false, why: "只要把边按权排一次序就够了，判环用并查集。" },
    { q: "Floyd–Warshall can detect a negative-weight cycle by checking whether some D[i][i] becomes negative.", zh: "Floyd–Warshall 可以通过检查是否有某个 D[i][i] 变成负数来判断存在负权环。", a: true, why: "经过 i 的负环会让 i 到 i 的最短回路为负，算法最终把 D[i][i] 压成负数。" },
    { q: "Running Prim’s algorithm from two different start vertices may produce two different spanning trees, but their total weights are the same.", zh: "Prim 从两个不同起点运行，可能得到两棵不同的生成树，但它们的总权重相同。", a: true, why: "两棵都是最小生成树，总权重都等于最小值。" },
    { q: "BFS computes shortest paths (fewest edges) from a source in an unweighted graph.", zh: "在无权图上，BFS 能算出从源点出发的最短路（边数最少）。", a: true, why: "BFS 按距离分层扩展，先到的一定层数最少。" },
    { q: "A minimum spanning tree of a connected graph with V vertices always has exactly V − 1 edges.", zh: "含 V 个顶点的连通图，其最小生成树恰好有 V − 1 条边。", a: true, why: "生成树的定义就是 V 个点、V-1 条边、连通无环。" }
  ];

  var CMP_BANK = [
    { k: "prim-heap", q: "The running time of Prim’s algorithm using a min-heap", zq: "用最小堆实现 Prim 算法的时间复杂度", a: "O((V+E) lg V)", alts: ["O(E lg V)", "O((V+E)logV)", "O((V+E) log V)"], why: "每条边一次 decrease-key，加上 V 次取最小：O((V+E) lg V)。" },
    { k: "kruskal", q: "The running time of Kruskal’s algorithm", zq: "Kruskal 算法的时间复杂度", a: "O(E lg E)", alts: ["O(E lg V)", "O(E log E)", "O(E log V)"], why: "排序主导：O(E lg E)；因为 E ≤ V²，等价于 O(E lg V)。" },
    { k: "floyd", q: "The running time of Floyd–Warshall for all-pairs shortest paths", zq: "Floyd–Warshall 求全源最短路的时间复杂度", a: "O(V^3)", alts: ["Θ(V^3)", "O(V3)", "Theta(V^3)"], why: "三重循环遍历顶点。" },
    { k: "johnson", q: "The running time of Johnson’s algorithm for all-pairs shortest paths", zq: "Johnson 算法求全源最短路的时间复杂度", a: "O(VE + V^2 lg V)", alts: ["O(V^2 lg V + VE)", "O(VE+V^2logV)"], why: "一次 Bellman-Ford 是 O(VE)，再做 V 次堆版 Dijkstra。" },
    { k: "prim-array", q: "The running time of Prim’s algorithm using an array (linear scan for the minimum)", zq: "用数组（线性扫描找最小）实现 Prim 的时间复杂度", a: "O(V^2)", alts: ["O(V2)"], why: "V 轮，每轮扫描 V 个 key。" },
    { k: "dij-heap", q: "The running time of Dijkstra’s algorithm using a min-heap", zq: "用最小堆实现 Dijkstra 的时间复杂度", a: "O(E + V lg V)", alts: ["O((V+E) lg V)", "O(E lg V)"], why: "官方接受 O(E + V lg V) 或 O((V+E) lg V)。" },
    { k: "dij-array", q: "The running time of Dijkstra’s algorithm using an array", zq: "用数组实现 Dijkstra 的时间复杂度", a: "O(V^2)", alts: ["O(V2)"], why: "和数组版 Prim 一样。" },
    { k: "bf", q: "The running time of the Bellman-Ford algorithm", zq: "Bellman-Ford 算法的时间复杂度", a: "O(VE)", alts: ["O(V*E)"], why: "V-1 轮，每轮松弛全部 E 条边。" },
    { k: "dag", q: "The running time of DAG-Shortest-Paths", zq: "DAG 单源最短路（按拓扑序）的时间复杂度", a: "O(V+E)", alts: ["O(V + E)"], why: "按拓扑序扫一遍顶点和边。" }
  ];

  var MCQ_BANK = [
    { q: "Which algorithm finds a minimum spanning tree by repeatedly taking the lightest edge that does not form a cycle?", zq: "哪个算法是靠反复取「最轻且不会成环」的边来求最小生成树？", o: ["Prim", "Kruskal", "Dijkstra", "Floyd–Warshall"], zo: ["Prim", "Kruskal", "Dijkstra", "Floyd–Warshall"], a: 1, why: "这正是 Kruskal：全局按权加边 + 并查集判环。" },
    { q: "Prim’s algorithm grows the MST by:", zq: "Prim 是通过下面哪种方式扩展生成树的？", o: ["adding the globally lightest edge", "adding the lightest edge crossing the cut (tree, rest)", "adding edges in decreasing weight", "running BFS and keeping tree edges"], zo: ["加入全局最轻的边", "加入跨越「树 / 其余」这条割的最轻边", "按权重从大到小加边", "跑 BFS 保留树边"], a: 1, why: "Prim 是割性质、逐点长大的算法。" },
    { q: "Dijkstra’s algorithm fails when:", zq: "Dijkstra 在什么情况下会出错？", o: ["the graph is directed", "there are negative edge weights", "the graph is a tree", "there are zero-weight edges"], zo: ["图是有向图", "存在负权边", "图是一棵树", "存在零权边"], a: 1, why: "已确定的点可能被负权边改小，贪心前提被破坏。" },
    { q: "Bellman-Ford can detect a negative-weight cycle because:", zq: "Bellman-Ford 能发现负权环，是因为：", o: ["it sorts the edges", "after V-1 rounds some edge can still be relaxed", "it uses a heap", "the graph becomes a DAG"], zo: ["它对边排了序", "V-1 轮之后仍然有边可以松弛", "它用了堆", "图会变成 DAG"], a: 1, why: "第 V 轮还能松弛，说明存在越走越短的环。" },
    { q: "In Floyd–Warshall, D[i][j] after round k equals the shortest path using intermediate vertices from:", zq: "Floyd–Warshall 中第 k 轮之后，D[i][j] 允许的中间顶点集合是：", o: ["{1..k}", "all vertices", "only k", "the neighbours of k"], zo: ["{1..k}", "全部顶点", "只有 k", "k 的邻居"], a: 0, why: "第 k 轮把编号 1..k 的点都允许做中转。" },
    { q: "A topological ordering of a DAG is used to compute single-source shortest paths in time:", zq: "用 DAG 的拓扑序计算单源最短路，时间复杂度是：", o: ["O(V^2)", "O(V+E)", "O(E lg V)", "O(VE)"], zo: ["O(V^2)", "O(V+E)", "O(E lg V)", "O(VE)"], a: 1, why: "按拓扑序处理顶点，每条边只松弛一次。" },
    { q: "In a DFS forest of a directed graph, an edge to an already finished vertex that is not an ancestor is a:", zq: "有向图 DFS 森林中，指向「已结束且不是祖先」的顶点的边是：", o: ["tree edge", "back edge", "forward edge", "cross edge"], zo: ["树边", "回边", "前向边", "横跨边"], a: 3, why: "前向边指向后代；横跨边指向另一棵已完成的子树。" },
    { q: "The prefix function π of KMP gives, for each prefix, the:", zq: "KMP 的前缀函数 π，对每个前缀给出的是：", o: ["number of distinct characters", "length of the longest proper prefix that is also a suffix", "position of the first mismatch", "hash of the prefix"], zo: ["不同字符的个数", "最长的「真前缀同时也是后缀」的长度", "第一个失配的位置", "该前缀的哈希值"], a: 1, why: "这就是失配后模式串可以右移多少的依据。" },
    { q: "Johnson’s algorithm rewrites edge weights to:", zq: "Johnson 算法重写边权的目的是：", o: ["make all weights positive while preserving shortest paths", "make the graph a DAG", "sort edges by weight", "reduce V"], zo: ["让所有边权非负，同时保持最短路不变", "把图变成 DAG", "把边按权排序", "减少顶点数"], a: 0, why: "w′(u,v) = w(u,v) + h(u) - h(v) ≥ 0，且路径比较关系不变。" },
    { q: "Rabin–Karp’s expected running time for pattern length m in text length n is:", zq: "Rabin–Karp 在文本长 n、模式长 m 时的期望运行时间是：", o: ["O(nm)", "O(n+m)", "O(n lg m)", "O(m^2)"], zo: ["O(nm)", "O(n+m)", "O(n lg m)", "O(m^2)"], a: 1, why: "滚动哈希让期望 O(n+m)；最坏 O((n-m+1)m)。" },
    { q: "Which statement about MSTs is TRUE?", zq: "关于最小生成树，下面哪句是对的？", o: ["every MST is a shortest-path tree", "an MST minimises the total edge weight", "an MST has V edges", "an MST is unique in every graph"], zo: ["每棵 MST 都是最短路树", "MST 让所有边的总权重最小", "MST 有 V 条边", "每个图的 MST 都唯一"], a: 1, why: "定义就是：所有生成树里总权重最小的那棵。" },
    { q: "Extracting the minimum from a binary min-heap of size n costs:", zq: "从规模为 n 的二叉最小堆中取出最小值，代价是：", o: ["O(1)", "O(lg n)", "O(n)", "O(n lg n)"], zo: ["O(1)", "O(lg n)", "O(n)", "O(n lg n)"], a: 1, why: "把末尾元素放到根，再沿一条路径下沉。" },
    { q: "The number of edges in a spanning tree of a connected graph with V vertices is:", zq: "含 V 个顶点的连通图，其生成树的边数是：", o: ["V", "V-1", "E-V", "E"], zo: ["V", "V-1", "E-V", "E"], a: 1, why: "生成树：V 个点、V-1 条边。" },
    { q: "Which is a valid reason that an MST may not be unique?", zq: "下面哪条是「MST 可能不唯一」的正当理由？", o: ["the graph is disconnected", "two edges have the same weight", "the graph is directed", "the graph has a cycle"], zo: ["图不连通", "有两条边的权重相同", "图是有向图", "图里有环"], a: 1, why: "等权边让不同选择都能取到同样的总权重。" },
    { q: "Relaxing edge (u,v) means:", zq: "「松弛边 (u,v)」的意思是：", o: ["delete the edge", "if d[v] > d[u] + w(u,v) then update d[v] and π[v]", "mark v as visited", "add v to the queue always"], zo: ["删除这条边", "若 d[v] > d[u] + w(u,v)，就更新 d[v] 和 π[v]", "把 v 标记为已访问", "无条件把 v 入队"], a: 1, why: "这就是标准的松弛操作。" },
    { q: "In Dijkstra with a min-heap, the set S contains:", zq: "用最小堆跑 Dijkstra 时，集合 S 装的是：", o: ["vertices still in the heap", "vertices whose final distance is known", "vertices with infinite distance", "all vertices"], zo: ["仍在堆里的顶点", "最短距离已经确定的顶点", "距离为无穷的顶点", "全部顶点"], a: 1, why: "S 是已确定集合，每轮把最近的未定点移进去。" }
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
