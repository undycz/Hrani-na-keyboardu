/* Hrajeme na keyboard – hlavní logika aplikace */
(function () {
  'use strict';

  // ---------------------------------------------------------------- konstanty
  const LOW = 60;   // C4
  const HIGH = 84;  // C6
  const CZ = Pitch.CZ_NAMES;
  const WHITE_PCS = [0, 2, 4, 5, 7, 9, 11];
  // barvy tónů (C červená … H fialová), černé klávesy podle sousedů
  const PC_COLORS = {
    0: '#ff4d4d', 1: '#ff7a33', 2: '#ff9f1a', 3: '#ffbf10', 4: '#ffd60a', 5: '#2ecc71',
    6: '#1fc4a0', 7: '#22b8ff', 8: '#3f93ff', 9: '#5b6cff', 10: '#8f6cf5', 11: '#c56cf0'
  };
  const HIT_WINDOW = 0.6;      // v dobách, pro režim bez čekání
  const EARLY_WINDOW = 1.0;    // jak brzy smí dítě zahrát v režimu čekání

  const isWhite = m => WHITE_PCS.includes(((m % 12) + 12) % 12);
  const pc = m => ((m % 12) + 12) % 12;
  const noteName = m => CZ[pc(m)];
  const octaveOf = m => Math.floor(m / 12) - 1;
  const colorOf = m => PC_COLORS[pc(m)];

  function lighten(hex, amt) {
    const n = parseInt(hex.slice(1), 16);
    let r = n >> 16, g = (n >> 8) & 255, b = n & 255;
    r = Math.round(r + (255 - r) * amt); g = Math.round(g + (255 - g) * amt); b = Math.round(b + (255 - b) * amt);
    return `rgb(${r},${g},${b})`;
  }

  /** "C4", "Cis4", "H4", "B4" (=Ais), "F#4" → MIDI číslo */
  function parseNote(str) {
    const m = /^\s*([A-Ha-h])(is|#)?\s*(-?\d)\s*$/.exec(String(str));
    if (!m) return null;
    const base = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, H: 11, B: 10 }[m[1].toUpperCase()];
    if (base === undefined) return null;
    const acc = m[2] ? 1 : 0;
    return (parseInt(m[3], 10) + 1) * 12 + base + acc;
  }

  // ---------------------------------------------------------------- uložená data
  const store = {
    get(k, d) { try { const v = localStorage.getItem('kb_' + k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem('kb_' + k, JSON.stringify(v)); } catch (e) { /* nic */ } }
  };

  function allSongs() {
    const base = Array.isArray(window.PISNICKY) ? window.PISNICKY : [];
    const extra = store.get('extraSongs', []);
    const ids = new Set(base.map(s => s.id));
    return base.concat(extra.filter(s => !ids.has(s.id)));
  }

  function prepareSong(song) {
    let t = 0;
    const notes = [];
    for (const n of song.noty || []) {
      const midi = parseNote(n.ton);
      const dur = Number(n.delka) || 1;
      if (midi !== null) notes.push({ midi, start: t, dur, text: n.text || '', finger: Number(n.prst) || 0, state: 'pending' });
      t += dur;
    }
    autoFingers(notes);
    return notes;
  }

  // pořadí bílé klávesy (C4 = 0, D4 = 1 …); černá klávesa = bílá pod ní
  function whiteIndex(m) {
    const p = pc(m);
    const wp = [0, 0, 1, 1, 2, 3, 3, 4, 4, 5, 5, 6][p];
    return (Math.floor(m / 12) - 5) * 7 + wp;
  }

  /** prstoklad pravé ruky (1 = palec … 5 = malíček), pokud ho písnička nemá zapsaný v "prst" */
  function autoFingers(notes) {
    if (!notes.length || notes.every(n => n.finger)) return;
    const idx = notes.map(n => whiteIndex(n.midi));
    const min = Math.min(...idx), max = Math.max(...idx);
    let pos = min;
    if (max - min > 4) {
      // ruka začne tak, aby pokryla co nejvíc prvních not
      pos = Math.max(min, Math.min(idx[0], max - 4));
    }
    notes.forEach((n, i) => {
      const w = idx[i];
      if (w > pos + 4) pos = w - 4;
      if (w < pos) pos = w;
      if (!n.finger) n.finger = w - pos + 1;
    });
  }

  /** rozdělení písničky na kousky podle konce řádků textu (čárka, tečka…) */
  function splitParts(notes) {
    const parts = [];
    let from = 0;
    notes.forEach((n, i) => {
      const end = /[,.?!;]\s*$/.test(n.text);
      if ((end && i - from + 1 >= 5) || i - from + 1 >= 10 || i === notes.length - 1) {
        parts.push([from, i + 1]);
        from = i + 1;
      }
    });
    // příliš krátký poslední kousek připoj k předchozímu
    if (parts.length > 1 && parts[parts.length - 1][1] - parts[parts.length - 1][0] < 4) {
      const last = parts.pop();
      parts[parts.length - 1][1] = last[1];
    }
    return parts;
  }

  // ---------------------------------------------------------------- DOM
  const $ = id => document.getElementById(id);
  const el = {
    menu: $('menu'), game: $('game'), songList: $('songList'), songTitle: $('songTitle'),
    score: $('score'), combo: $('combo'), scoreBox: document.querySelector('.score-box'),
    micBtn: $('micBtn'), playBtn: $('playBtn'), restartBtn: $('restartBtn'), listenBtn: $('listenBtn'),
    settingsBtn: $('settingsBtn'), settings: $('settings'), waitMode: $('waitMode'),
    ignoreOctave: $('ignoreOctave'), keySound: $('keySound'), tempoSlider: $('tempoSlider'),
    tempoVal: $('tempoVal'), sensSlider: $('sensSlider'), meterBar: $('meterBar'), meterThr: $('meterThr'),
    stage: $('stage'), fall: $('fallCanvas'), fx: $('fxCanvas'), keyboard: $('keyboard'),
    hearingNote: $('hearingNote'), lyric: $('lyric'), message: $('message'),
    backBtn: $('backBtn'), freePlayBtn: $('freePlayBtn'), fileInput: $('fileInput'),
    showFingers: $('showFingers'), voicePraise: $('voicePraise'), recordBtn: $('recordBtn'),
    clearRecBtn: $('clearRecBtn'), recCount: $('recCount'), calibBtn: $('calibBtn'), parts: $('parts'),
    album: $('album'), albumBtn: $('albumBtn'), albumBackBtn: $('albumBackBtn'), albumGrid: $('albumGrid'),
    albumCount: $('albumCount'), streak: $('streak'), pathMap: $('pathMap'), testBtn: $('testBtn'), autoDrill: $('autoDrill'),
    earGuessBtn: $('earGuessBtn'), themePick: $('themePick'), kidMenu: $('kidMenu'), kidMode: $('kidMode'), showMascot: $('showMascot'), modeBtn: $('modeBtn'), metronome: $('metronome'), earEchoBtn: $('earEchoBtn'), replayBtn: $('replayBtn')
  };

  // ---------------------------------------------------------------- nastavení
  const settings = Object.assign({ wait: true, ignoreOctave: true, keySound: true, tempo: 70, sens: 55, showFingers: true, voicePraise: true, calibrated: false, metronome: true, theme: 'noc', kid: false, mascot: true, autoDrill: true, view: 'cesta' }, store.get('settings', {}));
  el.waitMode.checked = settings.wait;
  el.ignoreOctave.checked = settings.ignoreOctave;
  el.keySound.checked = settings.keySound;
  el.showFingers.checked = settings.showFingers;
  el.metronome.checked = settings.metronome;
  el.kidMode.checked = el.kidMenu.checked = settings.kid;
  el.showMascot.checked = settings.mascot;
  el.autoDrill.checked = settings.autoDrill;
  el.voicePraise.checked = settings.voicePraise;
  el.tempoSlider.value = settings.tempo;
  el.tempoVal.textContent = settings.tempo + ' %';
  el.sensSlider.value = settings.sens;
  function saveSettings() {
    settings.wait = el.waitMode.checked;
    settings.ignoreOctave = el.ignoreOctave.checked;
    settings.keySound = el.keySound.checked;
    settings.showFingers = el.showFingers.checked;
    settings.metronome = el.metronome.checked;
    settings.kid = el.kidMode.checked;
    settings.mascot = el.showMascot.checked;
    settings.autoDrill = el.autoDrill.checked;
    applyLook();
    updateModeBtn();
    settings.voicePraise = el.voicePraise.checked;
    const oldT = targetKey; targetKey = null; setTarget(oldT);
    settings.tempo = +el.tempoSlider.value;
    settings.sens = +el.sensSlider.value;
    el.tempoVal.textContent = settings.tempo + ' %';
    detector.sensitivity = settings.sens / 100;
    store.set('settings', settings);
  }
  ['change', 'input'].forEach(evt => el.settings.addEventListener(evt, saveSettings));
  el.settingsBtn.addEventListener('click', () => el.settings.classList.toggle('hidden'));

  // ---------------------------------------------------------------- zvuk
  let audioCtx = null;
  function getAudio() {
    if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    if (audioCtx.state === 'suspended') audioCtx.resume();
    return audioCtx;
  }
  function playTone(midi, seconds = 0.6) {
    const ctx = getAudio();
    const t = ctx.currentTime;
    const f = Pitch.midiToFreq(midi);
    const out = ctx.createGain();
    out.gain.setValueAtTime(0.0001, t);
    out.gain.exponentialRampToValueAtTime(0.35, t + 0.01);
    out.gain.exponentialRampToValueAtTime(0.12, t + 0.15);
    out.gain.exponentialRampToValueAtTime(0.0001, t + seconds + 0.4);
    out.connect(ctx.destination);
    [[1, 'triangle', 1], [2, 'sine', 0.3], [3, 'sine', 0.12]].forEach(([mul, type, vol]) => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = type; o.frequency.value = f * mul; g.gain.value = vol;
      o.connect(g); g.connect(out);
      o.start(t); o.stop(t + seconds + 0.5);
    });
  }

  // ---------------------------------------------------------------- klaviatura
  const keyEls = {};
  function buildKeyboard() {
    const whites = [];
    for (let m = LOW; m <= HIGH; m++) if (isWhite(m)) whites.push(m);
    const ww = 100 / whites.length;
    let wi = 0;
    for (let m = LOW; m <= HIGH; m++) {
      const k = document.createElement('div');
      const c = colorOf(m);
      k.style.setProperty('--c', c);
      k.style.setProperty('--c-light', lighten(c, 0.45));
      k.dataset.midi = m;
      if (isWhite(m)) {
        k.className = 'key white';
        k.style.left = (wi * ww) + '%';
        k.style.width = ww + '%';
        k.innerHTML = `<span class="oct">${m === 60 ? 'prostřední' : ''}</span>
          <span class="name" style="background:${c}">${noteName(m)}</span>
          <span class="stripe" style="background:${c}"></span>`;
        wi++;
      } else {
        k.className = 'key black';
        const bw = ww * 0.6;
        k.style.left = (wi * ww - bw / 2) + '%';
        k.style.width = bw + '%';
        k.textContent = noteName(m);
      }
      el.keyboard.appendChild(k);
      keyEls[m] = k;
    }
  }
  buildKeyboard();

  /** střed klávesy v souřadnicích scény */
  function keyCenter(midi) {
    const k = keyEls[midi];
    if (!k) return null;
    const r = k.getBoundingClientRect();
    const s = el.stage.getBoundingClientRect();
    return { x: r.left - s.left + r.width / 2, y: r.top - s.top, w: r.width };
  }

  function foldIntoRange(m) {
    while (m < LOW) m += 12;
    while (m > HIGH) m -= 12;
    return m;
  }

  function flashKey(midi, cls, ms = 350) {
    const k = keyEls[midi];
    if (!k) return;
    k.classList.remove(cls); void k.offsetWidth; k.classList.add(cls);
    setTimeout(() => k.classList.remove(cls), ms);
  }

  let micShownKey = null;
  function showMicKey(midi) {
    if (micShownKey !== null && keyEls[micShownKey]) keyEls[micShownKey].classList.remove('playing');
    micShownKey = midi === null ? null : foldIntoRange(midi);
    if (micShownKey !== null) keyEls[micShownKey].classList.add('playing');
    el.hearingNote.textContent = midi === null ? '–' : noteName(midi);
    el.hearingNote.style.color = midi === null ? '#fff' : colorOf(midi);
  }

  let targetKey = null;
  function setTarget(midi, finger) {
    if (finger === undefined) finger = currentFinger();
    if (midi === targetKey && finger === targetFinger) return;
    if (targetKey !== null && keyEls[targetKey]) {
      keyEls[targetKey].classList.remove('target', 'withfinger');
      const f = keyEls[targetKey].querySelector('.finger');
      if (f) f.remove();
    }
    targetKey = midi;
    targetFinger = finger;
    if (midi !== null && keyEls[midi]) {
      keyEls[midi].classList.add('target');
      if (settings.showFingers && finger) {
        keyEls[midi].classList.add('withfinger');
        const f = document.createElement('span');
        f.className = 'finger';
        f.textContent = finger;
        keyEls[midi].appendChild(f);
      }
    }
  }
  let targetFinger = 0;
  function currentFinger() {
    return game.notes[game.cur] ? game.notes[game.cur].finger : 0;
  }

  // ---------------------------------------------------------------- ovládání klaviatury myší / dotykem / klávesnicí
  let suppressMicUntil = 0;
  const heldKeys = new Set();   // klávesy držené myší / prstem / klávesnicí
  function virtualPress(midi) {
    heldKeys.add(midi);
    if (settings.keySound) { playTone(midi); suppressMicUntil = performance.now() + 450; }
    keyEls[midi].classList.add('playing');
    onPlayedNote(midi);
  }
  function virtualRelease(midi) {
    heldKeys.delete(midi);
    if (keyEls[midi] && midi !== micShownKey) keyEls[midi].classList.remove('playing');
  }
  el.keyboard.addEventListener('pointerdown', e => {
    const k = e.target.closest('.key');
    if (!k) return;
    e.preventDefault();
    const m = +k.dataset.midi;
    virtualPress(m);
    const up = () => { virtualRelease(m); window.removeEventListener('pointerup', up); };
    window.addEventListener('pointerup', up);
  });
  // A S D F G H J K L ; ' = bílé klávesy od C4, W E T Z/Y U O P = černé
  const KEYMAP = {
    KeyA: 60, KeyW: 61, KeyS: 62, KeyE: 63, KeyD: 64, KeyF: 65, KeyT: 66, KeyG: 67, KeyY: 68, KeyZ: 68,
    KeyH: 69, KeyU: 70, KeyJ: 71, KeyK: 72, KeyO: 73, KeyL: 74, KeyP: 75, Semicolon: 76, Quote: 77
  };
  window.addEventListener('keydown', e => {
    if (e.repeat || !el.game.classList.contains('active')) return;
    if (e.code === 'Space') { e.preventDefault(); togglePlay(); return; }
    const m = KEYMAP[e.code];
    if (m !== undefined) virtualPress(m);
  });
  window.addEventListener('keyup', e => {
    const m = KEYMAP[e.code];
    if (m !== undefined) virtualRelease(m);
  });

  // ---------------------------------------------------------------- mikrofon
  const detector = new Pitch.PitchDetector();
  detector.sensitivity = settings.sens / 100;
  detector.on('note', m => showMicKey(m));
  detector.on('onset', m => {
    if (performance.now() < suppressMicUntil) return;
    if (game.demo) return;
    onPlayedNote(m);
  });
  detector.on('level', (rms, thr) => {
    const toPct = v => Math.min(100, Math.sqrt(v / 0.2) * 100);
    el.meterBar.style.width = toPct(rms) + '%';
    el.meterThr.style.left = toPct(thr) + '%';
  });
  function micUi(on) {
    el.micBtn.textContent = on ? '🎤 Mikrofon zapnutý' : '🎤 Zapnout mikrofon';
    el.micBtn.classList.toggle('mic-on', on);
  }
  async function startMic(quiet) {
    if (detector.running) return true;
    try {
      await detector.start(getAudio());
      micUi(true);
      settings.micOn = true; store.set('settings', settings);
      updateLyric();
      if (!settings.calibrated && !quiet) calibrate();
      return true;
    } catch (err) {
      if (quiet) return false;
      showMessage(`<h2>🎤</h2><p>Mikrofon se nepodařilo zapnout.<br><small>${escapeHtml(err.message || String(err))}</small></p>
        <p><small>Povol přístup k mikrofonu v prohlížeči (ikonka vlevo od adresy).<br>
        Ve webové verzi na claude.ai mikrofon nefunguje – hraj prstem na klaviatuře na obrazovce,<br>
        nebo otevři soubor index.html stažený do počítače.</small></p>
        <button class="big-btn" data-close>OK</button>`);
      return false;
    }
  }
  el.micBtn.addEventListener('click', async () => {
    if (detector.running) {
      detector.stop();
      micUi(false);
      settings.micOn = false; store.set('settings', settings);   // vypnuto ručně – příště se samo nezapne
      return;
    }
    startMic(false);
  });

  // Mikrofon se zapne sám, pokud byl minule zapnutý a prohlížeč má přístup povolený natrvalo.
  // (Zvuk smí prohlížeč spustit až po prvním dotyku, proto se to případně dokončí při něm.)
  async function autoMic() {
    if (!settings.micOn || detector.running) return;
    try {
      if (navigator.permissions) {
        const st = await navigator.permissions.query({ name: 'microphone' });
        if (st.state !== 'granted') return;
      }
    } catch (e) { /* prohlížeč stav nezná – zkusíme to při prvním dotyku */ return; }
    startMic(true);
  }
  let triedTapMic = false;
  autoMic();
  window.addEventListener('pointerdown', () => {
    if (audioCtx && audioCtx.state === 'suspended') audioCtx.resume();
    if (settings.micOn && !detector.running && !triedTapMic) { triedTapMic = true; startMic(true); }
  }, true);

  // ---------------------------------------------------------------- herní stav
  const game = {
    song: null, notes: [], beat: 0, cur: 0, playing: false, waiting: false,
    score: 0, combo: 0, mistakes: 0, free: false, demo: false, demoIdx: 0, finished: false, lastTs: 0,
    parts: [], part: -1, partsDone: new Set(), sinceVoice: 0, drill: null, drills: 0
  };

  function openSong(song) {
    game.ear = null;
    game.free = false;
    game.song = song;
    el.songTitle.textContent = song.nazev;
    game.parts = splitParts(prepareSong(song));
    game.part = -1;
    game.partsDone = new Set();
    switchScreen('game');
    resetGame();
  }

  function renderParts() {
    el.parts.classList.toggle('always', !!game.drill || game.ear === 'test');
    if (game.ear === 'test') {
      el.parts.innerHTML = test.run ? '<button class="chip" data-testskip>⏭ Přeskočit klávesu</button><button class="chip" data-testend>■ Ukončit zkoušku</button>' : '';
      return;
    }
    if (game.drill) {
      el.parts.innerHTML = `<span>🐢 Procvičujeme těžké místo (${game.drill.round + 1}. pokus)</span><button class="chip" data-drillskip>⏭ Zpátky do písničky</button>`;
      return;
    }
    if (game.free || !game.song || game.parts.length < 2) { el.parts.innerHTML = ''; return; }
    let h = '<span>Učit se po kouscích:</span>';
    game.parts.forEach((p, i) => {
      h += `<button class="chip${game.part === i ? ' sel' : ''}${game.partsDone.has(i) ? ' done' : ''}" data-part="${i}">${i + 1}. kousek</button>`;
    });
    h += `<button class="chip${game.part === -1 ? ' sel' : ''}" data-part="-1">🎵 Celá písnička</button>`;
    el.parts.innerHTML = h;
  }
  el.parts.addEventListener('click', e => {
    if (e.target.closest('[data-drillskip]')) { if (game.drill) endDrill(false); return; }
    if (e.target.closest('[data-testskip]')) { testResult([]); return; }
    if (e.target.closest('[data-testend]')) { testDone(); return; }
    const b = e.target.closest('[data-part]');
    if (!b) return;
    selectPart(+b.dataset.part);
  });
  function selectPart(i) {
    game.part = i;
    resetGame();
  }

  /** kde má být palec na začátku */
  function handHint() {
    const n = game.notes[0];
    if (!n || !n.finger || !settings.showFingers) return '';
    const thumbW = whiteIndex(n.midi) - n.finger + 1;
    for (let m = LOW; m <= HIGH; m++) if (isWhite(m) && whiteIndex(m) === thumbW) return `✋ Polož palec (1) na ${noteName(m)}`;
    return '';
  }

  function openFreePlay() {
    game.ear = null;
    game.free = true;
    game.song = null;
    game.notes = [];
    el.songTitle.textContent = 'Volné hraní';
    switchScreen('game');
    resetGame();
    setLyricHint('Hraj, co tě napadne! 🎶');
  }

  function resetGame() {
    clearHoldKeys();
    lastTickBeat = null;
    game.drill = null; game.drills = 0;
    if (game.song) {
      let notes = prepareSong(game.song);
      if (game.part >= 0 && game.parts[game.part]) {
        const [a, b] = game.parts[game.part];
        notes = notes.slice(a, b);
        const t0 = notes[0].start;
        notes.forEach(n => { n.start -= t0; });
      }
      game.notes = notes;
    }
    renderParts();
    game.beat = -3;            // 3 doby rozjezd, než první nota dopadne
    game.cur = 0; game.score = 0; game.combo = 0; game.mistakes = 0;
    game.playing = false; game.waiting = false; game.demo = false; game.finished = false;
    updateScore();
    hideMessage();
    setTarget(game.free || !game.notes.length ? null : game.notes[0].midi);
    updatePlayBtn();
    el.listenBtn.style.display = game.free ? 'none' : '';
    el.playBtn.style.display = game.free ? 'none' : '';
    el.restartBtn.style.display = game.free ? 'none' : '';
    el.replayBtn.style.display = game.ear ? '' : 'none';
    setPool([]);
    updateLyric();
  }

  function togglePlay() {
    if (game.free) return;
    getAudio();
    if (game.finished) resetGame();
    if (game.demo) { game.demo = false; resetGame(); }
    game.playing = !game.playing;
    hideMessage();
    updatePlayBtn();
    updateLyric();
  }

  function startDemo() {
    if (game.free) return;
    resetGame();
    getAudio();
    game.demo = true;
    game.demoIdx = 0;
    game.playing = true;
    setTarget(null);
    updatePlayBtn();
    setLyricHint('👂 Poslouchej…');
  }

  function updatePlayBtn() {
    el.playBtn.textContent = game.playing ? '⏸ Pauza' : '▶ Hrát';
    el.playBtn.classList.toggle('on', game.playing);
    el.playBtn.classList.toggle('primary', !game.playing);
  }

  function updateScore(bump) {
    el.score.textContent = game.score;
    el.combo.textContent = game.combo >= 3 ? `×${game.combo} 🔥` : '';
    if (bump) { el.scoreBox.classList.remove('bump'); void el.scoreBox.offsetWidth; el.scoreBox.classList.add('bump'); }
  }

  // ---------------------------------------------------------------- vyhodnocení zahraného tónu
  function onPlayedNote(midi) {
    if (game.ear === 'test') return;   // zkouška si tóny z mikrofonu hlídá sama
    if (game.ear) { earNote(midi); return; }
    if (game.free) { freePlayFx(midi); return; }
    if (!game.playing || game.demo || game.cur >= game.notes.length) return;
    const target = game.notes[game.cur];
    const match = settings.ignoreOctave ? pc(midi) === pc(target.midi) : midi === target.midi;
    const shown = foldIntoRange(midi);

    if (settings.wait) {
      if (match && game.beat >= target.start - EARLY_WINDOW) {
        if (game.beat < target.start) game.beat = target.start;
        registerHit(target, 1);
      } else if (!match && game.beat >= target.start - EARLY_WINDOW) {
        target.err = (target.err || 0) + 1;
        game.mistakes++; game.combo = 0; updateScore();
        flashKey(shown, 'wrong');
        Mascot.sad(Math.random() < 0.4 ? 'Skoro! Zkus to znovu 💪' : '');
      }
    } else {
      const diff = Math.abs(game.beat - target.start);
      if (match && diff <= HIT_WINDOW) {
        registerHit(target, diff < 0.25 ? 1 : 0.6);
      } else if (diff <= HIT_WINDOW) {
        target.err = (target.err || 0) + 1;
        game.mistakes++; game.combo = 0; updateScore();
        flashKey(shown, 'wrong');
        Mascot.sad(Math.random() < 0.4 ? 'Skoro! Zkus to znovu 💪' : '');
      }
    }
  }

  // ---------------------------------------------------------------- režim „hrát v rytmu“
  function updateModeBtn() {
    el.modeBtn.textContent = settings.wait ? '⏸ Čeká na tón' : '🎵 Hraje v rytmu';
    el.modeBtn.classList.toggle('rhythm', !settings.wait);
    el.modeBtn.title = settings.wait ? 'Písnička počká, než zahraješ správnou klávesu. Klikni pro hraní v rytmu.'
      : 'Písnička běží v rytmu a hlídá, jestli klávesu držíš správně dlouho. Klikni pro čekání na tón.';
  }
  el.modeBtn.addEventListener('click', () => {
    el.waitMode.checked = !el.waitMode.checked;
    saveSettings();
    if (!game.free) resetGame();
  });

  function isHeld(n) {
    const list = [...heldKeys];
    if (detector.running && detector.stableMidi !== null) list.push(detector.stableMidi);
    return list.some(m => settings.ignoreOctave ? pc(m) === pc(n.midi) : m === n.midi);
  }

  /** v rytmu: sleduje, jestli je klávesa držená po celou délku noty */
  function trackHolds(prevBeat) {
    const activeKeys = new Set();
    for (const n of game.notes) {
      const end = n.start + n.dur;
      if (end <= prevBeat || n.start > game.beat) continue;
      const a = Math.max(prevBeat, n.start), b = Math.min(game.beat, end);
      if (b > a) {
        const ok = isHeld(n);
        n.segs = n.segs || [];
        const last = n.segs[n.segs.length - 1];
        if (last && last[2] === ok && Math.abs(last[1] - a) < 1e-6) last[1] = b; else n.segs.push([a, b, ok]);
        n.heldDur = (n.heldDur || 0) + (ok ? b - a : 0);
        if (game.beat < end) activeKeys.add(foldIntoRange(n.midi) + (ok ? 1000 : 0));
      }
      if (game.beat >= end && prevBeat < end) holdDone(n);
    }
    // obarvení kláves: zelená = držíš, oranžová = drž!
    Object.entries(keyEls).forEach(([m, k]) => {
      m = +m;
      k.classList.toggle('hold-ok', activeKeys.has(m + 1000));
      k.classList.toggle('hold-bad', activeKeys.has(m) && !activeKeys.has(m + 1000));
    });
  }
  function holdDone(n) {
    const ratio = Math.min(1, (n.heldDur || 0) / n.dur);
    n.holdRatio = ratio;
    if (n.state !== 'hit') return;
    const bonus = n.paid ? 0 : Math.round(ratio * 5);
    game.score += bonus;
    updateScore(bonus > 0);
    const c = keyCenter(foldIntoRange(n.midi));
    if (!c) return;
    const txt = ratio >= 0.85 ? '✋ výborně držíš' : ratio >= 0.5 ? '✋ drž déle' : '✋ drž klávesu!';
    particles.push({ x: c.x, y: c.y - 60, vx: 0, vy: -50, life: 1, decay: 0.8, text: txt,
      color: ratio >= 0.85 ? '#6ef08a' : ratio >= 0.5 ? '#ffd84d' : '#ff9f1a' });
  }
  function clearHoldKeys() {
    Object.values(keyEls).forEach(k => k.classList.remove('hold-ok', 'hold-bad'));
  }

  // metronom: krátké „ťuk“ (šum bez výšky, aby ho mikrofon nepovažoval za tón)
  let lastTickBeat = null;
  function metronomeTick(accent) {
    const ctx = getAudio();
    const len = Math.floor(ctx.sampleRate * 0.03);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 4);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const f = ctx.createBiquadFilter();
    f.type = 'highpass'; f.frequency.value = 3000;
    const g = ctx.createGain(); g.gain.value = accent ? 0.5 : 0.3;
    src.connect(f); f.connect(g); g.connect(ctx.destination);
    src.start();
  }

  function registerHit(note, quality) {
    note.state = 'hit';
    game.combo++;
    // za opakované noty (procvičování) se body nepřičítají podruhé
    const pts = note.paid ? 0 : Math.round(10 * quality) + Math.min(game.combo - 1, 10);
    game.score += pts;
    game.cur++;
    updateScore(true);
    flashKey(note.midi, 'correct', 300);
    const c = keyCenter(note.midi);
    if (c) burst(c.x, c.y - 10, colorOf(note.midi), pts ? '+' + pts : '⭐');
    setTarget(game.cur < game.notes.length ? game.notes[game.cur].midi : null);
    updateLyric();
    if (game.combo > 0 && game.combo % 8 === 0 && game.cur < game.notes.length) praise();
    Mascot.happy();
    if (game.combo === 5 || game.combo === 10 || game.combo === 20) Mascot.say(['Super!', 'Paráda!', 'Jsi hvězda! ⭐'][Math.floor(Math.random() * 3)]);
    maybeDrill(game.cur - 1);
  }

  function freePlayFx(midi) {
    const m = foldIntoRange(midi);
    if (Math.random() < 0.3) Mascot.happy();
    const c = keyCenter(m);
    if (c) burst(c.x, c.y - 10, colorOf(m), noteName(m));
    game.score++;
    updateScore(true);
  }

  // ---------------------------------------------------------------- text písničky
  function setLyricHint(t) { el.lyric.innerHTML = `<span style="font-size:.7em;opacity:.9">${escapeHtml(t)}</span>`; }
  function updateLyric() {
    if (game.ear) return;
    if (game.free || !game.notes.length) return;
    if (!game.playing && game.cur === 0 && !game.demo) {
      const hh = handHint();
      el.lyric.innerHTML = `<span style="font-size:.7em;opacity:.9">${detector.running ? 'Zmáčkni ▶ Hrát' : 'Zapni 🎤 mikrofon a zmáčkni ▶ Hrát'}</span>` +
        (hh ? `<br><span style="font-size:.6em;color:#ffd84d">${escapeHtml(hh)}</span>` : '');
      return;
    }
    const parts = [];
    const idx = game.demo ? Math.max(0, game.demoIdx - 1) : game.cur;
    for (let i = Math.max(0, idx - 4); i < Math.min(game.notes.length, idx + 5); i++) {
      const n = game.notes[i];
      if (!n.text) continue;
      const style = i === idx ? `color:${colorOf(n.midi)};font-size:1.25em` : (i < idx ? 'opacity:.45' : 'opacity:.85');
      const joined = n.text.endsWith('-');
      const txt = joined ? n.text.slice(0, -1) : n.text;
      parts.push(`<span style="${style}">${escapeHtml(txt)}</span>${joined ? '' : ' '}`);
    }
    el.lyric.innerHTML = parts.join('');
  }

  // ---------------------------------------------------------------- hlavní smyčka
  let frameDt = 0;
  function tick(ts) {
    const dt = game.lastTs ? Math.min(0.1, (ts - game.lastTs) / 1000) : 0;
    frameDt = dt;
    game.lastTs = ts;
    if (el.game.classList.contains('active')) {
      if (game.playing && !game.free) update(dt);
      drawFall();
    }
    drawFx(dt);
    requestAnimationFrame(tick);
  }

  function update(dt) {
    const bps = (game.song.tempo || 90) * (settings.tempo / 100) / 60 * (game.drill ? game.drill.speed : 1);
    const adv = dt * bps;
    const notes = game.notes;
    const last = notes[notes.length - 1];
    const songEnd = last ? last.start + last.dur : 0;

    if (game.demo) {
      game.beat += adv;
      while (game.demoIdx < notes.length && game.beat >= notes[game.demoIdx].start) {
        const n = notes[game.demoIdx];
        playTone(n.midi, Math.min(1.2, n.dur / bps * 0.9));
        flashKey(n.midi, 'playing', Math.max(150, n.dur / bps * 900));
        game.demoIdx++;
        updateLyric();
      }
      if (game.beat > songEnd + 1) { resetGame(); }
      return;
    }

    if (settings.wait) {
      if (game.cur < notes.length) {
        const target = notes[game.cur].start;
        game.beat = Math.min(game.beat + adv, target);
        const wasWaiting = game.waiting;
        game.waiting = game.beat >= target;
        if (game.waiting && !wasWaiting) game.waitStart = performance.now();
        if (game.waiting && game.waitStart && performance.now() - game.waitStart > 6000) {
          game.waitStart = performance.now();
          const tn = notes[game.cur];
          Mascot.say(`Najdi ${noteName(tn.midi)}! 👇` + (settings.showFingers && tn.finger ? ` (prst ${tn.finger})` : ''), 2500);
        }
      } else {
        game.waiting = false;
        game.beat += adv;
      }
    } else {
      const prevBeat = game.beat;
      game.beat += adv;
      if (settings.metronome) {
        const tb = Math.floor(game.beat);
        if (lastTickBeat !== null && tb > lastTickBeat && game.beat < songEnd) metronomeTick(tb % 4 === 0);
        lastTickBeat = tb;
      }
      trackHolds(prevBeat);
      while (game.cur < notes.length && game.beat > notes[game.cur].start + HIT_WINDOW) {
        const missed = game.cur;
        notes[missed].state = 'miss';
        notes[missed].err = (notes[missed].err || 0) + 1;
        game.combo = 0;
        game.cur++;
        updateScore();
        setTarget(game.cur < notes.length ? notes[game.cur].midi : null);
        updateLyric();
        maybeDrill(missed);
        if (game.notes !== notes) return;   // začalo procvičování
      }
    }

    if (game.cur >= notes.length && game.beat > songEnd + 0.5) {
      if (game.drill) drillRoundDone(); else finishSong();
    }
  }

  // ---------------------------------------------------------------- procvičení těžkého místa
  // Když se v několika notách za sebou nahromadí chyby, písnička se zastaví, místo se párkrát
  // zahraje pomaleji a pak se pokračuje od jeho začátku.
  const DRILL_ERRORS = 3;     // tolik chyb…
  const DRILL_SPAN = 4;       // …v tolika posledních notách spustí procvičení
  const DRILL_MAX = 3;        // nejvýš tolikrát za jednu písničku
  const DRILL_ROUNDS = 4;     // po tolika kolech se pokračuje, i když to ještě nejde

  function maybeDrill(i) {
    if (!settings.autoDrill || game.drill || game.drills >= DRILL_MAX) return;
    const from = Math.max(0, i - DRILL_SPAN + 1);
    const recent = game.notes.slice(from, i + 1);
    if (recent.reduce((s, n) => s + (n.err || 0), 0) < DRILL_ERRORS) return;
    if (!game.notes.some(n => n.state === 'hit')) return;   // nikdo nehraje
    let worst = from;
    recent.forEach((n, k) => { if ((n.err || 0) > (game.notes[worst].err || 0)) worst = from + k; });
    if (game.notes[worst].drilled) return;
    startDrill(worst);
  }

  function startDrill(worst) {
    const notes = game.notes;
    const [pa, pb] = splitParts(notes).find(([a, b]) => worst >= a && worst < b);
    const from = Math.max(pa, worst - 3);
    const to = Math.min(pb, Math.max(worst + 3, from + 4));
    game.drills++;
    game.drill = { notes, from, to, round: 0, good: 0, speed: 0.6, mistakes: game.mistakes, combo: game.combo };
    Mascot.say('Tohle místo si spolu procvičíme 🐢', 4000);
    drillRound();
  }

  function drillRound() {
    const d = game.drill;
    const t0 = d.notes[d.from].start;
    game.notes = d.notes.slice(d.from, d.to).map(n => ({
      midi: n.midi, start: n.start - t0, dur: n.dur, text: n.text, finger: n.finger, state: 'pending', paid: true
    }));
    startFrom(0);
    renderParts();
  }

  /** nastaví hraní těsně před danou notu */
  function startFrom(i) {
    clearHoldKeys();
    game.cur = i;
    game.beat = game.notes[i].start - 2.5;
    game.waiting = false;
    setTarget(game.notes[i].midi);
    updateLyric();
  }

  function drillRoundDone() {
    const d = game.drill;
    const errors = game.notes.reduce((s, n) => s + (n.err || 0), 0);
    const good = errors <= 1;
    d.round++;
    if (good) d.good++;
    if (d.good >= 2 || d.round >= DRILL_ROUNDS) { endDrill(d.good > 0); return; }
    d.speed = good ? 0.8 : 0.6;
    if (good) { Mascot.happy(); Mascot.say('Výborně! Ještě jednou, trochu rychleji 🐇', 3500); }
    else Mascot.say('Nevadí, zkusíme to ještě jednou pomalu 🐢', 3500);
    drillRound();
  }

  function endDrill(good) {
    const d = game.drill;
    game.drill = null;
    game.notes = d.notes;
    game.combo = d.combo;
    let forgiven = 0;
    game.notes.forEach((n, i) => {
      if (i < d.from) return;
      if (i < d.to) { forgiven += n.err || 0; n.err = 0; n.drilled = true; }
      n.paid = n.paid || n.state === 'hit';
      n.state = 'pending'; n.segs = undefined; n.heldDur = 0;
    });
    // chyby z procvičeného místa se odpouštějí
    game.mistakes = Math.max(0, d.mistakes - forgiven);
    updateScore();
    Mascot.happy();
    Mascot.say(good ? 'Už to umíš! Jedeme dál 🎵' : 'Šikovně! Jedeme dál 🎵', 3500);
    startFrom(d.from);
    renderParts();
  }

  function finishSong() {
    game.playing = false;
    game.finished = true;
    updatePlayBtn();
    const n = game.notes.length;
    const hits = game.notes.filter(x => x.state === 'hit').length;
    let stars;
    if (settings.wait) stars = game.mistakes <= n * 0.15 ? 3 : game.mistakes <= n * 0.5 ? 2 : 1;
    else stars = hits >= n * 0.9 ? 3 : hits >= n * 0.6 ? 2 : 1;
    markPlayedToday();
    praise(true);
    confetti();
    Mascot.party(['Hurá! 🎉', 'Tys to dokázala! 🎉', 'Bravo! 👏'][Math.floor(Math.random() * 3)]);
    const s = el.stage.getBoundingClientRect();
    for (let i = 0; i < 6; i++) setTimeout(() => burst(Math.random() * s.width, s.height * (0.2 + Math.random() * 0.4), PC_COLORS[(i * 2) % 12]), i * 180);

    if (game.part >= 0) {
      // dohraný kousek
      game.partsDone.add(game.part);
      renderParts();
      const last = game.part >= game.parts.length - 1;
      showMessage(`<h2>Kousek ${game.part + 1} hotový!</h2>
        <div class="stars">${'⭐'.repeat(stars)}${'☆'.repeat(3 - stars)}</div>
        <p>Body: <b>${game.score}</b></p>
        <button class="big-btn secondary" data-again>↺ Ještě jednou</button>
        <button class="big-btn" data-next>${last ? '🎵 Teď celá písnička ▶' : '▶ Další kousek'}</button>`);
      return;
    }

    const best = store.get('best', {});
    const prev = best[game.song.id] || 0;
    const isRecord = game.score > prev;
    if (isRecord) { best[game.song.id] = game.score; store.set('best', best); }
    const passed = settings.wait || stars >= 2;   // v rytmu písnička doběhne i bez hraní, proto aspoň 2 hvězdy
    if (passed) {
      const done = doneSongs();
      done[game.song.id] = Math.max(done[game.song.id] || 0, stars);
      store.set('done', done);
    }
    const onPath = settings.view === 'cesta';
    const path = pathSongs();
    game.nextSong = onPath && passed ? path[path.findIndex(s => s.id === game.song.id) + 1] : null;
    const got = awardStickers(stars === 3);
    const praiseTxt = ['Dobrá práce!', 'Výborně!', 'Jsi hvězda!'][stars - 1];
    showMessage(`<h2>${praiseTxt}</h2>
      <div class="stars">${'⭐'.repeat(stars)}${'☆'.repeat(3 - stars)}</div>
      <p>Body: <b>${game.score}</b>${isRecord ? ' 🏆 nový rekord!' : ''}<br>
      Trefené noty: ${hits} z ${n}</p>
      ${got.length ? `<p>Nová nálepka${got.length > 1 ? ' a zlatá navíc' : ''}!<br>${got.map(g => `<span class="sticker-new">${g}</span>`).join(' ')}</p>` : ''}
      ${onPath && !passed ? '<p>Ještě jednou a liška půjde dál!</p>' : ''}
      ${game.nextSong ? `<button class="big-btn" data-nextsong>▶ Další: ${escapeHtml(game.nextSong.nazev || game.nextSong.id)}</button>` : ''}
      <button class="big-btn${game.nextSong ? ' secondary' : ''}" data-again>↺ Znovu</button>
      <button class="big-btn secondary" data-back>${onPath ? '🗺️ Na cestu' : '🎵 Jiná písnička'}</button>`);
  }

  // ---------------------------------------------------------------- nálepky a série dní
  const STICKERS = ['🐶', '🐱', '🐰', '🦊', '🐻', '🐼', '🐨', '🐯', '🦁', '🐮', '🐷', '🐸', '🐵', '🐔', '🐧', '🐦', '🦉', '🦄', '🐝', '🦋',
    '🐞', '🐢', '🐙', '🐬', '🐳', '🦒', '🦓', '🐘', '🦔', '🐿️'];
  const GOLD = ['🌟', '👑', '🏆', '💎', '🌈', '🎀', '🍭', '🎈', '🧸', '🎠'];
  function awardStickers(threeStars) {
    const have = store.get('stickers', []);
    const got = [];
    const pick = list => {
      const free = list.filter(x => !have.includes(x));
      if (!free.length) return;
      const x = free[Math.floor(Math.random() * free.length)];
      have.push(x); got.push(x);
    };
    pick(STICKERS);
    if (threeStars) pick(GOLD);
    store.set('stickers', have);
    return got;
  }
  function renderAlbum() {
    const have = store.get('stickers', []);
    const all = STICKERS.map(x => [x, false]).concat(GOLD.map(x => [x, true]));
    el.albumCount.textContent = `(${have.length} z ${all.length})`;
    el.albumGrid.innerHTML = all.map(([x, gold]) => have.includes(x)
      ? `<div class="sticker have${gold ? ' gold' : ''}">${x}</div>`
      : `<div class="sticker locked">${gold ? '⭐' : '❔'}</div>`).join('');
  }
  function dayKey(d) { return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
  function markPlayedToday() {
    const days = store.get('days', []);
    const k = dayKey(new Date());
    if (!days.includes(k)) { days.push(k); store.set('days', days.slice(-400)); }
  }
  function streakDays() {
    const days = new Set(store.get('days', []));
    const d = new Date();
    if (!days.has(dayKey(d))) d.setDate(d.getDate() - 1);   // dnes ještě nehrála – počítej od včerejška
    let n = 0;
    while (days.has(dayKey(d))) { n++; d.setDate(d.getDate() - 1); }
    return { n, today: days.has(dayKey(new Date())) };
  }
  function renderStreak() {
    const { n, today } = streakDays();
    const word = n === 1 ? 'den' : n < 5 ? 'dny' : 'dní';
    if (!n) el.streak.textContent = '🔥 Zahraj si dnes a začni sérii!';
    else el.streak.textContent = `🔥 Hraješ ${n} ${word} v řadě!` + (today ? ' ✓ dnes hotovo' : ' Zahraj si i dnes!');
  }

  // ---------------------------------------------------------------- hlasová pochvala
  const PRAISE_WORDS = ['Výborně!', 'Super!', 'Jsi šikovná!', 'Skvělé!', 'Tak se mi to líbí!', 'Paráda!'];
  function praise(big) {
    if (!settings.voicePraise) return;
    const recs = store.get('recordings', []);
    if (recs.length) {
      const a = new Audio(recs[Math.floor(Math.random() * recs.length)]);
      a.onloadedmetadata = () => { suppressMicUntil = performance.now() + (a.duration || 2) * 1000 + 200; };
      suppressMicUntil = performance.now() + 2500;
      a.play().catch(() => {});
      return;
    }
    if (!('speechSynthesis' in window)) return;
    const u = new SpeechSynthesisUtterance(big ? 'Hotovo! ' + PRAISE_WORDS[Math.floor(Math.random() * PRAISE_WORDS.length)] : PRAISE_WORDS[Math.floor(Math.random() * PRAISE_WORDS.length)]);
    u.lang = 'cs-CZ';
    const v = speechSynthesis.getVoices().find(x => /^cs/i.test(x.lang));
    if (!v) return;   // bez českého hlasu raději mlčet
    u.voice = v;
    u.rate = 1.05; u.pitch = 1.2;
    suppressMicUntil = performance.now() + 1800;
    u.onend = () => { suppressMicUntil = performance.now() + 150; };
    speechSynthesis.speak(u);
  }
  if ('speechSynthesis' in window) speechSynthesis.getVoices();

  function updateRecCount() { el.recCount.textContent = store.get('recordings', []).length; }
  updateRecCount();
  el.recordBtn.addEventListener('click', async () => {
    if (!window.MediaRecorder || !navigator.mediaDevices) { alertSimple('Nahrávání tady nejde.'); return; }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const rec = new MediaRecorder(stream);
      const chunks = [];
      rec.ondataavailable = e => chunks.push(e.data);
      rec.onstop = () => {
        stream.getTracks().forEach(t => t.stop());
        const blob = new Blob(chunks, { type: rec.mimeType || 'audio/webm' });
        const fr = new FileReader();
        fr.onload = () => {
          const recs = store.get('recordings', []);
          recs.push(fr.result);
          store.set('recordings', recs.slice(-5));
          updateRecCount();
          showMessage(`<h2>🎙 Uloženo</h2><p>Pochvala se teď bude ozývat při hraní.</p>
            <button class="big-btn secondary" data-playrec>▶ Přehrát</button> <button class="big-btn" data-close>OK</button>`);
        };
        fr.readAsDataURL(blob);
      };
      showMessage('<h2>🎙 Nahrávám…</h2><p>Řekni pochvalu, třeba „Výborně, Aničko!“</p><div class="calib-level"><div id="recBar"></div></div>');
      rec.start();
      let left = 25;
      const t = setInterval(() => {
        left--;
        const bar = document.getElementById('recBar');
        if (bar) bar.style.width = (100 - left * 4) + '%';
        if (left <= 0) { clearInterval(t); rec.stop(); }
      }, 100);
    } catch (err) {
      alertSimple('Mikrofon se nepodařilo zapnout.');
    }
  });
  el.clearRecBtn.addEventListener('click', () => { store.set('recordings', []); updateRecCount(); });

  // ---------------------------------------------------------------- kalibrace mikrofonu
  let calibrating = false;
  async function calibrate() {
    if (calibrating) return;
    calibrating = true;
    try {
      if (!detector.running) {
        await detector.start(getAudio());
        el.micBtn.textContent = '🎤 Mikrofon zapnutý';
        el.micBtn.classList.add('mic-on');
      }
    } catch (err) {
      calibrating = false;
      showMessage(`<h2>🎤</h2><p>Mikrofon se nepodařilo zapnout.</p><button class="big-btn" data-close>OK</button>`);
      return;
    }
    game.playing = false; updatePlayBtn();
    const sleep = ms => new Promise(r => setTimeout(r, ms));
    const collect = async (ms, barFn) => {
      const vals = [];
      const fn = rms => { vals.push(rms); if (barFn) barFn(rms); };
      detector.on('level', fn);
      await sleep(ms);
      detector.listeners.level = detector.listeners.level.filter(f => f !== fn);
      return vals;
    };
    const bar = rms => { const b = document.getElementById('calBar'); if (b) b.style.width = Math.min(100, Math.sqrt(rms / 0.2) * 100) + '%'; };
    showMessage('<h2>🤫 Chvilku ticho…</h2><p>Poslouchám, jak je v pokoji ticho.</p><div class="calib-level"><div id="calBar"></div></div>');
    const noise = await collect(1800, bar);
    noise.sort((a, b) => a - b);
    const noiseHi = noise[Math.floor(noise.length * 0.95)] || 0.001;
    showMessage('<h2>🎹 Teď zahraj jednu klávesu</h2><p>Zmáčkni na keyboardu třeba C a nech ji znít.</p><div class="calib-level"><div id="calBar"></div></div>');
    const play = await collect(4000, bar);
    play.sort((a, b) => a - b);
    const peak = play[Math.floor(play.length * 0.97)] || 0;
    let thr;
    if (peak < noiseHi * 2.5) {
      calibrating = false;
      showMessage(`<h2>🤔 Skoro nic jsem neslyšel</h2><p>Dej keyboard hlasitěji nebo blíž k tabletu a zkus to znovu.</p>
        <button class="big-btn" data-calib>↺ Znovu</button> <button class="big-btn secondary" data-close>Zavřít</button>`);
      return;
    } else {
      thr = Math.sqrt(noiseHi * 2 * peak * 0.25);
      thr = Math.min(Math.max(thr, noiseHi * 1.8), peak * 0.4);
      showMessage(`<h2>✅ Hotovo!</h2><p>Mikrofon je nastavený. Můžeme hrát!</p><button class="big-btn" data-close>▶ Jdeme na to</button>`);
    }
    // převod prahu na hodnotu posuvníku citlivosti (viz PitchDetector.rmsThreshold)
    const sens = Math.log(thr / 0.05) / Math.log(0.08);
    el.sensSlider.value = Math.round(Math.min(1, Math.max(0, sens)) * 100);
    settings.calibrated = true;
    saveSettings();
    calibrating = false;
    updateLyric();
  }
  el.calibBtn.addEventListener('click', calibrate);

  // ---------------------------------------------------------------- kreslení padajících not
  const fctx = el.fall.getContext('2d');
  const xctx = el.fx.getContext('2d');
  function resizeCanvases() {
    const dpr = window.devicePixelRatio || 1;
    [el.fall, el.fx].forEach(c => {
      const r = c.getBoundingClientRect();
      c.width = Math.max(1, Math.round(r.width * dpr));
      c.height = Math.max(1, Math.round(r.height * dpr));
    });
  }
  window.addEventListener('resize', resizeCanvases);

  function roundRect(ctx, x, y, w, h, r) {
    r = Math.max(0, Math.min(r, w / 2, h / 2));
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function drawFall() {
    const dpr = window.devicePixelRatio || 1;
    const W = el.fall.width / dpr, H = el.fall.height / dpr;
    if (!W || !H) return;
    fctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const theme = Vzhled.drawBackground(fctx, W, H, frameDt, settings.theme);
    const stageRect = el.stage.getBoundingClientRect();
    const fallRect = el.fall.getBoundingClientRect();
    const offX = fallRect.left - stageRect.left;

    // dráhy bílých kláves
    for (let m = LOW; m <= HIGH; m++) {
      if (!isWhite(m)) continue;
      const c = keyCenter(m);
      const x = c.x - c.w / 2 - offX;
      fctx.fillStyle = theme.lane + ((m % 2) ? '08' : '10');
      fctx.fillRect(x, 0, c.w, H);
    }
    if (targetKey !== null && !game.free) {
      const c = keyCenter(targetKey);
      const g = fctx.createLinearGradient(0, H, 0, 0);
      g.addColorStop(0, colorOf(targetKey) + '55');
      g.addColorStop(1, colorOf(targetKey) + '00');
      fctx.fillStyle = g;
      fctx.fillRect(c.x - c.w / 2 - offX, 0, c.w, H);
    }

    const hitY = H - 2;
    // čára dopadu
    fctx.fillStyle = game.waiting ? '#ffd84d' : '#ffffff55';
    fctx.fillRect(0, hitY - 2, W, 4);

    if (game.free || !game.notes.length) return;
    const ppb = Math.max(55, H / 6);   // pixelů na dobu

    for (let i = 0; i < game.notes.length; i++) {
      const n = game.notes[i];
      let yBottom = hitY - (n.start - game.beat) * ppb;
      let h = n.dur * ppb - 4;
      // v rytmu: znějící nota „zajíždí“ do klávesy, dokud ji držíš
      const active = !settings.wait && !game.demo && game.beat >= n.start && game.beat < n.start + n.dur;
      if (active) {
        h = Math.max(6, (n.start + n.dur - game.beat) * ppb - 4);
        yBottom = hitY;
      }
      const yTop = yBottom - h;
      if (yTop > H || yBottom < 0) continue;
      const m = foldIntoRange(n.midi);
      const c = keyCenter(m);
      if (!c) continue;
      const w = isWhite(m) ? c.w * 0.78 : c.w * 0.9;
      const x = c.x - w / 2 - offX;
      let fill = colorOf(m);
      fctx.globalAlpha = 1;
      if (n.state === 'hit') fctx.globalAlpha = 0.25;
      if (n.state === 'miss') { fill = '#777'; fctx.globalAlpha = 0.6; }
      const isCur = (i === game.cur && !game.demo) || active;
      if (active) fctx.globalAlpha = 1;
      if (isCur) { fctx.shadowColor = active ? (isHeld(n) ? '#2ecc71' : '#ff9f1a') : fill; fctx.shadowBlur = 25; }
      roundRect(fctx, x, yTop, w, h, 12);
      if (n.state === 'miss') fctx.fillStyle = fill;
      else {
        const gr = fctx.createLinearGradient(x, 0, x + w, 0);
        gr.addColorStop(0, lighten(fill, 0.35));
        gr.addColorStop(0.55, fill);
        gr.addColorStop(1, fill);
        fctx.fillStyle = gr;
      }
      fctx.fill();
      // lesk
      if (h > 16) {
        fctx.save();
        fctx.globalAlpha *= 0.35;
        roundRect(fctx, x + 5, yTop + 4, Math.max(4, w * 0.18), h - 8, 6);
        fctx.fillStyle = '#fff';
        fctx.fill();
        fctx.restore();
      }
      // třpytivá stopa za notou, na kterou se čeká
      if (isCur && n.state === 'pending' && yBottom > 0 && Math.random() < 0.25) {
        particles.push({ x: x + Math.random() * w + offX, y: yTop, vx: (Math.random() - 0.5) * 20, vy: -30 - Math.random() * 30,
          life: 0.7, decay: 1.2, size: 2 + Math.random() * 3, rot: 0, vr: 2, color: Math.random() < 0.5 ? '#fff' : lighten(fill, 0.5), nograv: true });
      }
      fctx.shadowBlur = 0;
      fctx.lineWidth = isCur ? 4 : 2;
      fctx.strokeStyle = active ? (isHeld(n) ? '#2ecc71' : '#ff9f1a') : isCur ? '#fff' : '#0005';
      fctx.stroke();
      if (active && n.segs) {
        // ukazatel držení: zelená = drželo se, oranžová = nedrželo
        const bh = 8, by = hitY - bh - 2;
        fctx.globalAlpha = 1;
        fctx.fillStyle = '#0008';
        fctx.fillRect(x, by, w, bh);
        for (const [a, b, ok] of n.segs) {
          fctx.fillStyle = ok ? '#2ecc71' : '#ff9f1a';
          fctx.fillRect(x + (a - n.start) / n.dur * w, by, (b - a) / n.dur * w, bh);
        }
      }
      // jméno tónu
      const fs = Math.min(w * 0.55, settings.kid ? 44 : 34);
      if (h > fs * 0.9) {
        fctx.fillStyle = '#fff';
        fctx.font = `bold ${fs}px "Comic Sans MS", sans-serif`;
        fctx.textAlign = 'center';
        fctx.textBaseline = 'bottom';
        fctx.shadowColor = '#0008'; fctx.shadowBlur = 4;
        fctx.fillText(noteName(m), x + w / 2, yBottom - 6);
        fctx.shadowBlur = 0;
      }
      if (settings.showFingers && n.finger && h > fs * 2.1) {
        const r = Math.min(13, w * 0.28);
        const cy = yTop + r + 5;
        fctx.beginPath(); fctx.arc(x + w / 2, cy, r, 0, Math.PI * 2);
        fctx.fillStyle = '#fff'; fctx.fill();
        fctx.fillStyle = '#333';
        fctx.font = `bold ${Math.round(r * 1.4)}px "Comic Sans MS", sans-serif`;
        fctx.textAlign = 'center'; fctx.textBaseline = 'middle';
        fctx.fillText(n.finger, x + w / 2, cy + 1);
      }
      fctx.globalAlpha = 1;
    }

    if (game.waiting && game.playing && !game.demo) {
      fctx.fillStyle = '#ffd84d';
      fctx.font = 'bold 22px "Comic Sans MS", sans-serif';
      fctx.textAlign = 'left';
      fctx.textBaseline = 'bottom';
      const tn = game.notes[game.cur];
      fctx.fillText('Zahraj ' + noteName(tn.midi) + (settings.showFingers && tn.finger ? ` prstem ${tn.finger}` : '') + ' 👇', 14, hitY - 10);
    }
  }

  // ---------------------------------------------------------------- hvězdičky
  const particles = [];
  function burst(x, y, color, label) {
    for (let i = 0; i < 16; i++) {
      const a = -Math.PI / 2 + (Math.random() - 0.5) * Math.PI * 1.3;
      const sp = 150 + Math.random() * 280;
      particles.push({
        x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 1, decay: 0.8 + Math.random() * 0.6,
        size: 8 + Math.random() * 12, rot: Math.random() * 6, vr: (Math.random() - 0.5) * 8,
        color: Math.random() < 0.4 ? '#ffe14d' : color
      });
    }
    if (label) particles.push({ x, y: y - 20, vx: 0, vy: -90, life: 1, decay: 0.9, text: label, color: '#fff' });
  }
  function confetti() {
    const s = el.stage.getBoundingClientRect();
    const cols = Object.values(PC_COLORS);
    for (let i = 0; i < 140; i++) {
      particles.push({ x: Math.random() * s.width, y: -20 - Math.random() * s.height * 0.5, vx: (Math.random() - 0.5) * 60, vy: 60 + Math.random() * 120,
        life: 1, decay: 0.22 + Math.random() * 0.1, size: 8 + Math.random() * 8, rot: Math.random() * 6, vr: (Math.random() - 0.5) * 10,
        color: cols[Math.floor(Math.random() * cols.length)], conf: true });
    }
  }
  function drawStar(ctx, x, y, r, rot) {
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const rr = i % 2 ? r * 0.45 : r;
      const a = rot + i * Math.PI / 5;
      ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
    }
    ctx.closePath();
  }
  function drawFx(dt) {
    const dpr = window.devicePixelRatio || 1;
    xctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    xctx.clearRect(0, 0, el.fx.width / dpr, el.fx.height / dpr);
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.life -= p.decay * dt;
      if (p.life <= 0) { particles.splice(i, 1); continue; }
      p.x += p.vx * dt; p.y += p.vy * dt;
      xctx.globalAlpha = Math.max(0, p.life);
      if (p.text) {
        xctx.font = 'bold 30px "Comic Sans MS", sans-serif';
        xctx.textAlign = 'center';
        xctx.fillStyle = p.color;
        xctx.strokeStyle = '#0008'; xctx.lineWidth = 4;
        xctx.strokeText(p.text, p.x, p.y);
        xctx.fillText(p.text, p.x, p.y);
      } else {
        if (!p.nograv) p.vy += (p.conf ? 120 : 500) * dt;
        p.rot += p.vr * dt;
        if (p.conf) {
          xctx.save(); xctx.translate(p.x, p.y); xctx.rotate(p.rot);
          xctx.fillStyle = p.color; xctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2);
          xctx.restore();
        } else {
          drawStar(xctx, p.x, p.y, p.size, p.rot);
          xctx.fillStyle = p.color;
          xctx.fill();
        }
      }
    }
    xctx.globalAlpha = 1;
  }

  // ---------------------------------------------------------------- zprávy, obrazovky
  function showMessage(html) { el.message.innerHTML = html; el.message.classList.remove('hidden'); }
  function hideMessage() { el.message.classList.add('hidden'); }
  el.message.addEventListener('click', e => {
    if (e.target.closest('[data-again]')) { resetGame(); togglePlay(); }
    else if (e.target.closest('[data-back]')) goMenu();
    else if (e.target.closest('[data-nextsong]')) openSong(game.nextSong);
    else if (e.target.closest('[data-teststart]')) startTest(e.target.closest('[data-teststart]').dataset.teststart);
    else if (e.target.closest('[data-testagain]')) startTest(test.kind);
    else if (e.target.closest('[data-testcopy]')) copyTestReport();
    else if (e.target.closest('[data-close]')) hideMessage();
    else if (e.target.closest('[data-calib]')) calibrate();
    else if (e.target.closest('[data-playrec]')) { const r = store.get('recordings', []); if (r.length) new Audio(r[r.length - 1]).play(); }
    else if (e.target.closest('[data-next]')) {
      const next = game.part + 1;
      selectPart(next < game.parts.length ? next : -1);
      togglePlay();
    }
  });

  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  function switchScreen(name) {
    el.menu.classList.toggle('active', name === 'menu');
    el.album.classList.toggle('active', name === 'album');
    el.game.classList.toggle('active', name === 'game');
    if (name === 'game') requestAnimationFrame(resizeCanvases);
  }
  function goMenu() {
    game.playing = false; game.demo = false; game.ear = null; ear.target = [];
    setPool([]);
    test.run = false;
    clearTestKeys();
    setTarget(null);
    switchScreen('menu');
    renderMenu();
  }

  // ---------------------------------------------------------------- cesta s liškou
  const levelOf = s => Math.min(3, Math.max(0, s.obtiznost === undefined ? 1 : +s.obtiznost || 0));
  /** písničky v pořadí na cestě: od nejlehčích */
  function pathSongs() {
    const songs = allSongs();
    return [0, 1, 2, 3].flatMap(lv => songs.filter(s => levelOf(s) === lv));
  }
  /** zvládnuté písničky { id: počet hvězd } */
  function doneSongs() {
    let done = store.get('done', null);
    if (!done) {
      // písničky dohrané ještě před zavedením cesty (hvězdy se tehdy neukládaly)
      done = {};
      Object.keys(store.get('best', {})).forEach(id => { done[id] = 0; });
      store.set('done', done);
    }
    return done;
  }
  /** první nezvládnutá písnička; když jsou hotové všechny, poslední */
  function currentPathIndex(list, done) {
    const i = list.findIndex(s => done[s.id] === undefined);
    return i < 0 ? list.length - 1 : i;
  }

  function renderPath() {
    const box = el.pathMap;
    const W = box.clientWidth;
    if (!W) return;
    const list = pathSongs();
    const done = doneSongs();
    const cur = currentPathIndex(list, done);
    const cols = Math.max(3, Math.min(7, Math.floor(W / 140)));
    const cw = W / cols, rh = 158, top = 74;
    // cesta se klikatí: jeden řádek zleva doprava, další zpátky
    const pos = list.map((s, i) => {
      const row = Math.floor(i / cols), k = i % cols;
      const col = row % 2 ? cols - 1 - k : k;
      return { x: (col + 0.5) * cw, y: top + row * rh + (k % 2 ? 16 : 0) };
    });
    const line = pts => pts.map((p, i) => {
      if (!i) return `M${p.x} ${p.y}`;
      const q = pts[i - 1];
      if (Math.abs(p.x - q.x) < 1) {   // zatáčka na další řádek
        const side = p.x > W / 2 ? 1 : -1, dx = side * cw * 0.42;
        return `C${q.x + dx} ${q.y + 20} ${p.x + dx} ${p.y - 20} ${p.x} ${p.y}`;
      }
      const mx = (p.x + q.x) / 2;
      return `C${mx} ${q.y} ${mx} ${p.y} ${p.x} ${p.y}`;
    }).join(' ');
    const H = pos[pos.length - 1].y + 100;
    box.style.height = H + 'px';
    box.innerHTML = `<svg width="${W}" height="${H}" aria-hidden="true">
        <path class="road" d="${line(pos)}"/><path class="road-dash" d="${line(pos)}"/>
        <path class="road-done" d="${line(pos.slice(0, cur + 1))}"/></svg>` +
      list.map((s, i) => {
        const isDone = done[s.id] !== undefined;
        const open = isDone || i <= cur;
        const stars = done[s.id] || 0;
        const face = isDone ? '✓' : open ? '▶' : '🔒';
        return `<button class="node lvl-${levelOf(s)}${isDone ? ' done' : ''}${i === cur ? ' cur' : ''}${open ? '' : ' locked'}"
          data-node="${i}" style="left:${pos[i].x}px;top:${pos[i].y}px;width:${cw - 8}px">
          <span class="dot">${face}</span>
          <span class="node-stars">${stars ? '⭐'.repeat(stars) : ''}</span>
          <span class="node-name">${escapeHtml(s.nazev || s.id)}</span></button>`;
      }).join('') + `<div class="path-fox">${Vzhled.FOX_SVG}</div>`;

    // liška dojde z místa, kde stála naposledy, na aktuální písničku
    const fox = box.querySelector('.path-fox');
    const place = p => { fox.style.left = p.x + 'px'; fox.style.top = p.y + 'px'; };
    const was = list.findIndex(s => s.id === store.get('foxAt', null));
    place(pos[was < 0 ? cur : was]);
    if (was >= 0 && was !== cur) {
      void fox.offsetWidth;
      fox.classList.add('walk');
      setTimeout(() => place(pos[cur]), 500);
    }
    store.set('foxAt', list[cur].id);
  }
  el.pathMap.addEventListener('click', e => {
    const b = e.target.closest('[data-node]');
    if (!b) return;
    const list = pathSongs();
    if (b.classList.contains('locked')) {
      const cur = list[currentPathIndex(list, doneSongs())];
      alertSimple(`🔒 Nejdřív zahraj: ${cur.nazev}`);
      return;
    }
    getAudio();
    openSong(list[+b.dataset.node]);
  });
  document.querySelectorAll('[data-view]').forEach(b => b.addEventListener('click', () => {
    settings.view = b.dataset.view;
    store.set('settings', settings);
    renderMenu();
  }));
  window.addEventListener('resize', () => { if (el.menu.classList.contains('active') && settings.view === 'cesta') renderPath(); });

  function renderMenu() {
    renderStreak();
    const asPath = settings.view === 'cesta';
    document.querySelectorAll('[data-view]').forEach(b => b.classList.toggle('sel', b.dataset.view === settings.view));
    el.pathMap.style.display = asPath ? '' : 'none';
    el.songList.style.display = asPath ? 'none' : '';
    if (asPath) { renderPath(); return; }
    const songs = allSongs();
    const best = store.get('best', {});
    const levels = { 0: 'Úplný začátek – cvičení a stupnice', 1: 'Lehké', 2: 'Střední', 3: 'Těžší' };
    el.songList.innerHTML = '';
    [0, 1, 2, 3].forEach(lv => {
      const list = songs.filter(s => levelOf(s) === lv);
      if (!list.length) return;
      const g = document.createElement('div');
      g.className = 'level-group';
      g.innerHTML = `<h2>${lv ? '⭐'.repeat(lv) : '🐣'} ${levels[lv]}</h2><div class="level-songs"></div>`;
      const box = g.querySelector('.level-songs');
      list.forEach(s => {
        const b = document.createElement('button');
        b.className = 'song-card lvl-' + lv;
        const cnt = (s.noty || []).length;
        b.innerHTML = `<span>${escapeHtml(s.nazev || s.id)}</span>
          <span class="meta">${cnt} not</span>
          ${best[s.id] ? `<span class="best">🏆 ${best[s.id]} bodů</span>` : ''}`;
        b.addEventListener('click', () => { getAudio(); openSong(s); });
        box.appendChild(b);
      });
      el.songList.appendChild(g);
    });
  }

  // načtení dalších písniček ze souboru
  el.fileInput.addEventListener('change', async () => {
    const f = el.fileInput.files[0];
    if (!f) return;
    try {
      const data = JSON.parse(await f.text());
      let list = Array.isArray(data) ? data : (Array.isArray(data.pisnicky) ? data.pisnicky : [data]);
      list = list.filter(s => s && Array.isArray(s.noty) && s.noty.length);
      list.forEach(s => { if (!s.id) s.id = 'vlastni-' + Math.random().toString(36).slice(2, 8); });
      if (!list.length) throw new Error('V souboru nejsou žádné písničky s polem "noty".');
      const extra = store.get('extraSongs', []).filter(s => !list.some(n => n.id === s.id));
      store.set('extraSongs', extra.concat(list));
      renderMenu();
      alertSimple(`Přidáno písniček: ${list.length}`);
    } catch (err) {
      alertSimple('Soubor se nepodařilo načíst: ' + err.message);
    }
    el.fileInput.value = '';
  });
  function alertSimple(t) {
    const d = document.createElement('div');
    d.className = 'message';
    d.style.top = '80%';
    d.textContent = t;
    document.body.appendChild(d);
    setTimeout(() => d.remove(), 2500);
  }

  // ---------------------------------------------------------------- tlačítka
  el.playBtn.addEventListener('click', togglePlay);
  el.restartBtn.addEventListener('click', () => { resetGame(); });
  el.listenBtn.addEventListener('click', startDemo);
  el.backBtn.addEventListener('click', goMenu);
  el.freePlayBtn.addEventListener('click', () => { getAudio(); openFreePlay(); });
  el.albumBtn.addEventListener('click', () => { renderAlbum(); switchScreen('album'); });
  el.albumBackBtn.addEventListener('click', goMenu);

  // ---------------------------------------------------------------- hry na sluch
  // Poznej tón: aplikace zahraje tón, dítě najde klávesu. Zopakuj po mně: krátká melodie, dítě ji zopakuje.
  const EAR_POOL = [60, 62, 64, 65, 67, 69, 71, 72];   // C D E F G A H C
  const ear = { kind: null, level: 3, target: [], pos: 0, busy: false, streak: 0 };

  function setPool(list) {
    Object.values(keyEls).forEach(k => k.classList.remove('pool'));
    list.forEach(m => keyEls[m] && keyEls[m].classList.add('pool'));
  }
  function earMatch(a, b) { return settings.ignoreOctave ? pc(a) === pc(b) : a === b; }
  function earSay(t) { el.lyric.innerHTML = `<span style="font-size:.75em">${escapeHtml(t)}</span>`; }

  function openEar(kind) {
    game.free = true; game.song = null; game.notes = [];
    game.ear = kind;
    ear.kind = kind;
    ear.level = store.get('ear_' + kind, kind === 'guess' ? 3 : 2);
    el.songTitle.textContent = kind === 'guess' ? '🎧 Poznej tón' : '🦜 Zopakuj po mně';
    switchScreen('game');
    resetGame();
    el.replayBtn.style.display = '';
    setTimeout(newEarRound, 600);
  }

  function newEarRound() {
    if (!game.ear) return;
    if (ear.kind === 'guess') {
      const pool = EAR_POOL.slice(0, Math.min(EAR_POOL.length, ear.level));
      setPool(pool);
      let m;
      do { m = pool[Math.floor(Math.random() * pool.length)]; } while (pool.length > 1 && m === ear.target[0]);
      ear.target = [m];
      earSay(`Jaký tón slyšíš? 👂 (hledej mezi ${pool.length} klávesami se žlutým kroužkem)`);
    } else {
      const len = ear.level;
      const pool = EAR_POOL.slice(0, 5);   // C až G – pět prstů
      setPool(pool);
      const seq = [pool[Math.floor(Math.random() * pool.length)]];
      while (seq.length < len) {
        // malé kroky, aby se melodie dala zapamatovat
        const last = pool.indexOf(seq[seq.length - 1]);
        const next = Math.max(0, Math.min(pool.length - 1, last + [-2, -1, 1, 2, 0][Math.floor(Math.random() * 5)]));
        seq.push(pool[next]);
      }
      ear.target = seq;
      earSay(`Poslouchej ${len} ${len < 5 ? 'tóny' : 'tónů'} a pak je zahraj po mně 🦜`);
    }
    ear.pos = 0;
    playEarTarget();
  }

  function playEarTarget() {
    if (!game.ear || !ear.target.length) return;
    ear.busy = true;
    const step = 650;
    ear.target.forEach((m, i) => setTimeout(() => {
      if (!game.ear) return;
      playTone(m, 0.5);
      if (ear.kind === 'echo') flashKey(m, 'playing', 450);
    }, i * step));
    const total = ear.target.length * step + 250;
    suppressMicUntil = performance.now() + total;
    setTimeout(() => {
      ear.busy = false;
      if (game.ear === 'echo') earSay('Teď ty! 🎹');
    }, total);
  }

  function earNote(midi) {
    if (ear.busy || !ear.target.length) return;
    const shown = foldIntoRange(midi);
    const want = ear.target[ear.pos];
    if (earMatch(midi, want)) {
      ear.pos++;
      flashKey(shown, 'correct', 300);
      if (ear.pos < ear.target.length) return;
      // celé správně
      ear.streak++;
      game.combo++;
      const pts = 10 * ear.target.length + Math.min(game.combo - 1, 10);
      game.score += pts;
      updateScore(true);
      const c = keyCenter(shown);
      if (c) burst(c.x, c.y - 10, colorOf(shown), '+' + pts);
      if (game.combo % 5 === 0) praise();
      Mascot.happy();
      if (ear.streak >= 3) {
        ear.streak = 0;
        const max = ear.kind === 'guess' ? EAR_POOL.length : 8;
        if (ear.level < max) {
          ear.level++;
          store.set('ear_' + ear.kind, ear.level);
          earSay(ear.kind === 'guess' ? '🎉 Výborně! Přidávám další klávesu.' : '🎉 Výborně! Teď o jeden tón víc.');
        } else earSay('🎉 Výborně!');
      } else earSay(['Správně! ⭐', 'Super! ⭐', 'Paráda! ⭐'][Math.floor(Math.random() * 3)]);
      ear.target = [];
      markPlayedToday();
      setTimeout(newEarRound, 1300);
    } else {
      game.combo = 0; ear.streak = 0;
      updateScore();
      flashKey(shown, 'wrong');
      Mascot.sad();
      ear.pos = 0;
      earSay(ear.kind === 'guess' ? 'Skoro! Poslouchej ještě jednou 👂' : 'Skoro! Poslouchej ještě jednou a zkus to znovu 👂');
      setTimeout(playEarTarget, 700);
    }
  }
  el.replayBtn.addEventListener('click', () => { ear.pos = 0; playEarTarget(); });
  el.earGuessBtn.addEventListener('click', () => { getAudio(); openEar('guess'); });
  el.earEchoBtn.addEventListener('click', () => { getAudio(); openEar('echo'); });

  // ---------------------------------------------------------------- vyzkoušej klávesy
  // Projde klávesy jednu po druhé a zapíše, jaký tón mikrofon slyšel a za jak dlouho ho poznal.
  const TEST_HINT_MS = 8000;     // po takové době ticha poradí
  const TEST_COLLECT_MS = 900;   // tak dlouho po rozpoznání se ještě sleduje, jestli tón nepřeskočí
  const test = { run: false, keys: [], i: 0, results: [], phase: 'release', phaseAt: 0, heard: [], loudAt: 0, retried: false, hinted: false };
  const fullName = m => noteName(m) + octaveOf(m);

  function clearTestKeys() {
    Object.values(keyEls).forEach(k => k.classList.remove('test-ok', 'test-oct', 'test-bad'));
  }
  function openTest() {
    game.free = true; game.song = null; game.notes = [];
    game.ear = 'test';
    test.run = false;
    clearTestKeys();
    el.songTitle.textContent = '🎹 Vyzkoušej klávesy';
    switchScreen('game');
    resetGame();
    el.replayBtn.style.display = 'none';
    el.lyric.innerHTML = '';
    showMessage(`<h2>🎹 Vyzkoušej klávesy</h2>
      <p>Budeš hrát jednu klávesu po druhé na svém keyboardu<br>a já ukážu, co slyším. Začíná se prostředním C.</p>
      <button class="big-btn" data-teststart="white">▶ Bílé klávesy (15)</button>
      <button class="big-btn secondary" data-teststart="all">I s černými (25)</button>`);
  }
  async function startTest(kind) {
    hideMessage();
    clearTestKeys();
    // bez nastavené citlivosti se tady nejdřív otevře nastavení mikrofonu a zkouška počká, až se zavře
    if (!await startMic(false) || game.ear !== 'test') return;
    test.keys = [];
    for (let m = LOW; m <= HIGH; m++) if (kind === 'all' || isWhite(m)) test.keys.push(m);
    test.kind = kind;
    test.i = 0;
    test.results = [];
    test.run = true;
    renderParts();
    testNext(false);
  }
  function testPhase(p) { test.phase = p; test.phaseAt = performance.now(); }
  function testNext(retry) {
    test.heard = [];
    test.loudAt = 0;
    test.retried = retry;
    test.hinted = false;
    if (test.i >= test.keys.length) { testDone(); return; }
    setTarget(test.keys[test.i], 0);
    testPhase('release');
    if (!retry) earSay(`Zahraj ${noteName(test.keys[test.i])} (${test.i + 1} z ${test.keys.length})`);
  }
  function testResult(heard) {
    const target = test.keys[test.i];
    const r = { midi: target, heard: null, diff: null, ms: null, jumps: [] };
    if (heard.length) {
      r.heard = heard[0].midi;
      r.diff = r.heard - target;
      r.ms = heard[0].ms;
      r.jumps = [...new Set(heard.slice(1).map(h => h.midi).filter(m => m !== r.heard))];
    }
    test.results.push(r);
    const k = keyEls[target].classList;
    k.add(r.diff === 0 && !r.jumps.length ? 'test-ok' : r.diff !== null && r.diff % 12 === 0 ? 'test-oct' : 'test-bad');
    test.i++;
    testNext(false);
  }
  function testEvaluate() {
    const target = test.keys[test.i];
    const diff = test.heard[0].midi - target;
    const prev = test.results[test.results.length - 1];
    // jiný tón = nejspíš překlep, zkusí se znovu (ne když je posunutý celý keyboard)
    if (diff % 12 !== 0 && !test.retried && !(prev && prev.diff === diff)) {
      const heard = noteName(test.heard[0].midi);
      testNext(true);
      earSay(`Slyším ${heard}. Zkus ještě jednou ${noteName(target)}`);
      return;
    }
    testResult(test.heard);
  }
  const testActive = () => test.run && game.ear === 'test' && !calibrating && el.message.classList.contains('hidden');
  // hlasitost chodí každý snímek, takže zároveň slouží jako hodiny zkoušky
  detector.on('level', (rms, thr) => {
    if (!testActive()) return;
    const now = performance.now();
    if (test.phase === 'release') {
      // počká, až dozní předchozí klávesa (u dlouhého dozvuku nejdéle 2,5 s)
      if ((detector.stableMidi === null && rms < thr) || now - test.phaseAt > 2500) testPhase('listen');
    } else if (test.phase === 'listen') {
      if (rms < thr) test.loudAt = 0;
      else if (!test.loudAt) test.loudAt = now;
      if (!test.hinted && now - test.phaseAt > TEST_HINT_MS) {
        test.hinted = true;
        earSay(test.loudAt ? 'Slyším zvuk, ale nepoznávám tón. Zkus klávesu znovu.' : `Zatím nic neslyším. Zahraj ${noteName(test.keys[test.i])} hlasitěji nebo blíž.`);
      }
    } else if (now - test.phaseAt > TEST_COLLECT_MS) testEvaluate();
  });
  detector.on('onset', m => {
    const now = performance.now();
    if (!testActive() || now < suppressMicUntil || test.phase === 'release') return;
    test.heard.push({ midi: m, ms: test.loudAt ? Math.round(now - test.loudAt) : null });
    if (test.phase === 'listen') { testPhase('collect'); earSay(`Slyším ${noteName(m)}`); }
  });

  function testSummary() {
    const rs = test.results;
    const heard = rs.filter(r => r.heard !== null);
    const times = heard.map(r => r.ms).filter(x => x !== null).sort((a, b) => a - b);
    const sum = {
      total: rs.length,
      ok: rs.filter(r => r.diff !== null && r.diff % 12 === 0 && !r.jumps.length).length,
      silent: rs.filter(r => r.heard === null),
      jumps: rs.filter(r => r.jumps.length),
      wrong: heard.filter(r => r.diff % 12 !== 0),
      median: times.length ? times[Math.floor(times.length / 2)] : null,
      shift: 0
    };
    // stejný posun u většiny kláves = tak je nastavený keyboard, ne chyba mikrofonu
    const count = {};
    heard.forEach(r => { count[r.diff] = (count[r.diff] || 0) + 1; });
    const top = Object.keys(count).sort((a, b) => count[b] - count[a])[0];
    if (top !== undefined && +top !== 0 && heard.length >= 4 && count[top] >= heard.length * 0.7) sum.shift = +top;
    return sum;
  }
  function testAdvice(s) {
    const a = [];
    const names = l => l.map(r => fullName(r.midi)).join(', ');
    if (s.shift && s.shift % 12 !== 0) a.push(`Všechno zní posunuté o ${Math.abs(s.shift)} ${Math.abs(s.shift) === 1 ? 'půltón' : Math.abs(s.shift) < 5 ? 'půltóny' : 'půltónů'} ${s.shift > 0 ? 'výš' : 'níž'}. Na keyboardu je nejspíš zapnuté Transpose, vypni ho.`);
    else if (s.shift) a.push(`Keyboard hraje o ${Math.abs(s.shift) / 12 === 1 ? 'oktávu' : Math.abs(s.shift) / 12 + ' oktávy'} ${s.shift > 0 ? 'výš' : 'níž'}. Při hraní to nevadí, když je v ⚙ zapnuté „Nezáleží na oktávě“.`);
    else if (s.wrong.length) a.push(`Jiný tón jsem slyšel u: ${names(s.wrong)}.`);
    if (s.silent.length) a.push(`Přeskočené nebo neslyšené: ${names(s.silent)}. Zkus víc hlasitosti nebo dát zařízení blíž.`);
    if (s.jumps.length) a.push(`Tón přeskakoval u: ${names(s.jumps)}. Pomáhá obyčejný zvuk klavíru bez doprovodu a ozvěny.`);
    if (s.median !== null && s.median > 250) a.push('Rozpoznání je pomalejší. Pomáhá zvuk s rychlým začátkem, třeba klavír místo smyčců.');
    if (!a.length) a.push('Všechno sedí, můžete hrát! 🎉');
    return a;
  }
  function testDone() {
    test.run = false;
    setTarget(null);
    renderParts();
    el.lyric.innerHTML = '';
    if (!test.results.length) { openTest(); return; }
    const s = testSummary();
    const okAll = s.ok === s.total;
    if (okAll) { confetti(); Mascot.party('Slyším všechno! 🎉'); }
    showMessage(`<h2>${okAll ? '✅' : '🎹'} Poznal jsem ${s.ok} z ${s.total}</h2>
      ${s.median !== null ? `<p>Tón poznám obvykle za <b>${s.median} ms</b> od chvíle, kdy zazní.</p>` : ''}
      <div class="test-chips">${test.results.map(r => {
        const cls = r.heard === null || r.diff % 12 !== 0 ? 'bad' : r.diff !== 0 || r.jumps.length ? 'oct' : 'ok';
        return `<span class="${cls}">${fullName(r.midi)}${r.heard === null ? ' –' : r.diff === 0 ? ' ✓' : ' → ' + fullName(r.heard)}${r.jumps.length ? ' ↯' : ''}</span>`;
      }).join('')}</div>
      <ul class="test-advice">${testAdvice(s).map(t => `<li>${escapeHtml(t)}</li>`).join('')}</ul>
      <button class="big-btn" data-testagain>↺ Znovu</button>
      <button class="big-btn secondary" data-testcopy>📋 Zkopírovat výsledek</button>
      <button class="big-btn secondary" data-back>⬅ Zpět</button>`);
  }
  function testReport() {
    const s = testSummary();
    return [`Zkouška kláves: správně ${s.ok} z ${s.total}, obvyklá doba rozpoznání ${s.median === null ? '?' : s.median + ' ms'}, citlivost ${settings.sens}, vzorkování ${audioCtx ? audioCtx.sampleRate : '?'} Hz`]
      .concat(test.results.map(r => `${fullName(r.midi)}: ${r.heard === null ? 'nic' : fullName(r.heard)}${r.ms !== null ? `, ${r.ms} ms` : ''}${r.jumps.length ? ', přeskočil na ' + r.jumps.map(fullName).join(' ') : ''}`))
      .join('\n');
  }
  async function copyTestReport() {
    const text = testReport();
    try { await navigator.clipboard.writeText(text); alertSimple('Zkopírováno 📋'); return; } catch (e) { /* starší prohlížeč nebo file:// */ }
    const ta = document.createElement('textarea');
    ta.value = text;
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    ta.remove();
    alertSimple(ok ? 'Zkopírováno 📋' : 'Kopírování tady nejde.');
  }
  el.testBtn.addEventListener('click', () => { getAudio(); openTest(); });

  // ---------------------------------------------------------------- celá obrazovka a instalace
  // Prohlížeč nedovolí zapnout celou obrazovku sám od sebe – zapne se při prvním dotyku.
  const fsEl = document.documentElement;
  const isFs = () => !!(document.fullscreenElement || document.webkitFullscreenElement);
  const standalone = () => matchMedia('(display-mode: fullscreen), (display-mode: standalone)').matches || navigator.standalone;
  function enterFs() {
    if (isFs() || standalone()) return;
    const req = fsEl.requestFullscreen || fsEl.webkitRequestFullscreen;
    if (!req) return;
    try {
      const p = req.call(fsEl, { navigationUI: 'hide' });
      if (p && p.then) p.then(() => { try { screen.orientation.lock('landscape').catch(() => {}); } catch (e) { /* nic */ } }).catch(() => {});
    } catch (e) { /* nic */ }
  }
  function toggleFs() {
    if (isFs()) (document.exitFullscreen || document.webkitExitFullscreen).call(document);
    else enterFs();
  }
  document.querySelectorAll('.fsBtn').forEach(b => {
    b.addEventListener('click', e => { e.stopPropagation(); toggleFs(); });
    if (!(fsEl.requestFullscreen || fsEl.webkitRequestFullscreen) || standalone()) b.style.display = 'none';
  });
  let autoFsDone = false;
  window.addEventListener('pointerup', e => {
    if (autoFsDone || (e.target.closest && e.target.closest('.fsBtn'))) return;
    autoFsDone = true;
    enterFs();
  }, true);
  if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }

  // ---------------------------------------------------------------- vzhled: téma, maskot, jednoduchý pohled
  const Mascot = Vzhled.Mascot;
  Mascot.mount(el.stage);
  function applyLook() {
    document.body.classList.toggle('kid', !!settings.kid);
    el.kidMode.checked = el.kidMenu.checked = !!settings.kid;
    Mascot.show(settings.mascot);
    renderThemePick();
  }
  function renderThemePick() {
    el.themePick.innerHTML = Object.entries(Vzhled.THEMES).map(([k, v]) =>
      `<button data-theme="${k}" class="${settings.theme === k ? 'sel' : ''}">${v.nazev}</button>`).join('');
  }
  el.themePick.addEventListener('click', e => {
    const b = e.target.closest('[data-theme]');
    if (!b) return;
    settings.theme = b.dataset.theme;
    store.set('settings', settings);
    renderThemePick();
  });
  el.kidMenu.addEventListener('change', () => {
    el.kidMode.checked = el.kidMenu.checked;
    saveSettings();
  });
  applyLook();

  updateModeBtn();
  renderMenu();
  requestAnimationFrame(tick);
  window.__kb = { game, parseNote, onPlayedNote, detector, ear, test, testReport };

  // pro testování z konzole
})();
