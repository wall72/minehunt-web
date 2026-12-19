const {
    MODES, rowOf, colOf, placeMines, computeCounts, revealCells, chordCells,
    isWin, flagCounter, isValidSavedGame,
    DEFAULT_PLAYER_NAME, sanitizePlayerName, normalizeEntries, entriesForMode,
    addLeaderboardEntry, formatSeconds
} = MineHuntLogic;

const REMOTE_TIMEOUT_MS = 10000;
const DEFAULT_MODE = 'normal';
const LONG_PRESS_MS = 450;

// localStorage keys are prefixed: GitHub Pages serves every wall72 game from one origin,
// so unprefixed keys would collide with sibling game saves.
const STORAGE_PREFIX = 'minehunt-';

const I18N = {
    en: {
        mines: 'Mines', flags: 'Flags', time: 'Time',
        mode: 'Mode', modeNormal: 'Normal', modeHard: 'Hard',
        flagMode: '🚩 Flag', newGame: 'New Game',
        records: 'Records', leaderboard: 'Leaderboard',
        nameLabel: 'Enter your name to save your record',
        namePlaceholder: 'Name (max 12 characters)',
        saveRecord: 'Save Record', saveAnon: 'Save as Anonymous',
        topRecords: modeName => `Top Records — ${modeName}`,
        continue: 'Continue', close: 'Close', language: 'Language',
        howToPlay: 'How to Play', boardLabel: 'MineHunt board',
        ready: 'Tap a cell. The first tap is always safe!',
        flagOn: 'Flag mode on: taps place flags.',
        flagOff: 'Flag mode off: taps reveal cells.',
        cleared: 'Cleared!', boom: 'Boom!', inProgress: 'In Progress', noRecords: 'No records yet.',
        confirmNewGame: 'Discard the current game and start a new one?',
        confirmMode: 'Switching mode discards the current game. Continue?',
        status: (left, flags) => `${left} mines left, ${flags} flags placed.`,
        recordLine: time => time,
        htpMoveTitle: 'Reveal —',
        htpMove: 'Tap a covered cell to reveal it. The number tells how many of the 8 neighboring cells hide mines. Empty areas open up automatically. The first tap is always safe and opens an area.',
        htpClearTitle: 'Flag —',
        htpClear: 'Long-press a cell, right-click it, or turn on Flag mode and tap, to mark a suspected mine. The Mines counter is total mines minus flags.',
        htpGoalTitle: 'Chord —',
        htpGoal: 'Tap a revealed number whose flagged neighbors already equal the number to reveal the rest of its neighbors at once.',
        htpModeTitle: 'Modes —',
        htpMode: 'Normal: 9x9 with 10 mines. Hard: 12x14 with 32 mines.',
        htpAssistTitle: 'Goal —',
        htpAssist: 'Reveal every cell that does not hide a mine, as fast as you can. Records rank by time. Tapping a mine ends the game and shows all mines.',
        loading: 'Loading server records…', submitting: 'Saving your record…',
        offline: 'Cannot reach the server. Showing records from this device.',
        saveFailed: 'Could not save to the server. Saved on this device only.',
        saved: 'Record saved.'
    },
    ko: {
        mines: '지뢰', flags: '깃발', time: '시간',
        mode: '모드', modeNormal: '보통', modeHard: '어려움',
        flagMode: '🚩 깃발', newGame: '새 게임',
        records: '기록 보기', leaderboard: '리더보드',
        nameLabel: '이름을 입력해 기록을 저장하세요',
        namePlaceholder: '이름 (최대 12자)',
        saveRecord: '기록 저장', saveAnon: '익명으로 저장',
        topRecords: modeName => `상위 기록 — ${modeName}`,
        continue: '계속하기', close: '닫기', language: '언어',
        howToPlay: '게임 방법', boardLabel: '마인헌트 보드',
        ready: '칸을 눌러보세요. 첫 탭은 항상 안전합니다!',
        flagOn: '깃발 모드 켜짐: 누르면 깃발을 꽂습니다.',
        flagOff: '깃발 모드 꺼짐: 누르면 칸을 엽니다.',
        cleared: '클리어!', boom: '펑!', inProgress: '진행 중', noRecords: '기록이 없습니다.',
        confirmNewGame: '진행 중인 게임을 버리고 새 게임을 시작할까요?',
        confirmMode: '모드를 바꾸면 진행 중인 게임이 사라집니다. 계속할까요?',
        status: (left, flags) => `지뢰 ${left}개 남음, 깃발 ${flags}개.`,
        recordLine: time => time,
        htpMoveTitle: '열기 —',
        htpMove: '덮인 칸을 눌러 여세요. 숫자는 주변 8칸에 숨은 지뢰 수입니다. 빈 영역은 자동으로 열립니다. 첫 탭은 항상 안전하고 영역이 열립니다.',
        htpClearTitle: '깃발 —',
        htpClear: '칸을 길게 누르거나, 우클릭하거나, 깃발 모드를 켜고 눌러 지뢰로 의심되는 칸을 표시하세요. 지뢰 카운터는 전체 지뢰에서 깃발 수를 뺀 값입니다.',
        htpGoalTitle: '동시 열기 —',
        htpGoal: '주변 깃발 수가 숫자와 같은 열린 숫자를 누르면 나머지 주변 칸이 한 번에 열립니다.',
        htpModeTitle: '모드 —',
        htpMode: '보통: 9x9, 지뢰 10개. 어려움: 12x14, 지뢰 32개.',
        htpAssistTitle: '목표 —',
        htpAssist: '지뢰가 없는 모든 칸을 최대한 빨리 여세요. 기록은 시간 순입니다. 지뢰를 누르면 게임이 끝나고 모든 지뢰가 표시됩니다.',
        loading: '서버 기록을 불러오는 중…', submitting: '기록을 저장하는 중…',
        offline: '서버에 연결할 수 없어 이 기기의 기록을 표시합니다.',
        saveFailed: '서버에 저장하지 못해 이 기기에만 기록했습니다.',
        saved: '기록을 저장했습니다.'
    }
};
const DEFAULT_LANGUAGE = 'en';
const MODE_KEYS = { normal: 'modeNormal', hard: 'modeHard' };
let language = DEFAULT_LANGUAGE;
const t = (key, ...args) => {
    const value = I18N[language][key];
    return typeof value === 'function' ? value(...args) : value;
};
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));

function readStorage(key) {
    try {
        const data = localStorage.getItem(STORAGE_PREFIX + key);
        return data ? JSON.parse(data) : null;
    } catch (error) {
        console.warn(`Failed to read "${key}". Resetting saved data.`, error);
        try { localStorage.removeItem(STORAGE_PREFIX + key); } catch (e) { /* unavailable */ }
        return null;
    }
}
function writeStorage(key, value) {
    try {
        localStorage.setItem(STORAGE_PREFIX + key, JSON.stringify(value));
    } catch (error) {
        console.warn(`Failed to save "${key}".`, error);
    }
}

// Talks to the Google Apps Script web app (server/apps-script). Disabled when no URL is configured.
class RemoteLeaderboard {
    constructor(url) {
        this.url = typeof url === 'string' ? url.trim() : '';
    }
    get enabled() { return this.url !== ''; }

    async request(url, options = {}) {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), REMOTE_TIMEOUT_MS);
        try {
            const response = await fetch(url, { ...options, signal: controller.signal, redirect: 'follow' });
            if (!response.ok) throw new Error(`HTTP ${response.status}`);
            const data = await response.json();
            if (!data || data.ok !== true) throw new Error('Unexpected leaderboard response');
            return normalizeEntries(data.entries);
        } finally {
            clearTimeout(timer);
        }
    }

    list() {
        const url = new URL(this.url);
        url.searchParams.set('action', 'list');
        return this.request(url.toString());
    }

    // Sent as text/plain so the browser does not make a CORS preflight request (Apps Script cannot answer one).
    submit({ name, mode, seconds }) {
        return this.request(this.url, {
            method: 'POST',
            headers: { 'Content-Type': 'text/plain;charset=utf-8' },
            body: JSON.stringify({ action: 'submit', name, mode, seconds })
        });
    }
}

// Local records are always kept (offline fallback); server records, when loaded, are shown instead.
class LeaderboardManager {
    constructor() {
        this.entries = this.load();
        this.remoteEntries = null;
    }
    load() { return normalizeEntries(readStorage('leaderboard')); }
    addEntry(name, mode, seconds) {
        const entry = {
            name: sanitizePlayerName(name) || DEFAULT_PLAYER_NAME,
            mode, seconds,
            date: new Date().toISOString(),
            timestamp: Date.now()
        };
        // Re-read first so records saved by another tab are not overwritten.
        this.entries = addLeaderboardEntry(this.load(), entry);
        writeStorage('leaderboard', this.entries);
    }
    getTopEntries(mode, count = 10) {
        return entriesForMode(this.remoteEntries || this.entries, mode).slice(0, count);
    }
}

class MineHuntGame {
    constructor() {
        this.mode = DEFAULT_MODE;
        this.status = 'playing'; // playing | won | lost
        this.mines = null; // placed on first reveal
        this.counts = null;
        this.revealed = new Set();
        this.flagged = new Set();
        this.exploded = null;
        this.flagMode = false;
        this.submitted = true;
        this.generation = 0;
        this.elapsedBase = 0;
        this.startedAt = null; // timer runs from the first reveal
        this.timerId = null;
        this.leaderboard = new LeaderboardManager();
        this.remote = new RemoteLeaderboard((window.MINEHUNT_CONFIG || {}).leaderboardApiUrl);
        this.remoteToken = 0;
        this.leaderboardStatusKey = '';
        this.initElements();
        this.initLanguage();
        const save = readStorage('save');
        if (isValidSavedGame(save)) this.restore(save);
        else this.deal(DEFAULT_MODE);
        this.syncModeButtons();
        this.render();
        this.loadRemoteLeaderboard();
    }

    get spec() { return MODES[this.mode]; }

    initElements() {
        const $ = id => document.getElementById(id);
        this.gameScreen = $('gameScreen');
        this.leaderboardScreen = $('leaderboardScreen');
        this.boardElement = $('board');
        this.mineCounterElement = $('mineCounter');
        this.flagCountElement = $('flagCount');
        this.timeElement = $('time');
        this.statusElement = $('status');
        this.noticeElement = $('notice');
        this.modeButtons = [...document.querySelectorAll('.mode-btn')];
        this.resultTitle = $('resultTitle');
        this.finalMode = $('finalMode');
        this.finalTime = $('finalTime');
        this.topRecordsTitle = $('topRecordsTitle');
        this.leaderboardEntries = $('leaderboardEntries');
        this.leaderboardStatus = $('leaderboardStatus');
        this.nameForm = $('nameForm');
        this.playerNameInput = $('playerName');
        this.newGameBtn = $('newGameBtn');
        this.continueBtn = $('continueBtn');
        this.flagModeBtn = $('flagModeBtn');

        this.flagModeBtn.addEventListener('click', () => this.toggleFlagMode());
        $('newGameBtn2').addEventListener('click', () => this.confirmNewGame());
        $('recordsBtn').addEventListener('click', () => this.showResult());
        this.newGameBtn.addEventListener('click', () => this.deal(this.mode));
        this.continueBtn.addEventListener('click', () => this.showGameScreen());
        this.modeButtons.forEach(button => {
            button.addEventListener('click', () => this.changeMode(button.dataset.mode));
        });
        this.nameForm.addEventListener('submit', event => {
            event.preventDefault();
            this.submitRecord(this.playerNameInput.value);
        });
        $('skipScoreBtn').addEventListener('click', () => this.submitRecord(''));

        // Tap reveals (or chords / flags in flag mode); long-press flags; right-click flags.
        this.press = null;
        this.boardElement.addEventListener('pointerdown', event => {
            if (event.button !== undefined && event.button !== 0) return;
            const cell = this.cellFromEvent(event);
            if (cell === null) return;
            this.press = { cell, longPressed: false, timer: null };
            this.press.timer = setTimeout(() => {
                if (this.press && this.press.cell === cell) {
                    this.press.longPressed = true;
                    this.toggleFlag(cell);
                }
            }, LONG_PRESS_MS);
        });
        const endPress = event => {
            if (!this.press) return;
            clearTimeout(this.press.timer);
            const { cell, longPressed } = this.press;
            this.press = null;
            if (event.type === 'pointerup' && !longPressed && this.cellFromEvent(event) === cell) {
                this.tapCell(cell);
            }
        };
        this.boardElement.addEventListener('pointerup', endPress);
        this.boardElement.addEventListener('pointercancel', endPress);
        this.boardElement.addEventListener('pointerleave', endPress);
        this.boardElement.addEventListener('contextmenu', event => {
            event.preventDefault();
            const cell = this.cellFromEvent(event);
            if (cell !== null) this.toggleFlag(cell);
        });

        document.addEventListener('keydown', event => {
            if (this.gameScreen.classList.contains('hidden')) return;
            if (event.target && (event.target.tagName === 'INPUT' || event.target.tagName === 'TEXTAREA')) return;
            if (event.key === 'f' || event.key === 'F') this.toggleFlagMode();
            else if (event.key === 'n' || event.key === 'N') this.confirmNewGame();
        });

        this.howToPlayDialog = $('howToPlayDialog');
        document.addEventListener('click', event => {
            const trigger = event.target.closest('[data-action="howToPlay"]');
            if (trigger) this.howToPlayDialog.showModal();
        });
        $('howToPlayClose').addEventListener('click', () => this.howToPlayDialog.close());
        this.howToPlayDialog.addEventListener('click', event => {
            if (event.target === this.howToPlayDialog) this.howToPlayDialog.close();
        });
    }

    cellFromEvent(event) {
        const rect = this.boardElement.getBoundingClientRect();
        const c = Math.floor((event.clientX - rect.left) / rect.width * this.spec.cols);
        const r = Math.floor((event.clientY - rect.top) / rect.height * this.spec.rows);
        return r >= 0 && r < this.spec.rows && c >= 0 && c < this.spec.cols
            ? r * this.spec.cols + c : null;
    }

    initLanguage() {
        const saved = readStorage('language');
        language = saved === 'ko' ? 'ko' : DEFAULT_LANGUAGE;
        document.querySelectorAll('.lang-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                language = btn.dataset.lang;
                writeStorage('language', language);
                this.applyLanguage();
            });
        });
        this.applyLanguage();
    }

    applyLanguage() {
        document.documentElement.lang = language;
        document.querySelectorAll('[data-i18n]').forEach(el => { el.textContent = t(el.dataset.i18n); });
        document.querySelectorAll('[data-i18n-placeholder]').forEach(el => { el.placeholder = t(el.dataset.i18nPlaceholder); });
        document.querySelectorAll('[data-i18n-aria]').forEach(el => { el.setAttribute('aria-label', t(el.dataset.i18nAria)); });
        document.querySelectorAll('.lang-btn').forEach(btn => {
            btn.setAttribute('aria-pressed', String(btn.dataset.lang === language));
        });
        if (!this.mines && this.status === 'playing') this.noticeElement.textContent = t('ready');
        this.renderLeaderboard();
        this.setLeaderboardStatus(this.leaderboardStatusKey);
        this.render();
    }

    deal(mode) {
        this.mode = mode;
        this.resetProgress();
        this.save();
        this.syncModeButtons();
        this.showGameScreen();
        this.noticeElement.textContent = t('ready');
        this.render();
        this.loadRemoteLeaderboard();
    }

    restore(save) {
        this.mode = save.mode;
        this.resetProgress();
        this.mines = save.mines ? save.mines.slice() : null;
        this.counts = this.mines ? computeCounts(this.spec.cols, this.spec.rows, this.mines) : null;
        this.revealed = new Set(save.revealed);
        this.flagged = new Set(save.flagged);
        this.status = save.status;
        this.elapsedBase = save.elapsed;
        this.noticeElement.textContent = this.mines ? '' : t('ready');
    }

    resetProgress() {
        this.generation++;
        this.status = 'playing';
        this.mines = null;
        this.counts = null;
        this.revealed = new Set();
        this.flagged = new Set();
        this.exploded = null;
        this.flagMode = false;
        if (this.flagModeBtn) this.flagModeBtn.setAttribute('aria-pressed', 'false');
        this.submitted = true;
        this.elapsedBase = 0;
        this.startedAt = null;
        this.stopTimer();
    }

    save() {
        writeStorage('save', {
            version: 1,
            mode: this.mode,
            mines: this.mines,
            revealed: [...this.revealed],
            flagged: [...this.flagged],
            status: this.status,
            elapsed: Math.floor(this.elapsedSeconds())
        });
    }

    elapsedSeconds() {
        return this.elapsedBase + (this.startedAt ? (Date.now() - this.startedAt) / 1000 : 0);
    }

    startTimerIfNeeded() {
        if (this.startedAt || this.status !== 'playing') return;
        this.startedAt = Date.now();
        this.stopTimer();
        this.timerId = setInterval(() => this.renderTime(), 250);
    }

    stopTimer() {
        if (this.timerId) clearInterval(this.timerId);
        this.timerId = null;
    }

    freezeTimer() {
        this.elapsedBase = this.elapsedSeconds();
        this.startedAt = null;
        this.stopTimer();
    }

    isInProgress() {
        return this.status === 'playing' && (this.mines !== null || this.flagged.size > 0);
    }
    confirmNewGame() {
        if (this.isInProgress() && !window.confirm(t('confirmNewGame'))) return;
        this.deal(this.mode);
    }
    changeMode(mode) {
        if (mode === this.mode) return;
        if (this.isInProgress() && !window.confirm(t('confirmMode'))) return;
        this.deal(mode);
    }
    syncModeButtons() {
        this.modeButtons.forEach(btn => btn.setAttribute('aria-pressed', String(btn.dataset.mode === this.mode)));
    }

    toggleFlagMode() {
        this.flagMode = !this.flagMode;
        this.flagModeBtn.setAttribute('aria-pressed', String(this.flagMode));
        this.noticeElement.textContent = t(this.flagMode ? 'flagOn' : 'flagOff');
    }

    toggleFlag(cell) {
        if (this.status !== 'playing' || this.revealed.has(cell)) return;
        if (this.flagged.has(cell)) this.flagged.delete(cell);
        else this.flagged.add(cell);
        this.save();
        this.render();
    }

    tapCell(cell) {
        if (this.status !== 'playing') return;
        if (this.flagMode && !this.revealed.has(cell)) {
            this.toggleFlag(cell);
            return;
        }
        if (this.flagged.has(cell)) return;
        const { cols, rows } = this.spec;
        if (!this.mines) {
            // First reveal places the mines, safe around the tapped cell.
            this.mines = placeMines(this.mode, cell);
            this.counts = computeCounts(cols, rows, this.mines);
            this.startTimerIfNeeded();
            this.noticeElement.textContent = '';
        }
        let result;
        if (this.revealed.has(cell)) {
            result = chordCells(cols, rows, this.mines, this.counts, this.revealed, this.flagged, cell);
            if (!result) return;
        } else {
            result = revealCells(cols, rows, this.mines, this.counts, this.revealed, this.flagged, cell);
        }
        this.revealed = result.revealed;
        if (result.exploded !== null) {
            this.exploded = result.exploded;
            this.status = 'lost';
            this.freezeTimer();
            this.noticeElement.textContent = t('boom');
            this.save();
            this.render();
            return;
        }
        if (isWin(cols, rows, this.mines, this.revealed)) {
            // Auto-flag the remaining mines on a win.
            this.flagged = new Set(this.mines);
            this.status = 'won';
            this.submitted = false;
            this.freezeTimer();
            this.noticeElement.textContent = t('cleared');
            this.save();
            this.render();
            const gen = this.generation;
            delay(700).then(() => { if (gen === this.generation) this.showResult(); });
            return;
        }
        this.save();
        this.render();
    }

    async loadRemoteLeaderboard() {
        if (!this.remote.enabled) { this.renderLeaderboard(); return; }
        const token = ++this.remoteToken;
        this.setLeaderboardStatus('loading');
        try {
            const entries = await this.remote.list();
            if (token !== this.remoteToken) return;
            this.leaderboard.remoteEntries = entries;
            this.setLeaderboardStatus('');
        } catch (error) {
            if (token !== this.remoteToken) return;
            console.warn('Failed to load the server leaderboard.', error);
            this.leaderboard.remoteEntries = null;
            this.setLeaderboardStatus('offline');
        }
        this.renderLeaderboard();
    }

    showResult() {
        this.resultTitle.textContent = t(this.status === 'won' ? 'cleared' : 'inProgress');
        this.finalMode.textContent = t(MODE_KEYS[this.mode]);
        this.finalTime.textContent = formatSeconds(this.elapsedSeconds());
        this.renderLeaderboard();

        const awaitingName = this.status === 'won' && !this.submitted;
        this.nameForm.classList.toggle('hidden', !awaitingName);
        if (awaitingName) {
            const remembered = readStorage('playerName');
            this.playerNameInput.value = typeof remembered === 'string' ? remembered : '';
        }
        this.gameScreen.classList.add('hidden');
        this.leaderboardScreen.classList.remove('hidden');
        this.continueBtn.classList.toggle('hidden', this.status === 'won');
        if (awaitingName) this.playerNameInput.focus();
        else (this.status === 'won' ? this.newGameBtn : this.continueBtn).focus();
        this.loadRemoteLeaderboard();
    }

    setLeaderboardStatus(key) {
        this.leaderboardStatusKey = key;
        const text = key ? t(key) : '';
        if (this.leaderboardStatus.textContent !== text) this.leaderboardStatus.textContent = text;
    }

    async submitRecord(rawName) {
        if (this.status !== 'won' || this.submitted) return;
        const name = sanitizePlayerName(rawName) || DEFAULT_PLAYER_NAME;
        const result = {
            name, mode: this.mode,
            seconds: Math.floor(this.elapsedSeconds())
        };
        if (name !== DEFAULT_PLAYER_NAME) writeStorage('playerName', name);

        this.submitted = true;
        this.leaderboard.addEntry(result.name, result.mode, result.seconds);
        this.nameForm.classList.add('hidden');
        this.newGameBtn.focus();
        this.renderLeaderboard();

        if (!this.remote.enabled) return;
        const token = ++this.remoteToken;
        this.setLeaderboardStatus('submitting');
        try {
            const entries = await this.remote.submit(result);
            if (token === this.remoteToken) {
                this.leaderboard.remoteEntries = entries;
                this.setLeaderboardStatus('saved');
            }
        } catch (error) {
            if (token === this.remoteToken) {
                console.warn('Failed to submit to the server leaderboard.', error);
                this.leaderboard.remoteEntries = null;
                this.setLeaderboardStatus('saveFailed');
            }
        }
        if (token === this.remoteToken) this.renderLeaderboard();
    }

    renderLeaderboard() {
        const entries = this.leaderboard.getTopEntries(this.mode);
        this.topRecordsTitle.textContent = t('topRecords', t(MODE_KEYS[this.mode]));
        this.leaderboardEntries.replaceChildren();
        if (entries.length === 0) {
            const empty = document.createElement('p');
            empty.className = 'entries-empty';
            empty.textContent = t('noRecords');
            this.leaderboardEntries.appendChild(empty);
            return;
        }
        entries.forEach((entry, index) => {
            const date = new Date(entry.date);
            const dateStr = `${date.getMonth() + 1}/${date.getDate()}`;
            const item = document.createElement('div');
            item.className = `entry rank-${index + 1}`;
            const rank = document.createElement('div');
            rank.className = 'entry-rank';
            rank.textContent = index + 1;
            const details = document.createElement('div');
            details.className = 'entry-details';
            const name = document.createElement('div');
            name.className = 'entry-name';
            name.textContent = entry.name;
            const score = document.createElement('div');
            score.className = 'entry-score';
            score.textContent = t('recordLine', formatSeconds(entry.seconds));
            const info = document.createElement('div');
            info.className = 'entry-info';
            info.textContent = dateStr;
            details.append(name, score, info);
            item.append(rank, details);
            this.leaderboardEntries.appendChild(item);
        });
    }

    showGameScreen() {
        this.gameScreen.classList.remove('hidden');
        this.leaderboardScreen.classList.add('hidden');
    }

    renderTime() {
        this.timeElement.textContent = formatSeconds(this.elapsedSeconds());
    }

    render() {
        if (!this.revealed) return; // language init renders before the first deal
        const { cols, rows, mines: totalMines } = this.spec;
        this.boardElement.style.setProperty('--cols', cols);
        this.boardElement.style.setProperty('--rows', rows);
        const pctW = 100 / cols;
        const pctH = 100 / rows;
        const frag = document.createDocumentFragment();
        for (let i = 0; i < cols * rows; i++) {
            const cell = document.createElement('div');
            cell.className = 'cell' + ((rowOf(cols, i) + colOf(cols, i)) % 2 ? ' alt' : '');
            cell.style.left = colOf(cols, i) * pctW + '%';
            cell.style.top = rowOf(cols, i) * pctH + '%';
            cell.style.width = pctW + '%';
            cell.style.height = pctH + '%';
            frag.appendChild(cell);
        }
        const mineSet = new Set(this.mines || []);
        for (let i = 0; i < cols * rows; i++) {
            const tile = document.createElement('div');
            tile.dataset.index = i;
            tile.style.left = colOf(cols, i) * pctW + '%';
            tile.style.top = rowOf(cols, i) * pctH + '%';
            tile.style.width = pctW + '%';
            tile.style.height = pctH + '%';
            const face = document.createElement('div');
            face.className = 'face';
            let cls = 'tile';
            if (this.revealed.has(i)) {
                cls += ' revealed';
                const n = this.counts[i];
                if (n > 0) {
                    face.textContent = n;
                    face.classList.add(`num-${n}`);
                }
            } else if (this.status === 'lost' && mineSet.has(i) && !this.flagged.has(i)) {
                cls += ' mine' + (i === this.exploded ? ' exploded' : '');
                face.textContent = '💣';
            } else if (this.flagged.has(i)) {
                if (this.status === 'lost' && !mineSet.has(i)) cls += ' wrong-flag';
                face.textContent = '🚩';
            }
            tile.className = cls;
            tile.appendChild(face);
            frag.appendChild(tile);
        }
        this.boardElement.replaceChildren(frag);
        const left = flagCounter(totalMines, this.flagged);
        this.mineCounterElement.textContent = left;
        this.flagCountElement.textContent = this.flagged.size;
        this.renderTime();
        this.statusElement.textContent = t('status', left, this.flagged.size);
    }
}

let game;
if (document.getElementById('board')) {
    document.addEventListener('DOMContentLoaded', () => {
        game = new MineHuntGame();
    });
}

if ('serviceWorker' in navigator && /^https:|^http:\/\/localhost/.test(location.href)) {
    window.addEventListener('load', () => {
        navigator.serviceWorker.register('sw.js').catch(error => console.warn('Service worker failed.', error));
    });
}
