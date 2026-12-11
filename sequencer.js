'use strict';

const manualSection = window.parent !== window
  ? new URLSearchParams(window.location.search).get('manual-view')
  : null;
const manualPreview = ['play', 'drums', 'samples', 'export'].includes(manualSection);

const instruments = [
  { name: 'キック', icon: 'kick', pitch: 148, endPitch: 46, decay: .43, level: 1.2 },
  { name: 'スネア', icon: 'snare', filter: 950, decay: .17, level: .65 },
  { name: 'ハイハット', icon: 'hat', filter: 6800, decay: .075, level: .50 },
  { name: 'タム', icon: 'tom', tunable: true, pitch: 255, endPitch: 95, decay: .22, level: .52 },
  { name: 'カウベル', icon: 'cowbell', frequencies: [540, 800], wave: 'square', bandpass: 2600, decay: .28, level: .397 },
  { name: '矩形波', icon: 'square', variablePitch: true, wave: 'square', decay: .20, level: .35 }
];
const initialPattern = [
  [true, false, false, false, true, false, false, false],
  [false, false, true, false, false, false, true, false],
  [true, true, true, true, true, true, true, true],
  [false, false, false, false, false, false, false, true]
];
const stepCount = 8;
const ratchetHits = 3;
const doubleTapMs = 270;

function readStep(value) {
  if (value === ratchetHits) return ratchetHits;
  return Number(value === true || value === 1);
}
const durationOptions = [
  { label: '1/2', multiplier: .5 },
  { label: 'ノーマル', multiplier: 1 },
  { label: '×2', multiplier: 2 },
  { label: '×4', multiplier: 4 }
];
const storageKey = 'sampling-step-sequencer-v1';
const playButton = document.querySelector('#play');
const tempoInput = document.querySelector('#tempo');
const tempoValue = document.querySelector('#tempo-value');
const status = document.querySelector('#audio-status');
let drumTempo = Number(tempoInput.value);
let saved;
try {
  if (!manualPreview) saved = JSON.parse(localStorage.getItem(storageKey));
} catch {
  // Storage may be unavailable in restricted browsing environments.
}
const volumeLevels = [.2, .35, .55, .75, 1];
function readVolume(value, fallback) {
  return Number.isInteger(value) && value >= 1 && value <= volumeLevels.length ? value : fallback;
}
let squareVolume = readVolume(saved?.squareVolume, 3);

const pattern = instruments.map((_, track) => Array.from({ length: stepCount }, (_, step) => {
  const value = saved?.pattern?.[track]?.[step];
  return readStep(value ?? initialPattern[track]?.[step]);
}));
if (Number.isInteger(saved?.tempo) &&
    saved.tempo >= Number(tempoInput.min) && saved.tempo <= Number(tempoInput.max)) {
  drumTempo = saved.tempo;
}

const samplerStorageKey = 'sampling-step-sequencer-samples-v1';
let savedSampler;
try {
  if (!manualPreview) savedSampler = JSON.parse(localStorage.getItem(samplerStorageKey));
} catch {
  // Editing works without browser persistence.
}
let sampleVolume = readVolume(savedSampler?.sampleVolume, volumeLevels.length);
const samplerTempoInput = document.querySelector('#sampler-tempo');
const samplerTempoValue = document.querySelector('#sampler-tempo-value');
let samplerTempo = Number(samplerTempoInput.value);
if (Number.isInteger(savedSampler?.tempo) &&
    savedSampler.tempo >= Number(samplerTempoInput.min) && savedSampler.tempo <= Number(samplerTempoInput.max)) {
  samplerTempo = savedSampler.tempo;
}
function readSwing(value) {
  return Number.isInteger(value) && value >= 50 && value <= 75 ? value : 50;
}
let drumSwing = readSwing(saved?.swing);
let samplerSwing = readSwing(savedSampler?.swing);

const samplerTracks = Array.from({ length: 4 }, (_, track) => ({
  key: `sampler-${track + 1}`,
  name: `サンプル ${track + 1}`,
  steps: Array.from({ length: stepCount }, (_, step) => readStep(savedSampler?.pattern?.[track]?.[step])),
  trim: savedSampler?.trim?.[track] !== false
}));
const samplePitchLimit = 12;
function isSamplePitch(value) {
  return Number.isInteger(value) && Math.abs(value) <= samplePitchLimit;
}
const samplerPitches = Array.from({ length: stepCount }, (_, step) => {
  const pitch = savedSampler?.pitches?.[step];
  return isSamplePitch(pitch) ? pitch : 0;
});

const pitchMin = 36;
const pitchMax = 84;
const defaultPitch = 48;
const noteNames = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'];

function isPitch(value) {
  return Number.isInteger(value) && value >= pitchMin && value <= pitchMax;
}

const legacyPitch = isPitch(saved?.pitch) ? saved.pitch : defaultPitch;
const pitches = Array.from({ length: stepCount }, (_, step) => {
  const note = saved?.pitches?.[step];
  return isPitch(note) ? note : legacyPitch;
});

const durations = instruments.map((_, track) => {
  const value = saved?.durations?.[track];
  return durationOptions.some(option => option.multiplier === value) ? value : 1;
});

const tomTunings = [
  { key: 'H', label: 'M', description: '中音', semitones: 10 },
  { key: 'L', label: 'L', description: '低音', semitones: 0 }
];
const savedTomTuning = saved?.tomTuning === 'M' ? 'L' : saved?.tomTuning;
let tomTuning = tomTunings.find(tuning => tuning.key === savedTomTuning) ?? tomTunings[0];

function createPreviewButton(icon, label) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'instrument-preview';
  button.title = label;
  button.setAttribute('aria-label', label);
  button.append(icon.cloneNode(true));
  return button;
}

function createTomTuning(instrument, track, icon) {
  const group = document.createElement('span');
  group.className = 'tom-tuning';
  group.setAttribute('role', 'group');
  group.setAttribute('aria-label', 'タムの音程と試聴');

  const buttons = tomTunings.map(tuning => {
    const button = createPreviewButton(icon, `タム ${tuning.label}（${tuning.description}）を選んで鳴らす`);
    button.setAttribute('data-tom-voice', tuning.label);
    button.setAttribute('aria-pressed', tuning === tomTuning);
    button.addEventListener('click', () => {
      if (tuning !== tomTuning) {
        tomTuning = tuning;
        buttons.forEach((option, index) => option.setAttribute('aria-pressed', tomTunings[index] === tomTuning));
        save();
      }
      return previewInstrument(instrument, track, tuning);
    });
    group.append(button);
    return button;
  });

  return group;
}

function createVolumeSlider(name, value, onChange) {
  const label = document.createElement('label');
  label.className = 'track-volume';
  label.insertAdjacentHTML('afterbegin', `
    <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true" focusable="false"
      fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
      <path d="M3 10h5l9-4v12l-9-4H3zM6 14l2 5h3l-2-5m11-4 2-1m-2 5 2 1"/>
    </svg>`);
  const slider = document.createElement('input');
  slider.type = 'range';
  slider.min = 1;
  slider.max = volumeLevels.length;
  slider.step = 1;
  slider.value = value;
  slider.setAttribute('aria-label', `${name}の音量`);
  slider.addEventListener('input', () => onChange(slider.valueAsNumber));
  label.append(slider);
  return label;
}

function createDurationControl(instrument, track) {
  const group = document.createElement('div');
  group.className = 'duration-control';
  group.setAttribute('role', 'group');
  group.setAttribute('aria-label', `${instrument.name}の音の長さ`);
  const buttons = durationOptions.map(({ label, multiplier }) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.setAttribute('data-duration', multiplier);
    button.setAttribute('aria-label', `${instrument.name}の音価 ${label}`);
    button.setAttribute('aria-pressed', multiplier === durations[track]);
    button.addEventListener('click', () => {
      if (multiplier === durations[track]) return;
      durations[track] = multiplier;
      buttons.forEach((option, index) => {
        option.setAttribute('aria-pressed', multiplier === durationOptions[index].multiplier);
      });
      save();
    });
    group.append(button);
    return button;
  });
  return group;
}

function createPitchedStep(step, pad, instrument, stepPitches, persist) {
  const min = instrument.sample ? -samplePitchLimit : pitchMin;
  const max = instrument.sample ? samplePitchLimit : pitchMax;
  const cell = document.createElement('div');
  cell.className = 'pitched-step';
  const controls = document.querySelector('#pitch-control').content.cloneNode(true);
  const output = controls.querySelector('output');
  const increase = controls.querySelector('[data-change="1"]');
  const decrease = controls.querySelector('[data-change="-1"]');
  const stepLabel = `${instrument.name} ステップ ${step + 1}`;
  output.setAttribute('aria-label', `${stepLabel} の音程`);
  increase.setAttribute('aria-label', `${stepLabel} の音程を半音上げる`);
  decrease.setAttribute('aria-label', `${stepLabel} の音程を半音下げる`);

  function render() {
    const note = stepPitches[step];
    if (instrument.sample) {
      const sign = note === 0 ? '±' : note > 0 ? '+' : '−';
      output.value = `${sign}${Math.abs(note)}`;
      output.setAttribute('aria-label', `${stepLabel} のピッチ ${output.value} 半音`);
    } else {
      output.value = `${noteNames[note % 12]}${Math.floor(note / 12) - 1}`;
    }
    increase.disabled = note === max;
    decrease.disabled = note === min;
  }

  function changePitch(change) {
    const note = stepPitches[step] + change;
    if (note < min || note > max) return;
    stepPitches[step] = note;
    render();
    persist();
  }

  increase.addEventListener('click', () => changePitch(1));
  decrease.addEventListener('click', () => changePitch(-1));
  render();
  cell.append(output, pad, controls.querySelector('.pitch-buttons'));
  return cell;
}

const resetStep = new WeakMap();

function createStepButton(name, step, row, persist) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'step';
  button.textContent = step + 1;
  const label = `${name} ステップ ${step + 1}`;
  button.title = 'ダブルタップでラチェット';
  let lastTap;

  function render() {
    const ratcheted = row[step] === ratchetHits;
    button.classList.toggle('ratchet', ratcheted);
    button.setAttribute('aria-label', ratcheted ? `${label}・ラチェット` : label);
    button.setAttribute('aria-pressed', Boolean(row[step]));
  }

  function setStep(hits) {
    row[step] = hits;
    render();
  }

  render();
  resetStep.set(button, () => {
    lastTap = undefined;
    setStep(0);
  });

  button.addEventListener('click', () => {
    const now = performance.now();
    if (lastTap && now - lastTap.time <= doubleTapMs) {
      setStep(lastTap.hits === ratchetHits ? 1 : ratchetHits);
      lastTap = undefined;
    } else {
      lastTap = { time: now, hits: row[step] };
      setStep(row[step] ? 0 : 1);
    }
    persist();
  });
  return button;
}

const instrumentIcons = document.querySelector('#instrument-icons').content;
const pads = instruments.map((instrument, track) => {
  const row = document.createElement('section');
  row.className = 'track';
  const name = document.createElement('h2');
  name.setAttribute('aria-label', instrument.name);
  const icon = instrumentIcons.querySelector(`[data-icon="${instrument.icon}"]`);
  if (instrument.tunable) {
    name.className = 'tom-heading';
    name.append(createTomTuning(instrument, track, icon));
  } else {
    const preview = createPreviewButton(icon, `${instrument.name}を試聴`);
    preview.addEventListener('click', () => previewInstrument(instrument, track));
    name.append(preview);
  }
  const steps = document.createElement('div');
  const hasStepPitch = instrument.variablePitch;
  steps.className = hasStepPitch ? 'steps pitched-steps' : 'steps';
  const buttons = Array.from({ length: stepCount }, (_, step) => {
    const button = createStepButton(instrument.name, step, pattern[track], save);
    steps.append(hasStepPitch ? createPitchedStep(step, button, instrument, pitches, save) : button);
    return button;
  });
  const heading = document.createElement('div');
  heading.className = 'track-heading';
  heading.append(name);
  if (instrument.icon === 'square') {
    heading.append(createVolumeSlider(instrument.name, squareVolume, value => {
      squareVolume = value;
      save();
    }));
  }
  heading.append(createDurationControl(instrument, track));
  if (hasStepPitch) {
    const hint = document.createElement('p');
    hint.className = 'pitch-hint';
    hint.textContent = '▲・▼で音程を半音ずつ調整';
    heading.append(hint);
  }
  row.append(heading, steps);
  document.querySelector('#tracks').append(row);
  return buttons;
});

const samplerPads = samplerTracks.map((slot, track) => {
  const row = document.createElement('section');
  row.className = 'track sample-track';
  const heading = document.createElement('div');
  heading.className = 'track-heading';
  const name = document.createElement('h2');
  name.className = 'sample-heading';
  name.setAttribute('aria-label', slot.name);
  const icon = instrumentIcons.querySelector('[data-icon="sample"]');
  const preview = createPreviewButton(icon, `${slot.name}を試聴`);
  preview.addEventListener('click', () => previewSampler(slot, track));
  const number = document.createElement('span');
  number.className = 'sample-track-number';
  number.textContent = track + 1;
  number.setAttribute('aria-hidden', 'true');
  name.append(preview, number);
  heading.append(name);

  const steps = document.createElement('div');
  const pitched = track === samplerTracks.length - 1;
  steps.className = pitched ? 'steps pitched-steps' : 'steps';
  const buttons = Array.from({ length: stepCount }, (_, step) => {
    const pad = createStepButton(slot.name, step, slot.steps, saveSampler);
    steps.append(pitched
      ? createPitchedStep(step, pad, { name: slot.name, sample: true }, samplerPitches, saveSampler)
      : pad);
    return pad;
  });
  if (pitched) {
    heading.append(createVolumeSlider(slot.name, sampleVolume, value => {
      sampleVolume = value;
      saveSampler();
    }));
    const hint = document.createElement('p');
    hint.className = 'pitch-hint';
    hint.textContent = '▲・▼でステップごとのピッチを調整';
    heading.append(hint);
  }
  row.append(heading, steps);
  slot.container = row;
  document.querySelector('#sampler-tracks').append(row);
  return buttons;
});

function clearSteps(buttons, persist) {
  buttons.flat().forEach(button => resetStep.get(button)());
  persist();
}

function save() {
  try {
    localStorage.setItem(storageKey, JSON.stringify({ pattern, tempo: drumTempo, swing: drumSwing, pitches, durations, squareVolume, tomTuning: tomTuning.key }));
  } catch {
    // Editing and playback still work without persistence.
  }
}
function saveSampler() {
  try {
    localStorage.setItem(samplerStorageKey, JSON.stringify({
      tempo: samplerTempo,
      swing: samplerSwing,
      sampleVolume,
      pattern: samplerTracks.map(slot => slot.steps),
      trim: samplerTracks.map(slot => slot.trim),
      pitches: samplerPitches
    }));
  } catch {
    // Editing works without browser persistence.
  }
}

document.querySelector('#clear').addEventListener('click', () => clearSteps(pads, save));
document.querySelector('#sampler-clear').addEventListener('click', () => {
  clearSteps(samplerPads, saveSampler);
});

let audio;
let limiter;
let previewGain;
let noise;

function createNoiseBuffer(context = audio) {
  const longestDecay = Math.max(...instruments.filter(instrument => instrument.filter).map(instrument => instrument.decay));
  const maxMultiplier = durationOptions.at(-1).multiplier;
  const buffer = context.createBuffer(1, Math.ceil(context.sampleRate * longestDecay * maxMultiplier), context.sampleRate);
  const samples = buffer.getChannelData(0);
  for (let index = 0; index < samples.length; index += 1) {
    samples[index] = Math.random() * 2 - 1;
  }
  return buffer;
}

function getAudioContext() {
  const AudioContextClass = window.AudioContext || window.webkitAudioContext;
  audio ??= new AudioContextClass();
  return audio;
}

async function prepareAudio() {
  getAudioContext();
  if (audio.state !== 'running') await audio.resume();
  if (audio.state !== 'running') throw new Error('Audio unavailable');
  noise ??= createNoiseBuffer();
  if (!limiter) {
    limiter = audio.createDynamicsCompressor();
    limiter.connect(audio.destination);
  }
}

function createOutput(destination = limiter) {
  const output = destination.context.createGain();
  output.gain.value = .42;
  output.connect(destination);
  return output;
}

async function previewInstrument(instrument, track, tuning) {
  status.hidden = true;
  try {
    await prepareAudio();
    if (document.hidden) return;
    previewGain ??= createOutput();
    const step = Math.max(sourceTransport.playhead, 0);
    strike(instrument, audio.currentTime + .005, pitches[step], durations[track], previewGain, tuning);
  } catch {
    status.textContent = '試聴を開始できませんでした。楽器のボタンをもう一度押してください。';
    status.hidden = false;
  }
}

function playSample(entry, time, note, output, trim, gain, end) {
  if (!entry) return;
  const source = output.context.createBufferSource();
  source.buffer = entry.buffer;
  source.playbackRate.setValueAtTime(2 ** (note / 12), time);
  const level = output.context.createGain();
  level.gain.value = entry.normalizationGain * gain;
  source.connect(level).connect(output);
  source.onended = () => {
    source.disconnect();
    level.disconnect();
  };
  source.start(time, trim ? entry.onset : 0);
  if (end !== undefined) source.stop(end);
}

function strike(instrument, time, note, duration, output, tuning = tomTuning, volume = squareVolume) {
  const envelope = output.context.createGain();
  const end = time + instrument.decay * duration;
  envelope.gain.setValueAtTime(.0001, time);
  const level = instrument.icon === 'square' ? instrument.level * volumeLevels[volume - 1] : instrument.level;
  envelope.gain.exponentialRampToValueAtTime(level, time + .003 * duration);
  envelope.gain.exponentialRampToValueAtTime(.0001, end);
  envelope.connect(output);

  const sources = [];
  let filter;
  if (instrument.filter) {
    const source = output.context.createBufferSource();
    source.buffer = noise;
    filter = output.context.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.value = instrument.filter;
    source.connect(filter).connect(envelope);
    sources.push(source);
  } else {
    const tuningRatio = instrument.tunable ? 2 ** (tuning.semitones / 12) : 1;
    const pitch = instrument.variablePitch ? 440 * 2 ** ((note - 69) / 12) : instrument.pitch * tuningRatio;
    if (instrument.bandpass) {
      filter = output.context.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = instrument.bandpass;
      filter.Q.value = 1.6;
      filter.connect(envelope);
    }
    for (const frequency of instrument.frequencies ?? [pitch]) {
      const source = output.context.createOscillator();
      source.type = instrument.wave ?? 'sine';
      source.frequency.setValueAtTime(frequency, time);
      if (instrument.endPitch) {
        source.frequency.exponentialRampToValueAtTime(instrument.endPitch * tuningRatio, time + .085 * duration);
      }
      source.connect(filter ?? envelope);
      sources.push(source);
    }
  }
  let remaining = sources.length;
  for (const source of sources) {
    source.onended = () => {
      source.disconnect();
      remaining -= 1;
      if (remaining === 0) {
        filter?.disconnect();
        envelope.disconnect();
      }
    };
    source.start(time);
    source.stop(end);
  }
}

function stepDuration(bpm) {
  return 60 / bpm / 4;
}

function swungStepDuration(base, swing, step) {
  return 2 * base * (step % 2 === 0 ? swing : 100 - swing) / 100;
}

function scheduleHits(hits, time, stepLength, trigger, end = Infinity) {
  for (let hit = 0; hit < hits; hit += 1) {
    const hitTime = time + hit * stepLength / hits;
    if (hitTime >= end) break;
    trigger(hitTime);
  }
}

const sourceTransport = {
  button: playButton, status, pads, playhead: -1, upcoming: [],
  bpm: () => drumTempo,
  swing: () => drumSwing,
  trigger(step, time, output, stepLength) {
    instruments.forEach((instrument, track) => {
      scheduleHits(pattern[track][step], time, stepLength, hitTime => {
        strike(instrument, hitTime, pitches[step], durations[track], output);
      });
    });
  }
};
const samplerTransport = {
  button: document.querySelector('#sampler-play'),
  status: document.querySelector('#sampler-audio-status'),
  pads: samplerPads, playhead: -1, upcoming: [],
  bpm: () => samplerTempo,
  swing: () => samplerSwing,
  trigger(step, time, output, stepLength) {
    samplerTracks.forEach((slot, track) => {
      if (!slot.sample) return;
      scheduleHits(slot.steps[step], time, stepLength, hitTime => {
        playSample(slot.sample, hitTime, sampleNote(track, step), output, slot.trim, sampleGain(track));
      });
    });
  }
};
const transports = [sourceTransport, samplerTransport];
let syncLeader;
let transportTimer;
let transportFrame;
let startingTransport = false;

function sampleGain(track) {
  return track === samplerTracks.length - 1 ? volumeLevels[sampleVolume - 1] : 1;
}

function sampleNote(track, step) {
  return track === samplerTracks.length - 1 ? samplerPitches[step] : 0;
}

async function previewSampler(slot, track) {
  if (!slot.sample) {
    slot.report('先に録音するか、音声ファイルを読み込んでください。');
    return;
  }
  try {
    await prepareAudio();
    if (document.hidden) return;
    previewGain ??= createOutput();
    playSample(slot.sample, audio.currentTime + .005,
      sampleNote(track, Math.max(samplerTransport.playhead, 0)), previewGain, slot.trim, sampleGain(track));
  } catch {
    slot.report('試聴を開始できませんでした。');
  }
}

function schedule() {
  const now = audio.currentTime;
  for (const transport of transports) {
    if (!transport.output) continue;
    const timing = syncLeader ?? transport;
    const base = stepDuration(timing.bpm());
    const swing = timing.swing();
    if (transport.nextTime < now) {
      // A pair always lasts two straight steps, regardless of swing.
      const missedPairs = Math.floor((now - transport.nextTime) / (2 * base));
      transport.nextTime += missedPairs * 2 * base;
      transport.nextStep = (transport.nextStep + missedPairs * 2) % stepCount;
    }
    while (transport.nextTime < now + .09) {
      const stepLength = swungStepDuration(base, swing, transport.nextStep);
      if (transport.nextTime >= now) {
        transport.trigger(transport.nextStep, transport.nextTime, transport.output, stepLength);
        transport.upcoming.push({ time: transport.nextTime, step: transport.nextStep });
      }
      transport.nextTime += stepLength;
      transport.nextStep = (transport.nextStep + 1) % stepCount;
    }
  }
}

function showStep(transport, step) {
  if (step === transport.playhead) return;
  for (const row of transport.pads) {
    row[transport.playhead]?.classList.remove('current');
    row[step]?.classList.add('current');
  }
  transport.playhead = step;
}

function draw() {
  for (const transport of transports) {
    const queue = transport.upcoming;
    while (queue.length && queue[0].time <= audio.currentTime) {
      showStep(transport, queue.shift().step);
    }
  }
  transportFrame = requestAnimationFrame(draw);
}

function startTransports(targets) {
  const start = audio.currentTime + .045;
  for (const transport of targets) {
    transport.output = createOutput();
    transport.nextStep = 0;
    transport.nextTime = start;
    transport.button.textContent = '■ STOP';
    transport.button.classList.add('running');
  }
  schedule();
  if (transportTimer === undefined) {
    transportTimer = setInterval(schedule, 25);
    transportFrame = requestAnimationFrame(draw);
  }
}

function stopTransports(targets = transports) {
  for (const transport of targets) {
    if (!transport.output) continue;
    const output = transport.output;
    transport.output = undefined;
    output.gain.setTargetAtTime(0, audio.currentTime, .005);
    setTimeout(() => output.disconnect(), 35);
    transport.upcoming.length = 0;
    showStep(transport, -1);
    transport.button.textContent = '▶ PLAY';
    transport.button.classList.remove('running');
  }
  if (transportTimer !== undefined && transports.every(transport => !transport.output)) {
    clearInterval(transportTimer);
    cancelAnimationFrame(transportFrame);
    transportTimer = undefined;
  }
}

for (const transport of transports) {
  transport.button.addEventListener('click', async () => {
    if (transport.output) {
      stopTransports(syncLeader ? transports : [transport]);
      return;
    }
    if (startingTransport) return;
    startingTransport = true;
    transport.status.hidden = true;
    try {
      await prepareAudio();
      if (!document.hidden) startTransports(syncLeader ? transports : [transport]);
    } catch {
      transport.status.textContent = '音声を開始できませんでした。もう一度PLAYを押してください。';
      transport.status.hidden = false;
    } finally {
      startingTransport = false;
    }
  });
}

const drumSwingInput = document.querySelector('#swing');
const samplerSwingInput = document.querySelector('#sampler-swing');
const drumSwingValue = document.querySelector('#swing-value');
const samplerSwingValue = document.querySelector('#sampler-swing-value');

function renderTiming() {
  function render(transport, input, output, swingInput, swingOutput) {
    const timing = syncLeader ?? transport;
    const follows = timing !== transport;
    input.value = timing.bpm();
    input.disabled = follows;
    output.value = `${input.value} BPM`;
    input.setAttribute('aria-valuetext', output.value);
    swingInput.value = timing.swing();
    swingInput.disabled = follows;
    swingOutput.value = `${swingInput.value}%`;
    swingInput.setAttribute('aria-valuetext', swingOutput.value);
  }
  render(sourceTransport, tempoInput, tempoValue, drumSwingInput, drumSwingValue);
  render(samplerTransport, samplerTempoInput, samplerTempoValue, samplerSwingInput, samplerSwingValue);
}

renderTiming();
tempoInput.addEventListener('input', () => {
  drumTempo = Number(tempoInput.value);
  renderTiming();
  save();
});
samplerTempoInput.addEventListener('input', () => {
  samplerTempo = Number(samplerTempoInput.value);
  renderTiming();
  saveSampler();
});
drumSwingInput.addEventListener('input', () => {
  drumSwing = drumSwingInput.valueAsNumber;
  renderTiming();
  save();
});
samplerSwingInput.addEventListener('input', () => {
  samplerSwing = samplerSwingInput.valueAsNumber;
  renderTiming();
  saveSampler();
});

const syncButtons = document.querySelectorAll('.sync-button');
for (const button of syncButtons) {
  button.addEventListener('click', () => {
    const transport = button.closest('#sampler-panel') ? samplerTransport : sourceTransport;
    syncLeader = syncLeader ? undefined : transport;
    syncButtons.forEach(control => control.setAttribute('aria-pressed', Boolean(syncLeader)));
    renderTiming();
    if (!syncLeader) {
      stopTransports(transports.filter(other => other !== transport));
    } else if (transports.some(other => other.output)) {
      stopTransports();
      startTransports(transports);
    }
  });
}

const exportPanel = document.querySelector('.export-panel');
const tabs = [...document.querySelectorAll('.sequencer-tabs [role="tab"]')];
function selectTab(selected) {
  for (const tab of tabs) {
    const active = tab === selected;
    tab.setAttribute('aria-selected', active);
    tab.tabIndex = active ? 0 : -1;
    const panel = document.getElementById(tab.getAttribute('aria-controls'));
    panel.hidden = !active;
    if (active) panel.append(exportPanel);
  }
}
tabs.forEach((tab, index) => {
  tab.addEventListener('click', () => selectTab(tab));
  tab.addEventListener('keydown', event => {
    if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return;
    event.preventDefault();
    const next = tabs[(index + (event.key === 'ArrowRight' ? 1 : tabs.length - 1)) % tabs.length];
    selectTab(next);
    next.focus();
  });
});

document.addEventListener('visibilitychange', () => {
  if (document.hidden) stopTransports();
});
window.addEventListener('pagehide', () => stopTransports());

const exportButton = document.querySelector('#export-aac');
const exportWavButton = document.querySelector('#export-wav');
const exportLoops = document.querySelector('#export-loops');
const exportScope = document.querySelector('#export-scope');
const exportProgress = document.querySelector('#export-progress');
const exportStatus = document.querySelector('#export-status');
const downloadLink = document.querySelector('#export-download');
const aacMp4 = 'audio/mp4;codecs=mp4a.40.2';
let recording;
let downloadUrl;


function reportExport(message) {
  exportStatus.textContent = message;
  exportStatus.hidden = !message;
}

function resetExportControls() {
  exportButton.disabled = false;
  exportButton.textContent = 'AACで書き出す';
  exportWavButton.disabled = false;
  exportWavButton.textContent = 'WAVで書き出す';
  exportLoops.disabled = false;
  exportScope.disabled = false;
  exportProgress.hidden = true;
}

function startExport(button) {
  const job = snapshotExport();
  recording = job;
  lockExportControls();
  button.textContent = '中止';
  button.disabled = false;
  reportExport('書き出しを準備しています…');
  job.timeout = setTimeout(() => stopRecording(job, '書き出しを開始できませんでした。もう一度お試しください。'), 8000);
  return job;
}

async function prepareExportAudio(job) {
  if (document.hidden) throw new Error('Page hidden');
  const AudioContextClass = window.AudioContext || window.webkitAudioContext;
  const context = new AudioContextClass();
  job.context = context;
  if (context.state !== 'running') await context.resume();
  if (context.state !== 'running' || document.hidden) throw new Error('Export audio unavailable');
  noise ??= createNoiseBuffer(context);
  return context;
}

async function settleExport(job) {
  if (recording !== job || job.cleaning) return;
  job.cleaning = true;
  clearTimeout(job.timeout);
  clearInterval(job.timer);
  try {
    job.capture?.port.close();
    job.capture?.disconnect();
    job.output?.disconnect();
    job.compressor?.disconnect();
    job.destination?.stream.getTracks().forEach(track => track.stop());
  } finally {
    try {
      if (job.context && job.context.state !== 'closed') await job.context.close().catch(() => {});
    } finally {
      recording = undefined;
      resetExportControls();
      if (audio && audio.state !== 'running' && transports.some(transport => transport.output)) {
        audio.resume().catch(() => {});
      }
    }
  }
}

function stopRecording(job, message) {
  if (recording !== job || job.ending || job.cleaning) return;
  clearTimeout(job.timeout);
  clearInterval(job.timer);
  job.ending = true;
  job.cancelled = Boolean(message);
  exportButton.disabled = true;
  exportWavButton.disabled = true;
  reportExport(message || 'ファイルを準備しています…');

  if (!job.recorder) {
    settleExport(job);
    return;
  }
  job.timeout = setTimeout(() => {
    if (!job.cancelled) reportExport('録音結果を受け取れませんでした。もう一度お試しください。');
    settleExport(job);
  }, 2000);
  try {
    if (job.recorder.state !== 'inactive') job.recorder.stop();
  } catch {
    if (!job.cancelled) reportExport('録音を終了できませんでした。もう一度お試しください。');
    settleExport(job);
  }
}

// A recorder selected with generic MP4 can choose another codec. Check its audio sample entry.
async function containsAac(blob) {
  const data = new DataView(await blob.arrayBuffer());
  function hasSampleEntry(start, end) {
    for (let offset = start; offset + 8 <= end;) {
      let size = data.getUint32(offset);
      let header = 8;
      const type = data.getUint32(offset + 4);
      if (size === 0) size = end - offset;
      if (size === 1) {
        if (offset + 16 > end) return false;
        size = data.getUint32(offset + 8) * 2 ** 32 + data.getUint32(offset + 12);
        header = 16;
      }
      if (!Number.isSafeInteger(size) || size < header || offset + size > end) return false;
      const content = offset + header;
      const next = offset + size;
      if (type === 0x73747364 && content + 8 <= next) {
        if (hasSampleEntry(content + 8, next)) return true;
      } else if ([0x6d6f6f76, 0x7472616b, 0x6d646961, 0x6d696e66, 0x7374626c].includes(type)) {
        if (hasSampleEntry(content, next)) return true;
      } else if (type === 0x6d703461) {
        return true;
      }
      offset = next;
    }
    return false;
  }
  return hasSampleEntry(0, data.byteLength);
}

async function finishRecording(job) {
  if (recording !== job || job.cleaning) return;
  clearTimeout(job.timeout);
  clearInterval(job.timer);

  try {
    if (job.cancelled) return;
    if (!job.ending) {
      reportExport('録音が途中で終了したため、ファイルを保存できませんでした。');
      return;
    }
    const blob = new Blob(job.chunks, { type: 'audio/mp4' });
    if (!blob.size || (job.checkCodec && !(await containsAac(blob)))) {
      reportExport('AACの音声ファイルを作成できませんでした。');
      return;
    }

    saveExportFile(blob, job, 'm4a');
  } catch {
    reportExport('音声ファイルの準備に失敗しました。');
  } finally {
    await settleExport(job);
  }
}

function scheduleExportAudio(job, start, end) {
  job.output.gain.setValueAtTime(.42, end - .012);
  job.output.gain.linearRampToValueAtTime(0, end);

  const eachStep = (bpm, swing, trigger) => {
    const base = stepDuration(bpm);
    const delay = swungStepDuration(base, swing, 0) - base;
    for (let index = 0; ; index += 1) {
      const time = start + index * base + (index % 2 ? delay : 0);
      if (time >= end - 1e-9) break;
      trigger(index % stepCount, time, swungStepDuration(base, swing, index));
    }
  };

  if (job.scope !== 'samples') {
    eachStep(job.drumBpm, job.drumSwing, (step, time, interval) => {
      instruments.forEach((instrument, track) => {
        scheduleHits(job.pattern[track][step], time, interval, hitTime => {
          strike(instrument, hitTime, job.pitches[step], job.durations[track], job.output, job.tuning, job.squareVolume);
        }, end);
      });
    });
  }
  if (job.scope !== 'drums') {
    eachStep(job.sampleBpm, job.sampleSwing, (step, time, interval) => {
      job.samples.forEach(({ sample, trim, steps, gain }, track) => {
        if (!sample) return;
        const note = track === job.samples.length - 1 ? job.samplePitches[step] : 0;
        scheduleHits(steps[step], time, interval, hitTime => {
          playSample(sample, hitTime, note, job.output, trim, gain, end);
        }, end);
      });
    });
  }
}

function exportDuration(job) {
  return job.loops * stepCount * stepDuration(job.bpm);
}

function monitorExport(job, start, end, onEnd) {
  exportProgress.value = 0;
  exportProgress.hidden = false;
  reportExport(`${job.loops}ループを書き出しています…`);
  clearTimeout(job.timeout);
  const deadline = performance.now() + (end - start) * 1000 + 3000;
  job.timer = setInterval(() => {
    const context = job.context;
    if (context.state !== 'running' || performance.now() > deadline) {
      stopRecording(job, '音声が中断されたため、書き出しを中止しました。');
      return;
    }
    exportProgress.value = Math.max(0, Math.min(1, (context.currentTime - start) / (end - start)));
    if (context.currentTime >= end) onEnd();
  }, 25);
}

function snapshotExport() {
  const drumBpm = (syncLeader ?? sourceTransport).bpm();
  const sampleBpm = (syncLeader ?? samplerTransport).bpm();
  const samplerTab = exportPanel.parentElement.id === 'sampler-panel';
  const scope = exportScope.value === 'tab' ? (samplerTab ? 'samples' : 'drums') : 'mix';
  return {
    scope,
    drumBpm, sampleBpm,
    drumSwing: (syncLeader ?? sourceTransport).swing(),
    sampleSwing: (syncLeader ?? samplerTransport).swing(),
    bpm: samplerTab ? sampleBpm : drumBpm,
    loops: Number(exportLoops.value),
    pattern: pattern.map(row => [...row]),
    pitches: [...pitches],
    durations: [...durations],
    tuning: tomTuning,
    squareVolume,
    samples: samplerTracks.map(({ sample, trim, steps }, track) => ({
      sample, trim, steps: [...steps], gain: sampleGain(track)
    })),
    samplePitches: [...samplerPitches]
  };
}

function saveExportFile(blob, job, extension) {
  if (downloadUrl) URL.revokeObjectURL(downloadUrl);
  downloadUrl = URL.createObjectURL(blob);
  downloadLink.href = downloadUrl;
  const suffix = job.scope === 'mix' ? '' : `-${job.scope}`;
  downloadLink.download = `sampling-step-sequencer${suffix}-${job.bpm}bpm-${job.loops}loops.${extension}`;
  downloadLink.textContent = `音声ファイルを保存（.${extension}）`;
  downloadLink.hidden = false;
  reportExport(`${job.loops}ループの書き出しが完了しました。`);
}

function lockExportControls() {
  exportButton.disabled = true;
  exportWavButton.disabled = true;
  exportLoops.disabled = true;
  exportScope.disabled = true;
}

exportButton.addEventListener('click', async () => {
  if (recording) {
    stopRecording(recording, '書き出しを中止しました。');
    return;
  }

  const Recorder = window.MediaRecorder;
  const mimeType = [aacMp4, 'audio/mp4'].find(type => Recorder?.isTypeSupported?.(type));
  if (!mimeType) {
    reportExport('このブラウザーではAACで書き出せません。');
    return;
  }

  const job = startExport(exportButton);
  try {
    const context = await prepareExportAudio(job);
    if (recording !== job || job.ending) return;
    job.destination = context.createMediaStreamDestination();
    job.compressor = context.createDynamicsCompressor();
    job.compressor.connect(job.destination);
    job.output = createOutput(job.compressor);
    job.recorder = new Recorder(job.destination.stream, { mimeType, audioBitsPerSecond: 128000 });
    job.chunks = [];
    job.checkCodec = mimeType !== aacMp4;

    job.recorder.addEventListener('dataavailable', event => {
      if (event.data.size) job.chunks.push(event.data);
    });
    job.recorder.addEventListener('error', () => {
      stopRecording(job, 'AACの録音中にエラーが起きました。');
    });
    job.recorder.addEventListener('stop', () => finishRecording(job), { once: true });
    job.recorder.addEventListener('start', () => {
      if (recording !== job || job.ending) return;
      try {
        if (document.hidden) {
          stopRecording(job, '画面を離れたため、書き出しを中止しました。');
          return;
        }
        const start = context.currentTime + .035;
        const end = start + exportDuration(job);
        scheduleExportAudio(job, start, end);
        monitorExport(job, start, end, () => stopRecording(job));
      } catch {
        stopRecording(job, '録音用のループを準備できませんでした。');
      }
    }, { once: true });
    job.recorder.start();
  } catch {
    stopRecording(job, 'AACの録音を開始できませんでした。');
  }
});

function wavBlob(pcm, sampleRate) {
  const header = new DataView(new ArrayBuffer(44));
  const ascii = (offset, value) => {
    for (let index = 0; index < value.length; index += 1) {
      header.setUint8(offset + index, value.charCodeAt(index));
    }
  };
  ascii(0, 'RIFF');
  header.setUint32(4, 36 + pcm.byteLength, true);
  ascii(8, 'WAVE');
  ascii(12, 'fmt ');
  header.setUint32(16, 16, true);
  header.setUint16(20, 1, true); // PCM
  header.setUint16(22, 2, true); // Stereo
  header.setUint32(24, sampleRate, true);
  header.setUint32(28, sampleRate * 4, true);
  header.setUint16(32, 4, true);
  header.setUint16(34, 16, true);
  ascii(36, 'data');
  header.setUint32(40, pcm.byteLength, true);
  return new Blob([header.buffer, pcm], { type: 'audio/wav' });
}

function finishWav(job, pcm) {
  if (recording !== job || job.ending || job.cleaning) return;
  try {
    saveExportFile(wavBlob(pcm, job.context.sampleRate), job, 'wav');
  } catch {
    reportExport('WAVファイルを作成できませんでした。');
  } finally {
    settleExport(job);
  }
}

exportWavButton.addEventListener('click', async () => {
  if (recording) {
    stopRecording(recording, '書き出しを中止しました。');
    return;
  }

  const job = startExport(exportWavButton);
  try {
    const context = await prepareExportAudio(job);
    if (recording !== job || job.ending) return;
    if (!context.audioWorklet || !window.AudioWorkletNode) {
      stopRecording(job, 'このブラウザーではWAVで書き出せません。');
      return;
    }
    await context.audioWorklet.addModule('wav-recorder.js');
    if (recording !== job || job.ending) return;
    if (document.hidden) throw new Error('Page hidden');

    const sampleRate = context.sampleRate;
    const startFrame = Math.ceil((context.currentTime + .075) * sampleRate);
    const frameCount = Math.round(exportDuration(job) * sampleRate);
    const start = startFrame / sampleRate;
    const end = (startFrame + frameCount) / sampleRate;
    job.capture = new window.AudioWorkletNode(context, 'wav-recorder', {
      channelCount: 2, channelCountMode: 'explicit', outputChannelCount: [2],
      processorOptions: { startFrame, frameCount }
    });
    job.capture.port.onmessage = event => finishWav(job, event.data);
    job.capture.onprocessorerror = () => stopRecording(job, 'WAVの録音中にエラーが起きました。');
    job.capture.connect(context.destination);
    job.compressor = context.createDynamicsCompressor();
    job.compressor.connect(job.capture);
    job.output = createOutput(job.compressor);
    scheduleExportAudio(job, start, end);

    monitorExport(job, start, end, () => {
      if (context.currentTime > end + 1) stopRecording(job, 'WAVの録音結果を受け取れませんでした。');
    });
  } catch {
    stopRecording(job, 'WAVの録音を開始できませんでした。HTTPSまたはlocalhostで開いてください。');
  }
});

function cancelExportWhenHidden() {
  if (recording && !recording.ending) {
    stopRecording(recording, '画面を離れたため、書き出しを中止しました。');
  }
}

document.addEventListener('visibilitychange', () => {
  if (document.hidden) cancelExportWhenHidden();
});
window.addEventListener('pagehide', cancelExportWhenHidden);


const maxRecordSeconds = 4;
const maxFileBytes = 20 * 1024 * 1024;
const maxSampleSeconds = 30;
let activeMicrophone;

function setCaptureAudioSession(...types) {
  const session = navigator.audioSession;
  if (!session) return;
  try {
    for (const type of types) session.type = type;
  } catch {
    // Audio session changes are optional for recording and playback.
  }
}

function releaseMicrophone(stream) {
  stream?.getTracks().forEach(track => track.stop());
  // Ask Safari to refresh the output route after leaving microphone capture.
  setCaptureAudioSession('playback', 'auto');
}

function sampleStorage(mode, operation) {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open('sampling-step-sequencer', 1);
    request.onupgradeneeded = () => request.result.createObjectStore('samples');
    request.onerror = () => reject(request.error);
    request.onblocked = () => reject(new Error('Sample storage unavailable'));
    request.onsuccess = () => {
      const db = request.result;
      try {
        const transaction = db.transaction('samples', mode);
        const result = operation(transaction.objectStore('samples'));
        transaction.oncomplete = () => { db.close(); resolve(result.result); };
        transaction.onabort = () => { db.close(); reject(transaction.error); };
      } catch (error) {
        db.close();
        reject(error);
      }
    };
  });
}

function findSampleOnset(buffer) {
  const windowSize = Math.max(1, Math.round(buffer.sampleRate * .005));
  const levels = new Float32Array(Math.ceil(buffer.length / windowSize));
  let peak = 0;
  const channels = Array.from({ length: buffer.numberOfChannels }, (_, channel) => buffer.getChannelData(channel));
  for (const samples of channels) {
    for (let frame = 0; frame < levels.length; frame += 1) {
      const start = frame * windowSize;
      const end = Math.min(start + windowSize, samples.length);
      let energy = 0;
      for (let index = start; index < end; index += 1) energy += samples[index] ** 2;
      levels[frame] = Math.max(levels[frame], Math.sqrt(energy / (end - start)));
      peak = Math.max(peak, levels[frame]);
    }
  }
  if (peak < .00001) return 0;

  // Use quiet frames near the start to estimate the room noise.
  const firstFrames = levels.slice(0, 50).sort();
  const noiseFloor = firstFrames[Math.floor(firstFrames.length * .2)];
  const threshold = Math.max(peak * .035, Math.min(noiseFloor * 3, peak * .25));
  for (let frame = 0; frame < levels.length; frame += 1) {
    const level = levels[frame];
    const next = levels[frame + 1] ?? 0;
    const afterNext = levels[frame + 2] ?? 0;
    if (level >= threshold && (level >= threshold * 3 || next >= threshold || afterNext >= threshold)) {
      const start = frame * windowSize;
      const end = Math.min(start + windowSize, buffer.length);
      let onset = start;
      while (onset < end && channels.every(samples => Math.abs(samples[onset]) < threshold)) {
        onset += 1;
      }
      const leadIn = Math.round(buffer.sampleRate * .0005);
      return Math.max(0, onset - leadIn) / buffer.sampleRate;
    }
  }
  return 0;
}

function sampleNormalizationGain(buffer) {
  let peak = 0;
  for (let channel = 0; channel < buffer.numberOfChannels; channel += 1) {
    for (const value of buffer.getChannelData(channel)) {
      peak = Math.max(peak, Math.abs(value));
    }
  }
  return peak > .0001 ? Math.min(16, .85 / peak) : 1;
}

async function decodeSample(entry) {
  if (!entry.blob.size || entry.blob.size > maxFileBytes) {
    throw new Error('20 MB以下の音声ファイルを選んでください。');
  }
  let buffer;
  try {
    buffer = await getAudioContext().decodeAudioData(await entry.blob.arrayBuffer());
  } catch {
    throw new Error('この音声を読み込めませんでした。WAV、MP3、M4Aなどをお試しください。');
  }
  if (buffer.duration > maxSampleSeconds) throw new Error('30秒以下の音声を選んでください。');
  return { name: entry.name, buffer, onset: findSampleOnset(buffer), normalizationGain: sampleNormalizationGain(buffer) };
}

function mountSampleControls(slot, persist) {
  const control = document.querySelector('#sample-controls').content.firstElementChild.cloneNode(true);
  slot.container.append(control);
  const sampleFile = control.querySelector('.sample-file');
  const sampleRecord = control.querySelector('.sample-record');
  const sampleRemove = control.querySelector('.sample-remove');
  const sampleTrimButton = control.querySelector('.sample-trim');
  const sampleInfo = control.querySelector('.sample-info');
  const sampleStatus = control.querySelector('.sample-status');
  let sampleBusy = false;
  let sampleRevision = 0;
  let mic;
  slot.report = reportSample;

  function reportSample(message) {
    sampleStatus.textContent = message;
    sampleStatus.hidden = !message;
  }

  function renderSample() {
    const skipped = slot.trim && slot.sample?.onset > 0 ? ` · 先頭 ${slot.sample.onset.toFixed(2)} 秒をスキップ` : '';
    sampleInfo.textContent = slot.sample
      ? `${slot.sample.name} · ${slot.sample.buffer.duration.toFixed(2)} 秒${skipped}`
      : 'サンプル未設定';
    sampleTrimButton.setAttribute('aria-pressed', slot.trim);
    sampleRemove.hidden = !slot.sample;
    sampleRemove.disabled = sampleBusy;
    sampleFile.disabled = sampleBusy;
    const recordingMic = mic?.recorder.state === 'recording';
    sampleRecord.disabled = sampleBusy && !recordingMic;
    sampleRecord.classList.toggle('recording', recordingMic);
    sampleRecord.textContent = recordingMic ? '■ 録音停止' : '● 録音';
  }
  sampleFile.id = `sample-file-${slot.key}`;
  control.querySelector('.sample-file-label').htmlFor = sampleFile.id;

  async function loadSample(entry) {
    const decoded = await decodeSample(entry);
    sampleRevision += 1;
    slot.sample = decoded;
    renderSample();
    try {
      await sampleStorage('readwrite', store => store.put(entry, slot.key));
      reportSample('サンプルをセットしました。');
    } catch {
      reportSample('サンプルをセットしました。このブラウザーでは再読み込み後の復元ができません。');
    }
  }

  async function restoreSample() {
    const revision = sampleRevision;
    try {
      const entry = await sampleStorage('readonly', store => store.get(slot.key));
      if (!entry) return;
      const decoded = await decodeSample(entry);
      if (revision !== sampleRevision) return;
      slot.sample = decoded;
      renderSample();
    } catch {
      // Browsers can restrict persistence when opening a local file.
    }
  }

  sampleFile.addEventListener('change', async () => {
    const file = sampleFile.files[0];
    sampleFile.value = '';
    if (!file || sampleBusy) return;
    sampleBusy = true;
    renderSample();
    reportSample('音声を読み込んでいます…');
    try {
      await loadSample({ name: file.name, blob: file });
    } catch (error) {
      reportSample(error.message);
    } finally {
      sampleBusy = false;
      renderSample();
    }
  });

  sampleTrimButton.addEventListener('click', () => {
    slot.trim = !slot.trim;
    renderSample();
    persist();
  });

  sampleRemove.addEventListener('click', async () => {
    if (sampleBusy) return;
    sampleBusy = true;
    sampleRevision += 1;
    slot.sample = undefined;
    renderSample();
    try {
      await sampleStorage('readwrite', store => store.delete(slot.key));
      reportSample('サンプルをクリアしました。');
    } catch {
      reportSample('この画面ではクリアしました。保存済みの音声を消去できませんでした。');
    } finally {
      sampleBusy = false;
      renderSample();
    }
  });

  function stopMicrophone(session, cancelled = false) {
    if (mic !== session) return;
    session.cancelled ||= cancelled;
    clearTimeout(session.timer);
    if (session.recorder.state !== 'inactive') session.recorder.stop();
    if (cancelled) session.stream.getTracks().forEach(track => track.stop());
    renderSample();
  }

  sampleRecord.addEventListener('click', async () => {
    if (mic?.recorder.state === 'recording') {
      stopMicrophone(mic);
      return;
    }
    if (sampleBusy) return;
    if (activeMicrophone && activeMicrophone !== slot) {
      reportSample('別のトラックで録音中です。');
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) {
      reportSample('この画面ではマイク録音を使えません。音声ファイルの読み込みは利用できます。');
      return;
    }

    sampleBusy = true;
    renderSample();
    activeMicrophone = slot;
    reportSample('マイクの許可を待っています…');
    let stream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      setCaptureAudioSession('play-and-record');
      if (document.hidden) throw new Error('Page hidden');
      const recorder = new window.MediaRecorder(stream);
      const session = { recorder, stream, chunks: [], cancelled: false };
      mic = session;
      recorder.addEventListener('dataavailable', event => {
        if (event.data.size) session.chunks.push(event.data);
      });
      recorder.addEventListener('error', () => {
        reportSample('マイク録音が中断されました。');
        stopMicrophone(session, true);
      });
      recorder.addEventListener('stop', async () => {
        clearTimeout(session.timer);
        releaseMicrophone(stream);
        mic = undefined;
        activeMicrophone = undefined;
        try {
          if (!session.cancelled) {
            const blob = new Blob(session.chunks, { type: recorder.mimeType || session.chunks[0]?.type });
            await loadSample({ name: 'マイク録音', blob });
          }
        } catch (error) {
          reportSample(error.message);
        } finally {
          sampleBusy = false;
          renderSample();
        }
      }, { once: true });
      recorder.start();
      session.timer = setTimeout(() => stopMicrophone(session), maxRecordSeconds * 1000);
      renderSample();
      reportSample(`録音中（最大${maxRecordSeconds}秒）`);
    } catch {
      releaseMicrophone(stream);
      mic = undefined;
      activeMicrophone = undefined;
      sampleBusy = false;
      renderSample();
      reportSample('マイクを使えませんでした。ブラウザーのマイク許可を確認するか、音声ファイルを読み込んでください。');
    }
  });

  slot.cancelMic = () => {
    if (!mic) return;
    reportSample('画面を離れたため、マイク録音を中止しました。');
    stopMicrophone(mic, true);
  };
  renderSample();
  if (!manualPreview) restoreSample();
}

samplerTracks.forEach(slot => mountSampleControls(slot, saveSampler));
function cancelMicWhenHidden() {
  activeMicrophone?.cancelMic();
}
window.addEventListener('pagehide', cancelMicWhenHidden);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) cancelMicWhenHidden();
});


if (manualPreview) {
  const instrument = document.querySelector('main');
  instrument.inert = true;
  const previewStyle = document.createElement('style');
  previewStyle.textContent = '[hidden] { display: none !important; }';
  document.head.append(previewStyle);
  const sampler = manualSection === 'samples';
  selectTab(document.querySelector(sampler ? '#sampler-tab' : '#source-tab'));
  const panel = document.querySelector(sampler ? '#sampler-panel' : '#source-panel');
  const transportOnly = manualSection === 'play';
  if (!transportOnly) {
    instrument.querySelector('header').hidden = true;
    instrument.querySelector('.sequencer-tabs').hidden = true;
  }
  panel.querySelector('.transport').hidden = !transportOnly;
  panel.querySelector('.track-list').hidden = manualSection === 'export';
  panel.querySelector('.actions').hidden = manualSection !== 'play';
  exportPanel.hidden = manualSection !== 'export';

  const tracks = [...panel.querySelectorAll('.track')];
  const visibleTracks = {
    play: [0],
    drums: [3, 5],
    samples: [3]
  };
  tracks.forEach((track, index) => {
    if (!visibleTracks[manualSection]?.includes(index)) track.hidden = true;
  });

  const reportHeight = () => {
    window.parent.postMessage({ sequencerManualHeight: Math.ceil(instrument.getBoundingClientRect().bottom) }, '*');
  };
  if (typeof ResizeObserver === 'function') new ResizeObserver(reportHeight).observe(instrument);
  window.addEventListener('resize', reportHeight);
  reportHeight();
}
