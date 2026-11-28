// Faster drop-in for makefun-diff 1.0.0: the same patch, found with
// less work. Each text is cut into lines once and every distinct line
// is interned to a small integer, so the greedy Myers search below
// only ever compares integers held in typed arrays.

function splitInterned(text, table, lines, ids) {
  let start = 0;
  const len = text.length;
  while (start < len) {
    const nl = text.indexOf("\n", start);
    const end = nl === -1 ? len : nl + 1;
    const line = text.slice(start, end);
    lines.push(line);
    let id = table.get(line);
    if (id === undefined) {
      id = table.size;
      table.set(line, id);
    }
    ids.push(id);
    start = end;
  }
}

// Edit script for the middle of the two texts, after the shared
// prefix and suffix have been stripped. Kinds: 0 keep, 1 delete,
// 2 insert. On each diagonal the furthest-reaching path wins, and a
// tie between deleting and inserting goes to the deletion.
function middleScript(a, b, offA, offB, n, m) {
  if (n === 0) return new Uint8Array(m).fill(2);
  if (m === 0) return new Uint8Array(n).fill(1);
  const max = n + m;
  const off = max;
  const v = new Int32Array(2 * max + 1).fill(-1);
  const hist = [];
  const dirs = [];
  let foundD = -1;
  for (let d = 0; d <= max; d++) {
    const snap = new Int32Array(d + 1);
    const dir = new Int8Array(d + 1);
    for (let k = -d; k <= d; k += 2) {
      let x = -1;
      let choice = 0;
      if (d === 0) {
        x = 0;
      } else {
        let delX = -1;
        let insX = -1;
        if (k > -d) {
          const pv = v[off + k - 1];
          if (pv >= 0 && pv < n) {
            const py = pv - (k - 1);
            if (py >= 0 && py <= m) delX = pv + 1;
          }
        }
        if (k < d) {
          const pv = v[off + k + 1];
          if (pv >= 0 && pv <= n) {
            const py = pv - (k + 1);
            if (py >= 0 && py < m) insX = pv;
          }
        }
        if (delX >= 0 && delX >= insX) {
          x = delX;
          choice = 1;
        } else if (insX >= 0) {
          x = insX;
          choice = 0;
        }
      }
      if (x >= 0) {
        let y = x - k;
        while (x < n && y < m && a[offA + x] === b[offB + y]) {
          x++;
          y++;
        }
        v[off + k] = x;
        snap[(k + d) >> 1] = x;
        dir[(k + d) >> 1] = choice;
        if (x >= n && y >= m) foundD = d;
      } else {
        v[off + k] = -1;
        snap[(k + d) >> 1] = -1;
        dir[(k + d) >> 1] = 0;
      }
      if (foundD >= 0) break;
    }
    hist.push(snap);
    dirs.push(dir);
    if (foundD >= 0) break;
  }
  const rev = [];
  let x = n;
  let y = m;
  for (let d = foundD; d > 0; d--) {
    const k = x - y;
    const choice = dirs[d][(k + d) >> 1];
    const prev = hist[d - 1];
    if (choice === 1) {
      const px = prev[(k + d - 2) >> 1];
      const py = px - (k - 1);
      while (x > px + 1 && y > py) {
        rev.push(0);
        x--;
        y--;
      }
      rev.push(1);
      x--;
    } else {
      const px = prev[(k + d) >> 1];
      const py = px - (k + 1);
      while (x > px && y > py + 1) {
        rev.push(0);
        x--;
        y--;
      }
      rev.push(2);
      y--;
    }
  }
  while (x > 0 && y > 0) {
    rev.push(0);
    x--;
    y--;
  }
  rev.reverse();
  return Uint8Array.from(rev);
}

function emitLine(parts, mark, line) {
  if (line.endsWith("\n")) {
    parts.push(mark + line);
  } else {
    parts.push(mark + line + "\n%\n");
  }
}

export function run(input) {
  const oldText = typeof input.old === "string" ? input.old : "";
  const newText = typeof input.new === "string" ? input.new : "";
  const table = new Map();
  const oldLines = [];
  const newLines = [];
  const oldIdList = [];
  const newIdList = [];
  splitInterned(oldText, table, oldLines, oldIdList);
  splitInterned(newText, table, newLines, newIdList);
  const a = Int32Array.from(oldIdList);
  const b = Int32Array.from(newIdList);
  const nAll = a.length;
  const mAll = b.length;
  const minNM = nAll < mAll ? nAll : mAll;
  let p = 0;
  while (p < minNM && a[p] === b[p]) p++;
  let s = 0;
  while (s < nAll - p && s < mAll - p && a[nAll - 1 - s] === b[mAll - 1 - s]) s++;
  const mid = middleScript(a, b, p, p, nAll - p - s, mAll - p - s);
  const total = p + mid.length + s;
  const kinds = new Uint8Array(total);
  kinds.set(mid, p);
  let deleted = 0;
  let inserted = 0;
  for (let i = 0; i < total; i++) {
    if (kinds[i] === 1) deleted++;
    else if (kinds[i] === 2) inserted++;
  }
  const runs = [];
  let i = 0;
  while (i < total) {
    if (kinds[i] !== 0) {
      let j = i + 1;
      while (j < total && kinds[j] !== 0) j++;
      runs.push([i, j]);
      i = j;
    } else {
      i++;
    }
  }
  const hunks = [];
  for (const runPair of runs) {
    const hs = Math.max(0, runPair[0] - 3);
    const he = Math.min(total, runPair[1] + 3);
    const last = hunks[hunks.length - 1];
    if (last && hs <= last[1]) {
      if (he > last[1]) last[1] = he;
    } else {
      hunks.push([hs, he]);
    }
  }
  const parts = [];
  parts.push(
    "makefun-diff/1 old=" + nAll + " new=" + mAll + " hunks=" + hunks.length +
      " deleted=" + deleted + " inserted=" + inserted + "\n"
  );
  let opIdx = 0;
  let oldPtr = 0;
  let newPtr = 0;
  for (const hunk of hunks) {
    const hs = hunk[0];
    const he = hunk[1];
    while (opIdx < hs) {
      if (kinds[opIdx] !== 2) oldPtr++;
      if (kinds[opIdx] !== 1) newPtr++;
      opIdx++;
    }
    let ol = 0;
    let nl = 0;
    for (let t = hs; t < he; t++) {
      if (kinds[t] !== 2) ol++;
      if (kinds[t] !== 1) nl++;
    }
    parts.push("@ " + (oldPtr + 1) + " " + ol + " " + (newPtr + 1) + " " + nl + "\n");
    let o = oldPtr;
    let nw = newPtr;
    let t = hs;
    while (t < he) {
      if (kinds[t] === 0) {
        emitLine(parts, "=", oldLines[o]);
        o++;
        nw++;
        t++;
      } else {
        let u = t;
        let oo = o;
        let nn = nw;
        const delIdx = [];
        const insIdx = [];
        while (u < he && kinds[u] !== 0) {
          if (kinds[u] === 1) {
            delIdx.push(oo);
            oo++;
          } else {
            insIdx.push(nn);
            nn++;
          }
          u++;
        }
        for (const di of delIdx) emitLine(parts, "-", oldLines[di]);
        for (const ii of insIdx) emitLine(parts, "+", newLines[ii]);
        o = oo;
        nw = nn;
        t = u;
      }
    }
    while (opIdx < he) {
      if (kinds[opIdx] !== 2) oldPtr++;
      if (kinds[opIdx] !== 1) newPtr++;
      opIdx++;
    }
  }
  return parts.join("");
}

export default run;
