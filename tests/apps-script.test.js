const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

// Code.gs is a plain script; load its pure helpers into a sandbox (Apps Script globals are not needed for them).
const source = fs.readFileSync(path.join(__dirname, '..', 'server', 'apps-script', 'Code.gs'), 'utf8');
const sandbox = {};
vm.runInNewContext(source, sandbox);

const valid = { name: ' 민수 ', mode: 'normal', seconds: 95 };

test('validateSubmission_ accepts a good record and cleans the name', () => {
    assert.deepEqual({ ...sandbox.validateSubmission_(valid) },
        { name: '민수', mode: 'normal', seconds: 95 });
    assert.equal(sandbox.validateSubmission_({ ...valid, name: '' }).name, '익명');
    assert.equal(sandbox.validateSubmission_({ ...valid, name: 'x'.repeat(40) }).name.length, 12);
    assert.ok(sandbox.validateSubmission_({ ...valid, mode: 'hard' }));
    assert.ok(sandbox.validateSubmission_({ ...valid, seconds: 0 }));
    assert.ok(sandbox.validateSubmission_({ ...valid, seconds: 86400 }));
});

test('validateSubmission_ rejects bad modes and seconds', () => {
    for (const bad of [{ mode: 'easy' }, { mode: undefined },
        { seconds: -1 }, { seconds: 86401 }, { seconds: 1.5 }, { seconds: '95' }, { seconds: undefined }]) {
        assert.equal(sandbox.validateSubmission_({ ...valid, ...bad }), null, JSON.stringify(bad));
    }
});

test('topEntries_ orders by seconds asc, newest first, per mode, keeps 20 per mode', () => {
    const row = (timestamp, name, mode, seconds) => [timestamp, name, mode, seconds];
    const rows = [row(1, 'a', 'normal', 90), row(2, 'b', 'normal', 60),
        row(3, 'c', 'normal', 60), row(4, 'd', 'normal', 120),
        row(5, 'h', 'hard', 300), row(6, 'x', 'easy', 1), ['bad']];
    const result = sandbox.topEntries_(rows);
    assert.deepEqual(Array.from(result, e => e.name), ['c', 'b', 'a', 'd', 'h']);
    assert.equal(result[0].seconds, 60);

    const many = Array.from({ length: 30 }, (_, i) => row(i + 1, `p${i}`, 'normal', 100 - i));
    const top = sandbox.topEntries_(many);
    assert.equal(top.length, 20);
    assert.equal(top[0].name, 'p29', 'fastest first');
});
