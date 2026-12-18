'use strict';

const theme = document.querySelector('#theme');
function setTheme(dark) {
  document.documentElement.classList.toggle('dark', dark);
  theme.setAttribute('aria-pressed', String(dark));
  document.querySelector('meta[name="theme-color"]').content = dark ? '#111117' : '#f8f8fc';
}
let dark = matchMedia('(prefers-color-scheme: dark)').matches;
try {
  const saved = localStorage.getItem('dk-theme');
  if (saved) dark = saved === 'dark';
} catch { /* Storage may be disabled. */ }
setTheme(dark);
theme.hidden = false;
theme.addEventListener('click', () => {
  dark = !dark;
  setTheme(dark);
  try { localStorage.setItem('dk-theme', dark ? 'dark' : 'light'); } catch {}
});

// Calculate from the current inputs, including edits made with the keyboard.
const calculator = document.querySelector('#calculator');
const grade = document.querySelector('#grade');
const statusLine = document.querySelector('#weight-status');
const assessments = [...calculator.querySelectorAll('tbody tr')].map(row => row.querySelectorAll('input'));

const target = calculator.querySelector('#target');
const needed = calculator.querySelector('#needed');

function planFinal() {
  if (!target.validity.valid || !target.value) return 'Enter a target from 0 to 100%.';
  const earned = assessments.slice(0, 2).reduce((sum, [score, share]) =>
    sum + score.valueAsNumber * share.valueAsNumber / 100, 0);
  const remaining = target.valueAsNumber - earned;
  const weight = assessments[2][1].valueAsNumber;
  if (remaining <= 1e-10) return 'You meet your target even with a zero on the final.';
  if (remaining > weight + 1e-10) return 'Target out of reach. With 100% on the final, your grade would be ' +
    Number((earned + weight).toFixed(2)) + '%.';
  const minimum = Math.ceil(remaining * 10000 / weight - 1e-8) / 100;
  return 'Aim for at least ' + minimum + '% on the final exam.';
}

function updateGrade() {
  let weight = 0;
  let result = 0;
  for (const [score, share] of assessments) {
    weight += share.valueAsNumber;
    result += (score.valueAsNumber || 0) * share.valueAsNumber / 100;
  }
  let error = '';
  if (assessments.some(pair => [...pair].some(input => !input.validity.valid))) {
    error = 'Enter a number from 0 to 100 in every field.';
  } else if (Math.abs(weight - 100) > 1e-8) {
    error = 'Weights total ' + Number(weight.toFixed(6)) + '%. Adjust them to reach 100%.';
  }
  needed.textContent = error ? '' : planFinal();
  const pending = !assessments[2][0].value && assessments[2][1].valueAsNumber > 0;
  const value = error || pending ? 0 : Math.round(result * 10) / 10;
  statusLine.classList.toggle('error', Boolean(error));
  statusLine.textContent = error || (pending ? 'Enter the final score to see your course grade.' : 'Total weight: 100%');
  grade.value = error || pending ? '\u2014' : value + '%';
  calculator.style.setProperty('--score', value + '%');
}
calculator.addEventListener('input', updateGrade);
calculator.addEventListener('reset', () => requestAnimationFrame(updateGrade));
calculator.addEventListener('submit', event => event.preventDefault());
updateGrade();
calculator.hidden = false;

// Gallery links remain usable without the dialog API.
const cards = [...document.querySelectorAll('.grid a')];
const filters = document.querySelectorAll('.filters button');
document.querySelector('.filters').hidden = false;
for (const button of filters) {
  button.addEventListener('click', () => {
    for (const filter of filters) filter.setAttribute('aria-pressed', filter === button);
    for (const card of cards) {
      card.hidden = button.textContent !== 'All' && card.dataset.group !== button.textContent;
    }
  });
}

const viewer = document.querySelector('#viewer');
const resume = document.querySelector('#resume');
const resumeButton = document.querySelector('.resume-link');
let currentCard;

function showPhoto(step) {
  const visible = cards.filter(card => !card.hidden);
  const index = (visible.indexOf(currentCard) + step + visible.length) % visible.length;
  currentCard = visible[index];
  const photo = viewer.querySelector('img');
  photo.src = currentCard.href;
  photo.alt = currentCard.textContent.trim();
  viewer.querySelector('span').textContent = (index + 1) + ' / ' + visible.length + ' · ' + photo.alt;
}

if (typeof viewer.showModal === 'function') {
  for (const card of cards) {
    card.addEventListener('click', event => {
      if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      currentCard = card;
      showPhoto(0);
      viewer.showModal();
    });
  }
  const [previous, next] = viewer.querySelectorAll('.row button');
  previous.addEventListener('click', () => showPhoto(-1));
  next.addEventListener('click', () => showPhoto(1));
  viewer.addEventListener('keydown', event => {
    if (event.key === 'ArrowLeft') showPhoto(-1);
    if (event.key === 'ArrowRight') showPhoto(1);
  });

  let start;
  viewer.addEventListener('touchstart', event => {
    start = event.touches.length === 1 ? event.touches[0] : null;
  }, { passive: true });
  viewer.addEventListener('touchend', event => {
    if (!start) return;
    const end = event.changedTouches[0];
    const dx = end.clientX - start.clientX;
    if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(end.clientY - start.clientY)) {
      showPhoto(dx < 0 ? 1 : -1);
    }
    start = null;
  });

  resumeButton.hidden = false;
  resumeButton.addEventListener('click', () => resume.showModal());
  resume.querySelector('.print').addEventListener('click', () => window.print());
  for (const dialog of [viewer, resume]) {
    dialog.querySelector('.close').addEventListener('click', () => dialog.close());
    dialog.addEventListener('click', event => {
      if (event.target !== dialog) return;
      const rect = dialog.getBoundingClientRect();
      if (event.clientX < rect.left || event.clientX > rect.right ||
          event.clientY < rect.top || event.clientY > rect.bottom) dialog.close();
    });
  }
}

// Reveal each section once, leaving content visible when scripting is unavailable.
if ('IntersectionObserver' in window) {
  const reveal = new IntersectionObserver(entries => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      entry.target.classList.add('revealed');
      reveal.unobserve(entry.target);
    }
  }, {rootMargin: '0px 0px -5% 0px'});
  document.querySelectorAll('.split > *, #gallery > .row, .grid a, footer > .wrap')
    .forEach(element => reveal.observe(element));
}

// Scroll-linked motion uses the document position, so it stops with the reader.
const strip = document.querySelector('.skills-strip');
const track = strip.firstElementChild;
strip.append(track.cloneNode(true), track.cloneNode(true));
const progress = document.createElement('div');
progress.className = 'reading-progress';
document.body.append(progress);
const prefersStill = matchMedia('(prefers-reduced-motion: reduce)');
let scrollFrame;
function paintScroll() {
  scrollFrame = 0;
  const range = document.documentElement.scrollHeight - innerHeight;
  progress.style.transform = 'scaleX(' + (range > 0 ? scrollY / range : 0) + ')';
  const box = strip.getBoundingClientRect();
  if (prefersStill.matches || box.bottom < 0 || box.top > innerHeight) return;
  strip.style.setProperty('--shift', (-.32 * (innerHeight - box.top)) + 'px');
}
function scheduleScroll() {
  if (!scrollFrame) scrollFrame = requestAnimationFrame(paintScroll);
}
window.addEventListener('scroll', scheduleScroll, {passive:true});
window.addEventListener('resize', scheduleScroll);
new ResizeObserver(scheduleScroll).observe(document.body);
scheduleScroll();

for (const card of cards) {
  card.addEventListener('pointermove', event => {
    if (event.pointerType !== 'mouse' || prefersStill.matches) return;
    const rect = card.getBoundingClientRect();
    card.style.setProperty('--tilt-x', (0.5 - (event.clientY - rect.top)/rect.height)*12 + 'deg');
    card.style.setProperty('--tilt-y', ((event.clientX - rect.left)/rect.width - .5)*12 + 'deg');
  });
  card.addEventListener('pointerleave', () => {
    card.style.removeProperty('--tilt-x');
    card.style.removeProperty('--tilt-y');
  });
}
