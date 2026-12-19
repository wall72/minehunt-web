const test = require('node:test');
const assert = require('node:assert/strict');
const L = require('../logic.js');

const { MODES } = L;

for (const mode of ['normal', 'hard']) {
    test(`placeMines (${mode}): 1,000 boards, first tap safe, exact mine count`, () => {
        const spec = MODES[mode];
        let openingTotal = 0;
        for (let i = 0; i < 1000; i++) {
            const rng = L.mulberry32(i * 31 + 7);
            const first = Math.floor(rng() * spec.cols * spec.rows);
            const mines = L.placeMines(mode, first, rng);
            assert.equal(mines.length, spec.mines, 'exact mine count');
            assert.equal(new Set(mines).size, spec.mines, 'no duplicates');
            const safe = new Set([first, ...L.neighbors(spec.cols, spec.rows, first)]);
            for (const m of mines) assert.ok(!safe.has(m), 'no mine in 3x3 around first tap');
            const counts = L.computeCounts(spec.cols, spec.rows, mines);
            assert.equal(counts[first], 0, 'first tap opens an area');
            const { revealed, exploded } = L.revealCells(
                spec.cols, spec.rows, mines, counts, new Set(), new Set(), first);
            assert.equal(exploded, null);
            assert.ok(revealed.size > 1, 'opening reveals more than one cell');
            openingTotal += revealed.size;
        }
        console.log(`${mode}: mean first-tap opening ${(openingTotal / 1000).toFixed(1)} cells`);
    });

    test(`placeMines (${mode}): corner and edge first taps are safe`, () => {
        const spec = MODES[mode];
        const spots = [0, spec.cols - 1, spec.cols * (spec.rows - 1), spec.cols * spec.rows - 1,
            Math.floor(spec.cols / 2)];
        for (const first of spots) {
            for (let i = 0; i < 100; i++) {
                const mines = L.placeMines(mode, first, L.mulberry32(i + first));
                const safe = new Set([first, ...L.neighbors(spec.cols, spec.rows, first)]);
                assert.ok(mines.every(m => !safe.has(m)));
                assert.equal(mines.length, spec.mines);
            }
        }
    });
}

test('computeCounts counts adjacent mines, -1 on mines', () => {
    // 3x3, mine in center
    const counts = L.computeCounts(3, 3, [4]);
    assert.deepEqual(counts, [1, 1, 1, 1, -1, 1, 1, 1, 1]);
    // mines in two corners
    assert.deepEqual(L.computeCounts(3, 3, [0, 8]), [-1, 1, 0, 1, 2, 1, 0, 1, -1]);
});

test('revealCells flood-fills zeros and their border, stops at numbers', () => {
    // 4x4, mines fill the last column
    const mines = [3, 7, 11, 15];
    const counts = L.computeCounts(4, 4, mines);
    const { revealed, exploded } = L.revealCells(4, 4, mines, counts, new Set(), new Set(), 0);
    assert.equal(exploded, null);
    assert.deepEqual([...revealed].sort((a, b) => a - b),
        [0, 1, 2, 4, 5, 6, 8, 9, 10, 12, 13, 14]);
    assert.ok(L.isWin(4, 4, mines, revealed));
});

test('revealCells on a mine explodes and reveals nothing new', () => {
    const mines = [4];
    const counts = L.computeCounts(3, 3, mines);
    const before = new Set([0]);
    const { revealed, exploded } = L.revealCells(3, 3, mines, counts, before, new Set(), 4);
    assert.equal(exploded, 4);
    assert.deepEqual([...revealed], [0]);
    assert.deepEqual([...before], [0], 'input set not mutated');
});

test('flagged cells are never revealed, even by flood fill', () => {
    const mines = [15];
    const counts = L.computeCounts(4, 4, mines);
    const flagged = new Set([5, 15]);
    const { revealed } = L.revealCells(4, 4, mines, counts, new Set(), flagged, 0);
    assert.ok(!revealed.has(5) && !revealed.has(15));
    assert.equal(revealed.size, 14);
    const direct = L.revealCells(4, 4, mines, counts, new Set(), flagged, 5);
    assert.equal(direct.revealed.size, 0);
});

test('chordCells reveals the rest when flags match the number', () => {
    // 3x3 mine center; reveal corner (count 1), flag center, chord corner
    const mines = [4];
    const counts = L.computeCounts(3, 3, mines);
    const revealed = new Set([0]);
    const flagged = new Set([4]);
    const result = L.chordCells(3, 3, mines, counts, revealed, flagged, 0);
    assert.equal(result.exploded, null);
    assert.deepEqual([...result.revealed].sort((a, b) => a - b), [0, 1, 3]);
});

test('chordCells does nothing when flags do not match, and explodes on a wrong flag', () => {
    const mines = [4];
    const counts = L.computeCounts(3, 3, mines);
    assert.equal(L.chordCells(3, 3, mines, counts, new Set([0]), new Set(), 0), null);
    assert.equal(L.chordCells(3, 3, mines, counts, new Set(), new Set([4]), 0), null,
        'covered cell cannot chord');
    // Wrong flag on 1, chord on 0 reveals the mine at 4
    const result = L.chordCells(3, 3, mines, counts, new Set([0]), new Set([1]), 0);
    assert.equal(result.exploded, 4);
});

test('isWin and flagCounter', () => {
    assert.ok(L.isWin(3, 3, [4], new Set([0, 1, 2, 3, 5, 6, 7, 8])));
    assert.ok(!L.isWin(3, 3, [4], new Set([0, 1, 2])));
    assert.equal(L.flagCounter(10, new Set()), 10);
    assert.equal(L.flagCounter(10, new Set([1, 2, 3])), 7);
    assert.equal(L.flagCounter(10, new Set(Array.from({ length: 12 }, (_, i) => i))), -2);
});

test('leaderboard: seconds asc, newest first, per mode, top 20', () => {
    const entry = (name, mode, seconds, timestamp) => ({ name, mode, seconds, timestamp });
    const entries = L.normalizeEntries([
        entry('a', 'normal', 90, 1), entry('b', 'normal', 60, 2),
        entry('c', 'normal', 60, 3), entry('h', 'hard', 300, 4),
        entry('x', 'easy', 1, 5), null, { name: 'bad' }
    ]);
    assert.deepEqual(entries.map(e => e.name), ['c', 'b', 'a', 'h']);
    assert.deepEqual(L.entriesForMode(entries, 'hard').map(e => e.name), ['h']);
    const many = Array.from({ length: 30 }, (_, i) => entry(`p${i}`, 'normal', 100 - i, i + 1));
    const top = L.normalizeEntries(many);
    assert.equal(top.length, 20);
    assert.equal(top[0].name, 'p29', 'fastest first');
    const added = L.addLeaderboardEntry(entries, entry('new', 'normal', 50, 10));
    assert.equal(added[0].name, 'new');
});

test('sanitizePlayerName trims, caps at 12, strips control chars', () => {
    assert.equal(L.sanitizePlayerName('  민수  '), '민수');
    assert.equal(L.sanitizePlayerName('x'.repeat(40)).length, 12);
    assert.equal(L.sanitizePlayerName('a\nb'), 'a b');
    assert.equal(L.sanitizePlayerName(42), '');
});

test('isValidSavedGame accepts real saves and rejects tampered ones', () => {
    const mines = L.placeMines('normal', 40, L.mulberry32(3));
    const counts = L.computeCounts(9, 9, mines);
    const { revealed } = L.revealCells(9, 9, mines, counts, new Set(), new Set(), 40);
    const save = {
        version: 1, mode: 'normal', mines, revealed: [...revealed],
        flagged: [mines[0]], status: 'playing', elapsed: 12
    };
    assert.ok(L.isValidSavedGame(save));
    assert.ok(L.isValidSavedGame({ ...save, mines: null, revealed: [], flagged: [], elapsed: 0 }));
    assert.ok(!L.isValidSavedGame({ ...save, mines: mines.slice(1) }), 'wrong mine count');
    assert.ok(!L.isValidSavedGame({ ...save, revealed: [mines[0]] }), 'revealed mine');
    assert.ok(!L.isValidSavedGame({ ...save, flagged: [...revealed].slice(0, 1) }), 'flag on revealed');
    assert.ok(!L.isValidSavedGame({ ...save, status: 'won' }), 'won but not cleared');
    assert.ok(!L.isValidSavedGame({ ...save, mode: 'easy' }));
    assert.ok(!L.isValidSavedGame(null));
    const allSafe = Array.from({ length: 81 }, (_, i) => i).filter(i => !mines.includes(i));
    assert.ok(L.isValidSavedGame({ ...save, revealed: allSafe, flagged: mines, status: 'won' }));
});

test('formatSeconds', () => {
    assert.equal(L.formatSeconds(0), '0:00');
    assert.equal(L.formatSeconds(65), '1:05');
    assert.equal(L.formatSeconds(600), '10:00');
});
