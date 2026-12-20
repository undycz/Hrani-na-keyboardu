/*
  Rozpoznávání tónu z mikrofonu
  -----------------------------
  Web Audio API + autokorelační metoda (normalizovaná diferenční funkce, tzv. YIN,
  která je odvozená z autokorelace a méně chybuje o oktávu).
  Vše běží lokálně v prohlížeči, nic se nikam neposílá.
*/
(function () {
  'use strict';

  const CZ_NAMES = ['C', 'Cis', 'D', 'Dis', 'E', 'F', 'Fis', 'G', 'Gis', 'A', 'B', 'H'];

  function freqToMidi(f) { return 69 + 12 * Math.log2(f / 440); }
  function midiToFreq(m) { return 440 * Math.pow(2, (m - 69) / 12); }

  /**
   * Odhad základní frekvence. Vrací Hz nebo -1 (ticho / nejistý výsledek).
   * buf: Float32Array, sr: vzorkovací frekvence
   */
  function detectPitch(buf, sr, minFreq, maxFreq, threshold) {
    const W = Math.floor(buf.length / 2);
    const tauMin = Math.max(2, Math.floor(sr / maxFreq));
    const tauMax = Math.min(W - 1, Math.ceil(sr / minFreq));
    const d = new Float32Array(tauMax + 2);

    // diferenční funkce d(tau) = Σ (x[i] - x[i+tau])²  (= 2·(energie − autokorelace))
    for (let tau = 1; tau <= tauMax + 1; tau++) {
      let s = 0;
      for (let i = 0; i < W; i++) {
        const v = buf[i] - buf[i + tau];
        s += v * v;
      }
      d[tau] = s;
    }
    // kumulativní normalizace
    const cmnd = new Float32Array(tauMax + 2);
    cmnd[0] = 1;
    let running = 0;
    for (let tau = 1; tau <= tauMax + 1; tau++) {
      running += d[tau];
      cmnd[tau] = running > 0 ? d[tau] * tau / running : 1;
    }
    // první minimum pod prahem
    let tau = -1;
    for (let t = tauMin; t <= tauMax; t++) {
      if (cmnd[t] < threshold) {
        while (t + 1 <= tauMax && cmnd[t + 1] < cmnd[t]) t++;
        tau = t;
        break;
      }
    }
    if (tau === -1) return { freq: -1, clarity: 0 };
    // parabolická interpolace pro přesnější výšku
    let better = tau;
    if (tau > 1 && tau < tauMax + 1) {
      const a = cmnd[tau - 1], b = cmnd[tau], c = cmnd[tau + 1];
      const den = a + c - 2 * b;
      if (den !== 0) better = tau + (a - c) / (2 * den);
    }
    return { freq: sr / better, clarity: 1 - cmnd[tau] };
  }

  class PitchDetector {
    constructor() {
      this.ctx = null;
      this.analyser = null;
      this.stream = null;
      this.buf = null;
      this.running = false;
      this.sensitivity = 0.5;      // 0..1 (víc = citlivější na tichý zvuk)
      this.listeners = { note: [], onset: [], level: [] };
      this.history = [];
      this.stableMidi = null;
      this.silentFrames = 0;
      this.rmsSlow = 0;
      this.prevRms = 0;
      this.lastOnsetTime = 0;
      this.attackAt = 0;
      this.lastFreq = -1;
      this.level = 0;
    }

    on(evt, fn) { this.listeners[evt].push(fn); }
    emit(evt, ...args) { this.listeners[evt].forEach(fn => fn(...args)); }

    async start(audioCtx) {
      if (this.running) return;
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        throw new Error('Tento prohlížeč nepodporuje mikrofon.');
      }
      this.ctx = audioCtx;
      this.stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false }
      });
      const src = this.ctx.createMediaStreamSource(this.stream);
      this.analyser = this.ctx.createAnalyser();
      this.analyser.fftSize = 2048;
      src.connect(this.analyser);
      this.buf = new Float32Array(this.analyser.fftSize);
      this.running = true;
      this.loop();
    }

    stop() {
      this.running = false;
      if (this.stream) this.stream.getTracks().forEach(t => t.stop());
      this.stream = null;
      this.setStable(null);
    }

    rmsThreshold() {
      // citlivost 0 → 0.05, citlivost 1 → 0.004
      return 0.05 * Math.pow(0.08, this.sensitivity);
    }

    loop() {
      if (!this.running) return;
      this.analyser.getFloatTimeDomainData(this.buf);
      let sum = 0;
      for (let i = 0; i < this.buf.length; i++) sum += this.buf[i] * this.buf[i];
      const rms = Math.sqrt(sum / this.buf.length);
      this.level = rms;
      this.emit('level', rms, this.rmsThreshold());

      let midi = null;
      if (rms > this.rmsThreshold()) {
        const r = detectPitch(this.buf, this.ctx.sampleRate, 60, 1400, 0.15);
        if (r.freq > 0) {
          midi = Math.round(freqToMidi(r.freq));
          this.lastFreq = r.freq;
        }
      }

      this.history.push(midi);
      if (this.history.length > 3) this.history.shift();

      const now = performance.now();
      // skok hlasitosti = možný nový úhoz
      if (rms > this.rmsThreshold() && rms > this.rmsSlow * 1.7 && rms > this.prevRms * 1.25) this.attackAt = now;
      if (midi === null) {
        this.silentFrames++;
        if (this.silentFrames > 5) this.setStable(null);
      } else {
        this.silentFrames = 0;
        // stabilní = 3 snímky po sobě stejný tón
        const allSame = this.history.length === 3 && this.history.every(m => m === midi);
        if (allSame && midi !== this.stableMidi) {
          this.setStable(midi);
          this.lastOnsetTime = now;
          this.emit('onset', midi);
        } else if (allSame && midi === this.stableMidi) {
          // nový úhoz stejné klávesy = skok hlasitosti
          if (this.attackAt > this.lastOnsetTime && now - this.attackAt < 250 && now - this.lastOnsetTime > 150) {
            this.lastOnsetTime = now;
            this.emit('onset', midi);
          }
        }
      }
      this.rmsSlow = this.rmsSlow * 0.85 + rms * 0.15;
      this.prevRms = rms;
      requestAnimationFrame(() => this.loop());
    }

    setStable(midi) {
      if (midi === this.stableMidi) return;
      this.stableMidi = midi;
      this.emit('note', midi);
    }
  }

  window.Pitch = { PitchDetector, detectPitch, freqToMidi, midiToFreq, CZ_NAMES };
})();
