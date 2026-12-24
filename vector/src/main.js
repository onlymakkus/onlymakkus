import { applyGuess, bestGuess, currentStreak, dailyPuzzle, dateKey, dayNumber, emptyRound, finishDay, isValidGuess, judge, makePuzzle, shareText, MAX_TRIES } from './game.js';
import { DAY_PREFIX, loadMuted, loadRound, loadStats, saveMuted, saveRound, saveStats, saveSummary } from './storage.js';
import * as audio from './audio.js';
import { burst, popup, shake } from './fx.js';
import { createRadar } from './radar.js';
import { createMatrix } from './dotmatrix.js';

const $ = (id) => document.getElementById(id);
const ui = {
  number: $('number'), mode: $('mode'), streak: $('streak'), mute: $('mute'), slots: $('slots'), feedback: $('feedback'),
  entry: $('entry'), slider: $('slider'), minus: $('minus'), plus: $('plus'), keys: $('keys'), submit: $('submit'),
  result: $('result'), title: $('resultTitle'), text: $('resultText'), stats: $('stats'), share: $('share'),
  train: $('train'), today: $('today'), countdown: $('countdown'),
};
const radar = createRadar($('radar'), $('beam'));
const matrix = createMatrix($('matrix'));
const ARROWS = { 1: '↑ Größer', '-1': '↓ Kleiner' };

let day, daily, training, puzzle, round;
let entry = '';
let fresh = true; // die nächste Ziffer beginnt eine neue Zahl

function loadDay() {
  day = dateKey();
  daily = dailyPuzzle(day);
  startDaily(true);
}

function startDaily(animate) {
  training = false;
  puzzle = daily;
  round = loadRound(day, daily.target);
  if (round.status !== 'offen') count(); // falls die Seite direkt nach dem letzten Versuch geschlossen wurde
  publish();
  begin(animate);
}

function startTraining() {
  training = true;
  puzzle = makePuzzle(Math.random);
  round = emptyRound();
  begin(true);
}

function begin(animate) {
  setEntry('');
  ui.slider.value = 180;
  render(animate);
}

function count() {
  saveStats(finishDay(loadStats(), day, round.status === 'gelöst'));
}

function publish() {
  saveSummary(day, round, currentStreak(loadStats(), day));
}

function setEntry(value) {
  entry = value === '' ? '' : String(value);
  fresh = true;
  matrix(entry);
  $('matrix').setAttribute('aria-label', entry ? `Eingabe: ${entry} Grad` : 'Noch keine Eingabe');
  ui.submit.disabled = !isValidGuess(Number(entry));
}

function nudge(step) {
  const value = Math.min(359, Math.max(1, (Number(entry) || Number(ui.slider.value)) + step));
  ui.slider.value = value;
  setEntry(value);
  audio.tick();
}

function digit(d) {
  if (round.status !== 'offen') return;
  let next = fresh ? d : entry + d;
  if (Number(next) > 359) next = d;
  if (Number(next) === 0) return;
  setEntry(next);
  fresh = false;
  ui.slider.value = next;
  audio.tick();
}

function erase() {
  const next = entry.slice(0, -1);
  setEntry(next);
  fresh = next === '';
  if (next) ui.slider.value = next;
}

function submit() {
  const guess = Number(entry);
  if (round.status !== 'offen' || !isValidGuess(guess)) return;
  if (!training) {
    if (dateKey() !== day) return loadDay(); // Mitternacht: neues Rätsel statt alter Schätzung
    round = loadRound(day, daily.target); // falls in einem zweiten Tab weitergespielt wurde
    if (round.status !== 'offen') return render(false);
  }
  round = applyGuess(round, puzzle.target, guess);
  if (!training) {
    saveRound(day, daily.target, round);
    if (round.status !== 'offen') count();
    publish();
  }
  audio.ping();
  radar.ping();
  if (round.status === 'gelöst') audio.success();
  if (round.status === 'verfehlt') audio.fail();
  navigator.vibrate?.(round.status === 'gelöst' ? [30, 40, 60] : 20);
  setEntry('');
  render(true);
  celebrate(judge(puzzle.target, guess));
}

// Zeigt nur, was ohnehin unter dem Radar steht: die Stufe, nie die Gradzahl.
const TONE = { hit: '#3ee6ff', near: '#3ee6ff', hot: '#ffd27a', warm: '#ffb23e', far: '#ff4d5e' };
function celebrate(res) {
  const scope = $('radar');
  const color = TONE[res.level];
  ui.slots.children[round.guesses.length - 1]?.classList.add('new');
  popup(ui.slots, res.label, color);
  burst(ui.slots.children[round.guesses.length - 1], color, { count: 10, speed: 130, size: 5 });
  if (round.status === 'gelöst') {
    burst(scope, ['#3ee6ff', '#e9fdff', '#ffb23e'], { count: 70, speed: 420, size: 8 });
    shake(document.querySelector('.app'), 4);
  } else if (round.status === 'verfehlt') shake(document.querySelector('.app'), 8);
}

function render(animate) {
  const done = round.status !== 'offen';
  const stats = loadStats();
  document.body.dataset.state = done ? 'done' : 'open';
  ui.number.textContent = `#${dayNumber(day)}`;
  ui.mode.textContent = training ? 'Training' : `Rätsel vom ${day.slice(8)}.${day.slice(5, 7)}.`;
  ui.streak.textContent = `🔥 ${currentStreak(stats, day)}`;

  radar.show({ ...puzzle, guess: done ? bestGuess(puzzle.target, round.guesses) : null, animate });

  ui.slots.replaceChildren(...Array.from({ length: MAX_TRIES }, (_, i) => {
    const li = document.createElement('li');
    const guess = round.guesses[i];
    if (guess === undefined) {
      li.textContent = `${i + 1}`;
      return li;
    }
    const res = judge(puzzle.target, guess);
    li.className = res.level;
    const value = document.createElement('b');
    value.textContent = `${guess}°`;
    const off = document.createElement('small');
    // Die Gradzahl würde die Lösung verraten, sie erscheint erst nach der Runde
    const arrow = res.dir > 0 ? '↑' : res.dir < 0 ? '↓' : '◎';
    off.textContent = done ? `${arrow} ±${res.diff}°` : `${arrow} ${res.label}`;
    li.append(value, off);
    return li;
  }));

  const last = round.guesses.at(-1);
  if (last === undefined) {
    ui.feedback.className = '';
    ui.feedback.textContent = 'Wie groß ist der Winkel?';
  } else {
    const res = judge(puzzle.target, last);
    ui.feedback.className = res.level;
    ui.feedback.textContent = res.hit ? res.label : `${ARROWS[res.dir]} · ${res.label}`;
  }

  ui.entry.hidden = done;
  ui.result.hidden = !done;
  if (!done) return;

  const solved = round.status === 'gelöst';
  ui.result.classList.toggle('lost', !solved);
  const off = Math.abs(puzzle.target - bestGuess(puzzle.target, round.guesses));
  ui.title.textContent = solved ? 'ZIEL ERFASST' : 'SIGNAL VERLOREN';
  ui.text.textContent = `Der Winkel war ${puzzle.target}°. ${solved ? `Versuch ${round.guesses.length} von ${MAX_TRIES}, ±${off}°.` : `Gestrichelt: deine beste Schätzung, ±${off}°.`}`;
  ui.share.hidden = training;
  ui.share.textContent = 'Ergebnis teilen';
  ui.stats.hidden = training;
  ui.stats.textContent = `Serie ${currentStreak(stats, day)} · Beste ${stats.best} · Gelöst ${stats.solved}/${stats.played}`;
  ui.train.textContent = training ? 'Nächster Winkel' : 'Weiter trainieren';
  ui.today.hidden = !training;
  ui.countdown.hidden = training;
  tickCountdown();
}

function tickCountdown() {
  const now = new Date();
  const next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  const s = Math.max(0, Math.round((next - now) / 1000));
  ui.countdown.textContent = `Nächstes Rätsel in ${[s / 3600, (s / 60) % 60, s % 60].map((n) => String(Math.floor(n)).padStart(2, '0')).join(':')}`;
}

// Neuer Tag: nur umschalten, wenn gerade kein Training läuft
function checkDay() {
  if (!training && dateKey() !== day) loadDay();
  else if (!ui.countdown.hidden) tickCountdown();
}

async function share() {
  const text = shareText({ number: dayNumber(day), target: daily.target, round: loadRound(day, daily.target) });
  let ok = false;
  try {
    await navigator.clipboard.writeText(text);
    ok = true;
  } catch {
    const area = document.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly', '');
    area.style.cssText = 'position:fixed;opacity:0';
    document.body.append(area);
    area.select();
    try { ok = document.execCommand('copy'); } catch {}
    area.remove();
  }
  // Klappt das Kopieren nicht, steht der Text zum Markieren da
  if (!ok) ui.text.textContent = text;
  ui.share.textContent = ok ? 'Kopiert ✓' : 'Bitte Text oben kopieren';
}

function setMute(muted) {
  audio.setMuted(muted);
  ui.mute.setAttribute('aria-pressed', String(muted));
  ui.mute.setAttribute('aria-label', muted ? 'Ton einschalten' : 'Ton ausschalten');
}

ui.keys.addEventListener('click', (e) => {
  const key = e.target.closest('button')?.dataset.key;
  if (key === 'back') erase();
  else if (key === 'clear') setEntry('');
  else if (key) digit(key);
});
ui.slider.addEventListener('input', () => setEntry(ui.slider.value));
ui.minus.addEventListener('click', () => nudge(-1));
ui.plus.addEventListener('click', () => nudge(1));
ui.submit.addEventListener('click', submit);
ui.share.addEventListener('click', share);
ui.train.addEventListener('click', startTraining);
ui.today.addEventListener('click', () => startDaily(true));
ui.mute.addEventListener('click', () => {
  const muted = ui.mute.getAttribute('aria-pressed') !== 'true';
  saveMuted(muted);
  setMute(muted);
  audio.tick();
});
for (const link of document.querySelectorAll('[data-hub]')) {
  link.addEventListener('click', (e) => {
    e.preventDefault();
    location.replace('../gaming.html');
  });
}
addEventListener('keydown', (e) => {
  if (e.metaKey || e.ctrlKey || e.altKey || round.status !== 'offen') return;
  const onSlider = e.target === ui.slider;
  if (/^\d$/.test(e.key)) digit(e.key);
  else if (e.key === 'Backspace') erase();
  else if (e.key === 'Escape') setEntry('');
  else if (e.key === 'Enter' && (e.target === document.body || onSlider)) submit();
  else if (!onSlider && (e.key === 'ArrowUp' || e.key === 'ArrowRight')) nudge(1);
  else if (!onSlider && (e.key === 'ArrowDown' || e.key === 'ArrowLeft')) nudge(-1);
  else return;
  e.preventDefault();
});
addEventListener('storage', (e) => {
  if (!training && (e.key === null || e.key.startsWith(DAY_PREFIX))) {
    setMute(loadMuted());
    startDaily(false);
  }
});
addEventListener('pageshow', checkDay);
document.addEventListener('visibilitychange', () => { if (!document.hidden) checkDay(); });
setInterval(checkDay, 1000);

setMute(loadMuted());
loadDay();
