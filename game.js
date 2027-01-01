'use strict';

const arena = document.querySelector('#arena');
const heart = document.querySelector('#heart');
const arrow = document.querySelector('#keyboard-arrow');
const timer = document.querySelector('#timer');
const record = document.querySelector('#record');
const roundNumber = document.querySelector('#round');
const stageLabel = document.querySelector('#stage-label');
const difficulty = document.querySelector('#difficulty');
const start = document.querySelector('#start');
const replay = document.querySelector('#replay');
const assist = document.querySelector('#assist');
const stop = document.querySelector('#stop');
const nearMiss = document.querySelector('#near-miss');
const prize = document.querySelector('#prize');
const result = document.querySelector('#result');
const roundNote = document.querySelector('#round-note');
const newEnvelope = document.querySelector('#new-envelope');
const mailButtons = [...document.querySelectorAll('#mail-list button')];
const mailCount = document.querySelector('#mail-count');
const mailDialog = document.querySelector('#mail-dialog');
const mailLetters = [...mailDialog.querySelectorAll('article')];
const mailNext = document.querySelector('#mail-next');
const mailPostcard = document.querySelector('#mail-postcard');
const readNote = document.querySelector('#read-note');
const postcard = document.querySelector('#postcard');
const postcardStatus = document.querySelector('#postcard-status');
const grandGift = document.querySelector('#grand-gift');
const giftStatus = document.querySelector('#gift-status');
const gift = document.querySelector('#gift');
const gate = document.querySelector('#gate');
const unlock = document.querySelector('#unlock');
const firstName = document.querySelector('#first-name');
const unlockStatus = document.querySelector('#unlock-status');
const reveal = document.querySelector('#reveal');
const revealTitle = document.querySelector('#reveal-title');
const photos = [...reveal.querySelectorAll('img')];
const confetti = document.querySelector('#confetti');
const announcement = document.querySelector('#announcement');
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const touchScreen = matchMedia('(pointer: coarse)');
const speech = window.speechSynthesis;
const localeTime = new Intl.NumberFormat('pt-BR', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});
const directions = {
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
};
const roundMessages = ['Vai, lindinha!', 'Capricha, meu bem!', 'Vai lá, xodó!'];
const catchMessages = [
  'Até o coração quis ficar pertinho de você.',
  'Pronto, já arranjei outra desculpa pra te ver sorrir.',
  'Esse coração corre depressa, mas você pegou direitinho.',
];
const colors = ['#ffe4a8', '#fff7df', '#ffc7df', '#c6dfff', '#ffbe76'];
const recordKeys = { manso: 'latter-record-manso-v1', fugitivo: 'latter-record-v1' };
const progressKey = 'latter-mail-v1';
const progress = { delivered: 0, opened: 0, grand: false };
const allLetters = (1 << mailButtons.length) - 1;
const best = { manso: null, fugitivo: null };

let mode = difficulty.querySelector('input:checked').value;
let round = 0;
let frame = 0;
let roundStart = 0;
let previousFrame = 0;
let nextTurn = 0;
let nextPause = 0;
let pauseUntil = 0;
let nearMissTimeout = 0;
let opening = false;
let assisted = false;
let touchRound = false;
let keyboardMode = false;
let playing = false;
let shownTick = -1;
let x = 0;
let y = 0;
let vx = 0;
let vy = 0;
let arrowX = 0;
let arrowY = 0;
let width = 0;
let height = 0;
let inset = 0;
let encryptedPhotos = null;
let reading = null;
const heldKeys = new Set();

function formatTime(milliseconds) {
  return `${localeTime.format(milliseconds / 1000)} s`;
}

function updateTimer(milliseconds) {
  const centiseconds = Math.round(milliseconds / 10);
  if (centiseconds === shownTick) return;
  shownTick = centiseconds;
  timer.firstChild.nodeValue = localeTime.format(centiseconds / 100);
}

function updateRecord() {
  try {
    const saved = Number(localStorage.getItem(recordKeys[mode]));
    if (saved > 0 && Number.isFinite(saved)) best[mode] = Math.min(best[mode] ?? Infinity, saved);
  } catch {
    // The current session still has a record.
  }
  record.textContent = best[mode] === null ? '—' : formatTime(best[mode]);
}

function readProgress() {
  try {
    const saved = JSON.parse(localStorage.getItem(progressKey));
    if (!saved) return;
    if (Number.isInteger(saved.delivered)) {
      progress.delivered = Math.max(progress.delivered, Math.min(saved.delivered, mailButtons.length));
    }
    if (Number.isInteger(saved.opened) && saved.opened >= 0) {
      progress.opened |= saved.opened & ((1 << progress.delivered) - 1);
    }
    progress.grand ||= saved.grand === true;
  } catch {
    // The mail collection remains available for this visit.
  }
}

function saveProgress() {
  try {
    readProgress();
    localStorage.setItem(progressKey, JSON.stringify(progress));
  } catch {
    // The mail collection remains available for this visit.
  }
}

function updateMailbox() {
  mailCount.textContent = `${progress.delivered} de ${mailButtons.length} liberados`;
  mailButtons.forEach((button, index) => {
    const locked = index >= progress.delivered;
    button.disabled = playing || locked;
    button.dataset.locked = String(locked);
    const opened = Boolean(progress.opened & (1 << index));
    button.querySelector('small').textContent = locked ? 'Selado' : opened ? 'Lido' : 'Pra ler';
  });
  const completed = progress.opened === allLetters;
  postcard.disabled = playing || !completed;
  postcardStatus.textContent = completed ? 'Disponível' : 'Leia os três envelopes';
  grandGift.disabled = playing || opening || !progress.grand;
  giftStatus.textContent = progress.grand ? opening ? 'Na área do jogo' : 'Disponível' : 'Pegue o Coração Fugitivo';
}

function openEnvelope(index) {
  if (playing || mailDialog.open || !Number.isInteger(index)) return;
  readProgress();
  const isPostcard = index === mailButtons.length;
  if (isPostcard ? progress.opened !== allLetters : index < 0 || index >= progress.delivered) return;
  if (!isPostcard) {
    progress.opened |= 1 << index;
    saveProgress();
    updateMailbox();
  }
  mailLetters.forEach((letter, letterIndex) => { letter.hidden = letterIndex !== index; });
  const heading = mailLetters[index].querySelector('h2');
  mailDialog.setAttribute('aria-labelledby', heading.id);
  mailNext.hidden = progress.delivered === mailButtons.length || replay.hidden || replay.disabled;
  mailPostcard.hidden = isPostcard || progress.opened !== allLetters;
  mailDialog.showModal();
  heading.focus({ preventScroll: true });
}

function localPortugueseVoice() {
  return speech?.getVoices().find(voice => voice.localService && /^pt-BR$/i.test(voice.lang));
}

function updateReadNote() {
  readNote.hidden = !localPortugueseVoice();
}

function stopReading() {
  if (!reading) return;
  reading = null;
  speech.cancel();
  readNote.textContent = 'Ouvir a leitura';
}

function readLetter() {
  if (reading) {
    stopReading();
    return;
  }
  const voice = localPortugueseVoice();
  if (!voice) return;
  const line = new SpeechSynthesisUtterance(document.querySelector('#mail-voice-text').textContent);
  line.voice = voice;
  line.lang = 'pt-BR';
  const finish = () => {
    if (reading !== line) return;
    reading = null;
    readNote.textContent = 'Ouvir a leitura';
  };
  line.onend = finish;
  line.onerror = finish;
  reading = line;
  readNote.textContent = 'Parar leitura';
  speech.speak(line);
}

function bound(value, low, high) {
  return Math.min(Math.max(value, low), high);
}

function measureArena() {
  width = arena.clientWidth;
  height = arena.clientHeight;
  inset = heart.offsetWidth / 2 + 8;
}

function drawAim() {
  arrow.style.left = `${arrowX}px`;
  arrow.style.top = `${arrowY}px`;
}

function drawHeart() {
  heart.style.left = `${x}px`;
  heart.style.top = `${y}px`;
}

function turn(elapsed) {
  const angle = Math.random() * Math.PI * 2;
  const diagonal = Math.hypot(width, height);
  const hard = mode === 'fugitivo';
  const pace = hard
    ? Math.min(diagonal * (touchRound ? 1.95 : 1.16), touchRound ? 1450 : 1260)
    : Math.min(diagonal * 0.52, 410);
  const slowdown = Math.min(elapsed / 24000, hard ? 0.32 : 0.48);
  const variation = Math.random();
  const speed = pace * (0.82 + variation * (hard ? 0.65 : 0.24) - slowdown);
  vx = Math.cos(angle) * speed;
  vy = Math.sin(angle) * speed;
  const randomTurn = Math.random();
  nextTurn = elapsed + (hard ? 120 + randomTurn * 245 : 430 + randomTurn * 390);
}

function resting(elapsed) {
  if (mode === 'fugitivo') return false;
  if (elapsed >= nextPause) {
    pauseUntil = elapsed + 260;
    nextPause = elapsed + 2800 + Math.random() * 800;
  }
  return elapsed < pauseUntil;
}

function animate(now) {
  const elapsed = now - roundStart;
  const step = Math.min((now - previousFrame) / 1000, 0.033);
  previousFrame = now;
  updateTimer(elapsed);
  if (mode === 'manso' && !assisted && elapsed >= 15000 && assist.hidden) {
    assist.hidden = false;
    announcement.textContent = 'Uma ajudinha está disponível.';
  }

  if (reducedMotion.matches) {
    if (elapsed >= nextTurn) {
      x = inset + Math.random() * (width - inset * 2);
      y = inset + Math.random() * (height - inset * 2);
      nextTurn = elapsed + (mode === 'fugitivo' ? 660 : assisted ? 1450 : 1000);
      drawHeart();
    }
  } else if (!resting(elapsed)) {
    if (elapsed >= nextTurn) turn(elapsed);
    const helpMultiplier = touchRound ? 0.4 : 0.55;
    const movement = assisted ? step * helpMultiplier : step;
    x += vx * movement;
    y += vy * movement;
    if (x < inset || x > width - inset) vx *= -1;
    if (y < inset || y > height - inset) vy *= -1;
    x = bound(x, inset, width - inset);
    y = bound(y, inset, height - inset);
    drawHeart();
  }

  if (heldKeys.size) {
    for (const key of heldKeys) {
      const [dx, dy] = directions[key];
      arrowX = bound(arrowX + dx * 540 * step, 0, width);
      arrowY = bound(arrowY + dy * 540 * step, 0, height);
    }
    drawAim();
  }

  frame = requestAnimationFrame(animate);
}

function beginRound(event) {
  if (playing || replay.disabled) return;
  round += 1;
  playing = true;
  keyboardMode = event.detail === 0;
  opening = false;
  assisted = false;
  touchRound = touchScreen.matches || event.pointerType === 'touch';
  nextPause = 2000;
  pauseUntil = 0;
  heldKeys.clear();
  roundNumber.textContent = String(round).padStart(2, '0');
  stageLabel.textContent = roundMessages[(round - 1) % roundMessages.length];
  announcement.textContent = `Rodada ${round}. ${stageLabel.textContent}`;
  updateTimer(0);
  updateMailbox();

  start.hidden = true;
  replay.hidden = true;
  assist.hidden = true;
  stop.hidden = false;
  difficulty.disabled = true;
  prize.hidden = true;
  gate.hidden = true;
  reveal.hidden = true;
  for (const photo of photos) {
    if (!photo.hasAttribute('src')) continue;
    URL.revokeObjectURL(photo.src);
    photo.removeAttribute('src');
  }
  confetti.replaceChildren();
  gift.classList.remove('is-opening');
  gift.removeAttribute('aria-disabled');
  arena.dataset.state = 'playing';
  heart.hidden = false;
  heart.disabled = false;
  arrow.hidden = !keyboardMode;
  measureArena();
  x = width / 2;
  y = height / 2;
  if (mode === 'fugitivo') {
    const angle = Math.random() * Math.PI * 2;
    x += Math.cos(angle) * (width / 2 - inset) * 0.65;
    y += Math.sin(angle) * (height / 2 - inset) * 0.65;
  }
  arrowX = width / 2;
  arrowY = height * 0.78;
  drawHeart();
  drawAim();

  arena.tabIndex = 0;
  arena.scrollIntoView({ block: 'nearest' });
  arena.focus({ preventScroll: true });
  roundStart = performance.now();
  previousFrame = roundStart;
  turn(0);
  if (reducedMotion.matches) nextTurn = mode === 'fugitivo' ? 660 : 1000;
  frame = requestAnimationFrame(animate);
}

function showNearMiss() {
  nearMiss.hidden = false;
  window.clearTimeout(nearMissTimeout);
  nearMissTimeout = window.setTimeout(() => { nearMiss.hidden = true; }, 680);
}

function slowHeart() {
  if (!playing || assisted || mode === 'fugitivo') return;
  assisted = true;
  assist.hidden = true;
  stageLabel.textContent = 'Agora vai, meu bem!';
  announcement.textContent = 'Ajudinha ativada. O coração ficou mais devagar.';
  arena.focus({ preventScroll: true });
}

function celebrate(originX, originY, fireworks = false) {
  if (reducedMotion.matches) return;
  const pieces = document.createDocumentFragment();
  for (let index = 0; index < 32; index += 1) {
    const particle = document.createElement('i');
    const angle = index * Math.PI / 16;
    const distance = 55 + Math.random() * 130;
    particle.className = fireworks ? 'particle firework' : 'particle';
    if (fireworks) particle.style.setProperty('--angle', `${angle}rad`);
    particle.style.setProperty('--x', `${originX}px`);
    particle.style.setProperty('--y', `${originY}px`);
    particle.style.setProperty('--dx', `${Math.cos(angle) * distance}px`);
    particle.style.setProperty('--dy', `${Math.sin(angle) * distance + 28}px`);
    particle.style.setProperty('--turn', `${Math.random() * 660 - 330}deg`);
    particle.style.setProperty('--color', colors[index % colors.length]);
    particle.addEventListener('animationend', () => particle.remove(), { once: true });
    pieces.append(particle);
  }
  confetti.append(pieces);
}

function finishChase() {
  playing = false;
  cancelAnimationFrame(frame);
  heldKeys.clear();
  window.clearTimeout(nearMissTimeout);
  nearMiss.hidden = true;
  assist.hidden = true;
  stop.hidden = true;
  arrow.hidden = true;
  difficulty.disabled = false;
  arena.removeAttribute('tabindex');
}

function stopRound() {
  if (!playing) return;
  finishChase();
  arena.dataset.state = 'ready';
  heart.removeAttribute('style');
  heart.disabled = true;
  stageLabel.textContent = 'Pronta, lindinha?';
  updateTimer(0);
  updateMailbox();
  start.hidden = false;
  difficulty.querySelector('input:checked').focus();
}

function catchHeart() {
  if (!playing) return;
  finishChase();
  const elapsed = Math.max(1, performance.now() - roundStart);
  updateTimer(elapsed);
  updateRecord();
  const newRecord = !assisted && (best[mode] === null || elapsed < best[mode]);
  if (newRecord) {
    best[mode] = elapsed;
    try {
      localStorage.setItem(recordKeys[mode], String(elapsed));
    } catch {
      // The current session still has a record.
    }
    updateRecord();
  }

  arena.dataset.state = 'caught';
  heart.hidden = true;
  stageLabel.textContent = 'Você pegou!';
  const status = assisted ? 'Com ajudinha' : newRecord ? 'Novo recorde!' : '';
  result.textContent = [formatTime(elapsed), status].filter(Boolean).join(' · ');
  roundNote.textContent = catchMessages[(round - 1) % catchMessages.length];
  readProgress();
  const hasNewMail = progress.delivered < mailButtons.length;
  if (hasNewMail) {
    newEnvelope.dataset.index = String(progress.delivered);
    progress.delivered += 1;
  }
  const wonGift = mode === 'fugitivo';
  if (wonGift) progress.grand = true;
  saveProgress();
  updateMailbox();
  newEnvelope.hidden = !hasNewMail;
  gift.hidden = !wonGift;
  announcement.textContent = [
    `Você pegou em ${formatTime(elapsed)}.`,
    newRecord ? 'Novo recorde!' : '',
    hasNewMail ? 'Tem um envelope novo pra você.' : '',
    wonGift ? 'Você ganhou o presente especial.' : '',
  ].filter(Boolean).join(' ');
  prize.hidden = false;
  replay.hidden = false;
  celebrate(x, y, wonGift);
  (hasNewMail ? newEnvelope : wonGift ? gift : replay).focus({ preventScroll: true });
}

function openGift() {
  if (playing || opening || !progress.grand) return;
  opening = true;
  updateMailbox();
  start.hidden = true;
  replay.hidden = true;
  heart.hidden = true;
  gift.classList.add('is-opening');
  gift.setAttribute('aria-disabled', 'true');
  window.setTimeout(() => {
    prize.hidden = true;
    gate.hidden = false;
    replay.hidden = false;
    arena.dataset.state = 'locked';
    stageLabel.textContent = 'Só pra você';
    unlock.reset();
    unlockStatus.textContent = '';
    firstName.removeAttribute('aria-invalid');
    firstName.focus();
  }, reducedMotion.matches || prize.hidden ? 0 : 330);
}

async function decryptPhotos(name) {
  if (encryptedPhotos === null) {
    const response = await fetch('./assets/presente.bin');
    if (!response.ok) throw new Error('Photo download failed');
    encryptedPhotos = await response.arrayBuffer();
  }

  // The file starts with a 16-byte salt and a 12-byte AES-GCM nonce.
  const salt = new Uint8Array(encryptedPhotos, 0, 16);
  const iv = new Uint8Array(encryptedPhotos, 16, 12);
  const material = await crypto.subtle.importKey(
    'raw', new TextEncoder().encode(name), 'PBKDF2', false, ['deriveKey'],
  );
  const key = await crypto.subtle.deriveKey(
    { name: 'PBKDF2', hash: 'SHA-256', salt, iterations: 600000 },
    material, { name: 'AES-GCM', length: 256 }, false, ['decrypt'],
  );

  let bytes;
  try {
    bytes = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, encryptedPhotos.slice(28));
  } catch (error) {
    if (error.name === 'OperationError') return null;
    throw error;
  }
  // The decrypted payload stores the first image's length followed by both images.
  const secondStart = 4 + new DataView(bytes).getUint32(0);
  return [bytes.slice(4, secondStart), bytes.slice(secondStart)];
}

async function unlockGift(event) {
  event.preventDefault();
  const name = firstName.value.trim().normalize('NFKC').toLocaleLowerCase('pt-BR');
  if (!name) {
    firstName.setAttribute('aria-invalid', 'true');
    unlockStatus.textContent = 'Escreva seu primeiro nome.';
    firstName.focus();
    return;
  }

  const button = event.currentTarget.querySelector('button');
  if (button.disabled) return;
  button.disabled = true;
  replay.disabled = true;
  firstName.readOnly = true;
  firstName.removeAttribute('aria-invalid');
  unlockStatus.textContent = 'Abrindo o presente…';
  try {
    const images = await decryptPhotos(name);
    if (images === null) {
      firstName.setAttribute('aria-invalid', 'true');
      unlockStatus.textContent = 'Esse nome não abriu o presente. Tenta de novo?';
      return;
    }

    photos.forEach((photo, index) => {
      photo.src = URL.createObjectURL(new Blob([images[index]], { type: 'image/webp' }));
    });
    unlock.reset();
    gate.hidden = true;
    reveal.hidden = false;
    replay.hidden = false;
    arena.dataset.state = 'revealed';
    stageLabel.textContent = 'Pra você, meu bem';
    celebrate(arena.clientWidth / 2, arena.clientHeight / 2, true);
    revealTitle.focus({ preventScroll: true });
  } catch {
    unlockStatus.textContent = 'Não consegui abrir o presente agora. Tenta de novo em instantes.';
  } finally {
    button.disabled = false;
    replay.disabled = false;
    firstName.readOnly = false;
    if (!gate.hidden) firstName.focus();
  }
}

start.addEventListener('click', beginRound);
replay.addEventListener('click', beginRound);
assist.addEventListener('click', slowHeart);
stop.addEventListener('click', stopRound);
difficulty.addEventListener('change', event => {
  mode = event.target.value;
  arena.dataset.mode = mode;
  updateRecord();
});
newEnvelope.addEventListener('click', () => openEnvelope(Number(newEnvelope.dataset.index)));
mailButtons.forEach((button, index) => {
  button.addEventListener('click', () => openEnvelope(index));
});
document.querySelector('#mail-close').addEventListener('click', () => mailDialog.close());
mailDialog.addEventListener('close', stopReading);
readNote.addEventListener('click', readLetter);
speech?.addEventListener('voiceschanged', updateReadNote);
mailNext.addEventListener('click', event => {
  mailDialog.close();
  if (!replay.hidden) beginRound(event);
});
mailPostcard.addEventListener('click', () => {
  mailDialog.close();
  openEnvelope(mailButtons.length);
});
gift.addEventListener('click', openGift);
grandGift.addEventListener('click', openGift);
postcard.addEventListener('click', () => openEnvelope(mailButtons.length));
unlock.addEventListener('submit', unlockGift);
heart.addEventListener('pointerdown', (event) => {
  if (!event.isPrimary || event.button !== 0) return;
  event.preventDefault();
  catchHeart();
});
heart.addEventListener('click', (event) => {
  if (event.detail === 0) catchHeart();
});
arena.addEventListener('pointerdown', (event) => {
  if (!playing || !event.isPrimary || event.button !== 0) return;
  const bounds = arena.getBoundingClientRect();
  const distance = Math.hypot(event.clientX - bounds.left - x, event.clientY - bounds.top - arena.clientTop - y);
  if (distance <= inset + 35) showNearMiss();
});

arena.addEventListener('keydown', (event) => {
  if (!playing) return;
  const direction = Object.hasOwn(directions, event.key);
  if (!direction && event.code !== 'Space') return;
  event.preventDefault();
  if (!keyboardMode) {
    keyboardMode = true;
    arrow.hidden = false;
  }
  if (direction) {
    heldKeys.add(event.key);
  } else {
    const distance = Math.hypot(arrowX - x, arrowY - y);
    if (distance <= inset - 4) catchHeart();
    else if (distance <= inset + 35) showNearMiss();
  }
});
window.addEventListener('keyup', (event) => heldKeys.delete(event.key));
window.addEventListener('storage', event => {
  if (event.key === progressKey) {
    readProgress();
    updateMailbox();
  } else if (event.key === recordKeys[mode]) {
    updateRecord();
  }
});
arena.addEventListener('blur', () => heldKeys.clear());
arena.addEventListener('pointermove', (event) => {
  if (!keyboardMode || event.pointerType !== 'mouse') return;
  keyboardMode = false;
  arrow.hidden = true;
  heldKeys.clear();
});

new ResizeObserver(() => {
  if (!playing) return;
  measureArena();
  x = bound(x, inset, width - inset);
  y = bound(y, inset, height - inset);
  arrowX = bound(arrowX, 0, width);
  arrowY = bound(arrowY, 0, height);
  drawHeart();
  drawAim();
}).observe(arena);

updateRecord();
readProgress();
updateMailbox();
updateReadNote();

function setupSnow() {
  const snowfall = document.querySelector('#snowfall');
  const control = document.querySelector('#snow-control');
  const toggle = document.querySelector('#snow-toggle');
  const snowKey = 'latter-snow-v1';
  try {
    toggle.checked = localStorage.getItem(snowKey) !== 'off';
  } catch {
    toggle.checked = true;
  }

  const flakes = document.createDocumentFragment();
  for (let index = 0; index < 36; index += 1) {
    const flake = document.createElement('span');
    const near = index % 3 === 0;
    const duration = (near ? 8 : 14) + (index * 7 % 11);
    flake.className = near ? 'snowflake snowflake-near' : 'snowflake';
    flake.textContent = near ? '❄︎' : '•';
    flake.style.setProperty('--snow-left', `${(index * 31 + 3) % 100}%`);
    flake.style.setProperty('--snow-size', `${near ? .85 + (index % 5) * .13 : .36 + (index % 5) * .09}rem`);
    flake.style.setProperty('--snow-opacity', String((near ? .37 : .23) + (index % 4) * .08));
    flake.style.setProperty('--snow-duration', `${duration}s`);
    flake.style.setProperty('--snow-delay', `${-(index * 2.7 % duration)}s`);
    flake.style.setProperty('--snow-drift', `${(index % 5 - 2) * 1.7}rem`);
    flakes.append(flake);
  }
  snowfall.append(flakes);

  const showSnow = () => { snowfall.hidden = !toggle.checked; };
  showSnow();
  toggle.addEventListener('change', () => {
    showSnow();
    try {
      localStorage.setItem(snowKey, toggle.checked ? 'on' : 'off');
    } catch {
      // The toggle still applies for this visit.
    }
  });
  control.hidden = false;
}
setupSnow();
