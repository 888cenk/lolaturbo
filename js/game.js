'use strict';
/* AETHER CLASH - 1 player vs bot test build
   Controls: A/D move, W jump, S block, J Skill 1, K Skill 2 (Turbo), L Skill 3, P pause */
const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const W = 1280, H = 720, GROUND = 642;

/* ---------------- PNG sprite assets (characters + skill effects) ---------------- */
const IMG = {};
function loadImg(key, src) { const i = new Image(); i.src = src; IMG[key] = i; }
['idle','walk1','walk2','jump','block','punch','cast','dash','hurt','basic_guard','basic_return','basic_full','basic_full2','basic_l_guard','basic_l_full','basic_l_hook','basic_l_return','run1','run2','run3','run4','run5'].forEach(n => loadImg('girl_' + n, 'assets/sprites/girl_' + n + '.webp'));
['idle','walk1','walk2','swipe','charge','slam_up','slam_down','block','hurt','run1','run2','run3'].forEach(n => loadImg('bear_' + n, 'assets/sprites/bear_' + n + '.webp'));
['idle','angry','crouch','fly','spin','impact','dizzy','return'].forEach(n => loadImg('frog_' + n, 'assets/sprites/frog_' + n + '.webp'));
['raccoon','parrot','monkey'].forEach(n => loadImg('partner_' + n, 'assets/sprites/partner_' + n + '.webp'));
['botbear_cutin','bottiger_cutin','botgorilla_cutin'].forEach(n => loadImg(n, 'assets/sprites/' + n + '.webp'));
['slash','shield','hit','frog_impact','orb','dash_wave','slam','ko','circle','gold_burst','pillar','gold_slash','ring','sparkle','bolt','star','fire'].forEach(n => loadImg('fx_' + n, 'assets/effects/' + n + '.webp'));
loadImg('stage_temple', 'assets/stage-temple.webp');
loadImg('stage_arena', 'assets/menu-bg.webp');
loadImg('stage_colosseum', 'assets/stage-colosseum.webp');
['idle','walk1','walk2','jump','block','basic','heavy','dash','hurt','basic_l_guard','basic_l_full','basic_l_hook','basic_l_return'].forEach(n => { loadImg('l2_' + n, 'assets/sprites/l2_' + n + '.webp'); loadImg('l3_' + n, 'assets/sprites/l3_' + n + '.webp'); });
['kick_v1','kick_v2','kick_v3','airkick_v1'].forEach(n => loadImg(n, 'assets/sprites/' + n + '.webp'));
['idle','walk1','walk2','swipe','charge','slam','block','hurt','roar'].forEach(n => loadImg('tig_' + n, 'assets/sprites/tig_' + n + '.webp'));
['idle','walk1','walk2','swipe','charge','slam_up','slam_down','block','hurt'].forEach(n => loadImg('gor_' + n, 'assets/sprites/gor_' + n + '.webp'));
loadImg('girl_cutin2', 'assets/sprites/girl_cutin2.webp');

/* ---------------- Settings ---------------- */
const SET_KEY = 'aetherClashSettings';
let settings = { master: 80, music: 40, sfx: 80, diff: 'normal', time: 99, rounds: 2, hpbar: 'normal' };
try { const s = JSON.parse(localStorage.getItem(SET_KEY)); if (s) settings = Object.assign(settings, s); } catch (e) {}
if (settings.hpbar === 'extra') settings.hpbar = 'thick';
function saveSettings() { try { localStorage.setItem(SET_KEY, JSON.stringify(settings)); } catch (e) {} }

const DIFF = {
  easy:   { react: 0.55, aggro: 0.28, block: 0.08, dmg: 0.6,  speed: 185, hp: 90,  skillUse: 0,    partnerChance: 0.2, skill2Use: 0,    ultiUse: 0 },
  normal: { react: 0.30, aggro: 0.55, block: 0.26, dmg: 1.0,  speed: 245, hp: 110, skillUse: 0.4,  partnerChance: 0.5, skill2Use: 0.3,  ultiUse: 0.45 },
  hard:   { react: 0.11, aggro: 0.88, block: 0.50, dmg: 1.25, speed: 300, hp: 125, skillUse: 0.85, partnerChance: 0.85, skill2Use: 0.65, ultiUse: 1 }
};

/* ---------------- Audio (synth, no files) ---------------- */
let AC = null, musicTimer = null;
function audio() { if (!AC) { try { AC = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) {} } return AC; }
function tone(freq, dur, type, vol, slideTo, delay) {
  const ac = audio(); if (!ac) return;
  const t0 = ac.currentTime + (delay || 0);
  const o = ac.createOscillator(), g = ac.createGain();
  o.type = type || 'square'; o.frequency.setValueAtTime(freq, t0);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
  g.gain.setValueAtTime((vol || 0.15) * (settings.master / 100) * (settings.sfx / 100), t0);
  g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
  o.connect(g); g.connect(ac.destination); o.start(t0); o.stop(t0 + dur);
}
function whoosh(dur, vol, f0, f1) {
  const ac = audio(); if (!ac) return;
  const t0 = ac.currentTime;
  const len = Math.max(1, Math.floor(ac.sampleRate * dur)), buf = ac.createBuffer(1, len, ac.sampleRate), d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  const src = ac.createBufferSource(); src.buffer = buf;
  const bp = ac.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 1.1;
  bp.frequency.setValueAtTime(f0, t0); bp.frequency.exponentialRampToValueAtTime(Math.max(40, f1), t0 + dur);
  const g = ac.createGain(), v = Math.max(0.002, (vol || 0.3) * (settings.master / 100) * (settings.sfx / 100));
  g.gain.setValueAtTime(0.001, t0); g.gain.exponentialRampToValueAtTime(v, t0 + dur * 0.3); g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
  src.connect(bp); bp.connect(g); g.connect(ac.destination); src.start(t0); src.stop(t0 + dur);
}
function thump(vol, f0, f1, dur) {
  const ac = audio(); if (!ac) return;
  const o = ac.createOscillator(), g = ac.createGain();
  o.type = 'sine'; o.frequency.setValueAtTime(f0, ac.currentTime);
  o.frequency.exponentialRampToValueAtTime(Math.max(30, f1), ac.currentTime + dur);
  g.gain.setValueAtTime((vol || 0.5) * (settings.master / 100) * (settings.sfx / 100), ac.currentTime);
  g.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + dur);
  o.connect(g); g.connect(ac.destination); o.start(); o.stop(ac.currentTime + dur);
}
function noiseHit(dur, vol) {
  const ac = audio(); if (!ac) return;
  const len = Math.floor(ac.sampleRate * dur), buf = ac.createBuffer(1, len, ac.sampleRate), d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ac.createBufferSource(); src.buffer = buf;
  const g = ac.createGain(); g.gain.value = (vol || 0.3) * (settings.master / 100) * (settings.sfx / 100);
  src.connect(g); g.connect(ac.destination); src.start();
}
function sfx(name) {
  if (name === 'hit') { thump(0.55, 190, 55, 0.14); noiseHit(0.07, 0.35); tone(220, 0.06, 'square', 0.10, 90); }
  if (name === 'hitkick') { thump(0.7, 150, 45, 0.18); noiseHit(0.10, 0.4); }
  if (name === 'heavy') { thump(0.9, 110, 36, 0.28); noiseHit(0.2, 0.5); whoosh(0.2, 0.2, 300, 90); }
  if (name === 'block') { tone(640, 0.07, 'square', 0.16, 480); tone(920, 0.05, 'square', 0.10, 700, 0.02); noiseHit(0.04, 0.12); }
  if (name === 'swing') whoosh(0.13, 0.32, 1000, 320);
  if (name === 'swing2') whoosh(0.17, 0.36, 620, 180);
  if (name === 'slash') { whoosh(0.11, 0.3, 1800, 500); tone(1200, 0.08, 'sawtooth', 0.05, 300); }
  if (name === 'frog') { tone(150, 0.14, 'square', 0.22, 430); tone(120, 0.12, 'square', 0.18, 360, 0.09); }
  if (name === 'blink') { tone(1700, 0.16, 'sine', 0.16, 240); whoosh(0.14, 0.18, 2400, 500); }
  if (name === 'jump') whoosh(0.16, 0.14, 400, 1200);
  if (name === 'ulti') { tone(180, 0.55, 'sawtooth', 0.16, 1500); tone(90, 0.55, 'square', 0.10, 720); whoosh(0.5, 0.16, 300, 2400); }
  if (name === 'roar') { tone(95, 0.4, 'sawtooth', 0.3, 55); noiseHit(0.3, 0.25); thump(0.3, 90, 50, 0.35); }
  if (name === 'burst') { thump(0.7, 160, 40, 0.3); noiseHit(0.3, 0.45); tone(200, 0.25, 'sawtooth', 0.14, 800); }
  if (name === 'ko') { tone(400, 0.7, 'square', 0.26, 40); noiseHit(0.5, 0.4); thump(0.8, 130, 34, 0.5); }
}
/* ---------------- Announcer voice ---------------- */
const VOICES = {};
function voice(name) {
  try {
    if (!VOICES[name]) VOICES[name] = new Audio('assets/audio/' + name + '.mp3');
    const a = VOICES[name];
    a.volume = Math.min(1, (settings.master / 100) * (settings.sfx / 100));
    a.currentTime = 0; const pr = a.play(); if (pr && pr.catch) pr.catch(() => {});
  } catch (e) {}
}
const ANN_VOICE = { 'ROUND 1': 'round1', 'ROUND 2': 'round2', 'ROUND 3': 'round3', 'FIGHT!': 'fight', 'K.O.!': 'ko', 'TIME UP': 'timeup' };
function startMusic() {
  stopMusic();
  if (settings.music <= 0) return;
  const notes = [110, 130.8, 98, 146.8];
  let i = 0;
  musicTimer = setInterval(() => {
    const ac = audio(); if (!ac) return;
    const o = ac.createOscillator(), g = ac.createGain();
    o.type = 'triangle'; o.frequency.value = notes[i % notes.length]; i++;
    g.gain.value = 0.12 * (settings.master / 100) * (settings.music / 100);
    g.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + 1.6);
    o.connect(g); g.connect(ac.destination); o.start(); o.stop(ac.currentTime + 1.6);
  }, 1700);
}
function stopMusic() { if (musicTimer) { clearInterval(musicTimer); musicTimer = null; } }

/* ---------------- Fighters ---------------- */
function baseFighter(x, face, hp) {
  return { x, y: GROUND, vx: 0, vy: 0, face, hp, maxHp: hp, ghost: hp, meter: 0, meterAction: 0, grantedFor: -1, vicGrantedFor: -1,
    state: 'idle', t: 0, attack: null, hasHit: false, flash: 0, stun: 0, blocking: false,
    walk: 0, animT: 0, basicAlt: false, basicStep: 0, chainLeft: 0, chainIdx: 0, volleyT: 0, char: null, atkKey: null, chainJ: false, chainL: false, basicChain: false, chainSkill: false, launched: false, flat: 0, flatPending: false, dizzy: 0, cd: { basic: 0, j: 0, k: 0, l: 0, blink: 0, swipe: 0, charge: 0, slam: 0, skill: 0, skill2: 0, ulti: 0 }, radius: 42, dead: false };
}
let P = null, B = null;
const frog = { mode: 'sit', x: 0, y: GROUND, t: 0, dur: 0.45, fromX: 0, fromY: GROUND, toX: 0, hasHit: false, hopCd: 0, squash: 0 };

const ATK = {
  basic: { name: 'Basic Jab', startup: 0.06, active: 0.11, recovery: 0.13, dmg: 2, range: 100, knock: 110, stunT: 0.22, hitstop: 0.04, fx: 'hit', fxSize: 150 },
  basicL: { name: 'Left Jab', startup: 0.04, active: 0.10, recovery: 0.15, dmg: 2, range: 100, knock: 110, stunT: 0.22, hitstop: 0.04, fx: 'hit', fxSize: 150 },
  basicKick: { name: 'Slam Kick', startup: 0.08, active: 0.14, recovery: 0.26, dmg: 4, range: 108, knock: 260, stunT: 0.50, hitstop: 0.06, fx: 'hit', fxSize: 190, slamGround: true, poseKey: 'kick' },
  airBasic: { name: 'Flying Kick', startup: 0.05, active: 0.14, recovery: 0.16, dmg: 3, range: 105, knock: 200, stunT: 0.30, hitstop: 0.05, fx: 'hit', fxSize: 170, juggle: true, poseKey: 'airkick' },
  j: { name: 'Aether Rush', startup: 0.07, active: 0.12, recovery: 0.17, dmg: 4,  range: 108, knock: 150, stunT: 0.30, hitstop: 0.055, fx: 'gold_slash', fxSize: 250, dash: 360 },
  j2: { name: 'Aether Rush 2', startup: 0.06, active: 0.1, recovery: 0.14, dmg: 4, range: 112, knock: 180, stunT: 0.26, hitstop: 0.06, fx: 'gold_slash', fxSize: 240, dash: 300 },
  j3: { name: 'Aether Rush 3', startup: 0.06, active: 0.11, recovery: 0.15, dmg: 4, range: 112, knock: 210, stunT: 0.34, hitstop: 0.07, fx: 'bolt', fxSize: 240, launchSmall: true, dash: 300 },
  j4: { name: 'Aether Rush Kick', startup: 0.07, active: 0.12, recovery: 0.18, dmg: 3, range: 125, knock: 200, stunT: 0.50, hitstop: 0.07, fx: 'hit', fxSize: 240, launchMid: true, poseKey: 'kick', dash: 300 },
  j5: { name: 'Air Rave', startup: 0.05, active: 0.13, recovery: 0.16, dmg: 3, range: 125, knock: 40, stunT: 0.50, hitstop: 0.05, fx: 'gold_slash', fxSize: 230, juggle: true, rise: 720, dash: 380 },
  j6: { name: 'Air Rave Slam', startup: 0.06, active: 0.14, recovery: 0.30, dmg: 5, range: 135, knock: 100, stunT: 0.50, hitstop: 0.08, fx: 'star', fxSize: 290, juggle: true, slamDown: true, dash: 300 },
  l: { name: 'Aether Burst', startup: 0.20, active: 0.24, recovery: 0.34, dmg: 5, range: 175, knock: 240, stunT: 0.50, hitstop: 0.10, cost: 30, fx: 'star', fxSize: 300, launchSmall: true },
  l2: { name: 'Aether Burst 2', startup: 0.08, active: 0.16, recovery: 0.26, dmg: 6, range: 130, knock: 60, stunT: 0.60, hitstop: 0.08, fx: 'bolt', fxSize: 300, launchBig: true, rise: 800 },
  l3: { name: 'Aether Burst 3', startup: 0.06, active: 0.14, recovery: 0.40, dmg: 0, range: 130, knock: 0, stunT: 0.30, hitstop: 0.05, fx: 'star', fxSize: 240, noHit: true, frogFinish: true },
  swipe: { name: 'Swipe', startup: 0.24, active: 0.16, recovery: 0.38, dmg: 5,  range: 122, knock: 160, stunT: 0.30, hitstop: 0.055, fx: 'hit' },
  charge:{ name: 'Charge', startup: 0.38, active: 0.42, recovery: 0.50, dmg: 8, range: 105, knock: 300, stunT: 0.42, hitstop: 0.09, fx: 'hit' },
  slam:  { name: 'Ground Slam', startup: 0.46, active: 0.18, recovery: 0.60, dmg: 10, range: 165, knock: 240, stunT: 0.50, hitstop: 0.12, fx: 'hit', fxSize: 250 },
  cJ: { name: 'Crimson Cyclone', startup: 0.07, active: 0.11, recovery: 0.16, dmg: 4,  range: 110, knock: 170, stunT: 0.30, hitstop: 0.06, fx: 'gold_burst', fxSize: 240, dash: 300 },
  cJ2: { name: 'Crimson Cyclone 2', startup: 0.05, active: 0.09, recovery: 0.12, dmg: 4, range: 112, knock: 180, stunT: 0.28, hitstop: 0.06, fx: 'gold_burst', fxSize: 230, dash: 300 },
  cJ4: { name: 'Crimson Rush Kick', startup: 0.07, active: 0.12, recovery: 0.18, dmg: 3, range: 125, knock: 200, stunT: 0.50, hitstop: 0.07, fx: 'hit', fxSize: 240, launchMid: true, poseKey: 'kick', dash: 300 },
  cJ5: { name: 'Crimson Air Rave', startup: 0.05, active: 0.13, recovery: 0.16, dmg: 3, range: 125, knock: 40, stunT: 0.50, hitstop: 0.05, fx: 'gold_burst', fxSize: 230, juggle: true, rise: 720, dash: 380 },
  cJ6: { name: 'Crimson Air Slam', startup: 0.06, active: 0.14, recovery: 0.30, dmg: 5, range: 135, knock: 100, stunT: 0.50, hitstop: 0.08, fx: 'gold_burst', fxSize: 290, juggle: true, slamDown: true, dash: 300 },
  fJ: { name: 'Frost Dash', startup: 0.06, active: 0.11, recovery: 0.16, dmg: 4,  range: 115, knock: 190, stunT: 0.32, hitstop: 0.06, fx: 'gold_slash', fxSize: 240, dash: 430 },
  fJ2: { name: 'Frost Dash 2', startup: 0.05, active: 0.09, recovery: 0.12, dmg: 4, range: 112, knock: 180, stunT: 0.26, hitstop: 0.06, fx: 'gold_slash', fxSize: 230, dash: 300 },
  fJ4: { name: 'Frost Rush Kick', startup: 0.07, active: 0.12, recovery: 0.18, dmg: 3, range: 125, knock: 200, stunT: 0.50, hitstop: 0.07, fx: 'hit', fxSize: 240, launchMid: true, poseKey: 'kick', dash: 300 },
  fJ5: { name: 'Frost Air Rave', startup: 0.05, active: 0.13, recovery: 0.16, dmg: 3, range: 125, knock: 40, stunT: 0.50, hitstop: 0.05, fx: 'gold_slash', fxSize: 230, juggle: true, rise: 720, dash: 380 },
  fJ6: { name: 'Frost Air Slam', startup: 0.06, active: 0.14, recovery: 0.30, dmg: 5, range: 135, knock: 100, stunT: 0.50, hitstop: 0.08, fx: 'star', fxSize: 290, juggle: true, slamDown: true, dash: 300 },
  cL: { name: 'Crimson Nova', startup: 0.20, active: 0.24, recovery: 0.34, dmg: 5, range: 175, knock: 240, stunT: 0.50, hitstop: 0.10, cost: 30, fx: 'gold_burst', fxSize: 300, launchSmall: true },
  cL2: { name: 'Crimson Nova 2', startup: 0.08, active: 0.16, recovery: 0.26, dmg: 6, range: 130, knock: 60, stunT: 0.60, hitstop: 0.08, fx: 'bolt', fxSize: 300, launchBig: true, rise: 800 },
  cL3: { name: 'Crimson Nova 3', startup: 0.06, active: 0.14, recovery: 0.40, dmg: 0, range: 130, knock: 0, stunT: 0.30, hitstop: 0.05, fx: 'star', fxSize: 240, noHit: true, frogFinish: true },
  fL: { name: 'Starlight Burst', startup: 0.20, active: 0.24, recovery: 0.34, dmg: 5, range: 175, knock: 240, stunT: 0.50, hitstop: 0.10, cost: 30, fx: 'star', fxSize: 300, launchSmall: true },
  fL2: { name: 'Starlight Burst 2', startup: 0.08, active: 0.16, recovery: 0.26, dmg: 6, range: 130, knock: 60, stunT: 0.60, hitstop: 0.08, fx: 'bolt', fxSize: 300, launchBig: true, rise: 800 },
  fL3: { name: 'Starlight Burst 3', startup: 0.06, active: 0.14, recovery: 0.40, dmg: 0, range: 130, knock: 0, stunT: 0.30, hitstop: 0.05, fx: 'star', fxSize: 240, noHit: true, frogFinish: true },
  tSwipe: { name: 'Claw Swipe', startup: 0.20, active: 0.15, recovery: 0.32, dmg: 5,  range: 120, knock: 170, stunT: 0.30, hitstop: 0.055, fx: 'hit', fxSize: 190 },
  tCharge:{ name: 'Pounce', startup: 0.34, active: 0.40, recovery: 0.46, dmg: 8, range: 105, knock: 280, stunT: 0.40, hitstop: 0.09, fx: 'hit', fxSize: 210 },
  tSlam:  { name: 'Maul', startup: 0.38, active: 0.18, recovery: 0.52, dmg: 9, range: 150, knock: 240, stunT: 0.46, hitstop: 0.11, fx: 'hit', fxSize: 240 },
  gSwipe: { name: 'Backhand', startup: 0.26, active: 0.16, recovery: 0.40, dmg: 6,  range: 118, knock: 200, stunT: 0.34, hitstop: 0.06, fx: 'hit', fxSize: 200 },
  gCharge:{ name: 'Knuckle Charge', startup: 0.42, active: 0.40, recovery: 0.52, dmg: 9, range: 105, knock: 320, stunT: 0.44, hitstop: 0.10, fx: 'hit', fxSize: 220 },
  gSlam:  { name: 'Ground Smash', startup: 0.50, active: 0.18, recovery: 0.64, dmg: 11, range: 170, knock: 260, stunT: 0.52, hitstop: 0.13, fx: 'hit', fxSize: 260 }
};

/* ---------------- Characters ---------------- */
let selChar = 'lola', selBot = 'bear', selMap = 'temple';
const CHARS = {
  lola: { name: 'LOLATURBO', hasFrog: true, drawH: 372, aspect: 560 / 520, runDur: 0.085, fxY: 200, cutin: 'girl_cutin2', ultiName: 'AETHER BURST', chainDefs: [ATK.j2, ATK.j3, ATK.j4, ATK.j5, ATK.j6], frogStyle: 'deluxe',
    poses: { idle: 'girl_idle', run: ['girl_run1', 'girl_run2', 'girl_run3', 'girl_run4', 'girl_run5'], jump: 'girl_jump', block: 'girl_block', hurt: 'girl_hurt', cast: 'girl_cast', kick: 'kick_v1', airKick: 'airkick_v1',
      basic: { startup: 'girl_basic_guard', active: ['girl_basic_full', 'girl_basic_full2'], activeL: ['girl_basic_l_full', 'girl_basic_l_hook'], recovery: 'girl_basic_return', recoveryL: 'girl_basic_l_return' }, j: 'girl_punch', k: 'girl_cast', l: 'girl_dash' },
    skills: { basic: ATK.basic, j: ATK.j, k: null, l: ATK.l }, ultiDefs: [ATK.l2, ATK.l3],
    skillNames: { basic: 'Jab / Kick Combo', j: 'Aether Rush', k: 'Giant Turbo Crush', l: 'Aether Burst' },
    icons: { basic: 'girl_basic_full.webp', j: 'girl_punch.webp', k: 'frog_fly.webp', l: 'girl_dash.webp' } },
  lola2: { name: 'LOLATURBO CRIMSON', hasFrog: true, drawH: 372, aspect: 560 / 520, runDur: 0.13, fxY: 200, cutin: 'girl_cutin2', ultiName: 'CRIMSON NOVA', chainDefs: [ATK.cJ2, ATK.cJ2, ATK.cJ4, ATK.cJ5, ATK.cJ6], frogStyle: 'meteor',
    poses: { idle: 'l2_idle', run: ['l2_walk1', 'l2_walk2'], jump: 'l2_jump', block: 'l2_block', hurt: 'l2_hurt', cast: 'l2_heavy', kick: 'kick_v2', airKick: 'kick_v2',
      basic: { startup: 'l2_idle', active: ['l2_basic'], activeL: ['l2_basic_l_full', 'l2_basic_l_hook'], recovery: 'l2_idle', recoveryL: 'l2_basic_l_return' }, j: 'l2_heavy', k: 'l2_heavy', l: 'l2_dash' },
    skills: { basic: ATK.basic, j: ATK.cJ, k: null, l: ATK.cL }, ultiDefs: [ATK.cL2, ATK.cL3],
    skillNames: { basic: 'Jab / Kick Combo', j: 'Crimson Cyclone', k: 'Giant Turbo Crush', l: 'Crimson Nova' },
    icons: { basic: 'l2_basic.webp', j: 'l2_heavy.webp', k: 'frog_fly.webp', l: 'l2_dash.webp' } },
  lola3: { name: 'LOLATURBO AZURE', hasFrog: true, drawH: 372, aspect: 560 / 520, runDur: 0.13, fxY: 200, cutin: 'girl_cutin2', ultiName: 'STARLIGHT BURST', chainDefs: [ATK.fJ2, ATK.fJ4, ATK.fJ5, ATK.fJ6], frogStyle: 'triple',
    poses: { idle: 'l3_idle', run: ['l3_walk1', 'l3_walk2'], jump: 'l3_jump', block: 'l3_block', hurt: 'l3_hurt', cast: 'l3_heavy', kick: 'kick_v3', airKick: 'kick_v3',
      basic: { startup: 'l3_idle', active: ['l3_basic'], activeL: ['l3_basic_l_full', 'l3_basic_l_hook'], recovery: 'l3_idle', recoveryL: 'l3_basic_l_return' }, j: 'l3_heavy', k: 'l3_heavy', l: 'l3_dash' },
    skills: { basic: ATK.basic, j: ATK.fJ, k: null, l: ATK.fL }, ultiDefs: [ATK.fL2, ATK.fL3],
    skillNames: { basic: 'Jab / Kick Combo', j: 'Frost Dash', k: 'Giant Turbo Crush', l: 'Starlight Burst' },
    icons: { basic: 'l3_basic.webp', j: 'l3_heavy.webp', k: 'frog_fly.webp', l: 'l3_dash.webp' } }
};

const BOTS = {
  bear: { name: 'BEAR', partner: 'raccoon', partnerName: 'RACCOON', partnerH: 100, cutinImg: 'botbear_cutin', ultiName: 'GRIZZLY CATACLYSM', partnerSkill: 'Raccoon Rampage',
    ultiDefs: [
      { name: 'Inferno Slam', startup: 0.18, active: 0.16, recovery: 0.30, dmg: 8, range: 135, knock: 260, stunT: 0.44, hitstop: 0.09, fx: 'slam', fxSize: 300, dash: 460, groundFire: true, poseAs: 'slam' },
      { name: 'Raccoon Finisher', noHit: true, partnerFinish: true, startup: 0.05, active: 0.05, recovery: 0.30, dmg: 0, range: 0, knock: 0, stunT: 0, hitstop: 0, fx: 'hit', fxSize: 1 } ], drawH: 378, aspect: 620 / 520, fxY: 175, runDur: 0.12,
    skillDefs: [
      { name: 'Honey Rampage', startup: 0.16, active: 0.14, recovery: 0.20, dmg: 6, range: 118, knock: 180, stunT: 0.34, hitstop: 0.06, fx: 'hit', fxSize: 210, dash: 240, botSkill: true, poseAs: 'swipe' },
      { name: 'Honey Rampage 2', startup: 0.14, active: 0.16, recovery: 0.30, dmg: 7, range: 122, knock: 340, stunT: 0.44, hitstop: 0.08, fx: 'hit', fxSize: 240, botSkill: true, poseAs: 'swipe' } ],
    poses: { idle: 'bear_idle', run: ['bear_run1', 'bear_run2', 'bear_run3', 'bear_walk1'], block: 'bear_block', hurt: 'bear_hurt', swipe: 'bear_swipe', charge: 'bear_charge', slamUp: 'bear_slam_up', slamDown: 'bear_slam_down' },
    moves: { swipe: ATK.swipe, charge: ATK.charge, slam: ATK.slam } },
  tiger: { name: 'TIGER', partner: 'parrot', partnerName: 'PARROT', partnerH: 92, cutinImg: 'bottiger_cutin', ultiName: 'APEX AMBUSH', partnerSkill: 'Parrot Storm',
    ultiDefs: [
      { name: 'Apex Ambush', startup: 0.16, active: 0.16, recovery: 0.20, dmg: 5, range: 140, knock: 150, stunT: 0.36, hitstop: 0.07, fx: 'hit', fxSize: 230, dash: 400, launchSmall: true, poseAs: 'charge' },
      { name: 'Apex Ambush 2', startup: 0.14, active: 0.16, recovery: 0.24, dmg: 6, range: 120, knock: 120, stunT: 0.40, hitstop: 0.08, fx: 'gold_slash', fxSize: 250, launchBig: true, juggle: true, rise: 820, poseAs: 'swipe' },
      { name: 'Parrot Finisher', noHit: true, partnerFinish: true, startup: 0.05, active: 0.05, recovery: 0.30, dmg: 0, range: 0, knock: 0, stunT: 0, hitstop: 0, fx: 'hit', fxSize: 1 } ], drawH: 378, aspect: 620 / 520, fxY: 175, runDur: 0.10,
    skillDefs: [
      { name: 'Feral Pounce', startup: 0.18, active: 0.18, recovery: 0.22, dmg: 5, range: 150, knock: 150, stunT: 0.36, hitstop: 0.06, fx: 'hit', fxSize: 220, dash: 420, launchSmall: true, botSkill: true, poseAs: 'charge' },
      { name: 'Razor Claws', startup: 0.10, active: 0.14, recovery: 0.26, dmg: 6, range: 118, knock: 220, stunT: 0.40, hitstop: 0.07, fx: 'gold_slash', fxSize: 230, botSkill: true, poseAs: 'swipe' } ],
    poses: { idle: 'tig_idle', run: ['tig_walk1', 'tig_walk2'], block: 'tig_block', hurt: 'tig_hurt', swipe: 'tig_swipe', charge: 'tig_charge', slamUp: 'tig_slam', slamDown: 'tig_slam' },
    moves: { swipe: ATK.tSwipe, charge: ATK.tCharge, slam: ATK.tSlam } },
  gorilla: { name: 'GORILLA', partner: 'monkey', partnerName: 'MONKEY', partnerH: 100, cutinImg: 'botgorilla_cutin', ultiName: 'PRIMAL CATACLYSM', partnerSkill: 'Monkey Mayhem',
    ultiDefs: [
      { name: 'Primal Cataclysm', startup: 0.16, active: 0.16, recovery: 0.22, dmg: 5, range: 122, knock: 200, stunT: 0.38, hitstop: 0.07, fx: 'hit', fxSize: 240, dash: 320, launchSmall: true, poseAs: 'charge' },
      { name: 'Primal Cataclysm 2', startup: 0.18, active: 0.16, recovery: 0.26, dmg: 6, range: 130, knock: 120, stunT: 0.42, hitstop: 0.08, fx: 'hit', fxSize: 260, launchBig: true, juggle: true, rise: 820, poseAs: 'slam' },
      { name: 'Monkey Finisher', noHit: true, partnerFinish: true, startup: 0.05, active: 0.05, recovery: 0.30, dmg: 0, range: 0, knock: 0, stunT: 0, hitstop: 0, fx: 'hit', fxSize: 1 } ], drawH: 378, aspect: 620 / 520, fxY: 175, runDur: 0.13,
    skillDefs: [
      { name: 'Primal Charge', startup: 0.20, active: 0.20, recovery: 0.24, dmg: 6, range: 120, knock: 260, stunT: 0.38, hitstop: 0.07, fx: 'hit', fxSize: 230, dash: 380, botSkill: true, poseAs: 'charge' },
      { name: 'Ground Pound', startup: 0.22, active: 0.18, recovery: 0.36, dmg: 8, range: 150, knock: 200, stunT: 0.50, hitstop: 0.10, fx: 'hit', fxSize: 280, botSkill: true, poseAs: 'slam' } ],
    poses: { idle: 'gor_idle', run: ['gor_walk1', 'gor_walk2'], block: 'gor_block', hurt: 'gor_hurt', swipe: 'gor_swipe', charge: 'gor_charge', slamUp: 'gor_slam_up', slamDown: 'gor_slam_down' },
    moves: { swipe: ATK.gSwipe, charge: ATK.gCharge, slam: ATK.gSlam } }
};

const G = { mode: 'idle', time: 99, round: 1, winsP: 0, winsB: 0, hitstop: 0, shake: 0, cutin: 0,
  particles: [], texts: [], arcs: [], waves: [], fx: [], combo: 0, comboTimer: 0, phaseT: 0, aiT: 0, aiBlockT: 0, ultiPending: false, ultiT: 0, botCutin: 0, botUltiPending: false, botUltiT: 0, firePatch: null, fireTick: 0, burnFxT: 0 };

function spawnSparks(x, y, color, n, power) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2, s = (60 + Math.random() * 220) * (power || 1);
    G.particles.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 60, life: 0.28 + Math.random() * 0.2, max: 0.45, color, size: 2 + Math.random() * 4 });
  }
}
function spawnText(x, y, txt, color) { G.texts.push({ x, y, txt, color, life: 0.8 }); }
function spawnFx(name, x, y, size, life, flip) {
  const img = IMG['fx_' + name]; if (!img) return;
  G.fx.push({ img, x, y, size, life, max: life, flip: flip || 1 });
}

/* ---------------- Combat ---------------- */
function startAttack(f, def, key) {
  if (!f._chainContinue) f.meterAction = (f.meterAction || 0) + 1;
  f._chainContinue = false;
  f.state = 'attack'; f.attack = def; f.atkKey = key || null; f.t = 0; f.hasHit = false; f.fxSpawned = false; f.blocking = false; f.volleyT = 0;
  if (def.dash) spawnFx('dash_wave', f.x + f.face * 36, f.y - 175, 240, 0.32);
  if (def.rise) f.vy = -def.rise;
  if (def.frogFinish) startUltiFrog();
  if (def.partnerFinish) startBotPartnerFinish();
  if (f === P && B && !B.dead && (def.juggle || (key === 'j' && def.dash))) { const want = B.x - f.face * 110; f.x += Math.max(-200, Math.min(200, want - f.x)); }
  if (f === B && P && !P.dead && key === 'l' && def.juggle) { const want = P.x - f.face * 110; f.x += Math.max(-200, Math.min(200, want - f.x)); }
  let sw = 'swing'; if (key === 'j') sw = 'slash'; else if (def.poseKey === 'kick' || def.poseKey === 'airkick' || key === 'slam' || key === 'charge') sw = 'swing2';
  sfx(sw);
}
function attackPhase(f) {
  const a = f.attack, t = f.t;
  if (t < a.startup) return 'startup';
  if (t < a.startup + a.active) return 'active';
  return 'recovery';
}
function resolveHit(att, vic, def, dmgMul) {
  if (vic === P && G.ultiPending) return;
  if (vic === B && G.botUltiPending) return;
  const dmg = def.dmg * (dmgMul || 1);
  const hitX = vic.x - vic.face * 20, hitY = vic.y - 150;
  if (vic.blocking && vic.stun <= 0) {
    vic.hp = Math.max(0, vic.hp - dmg * 0.1);
    vic.stun = 0.16; vic.state = 'blockstun'; vic.t = 0;
    vic.vx = att.face * 120;
    if (att.atkKey !== 'l' && att.grantedFor !== att.meterAction) { att.grantedFor = att.meterAction; att.meter = Math.min(100, att.meter + 3); }
    if (att.atkKey !== 'l' && att.vicGrantedFor !== att.meterAction) { att.vicGrantedFor = att.meterAction; vic.meter = Math.min(100, vic.meter + 4); }
    G.hitstop = 0.04; spawnSparks(hitX, hitY, '#7fd4ff', 10, 0.8); spawnFx('shield', vic.x + vic.face * 6, hitY + 6, 180, 0.3);
    spawnText(hitX, hitY - 40, 'BLOCK', '#7fd4ff'); sfx('block');
  } else {
    vic.hp = Math.max(0, vic.hp - dmg);
    vic.flash = 0.14; vic.stun = def.stunT; vic.state = 'hit'; vic.t = 0;
    vic.vx = att.face * def.knock; vic.attack = null;
  if (vic.y < GROUND - 4) vic.vy = Math.min(vic.vy, -320);
  if (def.launch && !vic.dead) { vic.vy = -1040; vic.launched = true; vic.stun = Math.max(vic.stun, 1.05); spawnFx('bolt', vic.x, vic.y - 170, 300, 0.35); }
  else if (def.launchBig && !vic.dead) { vic.vy = -1280; vic.launched = true; vic.stun = Math.max(vic.stun, 1.30); spawnFx('bolt', vic.x, vic.y - 170, 320, 0.35); }
  else if (def.slamDown && !vic.dead && vic.y < GROUND - 4) { vic.vy = 1500; vic.launched = true; vic.stun = Math.max(vic.stun, 0.90); G.shake = Math.min(18, G.shake + 6); }
  else if (def.launchMid && !vic.dead) { vic.vy = -840; vic.launched = true; vic.stun = Math.max(vic.stun, 0.95); spawnFx('bolt', vic.x, vic.y - 170, 260, 0.3); }
  else if (def.slamGround && !vic.dead) { vic.vy = -560; vic.launched = true; vic.stun = Math.max(vic.stun, 0.55); spawnFx('gold_slash', vic.x, vic.y - 130, 270, 0.3); spawnSparks(vic.x, vic.y - 60, '#ffd94d', 10, 1); }
  else if (def.launchSmall && !vic.dead) { vic.vy = -560; vic.launched = true; vic.stun = Math.max(vic.stun, 0.6); }
    if (att === P && att.atkKey === 'j' && (att.chainLeft || 0) > 0) att.chainJ = true;
    if (att === P && att.atkKey === 'l' && (att.chainLeft || 0) > 0) att.chainL = true;
    if (att === P && att.atkKey === 'basic' && att.basicStep === 0 && !att.basicAlt) att.basicChain = true;
    if (att === B && att.atkKey === 'skill' && (att.chainLeft || 0) > 0) att.chainSkill = true;
    if (att === B && att.atkKey === 'l' && (att.chainLeft || 0) > 0) att.chainL = true;
    if (att.atkKey !== 'l' && att.grantedFor !== att.meterAction) { att.grantedFor = att.meterAction; att.meter = Math.min(100, att.meter + 12); }
    if (att.atkKey !== 'l' && att.vicGrantedFor !== att.meterAction) { att.vicGrantedFor = att.meterAction; vic.meter = Math.min(100, vic.meter + 6); }
    G.hitstop = def.hitstop; G.shake = Math.min(16, 5 + dmg * 0.5);
    spawnSparks(hitX, hitY, '#ffd94d', 14 + dmg, 1 + dmg * 0.05); spawnFx(def.fx || 'hit', hitX, hitY, def.fxSize || 200, 0.32);
    spawnText(hitX, hitY - 46, '-' + Math.round(dmg), '#ffffff'); sfx(def.slamGround || def.slamDown || def.fx === 'frog_impact' ? 'heavy' : (def.poseKey === 'kick' || def.poseKey === 'airkick' ? 'hitkick' : 'hit'));
    if (att === P) { G.combo++; G.comboTimer = 0.95; }
  }
  if (vic.hp <= 0 && !vic.dead) { vic.dead = true; vic.state = 'ko'; vic.t = 0; vic.ghost = 0; spawnFx('ko', vic.x, vic.y - 165, 340, 0.65); endRound(att === P); }
}
function tryAttackHit(att, vic) {
  const a = att.attack; if (!a || att.hasHit) return;
  if (attackPhase(att) !== 'active') return;
  if (a.noHit) return;
  const dx = (vic.x - att.x) * att.face;
  const dy = Math.abs(vic.y - att.y);
  if (dx > -10 && dx < a.range + vic.radius && dy < (a.juggle ? 340 : 90)) { att.hasHit = true; resolveHit(att, vic, a, att === B ? DIFF[settings.diff].dmg : 1); }
}

/* ---------------- Player ---------------- */
const keys = {};
function playerControl(dt) {
  P.blocking = false;
  if (P.stun > 0 || P.dead) return;
  if (P.state === 'attack') return;
  const ground = P.y >= GROUND - 0.5;
  if (keys['KeyS'] && ground) { P.blocking = true; P.state = 'block'; P.vx = 0; return; }
  if (P.state === 'block') P.state = 'idle';
  let mv = 0;
  if (keys['KeyA']) mv -= 1;
  if (keys['KeyD']) mv += 1;
  const spd = ground ? 440 : 250;
  P.vx = mv * spd;
  if (mv !== 0 && ground) { P.state = 'walk'; P.walk += dt * 11; } else if (ground) P.state = 'idle';
  if (keys['KeyW'] && ground) { P.vy = -980; P.state = 'jump'; sfx('jump'); }
  if (!ground) P.state = 'jump';
}
function frogHop() {
  if (!P.char || !P.char.hasFrog || frog.mode !== 'sit' || frog.hopCd > 0 || B.dead) return;
  if (Math.abs(B.x - P.x) > 430) return;
  frog.mode = 'hopout'; frog.t = 0; frog.dur = 0.3; frog.fromX = frog.x; frog.toX = B.x; frog.hopCd = 1.4;
}
function startFrogStrike() {
  P.meterAction = (P.meterAction || 0) + 1;
  P.cd.k = 4.5; P.state = 'cast'; P.t = 0;
  frog.style = P.char.frogStyle || 'deluxe'; frog.scale = 1; frog.hasHit = false;
  spawnFx('orb', P.x + P.face * 30, P.y - 190, 120, 0.3); spawnFx('circle', P.x, P.y - 10, 300, 0.5); spawnFx('sparkle', P.x, P.y - 120, 150, 0.35);
  spawnText(P.x, P.y - 350, 'GIANT TURBO!', '#ffb03a');
  frog.mode = 'grow'; frog.t = 0; frog.dur = 0.5; sfx('frog');
}
function startUltiFrog() {
  if (!P.char || !P.char.hasFrog || B.dead) return;
  frog.mode = 'ultileap'; frog.t = 0; frog.dur = 0.34; frog.scale = 2.6; frog.hasHit = false;
  frog.x = B.x; frog.fromY = Math.max(110, B.y - 430); frog.y = frog.fromY;
  spawnFx('sparkle', frog.x, frog.y - 90, 170, 0.3); sfx('frog');
}
function frogHit(dmg, fxSize) {
  if (Math.abs(B.x - frog.x) > 215 || B.dead) return false;
  resolveHit(P, B, { dmg, knock: 130, stunT: 0.34, hitstop: 0.10, fx: 'hit', fxSize }, 1);
  return true;
}
/* ---------------- Bot partner (raccoon / parrot / monkey) ---------------- */
const partner = { mode: 'sit', x: 0, y: GROUND, t: 0, dur: 0.3, fromX: 0, fromY: GROUND, toX: 0, hopCd: 0, scale: 1, hasHit: false };
function partnerHop() {
  if (!B || !B.char || !B.char.partner || partner.mode !== 'sit' || partner.hopCd > 0 || P.dead) return;
  if (Math.abs(P.x - B.x) > 430) return;
  partner.mode = 'dashout'; partner.t = 0; partner.dur = 0.22; partner.fromX = partner.x; partner.toX = P.x - B.face * 95; partner.hopCd = 3.2; partner.hasHit = false;
}
function updatePartner(dt) {
  if (!B || !B.char || !B.char.partner) return;
  if (partner.hopCd > 0) partner.hopCd -= dt;
  partner.t += dt;
  if (partner.mode === 'sit') {
    const target = B.x - B.face * 88, dx = target - partner.x;
    if (Math.abs(dx) > 6) partner.x += Math.sign(dx) * Math.min(Math.abs(dx), 470 * dt);
    else partner.x = target;
    partner.y = GROUND;
    return;
  }
  const p = Math.min(1, partner.t / partner.dur);
  if (partner.mode === 'grow') {
    partner.x = B.x - B.face * 88; partner.y = GROUND;
    partner.scale = 1 + 1.6 * (1 - Math.pow(1 - p, 2));
    if (Math.random() < 0.4) spawnSparks(partner.x + (Math.random() * 90 - 45), GROUND - 8, '#c9a6ff', 2, 0.6);
    if (p >= 1) { partner.scale = 2.6; partner.mode = 'punch'; partner.t = 0; partner.dur = 0.40; partner.fromX = partner.x; partner.toX = P.x - B.face * 118; partner.hasHit = false; G.shake = Math.max(G.shake, 4); spawnFx('ring', partner.x, GROUND - 8, 260, 0.3); }
    return;
  }
  if (partner.mode === 'punch') {
    partner.x = p < 0.3 ? partner.fromX - B.face * 30 * (p / 0.3) : partner.fromX + (partner.toX - partner.fromX) * Math.min(1, (p - 0.3) / 0.7); partner.y = GROUND;
    if (!partner.hasHit && p > 0.55) { partner.hasHit = true; partnerHit(5, 280); spawnFx('gold_burst', partner.x + B.face * 130, partner.y - 150, 260, 0.3); }
    if (p >= 1) { partner.mode = 'punch2'; partner.t = 0; partner.dur = 0.36; partner.fromX = partner.x; partner.toX = P.x - B.face * 118; partner.hasHit = false; }
    return;
  }
  if (partner.mode === 'punch2') {
    partner.x = p < 0.3 ? partner.fromX - B.face * 26 * (p / 0.3) : partner.fromX + (partner.toX - partner.fromX) * Math.min(1, (p - 0.3) / 0.7); partner.y = GROUND;
    if (!partner.hasHit && p > 0.55) { partner.hasHit = true; partnerHit(4, 260); spawnFx('gold_burst', partner.x + B.face * 130, partner.y - 150, 240, 0.3); }
    if (p >= 1) { partner.mode = 'heavypunch'; partner.t = 0; partner.dur = 0.55; partner.fromX = partner.x; partner.toX = P.x - B.face * 105; partner.hasHit = false; }
    return;
  }
  if (partner.mode === 'heavypunch') {
    partner.x = p < 0.45 ? partner.fromX - B.face * 34 * (p / 0.45) : partner.fromX + (partner.toX - partner.fromX) * Math.min(1, (p - 0.45) / 0.55); partner.y = GROUND;
    if (!partner.hasHit && p > 0.45) { partner.hasHit = true;
      if (!P.dead && Math.abs(P.x - partner.x) < 250) { resolveHit(B, P, { dmg: 6, knock: 120, stunT: 0.9, hitstop: 0.12, fx: 'frog_impact', fxSize: 330 }, DIFF[settings.diff].dmg); if (!P.dead) { P.vy = -1280; P.launched = true; } spawnText(P.x, P.y - 330, 'SKY LAUNCH!', '#ffb03a'); spawnFx('gold_burst', P.x, P.y - 30, 400, 0.45); spawnFx('ring', P.x, P.y - 10, 340, 0.4); G.shake = Math.max(G.shake, 13); } }
    if (p >= 1) { partner.mode = 'back'; partner.t = 0; partner.dur = 0.6; partner.fromX = partner.x; partner.fromY = partner.y; }
    return;
  }
  if (partner.mode === 'back') {
    const target = B.x - B.face * 88;
    partner.x = partner.fromX + (target - partner.fromX) * p;
    partner.y = GROUND;
    partner.scale = 2.6 - 1.6 * p;
    if (p >= 1) { partner.mode = 'sit'; partner.y = GROUND; partner.scale = 1; partner.t = 0; }
    return;
  }
  if (partner.mode === 'ultirush') {
    partner.x = partner.fromX + (partner.toX - partner.fromX) * p; partner.y = GROUND;
    if (p >= 1) { partner.mode = 'ultipunch'; partner.t = 0; partner.dur = 0.42; partner.x = P.x - B.face * 110;
      if (!partner.hasHit && !P.dead && Math.abs(P.x - partner.x) < 250) { partner.hasHit = true; resolveHit(B, P, { dmg: 8, knock: 80, stunT: 0.9, hitstop: 0.12, fx: 'frog_impact', fxSize: 350 }, DIFF[settings.diff].dmg); if (!P.dead) { if (P.y < GROUND - 4) { P.vy = 1650; P.launched = true; } else { P.vy = -680; P.launched = true; } } spawnText(P.x, P.y - 340, 'METEOR FINISH!', '#ffb03a'); spawnFx('gold_burst', P.x, P.y - 30, 430, 0.5); spawnFx('ring', P.x, P.y - 10, 360, 0.4); spawnFx('slam', P.x, GROUND + 8, 300, 0.4); G.shake = Math.max(G.shake, 14); } }
    return;
  }
  if (partner.mode === 'ultipunch') {
    partner.y = GROUND;
    if (p >= 1) { partner.mode = 'back'; partner.t = 0; partner.dur = 0.6; partner.fromX = partner.x; partner.fromY = partner.y; }
    return;
  }
  if (partner.mode === 'dashout') {
    partner.x = partner.fromX + (partner.toX - partner.fromX) * p; partner.y = GROUND;
    if (p >= 1) { partner.mode = 'assistpunch'; partner.t = 0; partner.dur = 0.20;
      if (!partner.hasHit && !P.dead && Math.abs(P.x - partner.x) < 190) { partner.hasHit = true; resolveHit(B, P, { dmg: 2, knock: 90, stunT: 0.20, hitstop: 0.03, fx: 'hit', fxSize: 150 }, DIFF[settings.diff].dmg); spawnText(P.x, P.y - 320, 'PUNCH!', '#ffb03a'); spawnFx('gold_burst', partner.x + B.face * 60, partner.y - 90, 170, 0.25); } }
    return;
  }
  if (partner.mode === 'assistpunch') {
    partner.y = GROUND;
    if (p >= 1) { partner.mode = 'dashback'; partner.t = 0; partner.dur = 0.26; partner.fromX = partner.x; }
    return;
  }
  if (partner.mode === 'dashback') {
    const target = B.x - B.face * 88;
    partner.x = partner.fromX + (target - partner.fromX) * p; partner.y = GROUND;
    if (p >= 1) { partner.mode = 'sit'; partner.t = 0; partner.y = GROUND; }
    return;
  }
}
function drawPartner(t) {
  if (!B || !B.char || !B.char.partner) return;
  const img = IMG['partner_' + B.char.partner];
  if (!img || !img.complete || !img.naturalWidth) return;
  const dashing = partner.mode === 'dashout' || partner.mode === 'dashback' || partner.mode === 'ultirush';
  drawSprite(img, partner.x, partner.y, (B.char.partnerH || 98) * (partner.scale || 1), img.naturalWidth / img.naturalHeight, B.face, dashing ? B.face * 0.12 : 0, 0);
}
function partnerHit(dmg, fxSize) {
  if (Math.abs(P.x - partner.x) > 230 || P.dead) return false;
  resolveHit(B, P, { dmg, knock: 130, stunT: 0.34, hitstop: 0.10, fx: 'hit', fxSize }, DIFF[settings.diff].dmg);
  spawnText(partner.x + B.face * 120, partner.y - 300, 'PUNCH!', '#ffd94d');
  return true;
}
function startPartnerStrike() {
  B.meterAction = (B.meterAction || 0) + 1;
  if (!B.char || !B.char.partner || partner.mode !== 'sit') return;
  B.cd.skill2 = settings.diff === 'hard' ? 6 : 8.5;
  partner.scale = 1; partner.hasHit = false;
  spawnFx('orb', B.x - B.face * 60, B.y - 120, 120, 0.3); spawnFx('circle', B.x, B.y - 10, 300, 0.5);
  spawnText(B.x, B.y - 350, (B.char.partnerSkill || 'PARTNER RAMPAGE').toUpperCase() + '!', '#ffb03a');
  partner.mode = 'grow'; partner.t = 0; partner.dur = 0.5; sfx('frog');
}
function startBotPartnerFinish() {
  if (!B || !B.char || !B.char.partner || P.dead) return;
  partner.mode = 'ultirush'; partner.t = 0; partner.dur = 0.30; partner.scale = 2.6; partner.hasHit = false;
  partner.fromX = partner.x; partner.toX = P.x - B.face * 110; partner.y = GROUND;
  spawnFx('sparkle', partner.x, partner.y - 90, 170, 0.3); sfx('frog');
}
function startBotUlti() {
  if (!B.char || !B.char.ultiDefs) return;
  B.meter -= 30; B.cd.ulti = 6;
  G.botCutin = 2.0; G.botUltiPending = true; G.botUltiT = 0; B.chainLeft = (B.char.ultiDefs || []).length - 1; B.chainIdx = 1;
  B.state = 'cast'; B.t = 0; B.vx = 0;
  spawnFx('pillar', B.x, B.y - 170, 380, 0.7); spawnFx('circle', B.x, B.y - 8, 340, 0.6);
  sfx('ulti');
}
function startBotSkill() {
  const defs = B.char.skillDefs; if (!defs || !defs.length) return;
  B.chainLeft = defs.length - 1; B.chainIdx = 1; B.cd.skill = settings.diff === 'hard' ? 3.4 : 5.0;
  spawnText(B.x, B.y - 340, defs[0].name.toUpperCase() + '!', '#ffb03a');
  sfx('roar');
  startAttack(B, defs[0], 'skill');
}
function playerSkills() {
  if (G.mode !== 'fight' || P.dead || P.stun > 0 || P.state === 'attack' || G.ultiPending) return;
  const C = P.char, S = C.skills;
  if (keys['KeyQ'] && P.cd.blink <= 0) {
    P.cd.blink = 1.1;
    spawnFx('sparkle', P.x, P.y - 170, 190, 0.3); spawnFx('circle', P.x, P.y - 10, 200, 0.3);
    let nx = P.x + P.face * 260;
    const stop = B.x - P.face * 85;
    if (P.face > 0) nx = Math.min(nx, stop > P.x ? stop : nx); else nx = Math.max(nx, stop < P.x ? stop : nx);
    P.x = Math.max(56, Math.min(W - 56, nx));
    spawnFx('sparkle', P.x, P.y - 170, 200, 0.32); spawnFx('circle', P.x, P.y - 10, 230, 0.35); spawnFx('dash_wave', P.x - P.face * 40, P.y - 170, 220, 0.3);
    sfx('blink');
  }
  if (keys['KeyI'] && P.cd.basic <= 0) { if (P.y < GROUND - 4) { startAttack(P, ATK.airBasic, 'basic'); P.cd.basic = 0.32; } else if ((P.basicStep || 0) === 0) { startAttack(P, S.basic, 'basic'); P.cd.basic = 0.30; P.basicAlt = false; } else { startAttack(P, ATK.basicKick, 'basic'); P.cd.basic = 0.42; P.basicAlt = false; } frogHop(); }
  else if (keys['KeyJ'] && P.cd.j <= 0) { startAttack(P, S.j, 'j'); P.cd.j = 0.55; P.chainLeft = (C.chainDefs || []).length; P.chainIdx = 0; }
  else if (keys['KeyK'] && P.cd.k <= 0) {
    if (C.hasFrog) { if (frog.mode === 'sit') startFrogStrike(); }
    else { startAttack(P, S.k, 'k'); P.cd.k = 0.8; }
  }
  else if (keys['KeyL'] && P.cd.l <= 0) {
    if (P.meter >= S.l.cost) {
      P.meter -= S.l.cost; P.cd.l = 3.0;
      G.cutin = 2.0; G.ultiPending = true; G.ultiT = 0; P.chainLeft = (C.ultiDefs || []).length; P.chainIdx = 0;
      P.state = 'cast'; P.t = 0; P.vx = 0;
      spawnFx('pillar', P.x, P.y - 170, 380, 0.7); spawnFx('circle', P.x, P.y - 8, 340, 0.6);
      sfx('ulti');
    } else { spawnText(P.x, P.y - 330, 'NEED 30 ENERGY', '#ff8080'); P.cd.l = 0.4; }
  }
}

function updateFrog(dt) {
  if (!P || !P.char || !P.char.hasFrog) return;
  if (frog.hopCd > 0) frog.hopCd -= dt;
  if (frog.squash > 0) frog.squash -= dt;
  frog.t += dt;
  if (frog.mode === 'sit') {
    const target = P.x - P.face * 82, dx = target - frog.x;
    if (Math.abs(dx) > 6) {
      frog.x += Math.sign(dx) * Math.min(Math.abs(dx), 470 * dt);
      frog.y = GROUND - Math.abs(Math.sin(frog.t * 12)) * (10 + Math.min(14, Math.abs(dx) / 9));
    } else { frog.x = target; frog.y = GROUND; }
    return;
  }
  const p = Math.min(1, frog.t / frog.dur);
  if (frog.mode === 'grow') {
    frog.x = P.x - P.face * 82; frog.y = GROUND;
    frog.scale = 1 + 1.6 * (1 - Math.pow(1 - p, 2));
    if (Math.random() < 0.4) spawnSparks(frog.x + (Math.random() * 90 - 45), GROUND - 8, '#c9a6ff', 2, 0.6);
    if (p >= 1) { frog.scale = 2.6; frog.mode = 'punch'; frog.t = 0; frog.dur = 0.42; frog.fromX = frog.x; frog.toX = B.x - P.face * 118; frog.hasHit = false; G.shake = Math.max(G.shake, 4); spawnFx('ring', frog.x, GROUND - 8, 260, 0.3); if (Math.abs(B.x - frog.x) < 250 && !B.dead) resolveHit(P, B, { dmg: 1, knock: 190, stunT: 0.30, hitstop: 0.03, fx: 'ring', fxSize: 210 }, 1); }
  } else if (frog.mode === 'punch') {
    frog.x = p < 0.3 ? frog.fromX - P.face * 30 * (p / 0.3) : frog.fromX + (frog.toX - frog.fromX) * Math.min(1, (p - 0.3) / 0.7); frog.y = GROUND;
    if (!frog.hasHit && p > 0.55) { frog.hasHit = true; if (frogHit(5, 280)) spawnText(frog.x + P.face * 120, frog.y - 300, 'PUNCH!', '#ffd94d'); spawnFx('gold_burst', frog.x + P.face * 130, frog.y - 150, 260, 0.3); }
    if (p >= 1) { frog.mode = 'punch2'; frog.t = 0; frog.dur = 0.36; frog.fromX = frog.x; frog.toX = B.x - P.face * 118; frog.hasHit = false; }
  } else if (frog.mode === 'punch2') {
    frog.x = p < 0.3 ? frog.fromX - P.face * 26 * (p / 0.3) : frog.fromX + (frog.toX - frog.fromX) * Math.min(1, (p - 0.3) / 0.7); frog.y = GROUND;
    if (!frog.hasHit && p > 0.55) { frog.hasHit = true; if (frogHit(4, 260)) spawnText(frog.x + P.face * 120, frog.y - 290, 'PUNCH!', '#ffd94d'); spawnFx('gold_burst', frog.x + P.face * 130, frog.y - 150, 240, 0.3); }
    if (p >= 1) { frog.mode = 'kick'; frog.t = 0; frog.dur = 0.46; frog.hasHit = false; frog.hitStage = 0; }
  } else if (frog.mode === 'kick') {
    frog.y = GROUND - Math.sin(p * Math.PI) * 42;
    if ((frog.hitStage || 0) === 0 && p > 0.42) { frog.hitStage = 1; if (frogHit(3, 240)) spawnText(frog.x + P.face * 120, frog.y - 310, 'KICK!', '#ffd94d'); spawnFx('gold_burst', frog.x + P.face * 140, frog.y - 120, 240, 0.3); }
    if ((frog.hitStage || 0) === 1 && p > 0.85) { frog.hitStage = 2; if (frogHit(3, 240)) spawnText(frog.x + P.face * 120, frog.y - 320, 'KICK!', '#ffd94d'); spawnFx('gold_burst', frog.x + P.face * 140, frog.y - 120, 240, 0.3); spawnSparks(frog.x + P.face * 150, frog.y - 130, '#ffffff', 10, 1); }
    if (p >= 1) { frog.mode = 'leap'; frog.t = 0; frog.dur = 0.5; frog.fromX = frog.x; frog.fromY = frog.y; frog.toX = B.x; }
  } else if (frog.mode === 'leap') {
    frog.x = frog.fromX + (frog.toX - frog.fromX) * p;
    frog.y = frog.fromY + (GROUND - frog.fromY) * p - Math.sin(p * Math.PI) * 300;
    if (p >= 1) {
      frog.mode = 'crush'; frog.t = 0; frog.dur = 1.0; frog.x = B.x; frog.y = GROUND; frog.crushStage = 0; spawnFx('slam', B.x, GROUND + 8, 300, 0.4); spawnSparks(B.x, GROUND - 4, '#c9a06a', 12, 1);
      if (Math.abs(B.x - frog.x) < 175 && !B.dead) {
        resolveHit(P, B, { dmg: 6, knock: 0, stunT: 1.0, hitstop: 0.12, fx: 'frog_impact', fxSize: 320 }, 1);
        B.flat = 1.3;
        spawnText(B.x, B.y - 330, 'CRUSH!', '#ffb03a');
        spawnFx('gold_burst', B.x, B.y - 30, 400, 0.45); spawnFx('ring', B.x, B.y - 10, 340, 0.4); G.shake = Math.max(G.shake, 13);
      }
    }
  } else if (frog.mode === 'crush') {
    frog.x = B.x; frog.y = GROUND;
    if ((frog.crushStage || 0) === 0 && p > 0.5) { frog.crushStage = 1; if (!B.dead && Math.abs(B.x - frog.x) < 200) { resolveHit(P, B, { dmg: 2, knock: 0, stunT: 0.6, hitstop: 0.06, fx: 'frog_impact', fxSize: 260 }, 1); B.flat = Math.max(B.flat, 0.95); spawnText(B.x, B.y - 320, 'CRUSH x2!', '#ffb03a'); spawnFx('ring', B.x, B.y - 10, 300, 0.35); G.shake = Math.max(G.shake, 10); } }
    if (p >= 1) { frog.mode = 'back'; frog.t = 0; frog.dur = 0.6; frog.fromX = frog.x; frog.fromY = frog.y; frog.toX = P.x - P.face * 82; if (!B.dead) B.dizzy = 1.4; }
  } else if (frog.mode === 'ultileap') {
    frog.x = B.x; frog.y = frog.fromY + (GROUND - frog.fromY) * p * p;
    if (p >= 1) {
      frog.mode = 'ulticrush'; frog.t = 0; frog.dur = 0.7; frog.x = B.x; frog.y = GROUND;
      if (Math.abs(B.x - frog.x) < 205 && !B.dead) {
        resolveHit(P, B, { dmg: 8, knock: 60, stunT: 0.90, hitstop: 0.12, fx: 'frog_impact', fxSize: 350 }, 1);
        B.flat = 1.35;
        if (B.y < GROUND - 4) { B.vy = 1500; B.launched = true; B.flatPending = true; }
        spawnText(B.x, B.y - 340, 'TURBO FINISH!', '#ffb03a');
        spawnFx('gold_burst', B.x, B.y - 30, 430, 0.5); spawnFx('ring', B.x, B.y - 10, 360, 0.4); spawnFx('slam', B.x, GROUND + 8, 300, 0.4); G.shake = Math.max(G.shake, 14);
      }
    }
  } else if (frog.mode === 'ulticrush') {
    frog.x = B.x; frog.y = GROUND;
    if (p >= 1) { frog.mode = 'back'; frog.t = 0; frog.dur = 0.6; frog.fromX = frog.x; frog.fromY = frog.y; frog.toX = P.x - P.face * 82; }
  } else if (frog.mode === 'back') {
    frog.x = frog.fromX + (frog.toX - frog.fromX) * p;
    frog.y = frog.fromY + (GROUND - frog.fromY) * p - Math.sin(p * Math.PI) * 90;
    frog.scale = 2.6 - 1.6 * p;
    if (p >= 1) { frog.mode = 'sit'; frog.y = GROUND; frog.scale = 1; frog.squash = 0.22; }
  } else if (frog.mode === 'hopout') {
    frog.x = frog.fromX + (frog.toX - frog.fromX) * p;
    frog.y = GROUND + ((B.y - 300) - GROUND) * p - Math.sin(p * Math.PI) * 60;
    if (p >= 1) {
      if (!B.dead) {
        frog.mode = 'hopimpact'; frog.t = 0; frog.dur = 0.14;
        resolveHit(P, B, { dmg: 2, knock: 60, stunT: 0.18, hitstop: 0.03, fx: 'star', fxSize: 130 }, 1);
        spawnText(frog.x, frog.y - 40, 'BONK!', '#ffd94d');
      } else { frog.mode = 'hopback'; frog.t = 0; frog.dur = 0.32; frog.fromX = frog.x; frog.fromY = frog.y; frog.toX = P.x - P.face * 82; }
    }
  } else if (frog.mode === 'hopimpact') {
    frog.x = B.x; frog.y = B.y - 300;
    if (p >= 1) { frog.mode = 'hopback'; frog.t = 0; frog.dur = 0.32; frog.fromX = frog.x; frog.fromY = frog.y; frog.toX = P.x - P.face * 82; }
  } else if (frog.mode === 'hopback') {
    frog.x = frog.fromX + (frog.toX - frog.fromX) * p;
    frog.y = frog.fromY + (GROUND - frog.fromY) * p - Math.sin(p * Math.PI) * 40;
    if (p >= 1) { frog.mode = 'sit'; frog.y = GROUND; frog.squash = 0.22; }
  }
}

function bearAI(dt) {
  if (G.botUltiPending) { B.vx = 0; B.blocking = false; return; }
  if (B.dead || B.stun > 0 || B.state === 'attack') { B.blocking = false; return; }
  const d = DIFF[settings.diff];
  G.aiT -= dt; G.aiBlockT -= dt;
  B.blocking = G.aiBlockT > 0;
  if (B.blocking) { B.state = 'block'; B.vx = 0; return; }
  if (B.state === 'block') B.state = 'idle';
  const dist = Math.abs(P.x - B.x);
  const toward = P.x > B.x ? 1 : -1;
  if (G.aiT <= 0) {
    G.aiT = d.react * (0.7 + Math.random() * 0.6);
    B.aiMove = 0;
    if (B.meter >= 30 && B.cd.ulti <= 0 && dist <= 430 && Math.random() < d.ultiUse) { startBotUlti(); return; }
    if (B.cd.skill2 <= 0 && partner.mode === 'sit' && dist <= 380 && Math.random() < d.skill2Use) { startPartnerStrike(); return; }
    if (P.state === 'attack' && dist < 210 && Math.random() < d.block) { G.aiBlockT = 0.35; return; }
    if (dist > 460 && B.cd.charge <= 0 && Math.random() < d.aggro) { startAttack(B, B.char.moves.charge, 'charge'); sfx('roar'); return; }
    if (B.cd.skill <= 0 && B.char.skillDefs && dist <= 380 && Math.random() < d.skillUse) { startBotSkill(); return; }
    if (dist <= 135) {
      if (B.cd.slam <= 0 && Math.random() < 0.35) { startAttack(B, B.char.moves.slam, 'slam'); B.cd.slam = 5; sfx('roar'); }
      else if (B.cd.swipe <= 0) { startAttack(B, B.char.moves.swipe, 'swipe'); B.cd.swipe = (1.2 + Math.random() * 0.5) * (settings.diff === 'hard' ? 0.6 : settings.diff === 'easy' ? 1.5 : 1); if (Math.random() < d.partnerChance) partnerHop(); }
      else B.aiMove = -toward;
      return;
    }
    if (dist > 120) B.aiMove = Math.random() < 0.88 ? toward : -toward;
  }
  B.vx = (B.aiMove || 0) * d.speed;
  if (B.vx !== 0) { B.state = 'walk'; B.walk += dt * 8; } else B.state = 'idle';
}

/* ---------------- Physics / update ---------------- */
function updateFighter(f, dt) {
  f.t += dt;
  if (f.state === 'walk') f.animT += dt; else f.animT = 0;
  if (f.flash > 0) f.flash -= dt;
  if (f.stun > 0) { f.stun -= dt; if (f.stun <= 0 && !f.dead && f.state !== 'attack') f.state = 'idle'; }
  if (f.flat > 0) f.flat -= dt;
  if (f.dizzy > 0) f.dizzy -= dt;
  for (const k in f.cd) if (f.cd[k] > 0) f.cd[k] -= dt;
  if (f.state === 'attack' && f.attack) {
    const a = f.attack, ph = attackPhase(f);
    if (ph === 'active' && !f.fxSpawned) {
      f.fxSpawned = true;
      const k = f.atkKey, fy = f.y - (f.char && f.char.fxY ? f.char.fxY : 170);
      if (k === 'basic') spawnFx('slash', f.x + f.face * 94, fy, 120, 0.2, f.face);
      if (k === 'j' && f === P) { spawnFx('slash', f.x + f.face * 100, fy, 215, 0.28, f.face); spawnFx('sparkle', f.x + f.face * 110, fy, 110, 0.25); }
      if (k === 'k' && f === P && f.char && !f.char.hasFrog) spawnFx('gold_burst', f.x + f.face * 90, fy, 200, 0.3);
      if (k === 'l') { spawnFx('dash_wave', f.x + f.face * 60, f.y - 135, 320, 0.32, f.face); spawnFx('slash', f.x + f.face * 120, fy, 240, 0.28, f.face); }
      if (k === 'swipe') spawnFx('slash', f.x + f.face * 100, fy, 170, 0.22, f.face);
      if (a.groundFire) { G.firePatch = { x: W / 2, w: W, t: 6 }; G.fireTick = 0; spawnFx('slam', f.x + f.face * 80, GROUND + 10, 320, 0.4); G.shake = Math.max(G.shake, 11); }
    }
    if (f.atkKey === 'l' && ph === 'active') f.x += f.face * 820 * dt;
    if (a.dash && ph === 'active') f.x += f.face * a.dash * dt;
    if ((f.atkKey === 'l' || f.atkKey === 'charge' || a.dash) && ph === 'active') { const o2 = f === P ? B : P; if (o2 && Math.abs(f.x - o2.x) < 74 && (o2.x - f.x) * f.face > 0) f.x = o2.x - f.face * 74; }
    if (f.atkKey === 'charge' && ph === 'active') f.x += f.face * 640 * dt;
    if (f === B && f.atkKey === 'slam' && ph === 'active' && !f.hasHit) {
      f.hasHit = true;
      spawnFx('slam', f.x + f.face * 55, GROUND + 10, 330, 0.42); spawnFx('ring', f.x + f.face * 40, GROUND - 6, 280, 0.35);
      G.shake = Math.max(G.shake, 10); spawnSparks(f.x + f.face * 80, GROUND - 8, '#c9a06a', 16, 1.2);
      const vic = P, dx = (vic.x - f.x) * f.face;
      if (dx > -20 && dx < a.range + vic.radius && vic.y >= GROUND - 40) resolveHit(f, vic, a, DIFF[settings.diff].dmg);
    } else {
      tryAttackHit(f, f === P ? B : P);
    }
    if (f.t >= a.startup + a.active + a.recovery) {
      if (f === P && f.chainJ) { f.chainJ = false; f._chainContinue = true; const cd = (f.char.chainDefs || [])[f.chainIdx] || ATK.j2; f.chainIdx++; f.chainLeft--; startAttack(f, cd, 'j'); }
      else if (f === P && f.chainL) { f.chainL = false; f._chainContinue = true; const cd = (f.char.ultiDefs || [])[f.chainIdx]; f.chainIdx++; f.chainLeft--; if (cd) startAttack(f, cd, 'l'); else { f.state = 'idle'; f.attack = null; f.atkKey = null; f.t = 0; } }
      else if (f === P && f.basicChain) { f.basicChain = false; f.basicAlt = true; f._chainContinue = true; startAttack(f, ATK.basicL, 'basic'); }
      else if (f === B && f.chainSkill) { f.chainSkill = false; f._chainContinue = true; const cd = (f.char.skillDefs || [])[f.chainIdx]; f.chainIdx++; f.chainLeft--; if (cd) startAttack(f, cd, 'skill'); else { f.state = 'idle'; f.attack = null; f.atkKey = null; f.t = 0; } }
      else if (f === B && f.chainL) { f.chainL = false; f._chainContinue = true; const cd = (f.char.ultiDefs || [])[f.chainIdx]; f.chainIdx++; f.chainLeft--; if (cd) startAttack(f, cd, 'l'); else { f.state = 'idle'; f.attack = null; f.atkKey = null; f.t = 0; } }
      else { if (f === P && f.atkKey === 'basic') { if (f.attack === ATK.basicKick) f.basicStep = 0; else if (f.attack === ATK.basic || f.attack === ATK.basicL) f.basicStep = 1; } f.state = 'idle'; f.attack = null; f.atkKey = null; f.t = 0; }
    }
  }
  if (f.state === 'cast' && f.t > 0.3) f.state = 'idle';
  f.vy += 2300 * dt;
  f.x += f.vx * dt; f.y += f.vy * dt;
  if (f.state !== 'attack' && f.stun <= 0 && !f.blocking) f.vx *= (f.y >= GROUND - 0.5) ? 0.55 : 0.98;
  if (f.y >= GROUND) {
    f.y = GROUND;
    if (f.launched && f.vy > 620 && !f.flatPending) {
      f.vy = -f.vy * 0.34; f.launched = 'bounced';
      spawnFx('slam', f.x, GROUND + 8, 250, 0.35); G.shake = Math.max(G.shake, 7); spawnSparks(f.x, GROUND - 6, '#c9a06a', 10, 1);
    } else {
      if (f.launched) { f.launched = false; f.stun = Math.max(f.stun, 0.3); spawnFx('slam', f.x, GROUND + 8, 200, 0.3); }
      f.vy = 0;
    }
    if (f.state === 'jump') f.state = 'idle';
    if (f.flatPending && !f.launched) { f.flatPending = false; f.flat = 1.2; spawnFx('slam', f.x, GROUND + 8, 260, 0.35); }
  }
  f.x = Math.max(70, Math.min(W - 70, f.x));
  const o = f === P ? B : P;
  if (Math.abs(f.x - o.x) < 78 && Math.abs(f.y - o.y) < 60) f.x = o.x + (f.x < o.x ? -78 : 78);
  if (!f.dead && f.state !== 'attack') {
    if (f.state === 'walk' && Math.abs(f.vx) > 20) f.face = f.vx > 0 ? 1 : -1;
    else f.face = (o.x >= f.x) ? 1 : -1;
  }
  f.ghost += (f.hp - f.ghost) * Math.min(1, dt * 3.4);
  if (Math.abs(f.ghost - f.hp) < 0.5) f.ghost = f.hp;
}
function updateEffects(dt) {
  for (const p of G.particles) { p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 500 * dt; p.life -= dt; }
  G.particles = G.particles.filter(p => p.life > 0);
  for (const t of G.texts) { t.y -= 55 * dt; t.life -= dt; }
  G.texts = G.texts.filter(t => t.life > 0);
  for (const fx of G.fx) fx.life -= dt;
  G.fx = G.fx.filter(fx => fx.life > 0);
  for (const w of G.waves) { w.r += 620 * dt; w.life -= dt; }
  G.waves = G.waves.filter(w => w.life > 0);
  if (G.comboTimer > 0) { G.comboTimer -= dt; if (G.comboTimer <= 0) G.combo = 0; }
  if (G.firePatch) {
    const fp = G.firePatch; fp.t -= dt;
    if (fp.t <= 0) G.firePatch = null;
    else if (P && !P.dead && P.y >= GROUND - 2 && Math.abs(P.x - fp.x) <= fp.w / 2) {
      G.fireTick += dt; G.burnFxT += dt;
      if (G.burnFxT >= 0.12) { G.burnFxT = 0; spawnFx('fire', P.x + (Math.random() * 36 - 18), P.y - 64, 150, 0.26); if (Math.random() < 0.6) spawnSparks(P.x, P.y - 90, '#9a94a6', 5, 0.7); }
      if (G.fireTick >= 0.4) { G.fireTick = 0; P.hp -= 2; P.flash = Math.max(P.flash, 0.09); spawnFx('fire', P.x, P.y - 110, 200, 0.34); spawnSparks(P.x, P.y - 70, '#9a94a6', 9, 0.9); if (P.hp <= 0 && !P.dead) { P.hp = 0; P.ghost = 0; P.dead = true; P.state = 'ko'; P.t = 0; spawnFx('ko', P.x, P.y - 165, 340, 0.65); endRound(false); } }
    } else { G.fireTick = 0; G.burnFxT = 0; }
  }
  if (G.shake > 0) G.shake = Math.max(0, G.shake - dt * 42);
}

/* ---------------- Drawing: stage ---------------- */
function drawStage(t) {
  const img = IMG['stage_' + selMap];
  if (img && img.complete && img.naturalWidth) ctx.drawImage(img, 0, 0, W, H);
  else { ctx.fillStyle = '#241536'; ctx.fillRect(0, 0, W, H); }
  ctx.fillStyle = 'rgba(10,4,20,.16)'; ctx.fillRect(0, GROUND - 6, W, H - GROUND + 6);
  ctx.fillStyle = 'rgba(255,183,213,.75)';
  for (let i = 0; i < 22; i++) {
    const px = (i * 173 + t * (14 + (i % 5) * 7)) % (W + 60) - 30;
    const py = (i * 89 + Math.sin(t * .8 + i) * 16 + t * 9) % 560;
    ctx.save(); ctx.translate(px, py); ctx.rotate(t + i); ctx.fillRect(-4, -1.4, 8, 2.8); ctx.restore();
  }
}
function drawFirePatch(t) {
  const fp = G.firePatch; if (!fp) return;
  const img = IMG.fx_fire; if (!img || !img.complete || !img.naturalWidth) return;
  const fade = Math.min(1, fp.t / 0.5);
  const fl = 1 + Math.sin(t * 31) * 0.05 + Math.sin(t * 47) * 0.03;
  const h = 118 * fl, w = fp.w;
  ctx.save();
  ctx.globalAlpha = 0.30 * fade; ctx.fillStyle = '#ff7a26';
  ctx.beginPath(); ctx.ellipse(fp.x, GROUND + 4, w * 0.52, 13, 0, 0, Math.PI * 2); ctx.fill();
  ctx.globalAlpha = 0.95 * fade;
  ctx.drawImage(img, fp.x - w / 2, GROUND + 8 - h, w, h);
  ctx.globalAlpha = 0.55 * fade;
  ctx.drawImage(img, fp.x - w * 0.36, GROUND + 8 - h * 0.78, w * 0.72, h * 0.78);
  ctx.restore();
}
function drawCutin() {
  if (G.cutin <= 0) return;
  const img = IMG[P.char.cutin] || IMG[P.char.poses.l];
  const total = 2.0, p = 1 - G.cutin / total;
  const slide = Math.min(1, p * 3.2), ease = 1 - Math.pow(1 - slide, 3);
  const fade = G.cutin < 0.16 ? G.cutin / 0.16 : 1;
  ctx.save();
  ctx.globalAlpha = 0.55 * fade; ctx.fillStyle = '#07030f'; ctx.fillRect(0, 0, W, H);
  ctx.globalAlpha = fade;
  if (img && img.complete && img.naturalWidth) {
    const h = 680, w = h * img.naturalWidth / img.naturalHeight;
    ctx.drawImage(img, -120 + ease * 130, H + 8 - h, w, h);
  }
  ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, 44); ctx.fillRect(0, H - 44, W, 44);
  ctx.fillStyle = '#9e70ff'; ctx.fillRect(0, 44, W, 3); ctx.fillRect(0, H - 47, W, 3);
  ctx.font = '900 46px Arial'; ctx.textAlign = 'left';
  ctx.fillStyle = '#fff'; ctx.fillText(P.char.ultiName + '!', 330, 108);
  ctx.font = '700 19px Arial'; ctx.fillStyle = '#cdb2ff'; ctx.fillText('ULTIMATE', 332, 136);
  ctx.restore();
}

function drawBotCutin() {
  if (G.botCutin <= 0 || !B || !B.char) return;
  const img = IMG[B.char.cutinImg];
  const total = 2.0, p = 1 - G.botCutin / total;
  const slide = Math.min(1, p * 3.2), ease = 1 - Math.pow(1 - slide, 3);
  const fade = G.botCutin < 0.16 ? G.botCutin / 0.16 : 1;
  ctx.save();
  ctx.globalAlpha = 0.55 * fade; ctx.fillStyle = '#07030f'; ctx.fillRect(0, 0, W, H);
  ctx.globalAlpha = fade;
  if (img && img.complete && img.naturalWidth) {
    const h = 680, w = h * img.naturalWidth / img.naturalHeight;
    ctx.save(); ctx.translate(W, 0); ctx.scale(-1, 1);
    ctx.drawImage(img, -120 + ease * 130, H + 8 - h, w, h);
    ctx.restore();
  }
  ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, 44); ctx.fillRect(0, H - 44, W, 44);
  ctx.fillStyle = '#9e70ff'; ctx.fillRect(0, 44, W, 3); ctx.fillRect(0, H - 47, W, 3);
  ctx.font = '900 46px Arial'; ctx.textAlign = 'right';
  ctx.fillStyle = '#fff'; ctx.fillText(B.char.ultiName + '!', W - 330, 108);
  ctx.font = '700 19px Arial'; ctx.fillStyle = '#cdb2ff'; ctx.fillText('ULTIMATE', W - 332, 136);
  ctx.restore();
}

/* ---------------- Drawing: PNG sprites (girl + frog) ---------------- */
function drawSprite(img, cx, bottomY, drawH, aspect, face, rot, flash, alpha) {
  if (!img || !img.complete || !img.naturalWidth) return;
  const dw = drawH * aspect;
  ctx.save(); ctx.translate(cx, bottomY);
  if (rot) ctx.rotate(rot);
  ctx.scale(face || 1, 1);
  if (alpha !== undefined) ctx.globalAlpha = alpha;
  if (flash) { try { ctx.filter = 'brightness(2.4) saturate(0.15)'; } catch (e) {} }
  ctx.drawImage(img, -dw / 2, -drawH, dw, drawH);
  ctx.restore();
}
function drawCentered(img, x, y, size, alpha, flip) {
  if (!img || !img.complete || !img.naturalWidth) return;
  const h = size, w = size * img.naturalWidth / img.naturalHeight;
  ctx.save(); ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
  ctx.translate(x, y); ctx.scale(flip || 1, 1);
  ctx.drawImage(img, -w / 2, -h / 2, w, h); ctx.restore();
}
function drawShadow(x, w) {
  ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.beginPath(); ctx.ellipse(x, GROUND + 8, w, 10, 0, 0, 7); ctx.fill();
}
function charPose(f) {
  const C = f.char, Z = C.poses;
  if (f.state === 'ko') return { img: IMG[Z.hurt], rot: -f.face * 1.1 };
  if (f.state === 'hit') return { img: IMG[Z.hurt], rot: f.y < GROUND - 4 ? -f.face * 0.38 : 0 };
  if (f.blocking || f.state === 'block' || f.state === 'blockstun') return { img: IMG[Z.block], rot: 0 };
  if (f.state === 'attack' && f.attack) {
    const ph = attackPhase(f), k = f.atkKey;
    if (k === 'basic') {
      const b = Z.basic, air = f.y < GROUND - 4;
      if (ph === 'active') {
        if (air && Z.airKick) return { img: IMG[Z.airKick], rot: 0.1 };
        if (f.attack.poseKey === 'kick' && Z.kick) return { img: IMG[Z.kick], rot: ph === 'startup' ? -0.48 : ph === 'active' ? 0.30 : 0 };
        const arr = (f.basicAlt && b.activeL) ? b.activeL : b.active; return { img: IMG[arr[0]], rot: 0 };
      }
      if (ph === 'startup') return { img: IMG[b.startup], rot: 0 };
      return { img: IMG[(f.basicAlt && b.recoveryL) ? b.recoveryL : b.recovery], rot: 0 };
    }
    if (k === 'slam') return { img: IMG[ph === 'startup' ? Z.slamUp : Z.slamDown], rot: 0 };
    if (f.attack.poseAs) { const pa = f.attack.poseAs; if (pa === 'slam') return { img: IMG[ph === 'startup' ? Z.slamUp : Z.slamDown], rot: 0 }; return { img: IMG[Z[pa] || Z.idle], rot: 0 }; }
    if (f.attack.poseKey === 'kick' && ph !== 'startup') return { img: IMG[Z.kick], rot: 0 };
    return { img: IMG[Z[k] || Z.idle], rot: 0 };
  }
  if (f.state === 'cast') return { img: IMG[Z.cast || Z.j || Z.idle], rot: 0 };
  if (f.y < GROUND - 4) return { img: IMG[Z.jump || Z.idle], rot: 0 };
  if (f.state === 'walk') { const fr = Z.run; return { img: IMG[fr[Math.floor(f.animT / (C.runDur || 0.12)) % fr.length]], rot: 0 }; }
  return { img: IMG[Z.idle], rot: 0 };
}
function drawFighter(f, t) {
  drawShadow(f.x, f === B ? 82 : 56);
  const pose = charPose(f);
  const dH = f.flat > 0 ? f.char.drawH * 0.14 : f.char.drawH, dA = f.flat > 0 ? f.char.aspect * 8.2 : f.char.aspect;
  const dy = f.state === 'idle' ? Math.sin(t * 2.2) * 3 : 0;
  if (f === P && f.state === 'attack' && f.atkKey === 'l' && B.launched) {
    f.volleyT += 1 / 60;
    if (f.volleyT > 0.13) { f.volleyT = 0; spawnFx('star', B.x + (Math.random() * 90 - 45), B.y - 190 - Math.random() * 110, 165, 0.3); spawnFx('sparkle', B.x, B.y - 150, 130, 0.3); }
  }
  if (f.state === 'attack' && f.attack && f.attack.dash && attackPhase(f) === 'active' && Math.random() < 0.55) spawnFx('sparkle', f.x - f.face * 26, f.y - 175 + (Math.random() * 60 - 30), 95, 0.28);
  if (f.state === 'attack' && (f.atkKey === 'l' || (f.atkKey === 'j' && f.attack && f.attack.dash)) && attackPhase(f) === 'active') {
    drawSprite(pose.img, f.x - f.face * 84, f.y + dy + 4, dH, dA, f.face, 0, false, 0.14);
    drawSprite(pose.img, f.x - f.face * 42, f.y + dy + 4, dH, dA, f.face, 0, false, 0.28);
  }
  drawSprite(pose.img, f.x, f.y + dy + 4, dH, dA, f.face, pose.rot, f.flash > 0.05);
  if (f.flash > 0.05) drawSprite(pose.img, f.x, f.y + dy + 4, dH, dA, f.face, pose.rot, true);
  if (f.dizzy > 0 && !f.dead) for (let i = 0; i < 3; i++) { const an = t * 4 + i * 2.1; drawCentered(IMG.fx_star, f.x + Math.cos(an) * 46, f.y - dH - 12 + Math.sin(an) * 9, 30, 1, 0.95); }
  if (f.blocking || f.state === 'block' || f.state === 'blockstun')
    drawCentered(IMG.fx_shield, f.x + f.face * (f === B ? 78 : 62), f.y - 150, f === B ? 190 : 168, 0.9, 1);
}
function drawFrog(t) {
  let img = IMG.frog_idle, face = P ? P.face : 1, drawH = 118, dy = 0, rot = 0, asp = 430 / 300;
  if (frog.mode === 'sit') {
    drawShadow(frog.x, 36);
    const br = Math.sin(t * 3.4) * 0.035, sq = Math.max(0, frog.squash || 0);
    drawH = 118 * (1 + br) * (1 - sq * 0.55);
    asp = (430 / 300) * (1 - br * 0.7) * (1 + sq * 0.4);
    dy = Math.sin(t * 3) * 2;
  }
  else if (frog.mode === 'grow') img = (frog.t / frog.dur) < 0.45 ? IMG.frog_crouch : IMG.frog_angry;
  else if (frog.mode === 'punch') img = IMG.frog_angry;
  else if (frog.mode === 'kick') { img = IMG.frog_spin; rot = (frog.t / frog.dur) * Math.PI * 2; }
  else if (frog.mode === 'leap') { img = IMG.frog_spin; rot = (frog.t / frog.dur) * Math.PI * 1.8; }
  else if (frog.mode === 'crush') img = IMG.frog_impact;
  else if (frog.mode === 'ultileap') { img = IMG.frog_fly; rot = Math.sin(frog.t * 12) * 0.07; }
  else if (frog.mode === 'ulticrush') img = IMG.frog_impact;
  else if (frog.mode === 'hopout') { img = IMG.frog_fly; rot = Math.sin(frog.t * 16) * 0.09; }
  else if (frog.mode === 'impact' || frog.mode === 'hopimpact') { img = IMG.frog_impact; drawH = 128; }
  else if (frog.mode === 'back' || frog.mode === 'hopback') { img = IMG.frog_return; face = (frog.toX - frog.fromX) >= 0 ? -1 : 1; rot = Math.sin(frog.t * 12) * 0.06; }
  if (frog.mode !== 'sit') { let sm = frog.scale || 1; if (frog.mode === 'crush' || frog.mode === 'ulticrush') { sm *= 1 - 0.16 * Math.sin(Math.min(1, frog.t / frog.dur) * Math.PI); dy -= Math.abs(Math.sin(frog.t * 7)) * 9; } drawH = drawH * sm; drawShadow(frog.x, 36 * sm); }
  drawSprite(img, frog.x, frog.y + dy + 3, drawH, asp, face, rot, false);
}
function drawEffects() {
  for (const w of G.waves) { ctx.strokeStyle = 'rgba(255,210,140,' + (w.life * 2.2) + ')'; ctx.lineWidth = 6;
    ctx.beginPath(); ctx.ellipse(w.x, w.y - 4, w.r, w.r * 0.22, 0, 0, 7); ctx.stroke(); }
  for (const fx of G.fx) {
    const pr = 1 - fx.life / fx.max;
    drawCentered(fx.img, fx.x, fx.y, fx.size * (0.85 + 0.35 * pr), Math.min(1, fx.life / fx.max * 1.5), fx.flip);
  }
  for (const p of G.particles) { ctx.globalAlpha = Math.max(0, p.life / p.max); ctx.fillStyle = p.color; ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size); }
  ctx.globalAlpha = 1;
  ctx.font = '900 22px Arial'; ctx.textAlign = 'center';
  for (const t of G.texts) { ctx.globalAlpha = Math.min(1, t.life * 2); ctx.fillStyle = t.color; ctx.fillText(t.txt, t.x, t.y); }
  ctx.globalAlpha = 1;
}

/* ---------------- Round flow ---------------- */
const announceEl = document.getElementById('announce');
const announceImg = document.getElementById('announce-img');
let announceTO = null;
const ANN = { 'ROUND 1': 'round1', 'ROUND 2': 'round2', 'ROUND 3': 'round3', 'FIGHT!': 'fight', 'K.O.!': 'ko', 'TIME UP': 'timeup' };
function announce(txt, ms) {
  const key = ANN[txt]; if (!key) return;
  if (ANN_VOICE[txt]) voice(ANN_VOICE[txt]);
  announceImg.src = 'assets/announce/' + key + '.webp';
  announceEl.style.opacity = 1;
  if (announceTO) clearTimeout(announceTO);
  announceTO = setTimeout(() => { announceEl.style.opacity = 0; }, ms || 800);
}


function startMatch() {
  if (IS_TOUCH) { try { const de = document.documentElement; if (de.requestFullscreen && !document.fullscreenElement) de.requestFullscreen().catch(() => {}); if (screen.orientation && screen.orientation.lock) screen.orientation.lock('landscape').catch(() => {}); } catch (e) {} }
  G.winsP = 0; G.winsB = 0; G.round = 1;
  const C = CHARS[selChar];
  el('name-p').textContent = C.name; el('name-b').textContent = BOTS[selBot].name;
  el('portrait-p').src = 'assets/ui/portrait_' + selChar + '.webp';
  el('portrait-b').src = 'assets/ui/portrait_' + selBot + '.webp';
  renderPips();
  showScreen('screen-fight'); startRound();
}
function startRound() {
  const d = DIFF[settings.diff];
  P = baseFighter(300, 1, 300); B = baseFighter(980, -1, d.hp * 3); // HP logic x3 (+200%): fights last longer, bar UI unchanged
  P.char = CHARS[selChar]; B.char = BOTS[selBot];
  frog.mode = 'sit'; frog.x = P.x - 82; frog.y = GROUND;
  partner.mode = 'sit'; partner.x = B.x - B.face * 88; partner.y = GROUND; partner.hopCd = 0; partner.t = 0; partner.scale = 1;
  G.time = settings.time; G.combo = 0; G.comboTimer = 0; G.particles = []; G.texts = []; G.waves = [];
  G.aiT = 0; G.aiBlockT = 0; G.hitstop = 0; G.paused = false; G.fx = []; G.cutin = 0; G.ultiPending = false; G.ultiT = 0; G.botCutin = 0; G.botUltiPending = false; G.botUltiT = 0; G.firePatch = null; G.fireTick = 0; G.burnFxT = 0;
  document.getElementById('match-overlay').classList.add('hidden');
  applyHpBar();
  document.getElementById('pause-overlay').classList.add('hidden');
  G.mode = 'intro';
  announce('ROUND ' + G.round, 1000);
  setTimeout(() => { if (G.mode === 'intro') { announce('FIGHT!', 550); G.mode = 'fight'; } }, 1100);
  updateHUD();
}
function endRound(playerWon) {
  if (G.mode === 'roundEnd' || G.mode === 'matchEnd') return;
  G.mode = 'roundEnd';
  if (playerWon) G.winsP++; else G.winsB++;
  announce((P.dead || B.dead) ? 'K.O.!' : 'TIME UP', 1500);
  if (P.dead || B.dead) sfx('ko');
  setTimeout(() => {
    if (G.winsP >= settings.rounds || G.winsB >= settings.rounds) {
      G.mode = 'matchEnd';
      document.getElementById('match-result-img').src = 'assets/announce/' + (G.winsP > G.winsB ? 'youwin' : 'youlose') + '.webp';
      voice(G.winsP > G.winsB ? 'youwin' : 'gameover');
      document.getElementById('match-overlay').classList.remove('hidden');
    } else { G.round++; startRound(); }
  }, 2300);
  updateHUD();
}

/* ---------------- HUD ---------------- */
const el = id => document.getElementById(id);
function renderPips() {
  const mk = w => { let h = ''; for (let i = 0; i < (settings.rounds || 2); i++) h += '<span class="pip' + (i < w ? ' on' : '') + '"></span>'; return h; };
  el('pips-p').innerHTML = mk(G.winsP); el('pips-b').innerHTML = mk(G.winsB);
}
function updateHUD() {
  if (!P || !B) return;
  el('hp-p').style.width = (P.hp / P.maxHp * 100) + '%';
  el('ghost-p').style.width = (P.ghost / P.maxHp * 100) + '%';
  el('hp-b').style.width = (B.hp / B.maxHp * 100) + '%';
  el('ghost-b').style.width = (B.ghost / B.maxHp * 100) + '%';
  el('meter-p').style.width = P.meter + '%';
  el('meter-b').style.width = B.meter + '%';
  el('timer').textContent = Math.max(0, Math.ceil(G.time));
  el('round-label').textContent = 'ROUND ' + G.round;
  renderPips();
  const comboEl = el('combo');
  if (G.combo >= 2) { comboEl.classList.remove('hidden'); comboEl.textContent = G.combo + ' HITS'; } else comboEl.classList.add('hidden');
}

/* ---------------- Main loop ---------------- */
let lastT = 0;
function loop(ts) {
  if (IS_TOUCH && ++touchFrame % 5 === 0) syncTouchUI();
  requestAnimationFrame(loop);
  const t = ts / 1000;
  let dt = Math.min(0.033, t - (lastT || t)); lastT = t;
  if (!P || !document.getElementById('screen-fight').classList.contains('active')) return;
  if (!G.paused) {
    if (G.cutin > 0) G.cutin -= dt;
    if (G.ultiPending && P) { G.ultiT += dt; P.t = 0; if (G.ultiT >= 0.5) { G.ultiPending = false; startAttack(P, P.char.skills.l, 'l'); } }
    if (G.botCutin > 0) G.botCutin -= dt;
    if (G.botUltiPending && B) { G.botUltiT += dt; B.t = 0; if (G.botUltiT >= 0.5) { G.botUltiPending = false; startAttack(B, B.char.ultiDefs[0], 'l'); } }
    if (G.hitstop > 0) { G.hitstop -= dt; }
    else {
      if (G.mode === 'fight') {
        playerControl(dt); playerSkills(); bearAI(dt);
        G.time -= dt;
        if (G.time <= 0) { G.time = 0; endRound(P.hp >= B.hp); }
      } else if (G.mode === 'intro' || G.mode === 'roundEnd' || G.mode === 'matchEnd') {
        P.vx = 0; B.vx = 0;
      }
      if (G.mode !== 'matchEnd') { updateFighter(P, dt); updateFighter(B, dt); updateFrog(dt); updatePartner(dt); }
      updateEffects(dt);
    }
  }
  ctx.save();
  if (G.shake > 0) ctx.translate((Math.random() - 0.5) * G.shake, (Math.random() - 0.5) * G.shake);
  drawStage(t);
  drawFirePatch(t);
  if (P.char && P.char.hasFrog && frog.mode === 'sit') drawFrog(t);
  if (B.char && B.char.partner && partner.mode === 'sit') drawPartner(t);
  drawFighter(B, t); drawFighter(P, t);
  if (P.char && P.char.hasFrog && frog.mode !== 'sit') drawFrog(t);
  if (B.char && B.char.partner && partner.mode !== 'sit') drawPartner(t);
  drawEffects();
  drawCutin();
  drawBotCutin();
  ctx.restore();
  updateHUD();
}
requestAnimationFrame(loop);

/* ---------------- Input ---------------- */
window.addEventListener('keydown', e => {
  keys[e.code] = true;
  if (document.getElementById('screen-fight').classList.contains('active')) {
    if (['KeyA', 'KeyD', 'KeyW', 'KeyS', 'KeyJ', 'KeyK', 'KeyL', 'KeyI', 'KeyQ'].includes(e.code)) e.preventDefault();
    if (e.code === 'KeyP' && !e.repeat && (G.mode === 'fight' || G.paused)) togglePause();
  }
});
window.addEventListener('keyup', e => { keys[e.code] = false; });
function togglePause() {
  G.paused = !G.paused;
  document.getElementById('pause-overlay').classList.toggle('hidden', !G.paused);
}

/* ---------------- Screens ---------------- */
function showScreen(id) {
  document.querySelectorAll('.screen').forEach(s => s.classList.toggle('active', s.id === id));
  if (document.body && document.body.classList) document.body.classList.toggle('fight-mode', id === 'screen-fight');
}
function goSettings() { showScreen('screen-settings'); }
document.getElementById('btn-versus').addEventListener('click', () => { audio(); startMusic(); showScreen('screen-select'); });
document.getElementById('btn-settings').addEventListener('click', goSettings);
document.getElementById('btn-help').addEventListener('click', () => showScreen('screen-help'));
document.getElementById('btn-help-back').addEventListener('click', () => showScreen('screen-menu'));
document.getElementById('btn-settings-back').addEventListener('click', () => showScreen('screen-menu'));
document.getElementById('btn-select-back').addEventListener('click', () => showScreen('screen-menu'));
document.getElementById('btn-fight').addEventListener('click', () => { audio(); startMatch(); });
function wirePick(gridId, attr, set) {
  const grid = document.getElementById(gridId); if (!grid) return;
  grid.querySelectorAll('.pick-card').forEach(card => {
    card.addEventListener('click', () => {
      grid.querySelectorAll('.pick-card').forEach(c => c.classList.remove('selected'));
      card.classList.add('selected'); set(card.getAttribute(attr));
    });
  });
}
wirePick('pick-char', 'data-char', v => { selChar = v; });

wirePick('pick-bot', 'data-bot', v => { selBot = v; });
wirePick('pick-map', 'data-map', v => { selMap = v; });
document.querySelectorAll('.pill-img').forEach(pill => {
  pill.addEventListener('click', () => {
    document.querySelectorAll('.pill-img').forEach(x => x.classList.remove('selected'));
    pill.classList.add('selected');
    settings.diff = pill.getAttribute('data-diff');
    syncSetPills();
    saveSettings();
  });
});
document.getElementById('btn-pause').addEventListener('click', togglePause);
document.getElementById('btn-resume').addEventListener('click', togglePause);
document.getElementById('btn-restart').addEventListener('click', () => { G.paused = false; el('pause-overlay').classList.add('hidden'); startMatch(); });
document.getElementById('btn-quit').addEventListener('click', () => { G.paused = false; showScreen('screen-menu'); });
document.getElementById('btn-rematch').addEventListener('click', startMatch);
document.getElementById('btn-tomenu').addEventListener('click', () => showScreen('screen-menu'));

/* ---------------- Settings UI ---------------- */
function bindRange(id, valId, key) {
  const inp = document.getElementById(id);
  inp.value = settings[key];
  document.getElementById(valId).textContent = settings[key] + '%';
  inp.addEventListener('input', () => {
    settings[key] = parseInt(inp.value, 10);
    document.getElementById(valId).textContent = inp.value + '%';
    saveSettings(); if (key === 'music') startMusic();
  });
}
bindRange('set-master', 'val-master', 'master');
bindRange('set-music', 'val-music', 'music');
bindRange('set-sfx', 'val-sfx', 'sfx');
function syncSetPills() {
  document.querySelectorAll('.set-pills').forEach(g => {
    const k = g.getAttribute('data-key');
    g.querySelectorAll('button').forEach(b => b.classList.toggle('selected', String(settings[k]) === b.getAttribute('data-val')));
  });
}
document.querySelectorAll('.set-pills').forEach(g => {
  const k = g.getAttribute('data-key');
  g.querySelectorAll('button').forEach(b => b.addEventListener('click', () => {
    const v = b.getAttribute('data-val');
    settings[k] = (k === 'diff' || k === 'hpbar') ? v : parseInt(v, 10);
    saveSettings(); syncSetPills();
    if (k === 'diff') document.querySelectorAll('.pill-img').forEach(x => x.classList.toggle('selected', x.getAttribute('data-diff') === settings.diff));
    if (k === 'hpbar') applyHpBar();
  }));
});
syncSetPills();
function applyHpBar() { const h = { slim: '1.563cqw', normal: '2.031cqw', thick: '2.813cqw' }[settings.hpbar] || '2.031cqw'; ['hpwrap-p', 'hpwrap-b'].forEach(id => { const w = document.getElementById(id); if (w) w.style.height = h; }); }
applyHpBar();

// ---------- mobile touch controls ----------
const IS_TOUCH = (() => { try { return ('ontouchstart' in window) || (typeof navigator !== 'undefined' && navigator.maxTouchPoints > 0) || (window.matchMedia && matchMedia('(pointer: coarse)').matches); } catch (e) { return false; } })();
if (IS_TOUCH && document.body) document.body.classList.add('is-touch');
const fsBtn = el('fs-btn');
if (fsBtn) fsBtn.addEventListener('click', () => {
  try {
    if (document.fullscreenElement) { document.exitFullscreen(); }
    else { const de = document.documentElement; if (de.requestFullscreen) de.requestFullscreen().catch(() => {}); if (screen.orientation && screen.orientation.lock) screen.orientation.lock('landscape').catch(() => {}); }
  } catch (e) {}
});
const touchUI = document.getElementById('touch-ui');
let touchFrame = 0;
function syncTouchUI() {
  if (!touchUI) return;
  const on = IS_TOUCH && G.mode === 'fight';
  touchUI.classList.toggle('on', on);
  if (!on || !P || !P.cd) return;
  const ready = (id, ok) => { const el = document.getElementById(id); if (el) el.classList.toggle('ready', !!ok); };
  ready('tb-i', P.cd.basic <= 0);
  ready('tb-j', P.cd.j <= 0);
  ready('tb-k', P.cd.k <= 0 && typeof frog !== 'undefined' && frog.mode === 'sit');
  ready('tb-ulti', P.meter >= 30 && P.cd.l <= 0);
  ready('tb-q', P.cd.blink <= 0);
  ready('tb-block', true);
  // mirror keyboard input onto the touch controls, so testing with WASD + IJKLQ
  // in device emulation also moves the stick and presses the buttons
  if (typeof stickId !== 'undefined' && stickId === null && knobEl && stickEl) {
    const kx = (keys['KeyD'] ? 1 : 0) - (keys['KeyA'] ? 1 : 0), ky = (keys['KeyS'] ? 1 : 0) - (keys['KeyW'] ? 1 : 0);
    const r = stickEl.getBoundingClientRect();
    knobEl.style.transform = 'translate(calc(-50% + ' + (kx * r.width * 0.16) + 'px), calc(-50% + ' + (ky * r.width * 0.16) + 'px))';
  }
  const press = (id, code) => { const el = document.getElementById(id); if (el) el.classList.toggle('active', !!keys[code]); };
  press('tb-i', 'KeyI'); press('tb-j', 'KeyJ'); press('tb-k', 'KeyK'); press('tb-ulti', 'KeyL'); press('tb-q', 'KeyQ'); press('tb-block', 'KeyS');
}
function bindTBtn(id, code) {
  const el = document.getElementById(id); if (!el) return;
  el.addEventListener('pointerdown', e => { e.preventDefault(); keys[code] = true; el.classList.add('active'); });
  const off = () => { keys[code] = false; el.classList.remove('active'); };
  el.addEventListener('pointerup', off); el.addEventListener('pointercancel', off); el.addEventListener('pointerleave', off);
}
bindTBtn('tb-i', 'KeyI'); bindTBtn('tb-j', 'KeyJ'); bindTBtn('tb-k', 'KeyK'); bindTBtn('tb-ulti', 'KeyL'); bindTBtn('tb-q', 'KeyQ'); bindTBtn('tb-block', 'KeyS');
const stickEl = document.getElementById('stick'), knobEl = document.getElementById('stick-knob');
let stickId = null;
function stickSet(e) {
  const r = stickEl.getBoundingClientRect();
  let dx = (e.clientX - (r.left + r.width / 2)) / (r.width / 2), dy = (e.clientY - (r.top + r.height / 2)) / (r.height / 2);
  const m = Math.hypot(dx, dy); if (m > 1) { dx /= m; dy /= m; }
  if (knobEl) knobEl.style.transform = 'translate(calc(-50% + ' + (dx * r.width * 0.16) + 'px), calc(-50% + ' + (dy * r.width * 0.16) + 'px))';
  keys['KeyA'] = dx < -0.35; keys['KeyD'] = dx > 0.35; keys['KeyW'] = dy < -0.55; keys['KeyS'] = dy > 0.5;
}
function stickReset() { stickId = null; keys['KeyA'] = keys['KeyD'] = keys['KeyW'] = keys['KeyS'] = false; if (knobEl) knobEl.style.transform = 'translate(-50%, -50%)'; }
if (stickEl) {
  stickEl.addEventListener('pointerdown', e => { e.preventDefault(); stickId = e.pointerId; if (stickEl.setPointerCapture) try { stickEl.setPointerCapture(e.pointerId); } catch (err) {} stickSet(e); });
  stickEl.addEventListener('pointermove', e => { if (stickId === e.pointerId) stickSet(e); });
  stickEl.addEventListener('pointerup', e => { if (stickId === e.pointerId) stickReset(); });
  stickEl.addEventListener('pointercancel', e => { if (stickId === e.pointerId) stickReset(); });
}
