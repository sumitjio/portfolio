const copyButton = document.querySelector('.copy-button');
const copyStatus = document.querySelector('#copy-status');
const motionSetting = document.querySelector('.motion-setting');
const motionPreference = window.matchMedia('(prefers-reduced-motion: reduce)');
const root = document.documentElement;
const scrollProgress = document.querySelector('.scroll-progress');
const hero = document.querySelector('.hero');
const portraitFrame = document.querySelector('.portrait-frame');
const grain = document.querySelector('.portrait-grain');
const visibleMedia = new Set();

let savedMotion;
let grainRequested = false;
let scrollFrame;
let portraitProgress = 0;
let portraitVelocity = 0;
let previousScroll = window.scrollY;
let previousFrameTime = 0;
let renderParticles;

try {
  savedMotion = localStorage.getItem('portfolio-motion');
} catch {
  // The control still works when storage is blocked.
}

function prepareGrain() {
  if (grainRequested) return;
  grainRequested = true;

  requestAnimationFrame(() => {
    if (typeof portfolioPortraitTones === 'undefined') return;
    const {columns, data} = portfolioPortraitTones;
    const samples = atob(data);
    const destination = grain.getContext('2d');
    if (!destination || samples.length !== columns * columns) return;

    const size = grain.width / 1.28;
    const margin = (grain.width - size) / 2;
    const step = size / columns;
    const colors = ['#8c7769', '#bca99b', '#f4dfca', '#efa471'];
    const groups = colors.map(() => []);
    let seed = 121;
    function random() {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 4294967296;
    }

    for (let row = 0; row < columns; row++) {
      for (let column = 0; column < columns; column++) {
        const sample = samples.charCodeAt(row * columns + column);
        if (!sample) continue;

        const tone = Math.sqrt((sample & 127) / 127);
        const warmth = (sample & 128) !== 0;
        const paletteIndex = warmth ? 3 : Math.min(2, Math.floor(tone * 3));
        const x = margin + (column + .25 + random() * .5) * step;
        const y = margin + (row + .25 + random() * .5) * step;
        const depth = random();
        const center = Math.max(0, 1 - Math.abs(x - grain.width / 2) / (size * .27));
        groups[paletteIndex].push({
          x,
          y,
          radius: step * (.055 + tone * .37) * (.76 + depth * .34),
          driftX: (x - grain.width / 2) * (.35 + depth * .58) + (random() - .34) * 104,
          driftY: 23 + (random() - .4) * 127 + depth * 41,
          delay: (1 - depth) * .28 + center * .19,
          depth,
          leavesTrail: tone > .7 && depth > .78,
        });
      }
    }

    renderParticles = (progress, velocity) => {
      destination.clearRect(0, 0, grain.width, grain.height);
      const trails = new Path2D();
      const trailing = Math.abs(velocity) > .16;
      destination.globalAlpha = 1;

      groups.forEach((particles, index) => {
        destination.beginPath();
        for (const particle of particles) {
          const travel = Math.max(0, Math.min(1, (progress - particle.delay) / .77));
          const spread = travel * travel * (3 - 2 * travel);
          const curve = spread * (1 - spread);
          const wake = velocity * particle.depth * (3 + spread * 14);
          const x = particle.x + particle.driftX * spread - particle.driftY * curve * .5;
          const y = particle.y + particle.driftY * spread + wake;
          const radius = particle.radius * (1 - spread * .38);
          destination.moveTo(x + radius, y);
          destination.arc(x, y, radius, 0, Math.PI * 2);
          if (trailing && particle.leavesTrail) {
            trails.moveTo(x, y);
            trails.lineTo(x - particle.driftX * curve * .12, y + wake * .72);
          }
        }
        destination.fillStyle = colors[index];
        destination.fill();
      });

      if (trailing) {
        destination.lineWidth = .8;
        destination.strokeStyle = '#ffbd84';
        destination.globalAlpha = Math.min(.43, Math.abs(velocity) * .2);
        destination.stroke(trails);
      }
    };

    portraitFrame.classList.add('grain-ready');
    scheduleScroll();
  });
}

function drawScroll(time) {
  scrollFrame = undefined;
  const scroll = Math.max(0, window.scrollY);
  const height = window.innerHeight;
  const remaining = Math.max(1, root.scrollHeight - height);
  scrollProgress.style.setProperty('--scroll-position', Math.min(1, scroll / remaining));
  if (root.dataset.motion !== 'on') return;

  const heroHeight = hero.offsetHeight;
  if (scroll < heroHeight * 1.08) {
    const elapsed = Math.max(8, Math.min(50, time - previousFrameTime));
    const target = Math.min(1, scroll / (heroHeight * .52));
    const easing = 1 - Math.exp(-elapsed / 74);
    const speed = Math.max(-2.5, Math.min(2.5, (scroll - previousScroll) / elapsed));
    portraitProgress += (target - portraitProgress) * easing;
    portraitVelocity += (speed - portraitVelocity) * easing;

    const moving = Math.abs(target - portraitProgress) > .001 || Math.abs(portraitVelocity) > .025;
    if (!moving) {
      portraitProgress = target;
      portraitVelocity = 0;
    }

    const dissolve = Math.min(1, portraitProgress * 1.78);
    const scatterFade = 1 - Math.max(0, portraitProgress - .69) * 2.2;
    if (dissolve > 0) renderParticles?.(portraitProgress, portraitVelocity);
    portraitFrame.style.setProperty('--portrait-progress', portraitProgress);
    portraitFrame.style.setProperty('--portrait-photo-opacity', 1 - dissolve * .95);
    portraitFrame.style.setProperty('--portrait-grain-opacity', dissolve * scatterFade);
    if (moving) scheduleScroll();
  } else {
    portraitProgress = 1;
    portraitVelocity = 0;
  }
  previousScroll = scroll;
  previousFrameTime = time;

  for (const media of visibleMedia) {
    const bounds = media.getBoundingClientRect();
    const center = (bounds.top + bounds.height / 2) / height;
    const offset = (Math.max(0, Math.min(1, center)) - .5) * 32;
    media.style.setProperty('--media-offset', `${offset}px`);
  }
}

function scheduleScroll() {
  if (scrollFrame === undefined) scrollFrame = requestAnimationFrame(drawScroll);
}

function updateMotion() {
  const enabled = savedMotion ? savedMotion === 'on' : !motionPreference.matches;
  root.dataset.motion = enabled ? 'on' : 'off';
  motionSetting.setAttribute('aria-pressed', String(enabled));
  motionSetting.querySelector('span').textContent = enabled ? 'on' : 'off';
  if (enabled) {
    previousScroll = window.scrollY;
    previousFrameTime = performance.now();
    portraitVelocity = 0;
    prepareGrain();
  }
  scheduleScroll();
}

motionSetting.hidden = false;
updateMotion();
motionPreference.addEventListener('change', updateMotion);
motionSetting.addEventListener('click', () => {
  savedMotion = root.dataset.motion === 'on' ? 'off' : 'on';
  updateMotion();
  try {
    localStorage.setItem('portfolio-motion', savedMotion);
  } catch {
    // Keep the current setting for this page.
  }
});

window.addEventListener('scroll', scheduleScroll, {passive: true});
window.addEventListener('resize', scheduleScroll);
new ResizeObserver(scheduleScroll).observe(document.body);

const revealObserver = new IntersectionObserver((entries, observer) => {
  for (const entry of entries) {
    if (!entry.isIntersecting) continue;
    entry.target.classList.add('entered');
    observer.unobserve(entry.target);
  }
}, {threshold: 0.12});

const mediaObserver = new IntersectionObserver((entries) => {
  for (const entry of entries) {
    if (entry.isIntersecting) visibleMedia.add(entry.target);
    else visibleMedia.delete(entry.target);
  }
  scheduleScroll();
});

const revealTargets = '.section-header, .project-media, .project-body, .campus-demo, .about-intro, .detail-block, .profiles-layout, .contact-panel';
document.querySelectorAll(revealTargets).forEach((section) => revealObserver.observe(section));
document.querySelectorAll('.project-media').forEach((media) => mediaObserver.observe(media));

const planner = document.querySelector('[data-attendance-planner]');
const plannerActions = planner.querySelector('.planner-actions');
const gauge = planner.querySelector('.attendance-gauge');
const value = planner.querySelector('.attendance-value');
const announcement = planner.querySelector('.attendance-announcement');
const count = planner.querySelector('.attendance-count');
const outlook = planner.querySelector('.attendance-outlook');
const sampleAttendance = {attended: 18, held: 25};
let {attended, held} = sampleAttendance;

function updatePlanner() {
  const ratio = attended / held;
  const percentage = `${Math.floor(attended * 1000 / held) / 10}%`;
  // Compare integer counts against 3/4 so threshold decisions never depend on rounding.
  const deficit = 3 * held - 4 * attended;
  const availableAbsences = Math.floor(-deficit / 3);
  let advice = 'Attend the next class to stay at or above 75%.';

  if (deficit > 0) {
    advice = deficit === 1 ? 'Attend the next class to reach 75%.' : `Attend the next ${deficit} classes to reach 75%.`;
  } else if (availableAbsences > 0) {
    const classes = availableAbsences === 1 ? 'class' : 'classes';
    advice = `You can miss ${availableAbsences} more ${classes} and stay at or above 75%.`;
  }

  gauge.style.setProperty('--attendance-angle', `${ratio * 270}deg`);
  planner.toggleAttribute('data-target-met', deficit <= 0);
  value.textContent = percentage;
  announcement.textContent = `${percentage} attendance.`;
  count.textContent = `${attended} of ${held} classes attended`;
  outlook.textContent = advice;
}

plannerActions.hidden = false;
plannerActions.addEventListener('click', (event) => {
  const action = event.target.closest('[data-attendance-action]')?.dataset.attendanceAction;
  if (!action) return;

  if (action === 'reset') {
    ({attended, held} = sampleAttendance);
  } else {
    held++;
    if (action === 'attend') attended++;
  }
  updatePlanner();
});

if (window.isSecureContext && navigator.clipboard?.writeText) {
  const email = copyButton.previousElementSibling.textContent.trim();
  let resetTimer;
  copyButton.hidden = false;

  copyButton.addEventListener('click', async () => {
    clearTimeout(resetTimer);

    try {
      await navigator.clipboard.writeText(email);
      copyButton.textContent = 'Copied';
      copyStatus.textContent = 'Email address copied.';
    } catch {
      copyButton.textContent = 'Copy unavailable';
      copyStatus.textContent = 'Copy is unavailable. You can select the email address to copy it.';
    }

    resetTimer = window.setTimeout(() => {
      copyButton.textContent = 'Copy email';
      copyStatus.textContent = '';
    }, 3000);
  });
}
