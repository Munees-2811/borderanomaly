"""HDBSCAN density clustering in pure NumPy (no scikit-learn / SciPy dependency).

Implements Campello, Moulavi & Sander (2013): core distances → mutual reachability graph →
minimum spanning tree → single-linkage hierarchy → condensed tree (min_cluster_size) →
excess-of-mass cluster selection. Points outside every selected cluster get the label -1
(noise / outlier). Conventions follow scikit-learn: `min_samples` counts the point itself
and the root cluster is never selected (allow_single_cluster=False).

Dense O(n²) implementation — intended for the few thousand segments this project uses.
"""

from __future__ import annotations

from collections import deque
from dataclasses import dataclass

import numpy as np

MAX_LAMBDA = 1e12


@dataclass(frozen=True)
class HDBSCANResult:
    labels: np.ndarray  # (n,) int, -1 = noise
    n_clusters: int
    probabilities: np.ndarray  # (n,) membership strength in [0, 1]


def _pairwise_distances(x: np.ndarray) -> np.ndarray:
    sq = (x * x).sum(1)
    d2 = np.maximum(sq[:, None] + sq[None, :] - 2.0 * (x @ x.T), 0.0)
    np.fill_diagonal(d2, 0.0)
    return np.sqrt(d2)


def _minimum_spanning_tree(weights: np.ndarray) -> np.ndarray:
    """Prim's algorithm on a dense matrix. Returns (n-1, 3) edges [a, b, weight] sorted by weight."""
    n = len(weights)
    in_tree = np.zeros(n, dtype=bool)
    best = np.full(n, np.inf)
    source = np.zeros(n, dtype=np.int64)
    edges = np.empty((n - 1, 3))
    current = 0
    in_tree[0] = True
    for i in range(n - 1):
        candidate = weights[current]
        improve = (~in_tree) & (candidate < best)
        best[improve] = candidate[improve]
        source[improve] = current
        masked = np.where(in_tree, np.inf, best)
        nxt = int(np.argmin(masked))
        edges[i] = (source[nxt], nxt, best[nxt])
        in_tree[nxt] = True
        current = nxt
    return edges[np.argsort(edges[:, 2], kind="mergesort")]


def _single_linkage(edges: np.ndarray, n: int) -> np.ndarray:
    """Union-find over sorted MST edges → linkage rows [left, right, distance, size], node ids n..2n-2."""
    parent = np.arange(2 * n - 1)
    size = np.concatenate([np.ones(n, dtype=np.int64), np.zeros(n - 1, dtype=np.int64)])

    def find(x: int) -> int:
        root = x
        while parent[root] != root:
            root = parent[root]
        while parent[x] != root:
            parent[x], x = root, parent[x]
        return root

    linkage = np.empty((n - 1, 4))
    for i, (a, b, w) in enumerate(edges):
        ra, rb = find(int(a)), find(int(b))
        node = n + i
        linkage[i] = (ra, rb, w, size[ra] + size[rb])
        parent[ra] = parent[rb] = node
        size[node] = size[ra] + size[rb]
    return linkage


def _leaves(linkage: np.ndarray, node: int, n: int) -> list[int]:
    out, stack = [], [node]
    while stack:
        current = stack.pop()
        if current < n:
            out.append(current)
        else:
            left, right = linkage[current - n, :2]
            stack.extend((int(left), int(right)))
    return out


def _condense(linkage: np.ndarray, n: int, min_cluster_size: int) -> list[tuple[int, int, float, int]]:
    """Condensed tree rows (parent_cluster, child, lambda, child_size). Point ids < n, cluster ids ≥ n."""
    root = 2 * n - 2
    relabel = {root: n}
    next_label = n + 1
    rows: list[tuple[int, int, float, int]] = []

    def node_size(node: int) -> int:
        return 1 if node < n else int(linkage[node - n, 3])

    queue = deque([root])
    while queue:
        node = queue.popleft()
        if node < n:
            continue
        left, right, distance, _ = linkage[node - n]
        left, right = int(left), int(right)
        lam = MAX_LAMBDA if distance <= 0 else min(1.0 / distance, MAX_LAMBDA)
        parent_label = relabel[node]
        left_size, right_size = node_size(left), node_size(right)

        if left_size >= min_cluster_size and right_size >= min_cluster_size:
            for child, child_size in ((left, left_size), (right, right_size)):
                relabel[child] = next_label
                rows.append((parent_label, next_label, lam, child_size))
                next_label += 1
                queue.append(child)
        elif left_size < min_cluster_size and right_size < min_cluster_size:
            for child in (left, right):
                rows.extend((parent_label, p, lam, 1) for p in _leaves(linkage, child, n))
        elif left_size < min_cluster_size:
            relabel[right] = parent_label
            rows.extend((parent_label, p, lam, 1) for p in _leaves(linkage, left, n))
            queue.append(right)
        else:
            relabel[left] = parent_label
            rows.extend((parent_label, p, lam, 1) for p in _leaves(linkage, right, n))
            queue.append(left)
    return rows


def hdbscan(x: np.ndarray, min_cluster_size: int = 25, min_samples: int = 5) -> HDBSCANResult:
    n = len(x)
    if n < max(min_cluster_size, min_samples) + 1:
        return HDBSCANResult(labels=np.full(n, -1), n_clusters=0, probabilities=np.zeros(n))

    distances = _pairwise_distances(x.astype(np.float64))
    core = np.sort(distances, axis=1)[:, min(min_samples, n) - 1]
    reach = np.maximum(distances, np.maximum(core[:, None], core[None, :]))
    np.fill_diagonal(reach, np.inf)

    linkage = _single_linkage(_minimum_spanning_tree(reach), n)
    rows = _condense(linkage, n, min_cluster_size)

    root = n
    cluster_parent: dict[int, int] = {}
    birth: dict[int, float] = {root: 0.0}
    point_parent = np.full(n, root, dtype=np.int64)
    point_lambda = np.zeros(n)
    for parent, child, lam, child_size in rows:
        if child_size > 1 or child >= n:
            cluster_parent[child] = parent
            birth[child] = lam
        else:
            point_parent[child] = parent
            point_lambda[child] = lam

    stability = {c: 0.0 for c in birth}
    for parent, child, lam, child_size in rows:
        stability[parent] += (lam - birth[parent]) * child_size

    children: dict[int, list[int]] = {c: [] for c in birth}
    for child, parent in cluster_parent.items():
        children[parent].append(child)

    selected = {c: True for c in birth if c != root}
    for node in sorted(selected, reverse=True):
        subtree = sum(stability[c] for c in children[node])
        if subtree > stability[node]:
            selected[node] = False
            stability[node] = subtree
        else:
            stack = list(children[node])
            while stack:
                descendant = stack.pop()
                selected[descendant] = False
                stack.extend(children[descendant])

    chosen = sorted(c for c, keep in selected.items() if keep)
    index = {c: i for i, c in enumerate(chosen)}
    labels = np.full(n, -1, dtype=np.int64)
    probabilities = np.zeros(n)
    max_lambda: dict[int, float] = {}
    for p in range(n):
        c = int(point_parent[p])
        while c != root and c not in index:
            c = cluster_parent.get(c, root)
        if c in index:
            labels[p] = index[c]
            max_lambda[c] = max(max_lambda.get(c, 0.0), point_lambda[p])
    for p in range(n):
        if labels[p] >= 0:
            cluster = chosen[labels[p]]
            top = max_lambda.get(cluster, 0.0)
            probabilities[p] = min(point_lambda[p], top) / top if top > 0 else 1.0
    return HDBSCANResult(labels=labels, n_clusters=len(chosen), probabilities=probabilities)
