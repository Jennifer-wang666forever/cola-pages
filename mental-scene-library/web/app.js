"use strict";

const cards = window.sceneCards || [];
const search = document.querySelector("#search");
const scene = document.querySelector("#scene");
const count = document.querySelector("#result-count");
const grid = document.querySelector("#grid");
const more = document.querySelector("#more");
const viewer = document.querySelector("#viewer");
const largePhoto = document.querySelector("#large-photo");
const largeSentence = document.querySelector("#large-sentence");
const pronunciation = document.querySelector("#pronunciation");
const sceneAudio = document.querySelector("#scene-audio");
const download = document.querySelector("#download");
const previous = document.querySelector("#previous");
const next = document.querySelector("#next");
const pageSize = 36;

const sceneNames = {
  home: "Home / Household",
  kitchen: "Kitchen / Food",
  emotions: "Emotions / Mental State",
  social: "Social Interaction",
  work: "Work / Study",
  travel: "Travel / Transport",
  health: "Health / Body",
  digital: "Digital Life",
};
const groups = new Map();
const searchableCards = cards.map((card) => {
  const group = card.scene_tag.split(" / ")[0];
  if (!groups.has(group)) groups.set(group, new Set());
  groups.get(group).add(card.scene_tag);
  return { ...card, group, searchText: normalise(`${card.word} ${card.chunk}`) };
});
for (const [group, tags] of groups) {
  const label = sceneNames[group] || group;
  scene.add(new Option(label, group));
  const subtopics = document.createElement("optgroup");
  subtopics.label = label;
  for (const tag of [...tags].sort()) subtopics.append(new Option(tag.split(" / ")[1], tag));
  scene.append(subtopics);
}

let matching = [];
let available = [];
let displayed = 0;
let active = 0;
let opener;

function normalise(value) {
  return value.toLocaleLowerCase("en").replace(/[’']/g, "").trim();
}

function filterCards() {
  const query = normalise(search.value);
  matching = searchableCards.filter((card) => {
    const inScene = !scene.value || scene.value === card.group || scene.value === card.scene_tag;
    return inScene && card.searchText.includes(query);
  });
  available = matching.filter((card) => card.hasPhoto);
  grid.replaceChildren();
  displayed = 0;
  const missing = matching.length - available.length;
  count.textContent = matching.length
    ? `${matching.length} ${matching.length === 1 ? "scene" : "scenes"}${missing ? ` · ${missing} photos pending` : ""}`
    : "No scenes match your search.";
  renderNextPage();
}

function renderNextPage() {
  const batch = document.createDocumentFragment();
  for (const card of matching.slice(displayed, displayed + pageSize)) {
    const tile = document.createElement(card.hasPhoto ? "button" : "article");
    tile.className = "scene";
    if (card.hasPhoto) {
      const image = document.createElement("img");
      image.src = `thumbnails/${card.id}.webp`;
      image.alt = "";
      image.width = 480;
      image.height = 360;
      image.loading = "lazy";
      image.decoding = "async";
      tile.type = "button";
      tile.dataset.id = card.id;
      tile.append(image);
    } else {
      const pending = document.createElement("span");
      pending.className = "photo-pending";
      pending.textContent = "Photo pending";
      tile.append(pending);
    }
    const sentence = document.createElement("span");
    sentence.className = "sentence";
    sentence.textContent = card.sentence;
    tile.append(sentence);
    batch.append(tile);
  }
  grid.append(batch);
  displayed = Math.min(displayed + pageSize, matching.length);
  more.hidden = displayed >= matching.length;
}

function showCard() {
  const card = available[active];
  largePhoto.src = `../images/${card.id}.webp`;
  largeSentence.textContent = card.sentence;
  download.href = `../cards/${card.id}_card.webp`;
  download.hidden = !card.hasCard;
  previous.disabled = active === 0;
  next.disabled = active === available.length - 1;
  clearPronunciation();
  if (card.audio) {
    sceneAudio.src = window.sceneAudioSources?.[card.audio] || card.audio;
    pronunciation.hidden = false;
  }
}

function clearPronunciation() {
  pronunciation.hidden = true;
  if (sceneAudio.hasAttribute("src")) {
    sceneAudio.pause();
    sceneAudio.removeAttribute("src");
    sceneAudio.load();
  }
}

function step(offset) {
  const target = active + offset;
  if (target < 0 || target >= available.length) return;
  active = target;
  showCard();
}

grid.addEventListener("click", (event) => {
  const button = event.target.closest("button[data-id]");
  if (!button) return;
  active = available.findIndex((card) => card.id === button.dataset.id);
  opener = button;
  showCard();
  viewer.showModal();
});

search.addEventListener("input", filterCards);
scene.addEventListener("change", filterCards);
more.addEventListener("click", () => {
  const firstNew = displayed;
  renderNextPage();
  const firstNewCard = grid.children[firstNew];
  if (firstNewCard?.matches("button")) firstNewCard.focus();
});
previous.addEventListener("click", () => step(-1));
next.addEventListener("click", () => step(1));
document.querySelector("#close").addEventListener("click", () => viewer.close());
viewer.addEventListener("click", (event) => {
  if (event.target === viewer) viewer.close();
});
viewer.addEventListener("close", () => {
  clearPronunciation();
  opener?.focus();
});
viewer.addEventListener("keydown", (event) => {
  if (event.target === sceneAudio) return;
  if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
    event.preventDefault();
    step(event.key === "ArrowLeft" ? -1 : 1);
  }
});

const requestedScene = new URLSearchParams(location.search).get("scene");
if ([...scene.options].some(option => option.value === requestedScene)) {
  scene.value = requestedScene;
}

filterCards();
