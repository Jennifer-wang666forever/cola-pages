"use strict";
const board = document.querySelector("#board");
const layout = document.querySelector("#layout");
const showLayout = document.querySelector("#show-layout");
const status = document.querySelector("#selection-status");
const storageKey = "mental-scene-art-review-2026-12-final";
const { slots, choices, recommended } = window.artReview;
let mode = "desktop";
let selections = readSelections();

function readSelections() {
  try { return JSON.parse(localStorage.getItem(storageKey)) || {}; }
  catch { return {}; }
}

function element(tag, text, name) {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  if (name) node.className = name;
  return node;
}

function crop(slot, choice) {
  const feature = slot.id === "Journey" || slot.id === "Weak";
  const node = element("div", "", slot.id === "hero" ? "crop hero-crop" : feature ? "crop feature-crop" : "crop");
  node.style.setProperty("--ratio", slot.ratio[mode]);
  if (choice) {
    const image = element("img");
    image.alt = choice.alt;
    image.loading = "lazy";
    image.style.setProperty("--position", choice[mode] || choice.position || "50% 50%");
    image.addEventListener("error", () => node.classList.add("failed"), { once:true });
    image.src = choice.image;
    node.append(image);
  }
  const text = element("div", "", "crop-wording");
  const title = element("strong");
  if (slot.id === "hero") {
    title.append("A world in", document.createElement("br"), "5,000 scenes.");
  } else {
    title.textContent = slot.label;
  }
  text.append(title);
  if (slot.subtitle) text.append(element("span", slot.subtitle));
  node.append(text);
  return node;
}

function selectionStatus(text) {
  status.textContent = text || `已标记 ${slots.filter(slot => selections[slot.id]).length} / ${slots.length} 处`;
}

function choose(slot, value) {
  selections[slot.id] = value;
  try { localStorage.setItem(storageKey, JSON.stringify(selections)); } catch {}
  render();
  const target = document.querySelector(`[data-choice="${slot.id}-${value}"]`);
  target?.focus({ preventScroll:true });
}

function card(slot, choice, index) {
  const option = String.fromCharCode(65 + index);
  const node = element("figure", "", `candidate${selections[slot.id] === option ? " chosen" : ""}`);
  node.append(crop(slot, choice));
  const caption = element("figcaption");
  const label = element("span", `${option} · ${choice.name}${choice.generated ? "（生成）" : ""}`);
  const button = element("button", `选 ${option}`);
  button.type = "button";
  button.dataset.choice = `${slot.id}-${option}`;
  button.setAttribute("aria-pressed", String(selections[slot.id] === option));
  button.setAttribute("aria-label", `${slot.id} 选择 ${option}`);
  button.onclick = () => choose(slot, option);
  caption.append(label);
  if (choice.source) {
    const source = element("a", choice.credit || "原始出处");
    source.href = choice.source;
    source.target = "_blank";
    source.rel = "noopener noreferrer";
    caption.append(source);
  }
  caption.append(button);
  node.append(caption);
  return node;
}

function renderLayout() {
  const shell = element("section", "", "layout-shell");
  shell.append(element("h2", "整套搭配"));
  shell.append(element("p", "已选择的照片优先显示。待选位置展示第一轮建议搭配，明确留空的位置保持空白。", "layout-head"));
  const crops = element("div", "", "layout-crops");
  for (const slot of slots) {
    const value = selections[slot.id];
    const letter = value || recommended?.[slot.id] || "A";
    const index = letter.charCodeAt(0) - 65;
    crops.append(crop(slot, value === "skip" ? null : choices[slot.id]?.[index]));
  }
  shell.append(crops);
  layout.replaceChildren(shell);
}

function render() {
  document.body.dataset.mode = mode;
  const sections = slots.map(slot => {
    const section = element("section", "", "review-group");
    const heading = element("div", "", "group-heading");
    const title = element("div");
    title.append(element("h2", slot.title), element("p", slot.note, "review-note"));
    const skip = element("button", "暂留空");
    skip.type = "button";
    skip.dataset.choice = `${slot.id}-skip`;
    skip.setAttribute("aria-pressed", String(selections[slot.id] === "skip"));
    skip.onclick = () => choose(slot, "skip");
    heading.append(title, skip);
    const grid = element("div", "", "candidate-grid");
    const images = choices[slot.id] || [];
    if (!images.length) grid.append(element("p", "此位置待补合格样图，详见审美标准与候选提示。"));
    else images.forEach((choice,index) => grid.append(card(slot, choice, index)));
    section.append(heading, grid);
    return section;
  });
  board.replaceChildren(...sections);
  if (!layout.hidden) renderLayout();
  selectionStatus();
}

document.querySelectorAll("[data-mode]").forEach(button => button.onclick = () => {
  mode = button.dataset.mode;
  document.querySelectorAll(".view-options button").forEach(option => option.setAttribute("aria-pressed", String(option === button)));
  render();
});
showLayout.onclick = () => {
  layout.hidden = !layout.hidden;
  showLayout.setAttribute("aria-expanded", String(!layout.hidden));
  if (!layout.hidden) renderLayout();
};
document.querySelector("#copy-selection").onclick = async () => {
  const lines = slots.filter(slot => selections[slot.id]).map(slot =>
    `${slot.title} ${selections[slot.id] === "skip" ? "留空" : selections[slot.id]}`);
  if (!lines.length) return selectionStatus("先标记想保留的候选。");
  try { await navigator.clipboard.writeText(lines.join("\n")); selectionStatus("选图清单已复制。"); }
  catch { selectionStatus(lines.join(" · ")); }
};
render();
