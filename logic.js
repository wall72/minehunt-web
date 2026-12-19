// MineHunt logic: pure functions shared by the browser game and the node tests.
// Board cells are flat indices (row * cols + col). Mines are placed only after the
// first reveal, excluding the tapped cell and its neighbors, so the first tap
// always opens an area and never explodes.
(function (root, factory) {
    const api = factory();
    root.MineHuntLogic = api;
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof self !== 'undefined' ? self : globalThis, function () {
    const MODES = {
        normal: { cols: 9, rows: 9, mines: 10 },
        hard: { cols: 12, rows: 14, mines: 32 }
    };
    const DEFAULT_PLAYER_NAME = '익명';
    const NAME_MAX = 12;
    const LEADERBOARD_LIMIT = 20; // per mode
    const MAX_SECONDS = 86400;

    const idx = (cols, r, c) => r * cols + c;
    const rowOf = (cols, i) => Math.floor(i / cols);
    const colOf = (cols, i) => i % cols;
    const inBoard = (cols, rows, i) => Number.isInteger(i) && i >= 0 && i < cols * rows;

    function neighbors(cols, rows, i) {
        const r = rowOf(cols, i), c = colOf(cols, i);
        const out = [];
        for (let dr = -1; dr <= 1; dr++) {
            for (let dc = -1; dc <= 1; dc++) {
                if (!dr && !dc) continue;
                const nr = r + dr, nc = c + dc;
                if (nr >= 0 && nr < rows && nc >= 0 && nc < cols) out.push(idx(cols, nr, nc));
            }
        }
        return out;
    }

    // Deterministic RNG for tests/simulations; the game passes Math.random.
    function mulberry32(seed) {
        let a = seed >>> 0;
        return function () {
            a |= 0; a = (a + 0x6D2B79F5) | 0;
            let t = Math.imul(a ^ (a >>> 15), 1 | a);
            t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
            return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
        };
    }

    // Place exactly spec.mines mines, never on firstCell or its neighbors.
    // Returns a sorted array of mine indices.
    function placeMines(mode, firstCell, rng = Math.random) {
        const spec = MODES[mode];
        if (!spec) throw new Error(`unknown mode: ${mode}`);
        const { cols, rows, mines } = spec;
        if (!inBoard(cols, rows, firstCell)) throw new Error('first cell out of board');
        const safe = new Set([firstCell, ...neighbors(cols, rows, firstCell)]);
        const candidates = [];
        for (let i = 0; i < cols * rows; i++) if (!safe.has(i)) candidates.push(i);
        if (candidates.length < mines) throw new Error('board too small for mine count');
        for (let i = candidates.length - 1; i > 0; i--) {
            const j = Math.floor(rng() * (i + 1));
            [candidates[i], candidates[j]] = [candidates[j], candidates[i]];
        }
        return candidates.slice(0, mines).sort((a, b) => a - b);
    }

    // Adjacent mine count for every cell (-1 for mine cells themselves).
    function computeCounts(cols, rows, mines) {
        const mineSet = new Set(mines);
        const counts = new Array(cols * rows).fill(0);
        for (let i = 0; i < cols * rows; i++) {
            if (mineSet.has(i)) { counts[i] = -1; continue; }
            counts[i] = neighbors(cols, rows, i).filter(n => mineSet.has(n)).length;
        }
        return counts;
    }

    // Reveal a cell with flood fill over zero-count cells. Flagged cells are never
    // revealed. Returns { revealed: new Set, exploded: index|null } without
    // mutating the input set.
    function revealCells(cols, rows, mines, counts, revealed, flagged, cell) {
        const next = new Set(revealed);
        if (next.has(cell) || flagged.has(cell)) return { revealed: next, exploded: null };
        if (mines.includes(cell)) return { revealed: next, exploded: cell };
        const queue = [cell];
        while (queue.length) {
            const i = queue.pop();
            if (next.has(i) || flagged.has(i) || mines.includes(i)) continue;
            next.add(i);
            if (counts[i] === 0) {
                for (const n of neighbors(cols, rows, i)) {
                    if (!next.has(n)) queue.push(n);
                }
            }
        }
        return { revealed: next, exploded: null };
    }

    // Chord: on a revealed number whose flagged neighbors equal the number,
    // reveal every other covered neighbor. Returns null when chord does not apply.
    function chordCells(cols, rows, mines, counts, revealed, flagged, cell) {
        if (!revealed.has(cell) || counts[cell] <= 0) return null;
        const ns = neighbors(cols, rows, cell);
        const flagCount = ns.filter(n => flagged.has(n)).length;
        if (flagCount !== counts[cell]) return null;
        let current = new Set(revealed);
        for (const n of ns) {
            if (current.has(n) || flagged.has(n)) continue;
            const result = revealCells(cols, rows, mines, counts, current, flagged, n);
            current = result.revealed;
            if (result.exploded !== null) return { revealed: current, exploded: result.exploded };
        }
        return { revealed: current, exploded: null };
    }

    function isWin(cols, rows, mines, revealed) {
        return revealed.size === cols * rows - mines.length;
    }

    function flagCounter(totalMines, flagged) {
        return totalMines - flagged.size;
    }

    function sanitizePlayerName(raw) {
        if (typeof raw !== 'string') return '';
        return raw.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, NAME_MAX).trim();
    }

    function isValidEntry(entry) {
        return Boolean(entry) && typeof entry === 'object'
            && Object.prototype.hasOwnProperty.call(MODES, entry.mode)
            && Number.isInteger(entry.seconds) && entry.seconds >= 0 && entry.seconds <= MAX_SECONDS
            && Number.isFinite(entry.timestamp) && entry.timestamp > 0;
    }

    // Seconds ascending, then newest first.
    function compareEntries(a, b) {
        return (a.seconds - b.seconds) || (b.timestamp - a.timestamp);
    }

    function normalizeEntries(entries) {
        const clean = (Array.isArray(entries) ? entries : [])
            .filter(isValidEntry)
            .map(entry => ({
                name: sanitizePlayerName(entry.name) || DEFAULT_PLAYER_NAME,
                mode: entry.mode,
                seconds: entry.seconds,
                date: typeof entry.date === 'string' ? entry.date : new Date(entry.timestamp).toISOString(),
                timestamp: entry.timestamp
            }))
            .sort(compareEntries);
        const result = [];
        for (const mode of Object.keys(MODES)) {
            result.push(...clean.filter(entry => entry.mode === mode).slice(0, LEADERBOARD_LIMIT));
        }
        return result;
    }

    function entriesForMode(entries, mode) {
        return normalizeEntries(entries).filter(entry => entry.mode === mode);
    }

    function addLeaderboardEntry(entries, entry) {
        return normalizeEntries([...(Array.isArray(entries) ? entries : []), entry]);
    }

    // Saved game: { mode, mines|null, revealed:[], flagged:[], status, elapsed }
    // mines is null until the first reveal places them.
    function isValidSavedGame(save) {
        if (!save || typeof save !== 'object') return false;
        const spec = MODES[save.mode];
        if (!spec) return false;
        const size = spec.cols * spec.rows;
        const cellList = list => Array.isArray(list)
            && list.every(i => Number.isInteger(i) && i >= 0 && i < size)
            && new Set(list).size === list.length;
        if (!cellList(save.revealed) || !cellList(save.flagged)) return false;
        if (save.revealed.some(i => save.flagged.includes(i))) return false;
        if (save.mines !== null) {
            if (!cellList(save.mines) || save.mines.length !== spec.mines) return false;
            if (save.revealed.some(i => save.mines.includes(i))) return false;
        } else if (save.revealed.length) {
            return false; // revealed cells imply mines were placed
        }
        if (!['playing', 'won', 'lost'].includes(save.status)) return false;
        if (save.status === 'won' && (!save.mines || !isWin(spec.cols, spec.rows, save.mines, new Set(save.revealed)))) return false;
        return Number.isFinite(save.elapsed) && save.elapsed >= 0 && save.elapsed <= MAX_SECONDS;
    }

    function formatSeconds(totalSeconds) {
        const sec = Math.max(0, Math.floor(totalSeconds));
        return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
    }

    return {
        MODES, DEFAULT_PLAYER_NAME, NAME_MAX, LEADERBOARD_LIMIT, MAX_SECONDS,
        idx, rowOf, colOf, neighbors, mulberry32,
        placeMines, computeCounts, revealCells, chordCells, isWin, flagCounter,
        sanitizePlayerName, isValidEntry, compareEntries, normalizeEntries,
        entriesForMode, addLeaderboardEntry, isValidSavedGame, formatSeconds
    };
});
