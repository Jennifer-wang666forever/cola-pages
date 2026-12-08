"use strict";
const board = document.querySelector("#journey-board");
const status = document.querySelector("#journey-status");
const key = "mental-scene-journey-art-review";
let selected = new Set();
try { selected = new Set(JSON.parse(localStorage.getItem(key) || "[]")); } catch {}

function item(tag, text, css) {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  if (css) node.className = css;
  return node;
}

function photograph(candidate, css) {
  const frame = item("div", "", css);
  const img = item("img");
  img.loading = "lazy";
  img.alt = candidate.name;
  img.style.objectPosition = candidate.position || "center";
  img.src = candidate.image;
  img.onerror = () => frame.classList.add("failed");
  frame.append(img);
  return frame;
}

function updateStatus(text) {
  status.textContent = text || `已标记 ${selected.size} 张`;
}

let index = 0;
for (const group of window.journeyReview) {
  const section = item("section", "", "review-group");
  section.append(item("h2", group.title));
  const grid = item("div", "", "journey-review-grid");
  for (const candidate of group.images) {
    const id = String(++index).padStart(2, "0");
    const figure = item("figure", "", "candidate journey-candidate");
    const photos = item("div", "", "journey-photos-preview");
    photos.append(photograph(candidate, "journey-large"), photograph(candidate, "journey-tile"));
    const caption = item("figcaption");
    const title = item("span", `${id} · ${candidate.name}`);
    const source = item("a", candidate.credit);
    source.href = candidate.source;
    source.target = "_blank";
    source.rel = "noopener noreferrer";
    const approval = item("button", "入选");
    approval.type = "button";
    approval.setAttribute("aria-label", `${id} ${candidate.name} 入选`);
    approval.setAttribute("aria-pressed", String(selected.has(id)));
    approval.onclick = () => {
      if (selected.has(id)) selected.delete(id);
      else selected.add(id);
      approval.setAttribute("aria-pressed", String(selected.has(id)));
      try { localStorage.setItem(key, JSON.stringify([...selected])); } catch {}
      updateStatus();
    };
    caption.append(title, source, approval);
    figure.append(photos, caption);
    grid.append(figure);
  }
  section.append(grid);
  board.append(section);
}
document.querySelector("#copy-journey").onclick = async () => {
  const choices = [...selected].sort().join("、");
  if (!choices) return updateStatus("还没有标记入选照片。");
  try { await navigator.clipboard.writeText(choices); updateStatus("入选编号已复制。"); }
  catch { updateStatus(choices); }
};
updateStatus();
