'use strict';
// Работы. preview: короткая немая версия для ленты, video: полный ролик со звуком.
const WORKS = {
  horizontal: { title: 'Оскар Хартманн о предпринимательстве', note: 'Фрагмент подкаста. Титры, вставки и графика. 0:30', video: 'videos/horizontal.mp4', preview: 'preview/horizontal.mp4', poster: 'images/horizontal.webp' },
  vertical: { title: 'Почему ролики не набирают просмотры?', note: 'Говорящая голова. Акцентные титры и врезки. 0:27', video: 'videos/vertical.mp4', preview: 'preview/vertical.mp4', poster: 'images/vertical.webp' },
  motion: { title: 'Откуда берутся ваши желания?', note: 'Моушн-графика и титры, без съёмки. 0:10', video: 'videos/motion.mp4', preview: 'preview/motion.mp4', poster: 'images/motion.webp' },
  safronov: { title: 'Рилс для команды Сафронова', note: 'Клиентский проект. Съёмка в ресторане. 0:32', video: 'videos/safronov.mp4', preview: 'preview/safronov.mp4', poster: 'images/safronov.webp' },
  keyframe: { title: 'Keyframe, промо ksh', note: 'Моушн-дизайн. Remotion и AI. 0:08', video: 'videos/keyframe.mp4', preview: 'preview/keyframe.mp4', poster: 'images/keyframe.webp' }
};
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const saveData = Boolean(navigator.connection && navigator.connection.saveData);
const canHover = matchMedia('(hover: hover)').matches;

// Немое видео поверх обложки. Файл загружается только при первом показе.
function showPreview(host, work) {
  if (calm || saveData) return;
  let video = host.querySelector('video');
  if (!video) {
    video = document.createElement('video');
    video.muted = true;
    video.loop = true;
    video.playsInline = true;
    video.disableRemotePlayback = true;
    video.disablePictureInPicture = true;
    video.setAttribute('aria-hidden', 'true');
    video.tabIndex = -1;
    video.addEventListener('playing', () => video.classList.add('on'));
    video.addEventListener('error', () => video.remove());
    video.src = WORKS[work].preview;
    host.querySelector('img').after(video);
  }
  video.play().catch(() => {});
}
function pausePreview(host) {
  const video = host.querySelector('video');
  if (video) video.pause();
}

// Перед полным роликом превью выгружаются: они не занимают соединения и память.
function dropPreview(host) {
  const video = host.querySelector('video');
  if (!video) return;
  video.pause();
  video.removeAttribute('src');
  video.load();
  video.remove();
}

// Лента на первом экране: бесконечный ряд, который листают мышкой, пальцем, трекпадом и стрелками.
const reel = document.querySelector('.reel');
const originals = [...reel.querySelectorAll('.clip')];
const caption = document.querySelector('.reel-title');
const note = document.querySelector('.reel-note');
const toggle = document.querySelector('.reel-toggle');
const count = originals.length;
// Второй такой же набор закрывает края, чтобы ряд не кончался. Для клавиатуры и скринридера его нет.
const copies = originals.map((clip) => {
  const copy = clip.cloneNode(true);
  copy.tabIndex = -1;
  copy.setAttribute('aria-hidden', 'true');
  reel.append(copy);
  return copy;
});
const clips = [...originals, ...copies];
const PAUSE = 4000;       // пауза между сменами
const PAUSE_AFTER = 6000; // пауза после касания, перетаскивания или закрытия ролика
let starts = [];
let centers = [];
let widths = [];
let loop = 1;    // длина всего кольца в пикселях
let gap = 0;     // промежуток между работами
let position = 0; // точка кольца, которая стоит в центре экрана
let active = 0;  // работа в центре
let current = 0; // работа, которая играет
let timer = 0;
let frame = 0;
let moving = false;
let running = !calm;
let visible = false;
let held = false;
let drag = null;

const mod = (value, size) => ((value % size) + size) % size;

function measure() {
  gap = Math.round(parseFloat(getComputedStyle(reel).columnGap));
  const height = reel.clientHeight;
  let x = 0;
  clips.forEach((clip, i) => {
    widths[i] = Math.round(height * (Number(clip.dataset.ratio) > 1 ? 16 / 9 : 9 / 16));
    clip.style.width = widths[i] + 'px';
    starts[i] = x;
    centers[i] = x + Math.round(widths[i] / 2);
    x += widths[i] + gap;
  });
  loop = x;
}
function render() {
  const middle = Math.round(reel.clientWidth / 2);
  clips.forEach((clip, i) => {
    const x = mod(starts[i] - position + middle + widths[i], loop) - widths[i];
    clip.style.transform = `translate3d(${x.toFixed(2)}px,0,0)`;
  });
}
function stop() { cancelAnimationFrame(frame); moving = false; }

// Пружина без отскока: сохраняет скорость руки и мягко останавливает ряд.
function glide(target, speed, stiffness) {
  stop();
  const from = position - target;
  const push = speed + stiffness * from;
  if (calm || (Math.abs(from) < 0.5 && Math.abs(speed) < 0.02)) { position = target; settle(); return; }
  let begin = 0;
  moving = true;
  const step = (now) => {
    begin = begin || now;
    const t = now - begin;
    const rest = (from + push * t) * Math.exp(-stiffness * t);
    position = target + rest;
    render();
    if (t > 120 && Math.abs(rest) < 0.4) { position = target; settle(); } else frame = requestAnimationFrame(step);
  };
  frame = requestAnimationFrame(step);
}
function settle() {
  moving = false;
  position = mod(position, loop);
  render();
}
// Ближайшее положение, в котором работа index стоит в центре.
function near(index, around) {
  return centers[index] + Math.round((around - centers[index]) / loop) * loop;
}
function closest(around) {
  let best = 0;
  clips.forEach((clip, i) => { if (Math.abs(near(i, around) - around) < Math.abs(near(best, around) - around)) best = i; });
  return best;
}
// Сдвинул больше чем на 90 px: ряд идёт в ту сторону, а не возвращается.
function landing(from, to, speed) {
  const start = closest(from);
  const index = closest(to + speed * 260);
  const moved = to - from;
  if (index !== start || (Math.abs(speed) < 0.25 && Math.abs(moved) < 90)) return index;
  return mod(index + Math.sign(Math.abs(speed) < 0.25 ? moved : speed), clips.length);
}
function goTo(index, speed = 0, stiffness = 0.0046) {
  active = index;
  play(index);
  glide(near(index, position), speed, stiffness);
}
function step(direction) { goTo(mod(active + direction, clips.length)); }

// Текущая работа играет, остальные чуть приглушены. Размеры не меняются.
function play(index) {
  current = index;
  const playing = visible && !calm && (running || held);
  reel.classList.toggle('is-playing', playing);
  clips.forEach((clip, i) => {
    clip.classList.toggle('is-current', i === index);
    if (i !== index || !playing) pausePreview(clip);
  });
  caption.textContent = WORKS[clips[index].dataset.work].title;
  note.textContent = WORKS[clips[index].dataset.work].note;
  if (playing) showPreview(clips[index].querySelector('.clip-media'), clips[index].dataset.work);
}
function schedule(wait = PAUSE) {
  clearTimeout(timer);
  if (!running || !visible || held || drag || document.hidden || player.open) return;
  timer = setTimeout(() => {
    // Курсор всё ещё над лентой: ждём, пока его уберут.
    if (!(canHover && reel.matches(':hover'))) step(1);
    schedule();
  }, wait);
}

// Плеер
const player = document.querySelector('.player');
const film = player.querySelector('video');
const errorMessage = player.querySelector('.player-error');
let previousFocus;
let restoring = false;
function openPlayer(button) {
  const work = WORKS[button.dataset.work];
  previousFocus = button;
  if (copies.includes(button)) {
    // Копия в ленте не получает фокус: незаметно меняем наборы местами и берём саму работу.
    previousFocus = originals[copies.indexOf(button)];
    stop();
    active = mod(active - count, clips.length);
    position = mod(position - loop / 2, loop);
    render();
  }
  player.querySelector('#player-title').textContent = work.title;
  errorMessage.hidden = true;
  film.poster = work.poster;
  film.src = work.video;
  player.showModal();
  document.documentElement.style.overflow = 'hidden';
  clips.forEach(dropPreview);
  clearTimeout(timer);
  film.play().catch(() => {});
}
film.addEventListener('error', () => { if (player.open && film.hasAttribute('src')) errorMessage.hidden = false; });
player.querySelector('.player-close').addEventListener('click', () => player.close());
player.addEventListener('close', () => {
  if (player.open) return; // уже открыли следующий ролик
  film.pause();
  film.removeAttribute('src');
  film.load();
  document.documentElement.style.overflow = '';
  held = false;
  restoring = true;
  if (previousFocus) previousFocus.focus({ preventScroll: true });
  restoring = false;
  play(active);
  schedule(PAUSE_AFTER);
});

// Нажатие открывает ролик. Если ленту тянули, нажатия не было.
let dragged = false;
reel.addEventListener('click', (event) => {
  if (dragged && event.detail !== 0) { event.preventDefault(); event.stopPropagation(); }
  dragged = false;
}, true);
clips.forEach((clip, i) => {
  clip.addEventListener('click', () => openPlayer(clip));
  if (canHover) clip.addEventListener('pointerenter', (event) => {
    if (event.pointerType !== 'mouse' || drag || moving) return;
    held = true; play(i); schedule();
  });
  clip.addEventListener('focus', () => {
    if (restoring || i >= count || !clip.matches(':focus-visible') || player.open) return;
    held = true; goTo(i); schedule();
  });
  clip.addEventListener('blur', () => release());
});
function release(wait) {
  if (!held || player.open) return;
  held = false; play(active); schedule(wait);
}
reel.addEventListener('pointerleave', (event) => { if (event.pointerType === 'mouse' && !drag) release(); });
reel.addEventListener('scroll', () => { reel.scrollLeft = 0; });
reel.addEventListener('dragstart', (event) => event.preventDefault());

// Перетаскивание: левая кнопка мыши, палец или перо.
reel.addEventListener('pointerdown', (event) => {
  if (drag || !event.isPrimary || event.button !== 0) return;
  dragged = false;
  // Если ряд ещё едет, касание просто останавливает его.
  const caught = moving;
  stop();
  drag = { id: event.pointerId, x: event.clientX, from: position, live: caught, caught, trail: [[event.timeStamp, event.clientX]] };
  schedule();
});
addEventListener('pointermove', (event) => {
  if (!drag || event.pointerId !== drag.id) return;
  const distance = event.clientX - drag.x;
  if (!dragged) {
    if (Math.abs(distance) < (event.pointerType === 'mouse' ? 5 : 8)) return;
    dragged = true;
    drag.x = event.clientX;
    drag.from = position;
    drag.trail = [];
    reel.classList.add('is-dragging');
    try { reel.setPointerCapture(event.pointerId); } catch (error) { /* указатель уже отпущен */ }
  }
  position = drag.from - (event.clientX - drag.x);
  drag.trail.push([event.timeStamp, event.clientX]);
  while (drag.trail.length > 2 && event.timeStamp - drag.trail[0][0] > 90) drag.trail.shift();
  render();
});
function drop(event) {
  if (!drag || event.pointerId !== drag.id) return;
  const { trail, from, caught } = drag;
  drag = null;
  reel.classList.remove('is-dragging');
  if (!dragged && !caught) { schedule(PAUSE_AFTER); return; }
  if (caught) dragged = true;
  const first = trail[0];
  const last = trail[trail.length - 1];
  const fresh = trail.length > 1 && event.timeStamp - last[0] < 60 && last[0] > first[0];
  const speed = fresh ? Math.max(-3.2, Math.min(3.2, -(last[1] - first[1]) / (last[0] - first[0]))) : 0;
  held = false;
  goTo(landing(from, position, speed), speed, 0.0072);
  schedule(PAUSE_AFTER);
  // После отпускания без события click флаг сбрасывается сам.
  setTimeout(() => { dragged = false; }, 60);
}
addEventListener('pointerup', drop);
addEventListener('pointercancel', drop);

// Горизонтальный жест на трекпаде. Вертикальный остаётся странице.
let wheelEnd = 0;
let wheelFrom = null;
reel.addEventListener('wheel', (event) => {
  if (event.ctrlKey || Math.abs(event.deltaX) <= Math.abs(event.deltaY)) return;
  event.preventDefault();
  stop();
  if (wheelFrom === null) wheelFrom = position;
  position += event.deltaX;
  render();
  clearTimeout(timer);
  clearTimeout(wheelEnd);
  wheelEnd = setTimeout(() => { held = false; goTo(landing(wheelFrom, position, 0)); wheelFrom = null; schedule(PAUSE_AFTER); }, 130);
}, { passive: false });

reel.addEventListener('keydown', (event) => {
  const direction = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
  if (!direction) return;
  event.preventDefault();
  originals[mod(clips.indexOf(document.activeElement) + direction, count)].focus({ preventScroll: true });
});

toggle.addEventListener('click', () => {
  running = !running;
  toggle.setAttribute('aria-label', running ? 'Остановить карусель' : 'Запустить карусель');
  toggle.classList.toggle('is-stopped', !running);
  play(active);
  schedule();
});
if (calm) toggle.hidden = true;

// Email: копируем адрес, показываем подтверждение и открываем почту.
const email = document.querySelector('#email');
const copied = document.querySelector('.copied');
async function copyText(text) {
  try { await navigator.clipboard.writeText(text); return true; } catch (error) { /* пробуем старый способ */ }
  const field = document.createElement('textarea');
  field.value = text;
  field.style.cssText = 'position:fixed;opacity:0';
  document.body.append(field);
  field.select();
  let done = false;
  try { done = document.execCommand('copy'); } catch (error) { /* копирование запрещено */ }
  field.remove();
  email.focus({ preventScroll: true });
  return done;
}
email.addEventListener('click', async (event) => {
  event.preventDefault();
  const address = email.href.replace('mailto:', '');
  copied.textContent = (await copyText(address)) ? `Адрес скопирован: ${address}` : `Моя почта: ${address}`;
  location.href = email.href;
});

new ResizeObserver(() => { stop(); measure(); position = centers[active]; render(); }).observe(reel);
measure();
render();
play(0);
// Лента стартует после загрузки страницы и работает, только пока её видно.
new IntersectionObserver(([entry]) => {
  const start = () => {
    visible = entry.isIntersecting;
    play(active);
    schedule();
  };
  if (document.readyState === 'complete') start(); else addEventListener('load', start, { once: true });
}, { threshold: 0.2 }).observe(reel);
document.addEventListener('visibilitychange', () => schedule());

// Линия в шапке: начинается под ksh, едет вместе с прокруткой и в конце страницы обводит Telegram.
const header = document.querySelector('.header');
const thread = header.querySelector('.thread');
const threadLine = thread.querySelector('.thread-line');
let threadStart = 0;
let threadLength = 1;
function drawThread() {
  const room = document.documentElement.scrollHeight - innerHeight;
  const progress = room > 0 ? Math.min(1, Math.max(0, scrollY / (room - 2))) : 1;
  threadLine.style.strokeDashoffset = threadLength - (threadStart + (threadLength - threadStart) * progress);
  header.classList.toggle('is-end', progress > 0.985);
}
function shapeThread() {
  const box = header.getBoundingClientRect();
  const logo = header.querySelector('.logo').getBoundingClientRect();
  const goal = header.querySelector('.header-contact').getBoundingClientRect();
  const from = logo.left - box.left + 2;
  const left = goal.left - box.left - 14;
  const right = goal.right - box.left + 14;
  const [top, bottom, r] = [11, 51, 12];
  const path = `M${from} ${bottom}H${right - r}A${r} ${r} 0 0 0 ${right} ${bottom - r}V${top + r}A${r} ${r} 0 0 0 ${right - r} ${top}H${left + r}A${r} ${r} 0 0 0 ${left} ${top + r}V${bottom - r}A${r} ${r} 0 0 0 ${left + r} ${bottom}`;
  thread.querySelectorAll('path').forEach((line) => line.setAttribute('d', path));
  threadLength = threadLine.getTotalLength();
  threadStart = logo.width - 4;
  threadLine.style.strokeDasharray = `${threadLength} ${threadLength + 20}`;
}
shapeThread();
threadLine.style.strokeDashoffset = threadLength + 4;
threadLine.getBoundingClientRect(); // начальное положение, от него пойдёт анимация
setTimeout(() => {
  drawThread();
  setTimeout(() => thread.classList.add('is-live'), 1300);
  addEventListener('scroll', drawThread, { passive: true });
  new ResizeObserver(() => { shapeThread(); drawThread(); }).observe(document.body);
}, 350);
if (document.fonts) document.fonts.ready.then(shapeThread);

// Перефокус: блоки ниже первого экрана появляются из размытия. Один раз, без сдвигов.
if (!calm && !location.search.includes('nofocus')) {
  const focus = new IntersectionObserver((entries) => entries.forEach((entry) => {
    if (!entry.isIntersecting) return;
    entry.target.classList.add('is-sharp');
    focus.unobserve(entry.target);
  }), { rootMargin: '0px 0px -8% 0px' });
  document.querySelectorAll('.about > *, .faq h2, .faq dl > div, .contact h2, .contact-links').forEach((block) => {
    block.classList.add('soft');
    focus.observe(block);
  });
}
