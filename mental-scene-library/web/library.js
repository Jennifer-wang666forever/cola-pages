"use strict";

const main = document.querySelector("#main");
const player = document.querySelector("#player");
const restoreFile = document.querySelector("#restore-file");
const cards = window.sceneCards.filter(card => card.hasPhoto && card.audio);
const byId = new Map(cards.map(card => [card.id, card]));
const photos = window.journeyPhotos;
const homePhotos = window.homepagePhotos;
const album = photos.rewards;
const covers = photos.editorial || {};
const collectionCovers = [null, covers.balloons, null, covers.alps, covers.sculpture, null, covers.tuscany];
const topicTiles = [
  ["Home", "home", "005"], ["Kitchen & Food", "kitchen", "025"],
  ["Feelings", "emotions", "027"], ["Conversations", "social", "044"],
  ["Work & Study", "work", "062"], ["Travel & Transport", "travel", "085"],
];
const storageKey = "mental-scene-library-v1";
const groupInfo = [
  ["People & Daily Life", "042"], ["Travel & Places", "074"], ["Food & Culture", "018"],
  ["Nature & Outdoors", "078"], ["Art & Creativity", "061"], ["People & Relationships", "044"],
  ["Ideas & A Better World", "055"],
];
const monthFormat = new Intl.DateTimeFormat("en-GB", { month: "long", year: "numeric" });
const dateFormat = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric" });
let storageError = false;
let state = readStorage();
let screen = "";
let current = 0;
let weakDeck = [];
let revealed = false;
let contextOpen = false;
let audioRevision = 0;
let fallbackAudio;
let archiveNotice = "";
let preloadedPhoto;

function blankState() {
  return { version: 1, english: true, autoPlay: false, cursor: cards[0]?.id,
    seen: [], weak: [], completed: false, dayLog: [], startedOn: null };
}

function localDateKey(date = new Date()) {
  return [date.getFullYear(), String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0")].join("-");
}

function fromDateKey(key) {
  const [year, month, day] = key.split("-").map(Number);
  return new Date(year, month - 1, day);
}

function isDateKey(value) {
  return typeof value === "string" && /^20\d{2}-\d{2}-\d{2}$/.test(value)
    && localDateKey(fromDateKey(value)) === value;
}

function normaliseBackup(input) {
  if (!input || input.version !== 1 || !Array.isArray(input.dayLog)
      || !Array.isArray(input.seen) || !Array.isArray(input.weak)
      || typeof input.english !== "boolean" || typeof input.autoPlay !== "boolean"
      || typeof input.completed !== "boolean" || !byId.has(input.cursor)
      || (input.startedOn !== null && !isDateKey(input.startedOn))) {
    throw new Error("Invalid learning archive.");
  }
  for (const ids of [input.seen, input.weak]) {
    if (ids.some(id => !byId.has(id))) throw new Error("Unknown scene in learning archive.");
  }
  const dates = new Set();
  const dayLog = input.dayLog.map(entry => {
    if (!entry || !isDateKey(entry.date) || dates.has(entry.date)
        || !Number.isInteger(entry.count) || entry.count < 1
        || !Number.isInteger(entry.photoIndex) || entry.photoIndex !== dates.size) {
      throw new Error("Invalid date in learning archive.");
    }
    dates.add(entry.date);
    return { date: entry.date, count: entry.count, photoIndex: entry.photoIndex };
  });
  const seen = [...new Set(input.seen)];
  return {
    version: 1, english: input.english, autoPlay: input.autoPlay,
    cursor: input.cursor, seen, weak: [...new Set(input.weak)],
    completed: input.completed && seen.length === cards.length, dayLog, startedOn: input.startedOn,
  };
}

function readStorage() {
  try {
    const saved = localStorage.getItem(storageKey);
    return saved ? normaliseBackup(JSON.parse(saved)) : blankState();
  } catch {
    storageError = true;
    return blankState();
  }
}

function save() {
  try {
    localStorage.setItem(storageKey, JSON.stringify(state));
    storageError = false;
  } catch {
    storageError = true;
  }
}

function escapeHtml(value = "") {
  return String(value ?? "").replace(/[&<>"']/g, char => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  })[char]);
}

function photoUrl(card, small = false) {
  return small ? `thumbnails/${card.id}.webp` : `../images/${card.id}.webp`;
}

function rewardImage(photo, small = false, eager = false) {
  return `<img src="${escapeHtml(small ? photo.thumb : photo.path)}" alt="${escapeHtml(photo.alt)}" ${eager ? 'fetchpriority="high"' : 'loading="lazy"'}>`;
}

function sourceLine(photo) {
  return `<a class="source" href="${photo.source}" target="_blank" rel="noopener">Photo by ${escapeHtml(photo.author)}</a>
    · <a class="source" href="${photo.licenseUrl}" target="_blank" rel="noopener">${photo.license}</a>
    · ${escapeHtml(photo.provider || "Wikimedia Commons")}. Resized for display; photos may be cropped.`;
}

function hero(title, subtitle, photo, compact = false) {
  const isHome = photo === homePhotos.hero;
  return `<section class="hero${compact ? " hero-compact" : ""}${isHome ? " home-hero" : ""}"${isHome ? cropStyle(photo) : ""}>
    ${rewardImage(photo, false, true)}
    <div class="shell hero-copy"><h1>${title}</h1><p>${subtitle}</p><span class="accent" aria-hidden="true"></span></div>
    ${photo.source ? `<a class="hero-credit" href="${photo.source}" target="_blank" rel="noopener">Photo · ${escapeHtml(photo.author)}</a>` : ""}
  </section>`;
}

function cropStyle(photo) {
  return ` style="--crop: ${escapeHtml(photo.position)}; --crop-mobile: ${escapeHtml(photo.mobilePosition || photo.position)}"`;
}

function settings() {
  return `<div class="settings">
    <div class="setting-group"><span>English</span><div class="segment" role="group" aria-label="English visibility">
      <button data-setting="english" data-value="true" aria-pressed="${state.english}">Show</button>
      <button data-setting="english" data-value="false" aria-pressed="${!state.english}">Hide</button></div></div>
    <div class="setting-group"><span>Auto-play</span><div class="segment" role="group" aria-label="Automatic narration">
      <button data-setting="autoPlay" data-value="true" aria-pressed="${state.autoPlay}">On</button>
      <button data-setting="autoPlay" data-value="false" aria-pressed="${!state.autoPlay}">Off</button></div></div>
  </div>`;
}

function resumeTile() {
  const card = byId.get(state.cursor) || cards[0];
  const heading = state.completed ? "VK1 · Review again" : `VK1 · Scene ${card.id}`;
  return `<a class="continue" href="#study${state.completed ? "/start" : ""}">
    <img src="${photoUrl(card, true)}" alt="" width="480" height="360">
    <div><div class="kicker">${state.completed ? "Finished" : "Continue"}</div>
      <strong>${heading}</strong>
      <div class="subtle">${state.seen.length} / ${cards.length} reviewed in this pass</div>
    </div><span class="circle" aria-hidden="true">→</span></a>`;
}

function home() {
  const tiles = groupInfo.map(([name], index) => {
    const status = index === 0 ? `${cards.length} available of 700 planned` : "Coming later";
    const cover = homePhotos[`VK${index + 1}`];
    return `<a class="collection-tile" href="#collection/${index + 1}"${cropStyle(cover)}>
      ${rewardImage(cover)}
      <strong>VK${index + 1}</strong><span>${name}</span><small>${status}</small>${index ? "" :
      `<progress max="${cards.length}" value="${state.seen.length}" aria-label="Trial review progress"></progress>`}</a>`;
  }).join("");
  return `${hero("A world in<br>5,000 scenes.", "Learn the language. Live the language.", homePhotos.hero)}
    <div class="shell home-body">${resumeTile()}
      <h2 class="section-title">Collections</h2><div class="collections">${tiles}</div>
      <div class="feature-grid home-features">
        <a class="feature" href="#journey"${cropStyle(homePhotos.Journey)}>${rewardImage(homePhotos.Journey)}
          <strong>My Journey</strong><span>Build your photo album, day by day.</span></a>
        <a class="feature" href="#weak"${cropStyle(homePhotos.Weak)}>${rewardImage(homePhotos.Weak)}
          <strong>Weak Words</strong><span>Revisit the scenes you saved.</span></a>
      </div>${settings()}
    </div>`;
}

function collection(index) {
  const [name, id] = groupInfo[index - 1];
  if (index !== 1) {
    const cover = collectionCovers[index - 1] || { path: photoUrl(byId.get(id)), alt: "" };
    return `${hero(`VK${index} · ${name}`, `${index === 7 ? 800 : 700} scenes planned.`, cover, true)}
      <div class="shell narrow page"><a class="back" href="#home">← Collections</a>
      <div class="panel"><h2>Coming later</h2>
      <div class="actions"><a class="pill primary" href="#collection/1">Explore VK1</a></div></div></div>`;
  }
  const samples = ["001", "044", "074"].map(sample => byId.get(sample));
  return `${hero(name, "Real people. Everyday moments.", photos.collection, true)}
    <div class="shell narrow page">
      <a class="back" href="#home">← Collections · VK1</a>
      ${resumeTile()}
      <div class="actions"><a class="pill" href="#study/start">▷ Start from the beginning</a>
        <a class="pill" href="browse.html">Browse and search scenes</a></div>
      <p class="subtle">${cards.length} scenes available · 700 planned</p>
      <progress max="${cards.length}" value="${state.seen.length}" aria-label="Trial review progress"></progress>
      <h2 class="section-title">Included in this collection</h2>
      <div class="topic-grid">
        ${topicTiles.map(([label, tag, id]) => `<a href="browse.html?scene=${tag}">
          <img src="${photoUrl(byId.get(id), true)}" alt="" loading="lazy"><span>${label}</span>
        </a>`).join("")}
      </div>
      <h2 class="section-title">Sample scenes</h2>
      <div class="samples">${samples.map(card =>
        `<figure><img src="${photoUrl(card, true)}" alt="" loading="lazy"><figcaption>${escapeHtml(card.sentence)}</figcaption></figure>`
      ).join("")}</div>${settings()}</div>`;
}

function activeDeck() {
  return screen === "weak-study" ? weakDeck : cards;
}

function studyMarkup() {
  const deck = activeDeck();
  const card = deck[current];
  const weak = screen === "weak-study";
  const shown = state.english || revealed;
  const final = current === deck.length - 1;
  const done = state.weak.includes(card.id);
  const usage = card.usage;
  const counter = String(current + 1).padStart(3, "0");
  return `<div class="shell narrow page study-page">
    <div class="study-progress">
      <div class="study-top"><a class="back study-back" href="#${weak ? "weak" : "collection/1"}">← ${weak ? "Weak Words" : "VK1"}</a>
        <span class="counter">${counter} / ${deck.length}</span>
        <button class="circle favourite" data-action="weak-toggle" aria-pressed="${done}" aria-label="${done ? "Remove from" : "Save to"} Weak Words" title="Weak Words">${done ? "★" : "☆"}</button></div>
      <progress max="${deck.length}" value="${weak ? current + 1 : state.seen.length}" aria-label="${weak ? "Position in Weak Words" : "Cards reviewed"}"></progress>
    </div>
    <img class="study-photo" src="${photoUrl(card)}" alt="Study scene ${card.id}" fetchpriority="high">
    <p id="sentence" class="sentence"${shown ? "" : " hidden"}>${escapeHtml(card.sentence)}</p>
    <button id="reveal" class="pill reveal" data-action="reveal"${shown ? " hidden" : ""}>Reveal English</button>
    <div class="study-controls">
      <div><button class="pill" data-action="previous"${current ? "" : " disabled"}>← Previous</button><kbd>Left arrow</kbd></div>
      <div><button class="pill primary" data-action="play">▶ Play</button><kbd>Space</kbd></div>
      <div><button class="pill" data-action="next">${final ? "✓ Finish" : "Next →"}</button><kbd>Right arrow</kbd></div>
      <div><button class="pill tinted" data-action="context" aria-controls="context" aria-expanded="${contextOpen}">Context</button></div>
    </div>
    <p class="study-status subtle" id="study-status" role="status"></p>
    <div class="context" id="context"${contextOpen ? "" : " hidden"}>
      ${card.context ? `<section><h2>Scene</h2><p lang="en-GB">${escapeHtml(card.context)}</p><p lang="zh-Hans">${escapeHtml(card.contextZh)}</p></section>` : ""}
      ${usage?.en ? `<section><h2>When to say it</h2><p lang="en-GB">${escapeHtml(usage.en)}</p><p lang="zh-Hans">${escapeHtml(usage.zh)}</p></section>` : ""}
    </div>
  </div>`;
}

function startStudy(mode, weak) {
  if (weak) {
    weakDeck = state.weak.map(id => byId.get(id));
    if (!weakDeck.length) {
      location.replace("#weak");
      return false;
    }
    current = 0;
  } else {
    if (mode === "start") {
      if (state.completed) {
        state.completed = false;
        state.seen = [];
      }
      state.cursor = cards[0].id;
    }
    if (state.completed) {
      location.replace(`#finished/${state.dayLog.at(-1)?.date || localDateKey()}`);
      return false;
    }
    current = cards.findIndex(card => card.id === state.cursor);
    if (current < 0) current = 0;
    state.startedOn ||= localDateKey();
    save();
    if (mode === "start") history.replaceState(null, "", "#study");
  }
  revealed = false;
  contextOpen = false;
  return true;
}

function paintStudy(focusAction) {
  const deck = activeDeck();
  main.innerHTML = studyMarkup();
  if (focusAction) main.querySelector(`[data-action="${focusAction}"]`)?.focus({ preventScroll: true });
  if (deck[current + 1]) {
    preloadedPhoto = new Image();
    preloadedPhoto.src = photoUrl(deck[current + 1]);
  }
  if (state.autoPlay && state.english) playCurrent(false);
}

function stopAudio() {
  audioRevision++;
  player.pause();
  player.removeAttribute("src");
  player.load();
}

function embeddedAudio() {
  if (window.sceneAudioSources) return Promise.resolve(window.sceneAudioSources);
  if (!fallbackAudio) {
    fallbackAudio = new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = "audio-sources.js";
      script.onload = () => resolve(window.sceneAudioSources);
      script.onerror = () => {
        script.remove();
        fallbackAudio = undefined;
        reject(new Error("Local audio fallback unavailable."));
      };
      document.head.append(script);
    });
  }
  return fallbackAudio;
}

async function playCurrent(manual) {
  const card = activeDeck()[current];
  const status = document.querySelector("#study-status");
  const revision = ++audioRevision;
  status.textContent = "";
  try {
    if (!player.getAttribute("src")) player.src = card.audio;
    player.currentTime = 0;
    try {
      await player.play();
    } catch (error) {
      if (revision !== audioRevision) return;
      if (location.protocol !== "file:" || error.name === "NotAllowedError") throw error;
      const audio = await embeddedAudio();
      if (revision !== audioRevision) return;
      player.src = audio[card.audio];
      await player.play();
    }
  } catch (error) {
    if (revision !== audioRevision) return;
    status.textContent = (error.name === "NotAllowedError" || !manual)
      ? "Press Play to start the audio." : "Audio could not play. Try the local preview address.";
  }
}

function step(direction) {
  const deck = activeDeck();
  const next = current + direction;
  if (next < 0) return;
  const weak = screen === "weak-study";
  if (direction > 0 && !weak && !state.seen.includes(deck[current].id)) {
    state.seen.push(deck[current].id);
  }
  if (next === deck.length) {
    if (weak) {
      location.hash = "#weak";
      return;
    }
    const unseen = deck.findIndex(card => !state.seen.includes(card.id));
    if (unseen !== -1) {
      current = unseen;
      changeScene("next");
      return;
    }
    const date = localDateKey();
    state.completed = true;
    if (!state.dayLog.some(entry => entry.date === date)) {
      state.dayLog.push({ date, count: deck.length, photoIndex: state.dayLog.length });
    }
    save();
    location.hash = `#finished/${date}`;
    return;
  }
  current = next;
  changeScene(direction > 0 ? "next" : "previous");
}

function changeScene(focus) {
  stopAudio();
  revealed = false;
  contextOpen = false;
  if (screen === "study") {
    state.cursor = cards[current].id;
    save();
  }
  paintStudy(focus);
}

function weakWords() {
  return `<div class="shell narrow page"><a class="back" href="#home">← Library</a>
    <h1 class="page-title">Weak Words</h1>
    <div class="panel"><p>${state.weak.length ? `${state.weak.length} saved scenes` : "Tap the star on a study card to save it here."}</p>
      ${state.weak.length ? '<div class="actions"><a class="pill primary" href="#weak-study">Review saved scenes</a></div>' : ""}</div>
    ${state.weak.length && state.english ? `<ul>${state.weak.map(id => `<li>${escapeHtml(byId.get(id).sentence)}</li>`).join("")}</ul>` : ""}
    </div>`;
}

function albumPanel() {
  const collected = Math.min(album.length, state.dayLog.length);
  const tiles = album.map((photo, index) => {
    const entry = state.dayLog[index];
    return entry
      ? `<a href="#day/${entry.date}" aria-label="View stop ${index + 1}">${rewardImage(photo, true)}</a>`
      : `<span aria-label="Stop ${index + 1} locked">${index + 1}</span>`;
  }).join("");
  return `<section class="panel">
    <h2>Along the Amalfi Coast</h2>
    <p class="subtle">${collected} / ${album.length} moments collected</p>
    <div class="album-strip">${tiles}</div>
    ${collected === album.length ? '<div class="actions"><a class="pill primary" href="#album">Open your album</a></div>'
      : "<p class='album-note'>Complete a review on seven different days to reveal the final stop.</p>"}
  </section>`;
}

function logFor(key) {
  return state.dayLog.find(entry => entry.date === key);
}

function monthKey(date) {
  return localDateKey(date).slice(0, 7);
}

function monthAt(date, delta) {
  return new Date(date.getFullYear(), date.getMonth() + delta, 1);
}

function monthFor(key) {
  return isDateKey(`${key}-01`) ? fromDateKey(`${key}-01`) : monthAt(new Date(), 0);
}

function calendar(date) {
  const firstDay = date.getDay();
  const last = new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate();
  const slots = Math.ceil((firstDay + last) / 7) * 7;
  const weekdays = ["SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"].map(day => `<span class="weekday">${day}</span>`).join("");
  const days = Array.from({ length: slots }, (_, index) => {
    const day = new Date(date.getFullYear(), date.getMonth(), index - firstDay + 1);
    const key = localDateKey(day);
    const entry = logFor(key);
    const photo = entry && album[entry.photoIndex];
    if (entry) {
      return `<a class="day earned ${photo ? "with-photo" : ""}" href="#day/${key}" aria-label="${dateFormat.format(day)}, review complete">
        ${photo ? rewardImage(photo, true) : ""}<span>${day.getDate()}</span></a>`;
    }
    return `<div class="day ${day.getMonth() !== date.getMonth() ? "outside" : ""}" aria-label="${dateFormat.format(day)}"><span>${day.getDate()}</span></div>`;
  }).join("");
  return `<div class="calendar">${weekdays}${days}</div>`;
}

function journeyHref(date) {
  return `#journey/${monthKey(date)}`;
}

function journeyNav(date, active) {
  const choices = [
    ["Calendar", journeyHref(date)],
    ["Overview", `#overview/${monthKey(date)}`],
  ];
  return `<nav class="journey-switch" aria-label="My Journey views">${choices.map(([label, href]) =>
    `<a href="${href}"${label === active ? ' aria-current="page"' : ""}>${label}</a>`).join("")}</nav>`;
}

function monthPicker(date) {
  const months = Array.from({ length: 12 }, (_, month) => {
    const label = new Intl.DateTimeFormat("en-GB", { month: "long" }).format(new Date(2020, month, 1));
    return `<option value="${month}"${month === date.getMonth() ? " selected" : ""}>${label}</option>`;
  }).join("");
  const year = date.getFullYear();
  const years = Array.from({ length: 7 }, (_, index) => year + index - 3)
    .filter(value => value >= 2000 && value < 2100)
    .map(value => `<option${value === year ? " selected" : ""}>${value}</option>`).join("");
  return `<div class="month-bar">
    <a class="circle" href="${journeyHref(monthAt(date, -1))}" aria-label="Previous month">←</a>
    <div class="month-picker"><select id="month-picker" aria-label="Month">${months}</select><select id="year-picker" aria-label="Year">${years}</select></div>
    <a class="circle" href="${journeyHref(monthAt(date, 1))}" aria-label="Next month">→</a>
  </div>`;
}

function previewDays(date, monthLog) {
  const first = date.getDay();
  const last = new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate();
  const byDay = new Map(monthLog.map(entry => [fromDateKey(entry.date).getDate(), entry]));
  const weekdays = ["S", "M", "T", "W", "T", "F", "S"];
  const cells = Array.from({ length: 42 }, (_, index) => {
    const day = index - first + 1;
    if (day < 1 || day > last) return '<span class="preview-blank"></span>';
    const entry = byDay.get(day);
    const photo = entry && album[entry.photoIndex];
    return `<span class="${entry ? "preview-done" : ""}${photo ? " preview-photo" : ""}">
      ${photo ? `<img src="${photo.thumb}" alt="" loading="lazy">` : ""}<b>${day}</b></span>`;
  }).join("");
  return `<span class="preview-days" aria-hidden="true">${weekdays.map(day => `<small>${day}</small>`).join("")}${cells}</span>`;
}

function monthTile(date, currentMonth) {
  const key = monthKey(date);
  const monthLog = state.dayLog.filter(entry => entry.date.startsWith(key));
  const cover = monthLog.map(entry => album[entry.photoIndex]).find(Boolean);
  return `<a class="month-tile" href="${journeyHref(date)}"${key === currentMonth ? ' aria-current="date"' : ""}>
    ${cover ? `<div class="month-cover">${rewardImage(cover, true)}</div>` : ""}
    <span class="month-caption"><strong>${monthFormat.format(date)}</strong>
      <span>${monthLog.length} ${monthLog.length === 1 ? "day" : "days"}</span></span>
    ${previewDays(date, monthLog)}
  </a>`;
}

function journey(key) {
  const date = monthFor(key);
  const count = state.dayLog.filter(entry => entry.date.startsWith(monthKey(date))).length;
  return `${hero("My Journey", "A life in English.", photos.journey, true)}
    <div class="shell narrow page journey-page">
      ${journeyNav(date, "Calendar")}
      <h2 class="section-title">${monthFormat.format(date)}</h2>
      ${monthPicker(date)}${calendar(date)}
      <div class="panel stats">
        <div>Days completed this month<strong>${count}</strong></div>
        <div>All trial days<strong>${state.dayLog.length}</strong></div>
        <div>Moments collected<strong>${Math.min(album.length, state.dayLog.length)}</strong></div>
      </div>
      ${albumPanel()}
    </div>
    <div class="journey-footer-photo">${rewardImage(covers.terrace || photos.journey)}</div>`;
}

function overview(key) {
  const anchor = monthFor(key);
  const today = new Date();
  const currentMonth = monthKey(today);
  const start = monthAt(state.startedOn ? fromDateKey(state.startedOn) : today, 0);
  const years = [0, 1].map(year => {
    const months = Array.from({ length: 12 }, (_, index) =>
      monthTile(monthAt(start, year * 12 + index), currentMonth)).join("");
    return `<section class="overview-year"><h2 class="section-title">Year ${year + 1}</h2><div class="years">${months}</div></section>`;
  }).join("");
  return `<div class="shell overview-page">
      <div class="overview-header">
        <div><h1>My Journey</h1>
          <p class="year-range">${monthFormat.format(start)} – ${monthFormat.format(monthAt(start, 23))}</p></div>
        ${journeyNav(anchor, "Overview")}
      </div>
      ${years}
    </div><div class="journey-footer-photo">${rewardImage(covers.terrace || photos.journey)}</div>`;
}

function dayDetail(key, finished = false) {
  const entry = logFor(key);
  if (!entry) return notFound("This day has no completed review.", "#journey", "My Journey");
  const photo = album[entry.photoIndex];
  const lastStop = entry.photoIndex === album.length - 1;
  return `<div class="shell narrow page"><a class="back" href="#journey/${key.slice(0, 7)}">← My Journey</a>
    <h1 class="page-title">${finished ? "Review complete" : dateFormat.format(fromDateKey(key))}</h1>
    ${photo ? `<img class="journey-photo" src="${photo.path}" alt="${escapeHtml(photo.alt)}" fetchpriority="high">` : ""}
    <section class="panel">
      <p class="kicker">${lastStop ? "Final stop unlocked" : photo ? `Stop ${entry.photoIndex + 1} of ${album.length}` : "Review saved"}</p>
      <h2>${photo ? escapeHtml(photo.title) : "Trial review completed"}</h2>
      ${photo ? `<p lang="zh">${escapeHtml(photo.zh)}</p><p class="subtle">${sourceLine(photo)}</p>` : "<p>You've collected the seven photographs in this trial album.</p>"}
      <a class="record-tile" href="#collection/1"><img src="${photoUrl(byId.get("044"), true)}" alt="" loading="lazy">
        <span><span class="kicker">Completed</span><strong>VK1 · People &amp; Daily Life</strong>
        <span class="subtle">${dateFormat.format(fromDateKey(key))} · ${entry.count} scenes</span></span><span class="circle" aria-hidden="true">→</span>
      </a>
      <div class="actions">
        ${lastStop ? '<a class="pill primary" href="#album">Open your album</a>' : `<a class="pill primary" href="#journey/${key.slice(0, 7)}">View your calendar</a>`}
        <a class="pill" href="#home">Library</a></div>
    </section></div>`;
}

function fullAlbum() {
  if (state.dayLog.length < album.length) return notFound("Finish seven different learning days to open this album.", "#journey", "My Journey");
  const finalPhoto = album.at(-1);
  return `${hero("Along the Amalfi Coast", "Your first seven learning days, in photographs.", finalPhoto, true)}
    <div class="shell narrow page"><a class="back" href="#journey">← My Journey</a>
    <h2 class="section-title">The seven stops</h2>
    <div class="album-grid">${album.map((photo, index) =>
      `<a href="#day/${state.dayLog[index].date}">${rewardImage(photo, true)}<strong>${escapeHtml(photo.title)}</strong>
      <span>${dateFormat.format(fromDateKey(state.dayLog[index].date))}</span></a>`).join("")}</div></div>`;
}

function archive() {
  return `<div class="shell narrow page"><a class="back" href="#home">← Library</a>
    <h1 class="page-title">Learning archive</h1>${settings()}
    <section class="panel"><h2>Back up your progress</h2>
      <p>Progress lives in this browser. Export this file to keep a copy or move your progress to another browser.</p>
      <div class="actions"><button class="pill primary" data-action="export">Export backup</button>
        <button class="pill" data-action="import">Restore backup</button></div>
      <p class="subtle" id="archive-status" role="status">${escapeHtml(archiveNotice)}</p>
    </section>
    <section class="panel"><h2>Photo credits</h2><ul class="credits">
      ${[...Object.values(homePhotos).filter(photo => photo.source), photos.journey, ...Object.values(covers), ...album.slice(0, state.dayLog.length)].map(photo => `<li>${escapeHtml(photo.title)} · ${sourceLine(photo)}</li>`).join("")}
    </ul></section></div>`;
}

function notFound(message, url, label) {
  return `<div class="shell narrow page"><div class="panel"><h2>${message}</h2>
    <div class="actions"><a class="pill" href="${url}">← ${label}</a></div></div></div>`;
}

function render() {
  const [route, key] = location.hash.slice(1).split("/");
  stopAudio();
  screen = route || "home";
  if (screen === "study" || screen === "weak-study") {
    if (!startStudy(key, screen === "weak-study")) return;
    paintStudy();
  } else {
    const pages = {
      home,
      collection: () => /^[1-7]$/.test(key || "") ? collection(Number(key)) : home(),
      journey: () => journey(key),
      overview: () => overview(key),
      day: () => dayDetail(key),
      finished: () => dayDetail(key, true),
      album: fullAlbum,
      archive,
      weak: weakWords,
    };
    main.innerHTML = (Object.hasOwn(pages, screen) ? pages[screen] : home)();
  }
  if (storageError) {
    const notice = document.createElement("p");
    notice.className = "shell notice";
    notice.textContent = "Browser storage is unavailable. Export a backup from Learning archive before closing this page.";
    main.prepend(notice);
  }
  window.scrollTo(0, 0);
  if (screen === "overview") {
    main.querySelector('.month-tile[aria-current="date"]')?.scrollIntoView({ block: "nearest" });
  }
}

function activate(action) {
  switch (action) {
    case "previous": step(-1); break;
    case "next": step(1); break;
    case "play": playCurrent(true); break;
    case "reveal": {
      revealed = true;
      const sentence = document.querySelector("#sentence");
      sentence.hidden = false;
      document.querySelector("#reveal").hidden = true;
      sentence.tabIndex = -1;
      sentence.focus();
      if (state.autoPlay) playCurrent(false);
      break;
    }
    case "context": {
      contextOpen = !contextOpen;
      const panel = document.querySelector("#context");
      panel.hidden = !contextOpen;
      main.querySelector('[data-action="context"]').setAttribute("aria-expanded", String(contextOpen));
      if (contextOpen) panel.scrollIntoView({ block: "nearest" });
      break;
    }
    case "weak-toggle": {
      const id = activeDeck()[current].id;
      const index = state.weak.indexOf(id);
      if (index === -1) state.weak.push(id);
      else state.weak.splice(index, 1);
      save();
      const button = main.querySelector('[data-action="weak-toggle"]');
      button.setAttribute("aria-pressed", String(index === -1));
      button.setAttribute("aria-label", index === -1 ? "Remove from Weak Words" : "Save to Weak Words");
      button.textContent = index === -1 ? "★" : "☆";
      break;
    }
    case "export": {
      const url = URL.createObjectURL(new Blob([JSON.stringify(state, null, 2)], { type: "application/json" }));
      const link = Object.assign(document.createElement("a"), { href: url, download: `mental-scene-backup-${localDateKey()}.json` });
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      break;
    }
    case "import": restoreFile.click(); break;
  }
}

main.addEventListener("click", event => {
  const button = event.target.closest("button");
  if (!button) return;
  if (button.dataset.setting) {
    state[button.dataset.setting] = button.dataset.value === "true";
    save();
    for (const control of button.parentElement.querySelectorAll("button")) {
      control.setAttribute("aria-pressed", String(control === button));
    }
    return;
  }
  activate(button.dataset.action);
});

main.addEventListener("change", event => {
  if (!["month-picker", "year-picker"].includes(event.target.id)) return;
  const month = Number(document.querySelector("#month-picker").value);
  const year = Number(document.querySelector("#year-picker").value);
  location.hash = journeyHref(new Date(year, month, 1));
});

restoreFile.addEventListener("change", async () => {
  const file = restoreFile.files[0];
  restoreFile.value = "";
  if (!file) return;
  try {
    const imported = normaliseBackup(JSON.parse(await file.text()));
    if (!window.confirm("Replace this browser’s progress with the selected backup?")) return;
    state = imported;
    save();
    archiveNotice = storageError ? "Backup loaded. This browser could not save it." : "Backup restored.";
  } catch {
    archiveNotice = "This file could not be restored. Choose an exported Mental Scene Library V1 backup.";
  }
  render();
});

document.addEventListener("keydown", event => {
  if ((screen !== "study" && screen !== "weak-study") || event.altKey || event.ctrlKey
      || event.metaKey || event.shiftKey || event.target.matches("input, textarea, select, [contenteditable]")) return;
  const action = { ArrowLeft: "previous", ArrowRight: "next", " ": "play" }[event.key];
  if (!action) return;
  event.preventDefault();
  if (!event.repeat) activate(action);
});

window.addEventListener("hashchange", render);
render();
