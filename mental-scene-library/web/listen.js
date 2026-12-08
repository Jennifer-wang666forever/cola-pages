"use strict";

const trialCards = [
  {
    id: "001",
    context: "I opened the cupboard to get a cleaning cloth and noticed a puddle. Water was dripping from one of the pipes beneath the kitchen sink.",
    contextZh: "我打开橱柜想拿块抹布，发现柜子里积了一小摊水。原来是厨房水槽下面的一根管子在滴水。",
  },
  {
    id: "002",
    context: "The water was still pooling around my feet after I turned the shower off. I looked down and saw a clump of hair covering the drain.",
    contextZh: "我关了淋浴，脚边还积着水。低头一看，排水口被一团头发堵住了。",
  },
  {
    id: "044",
    photo: "../previews/044-catch-up-over-coffee-single.webp",
    sentence: "We caught up over coffee.",
    context: "We hadn't seen each other since last summer. We met for coffee, and she told me about her new job. I told her I'd moved house.",
    contextZh: "从去年夏天起，我们就没见过面了。这次约出来喝咖啡，她跟我聊了她的新工作，我也告诉她我搬家了。",
    usage: {
      en: "Catch up means spending time talking about what's been happening in each other's lives. You can say it even if you saw each other last week.",
      zh: "Catch up 就是找个时间聊聊彼此的近况。哪怕上周刚见过，只要这次聊的是之前没来得及说的近况，也可以用 catch up。",
    },
  },
  {
    id: "085",
    photo: "../previews/085-stretch-my-legs-single.webp",
    sentence: "I stopped to stretch my legs.",
    context: "We'd been in the car for hours, and my legs were getting stiff. We pulled into a service station, and I went for a short walk while my friend stayed in the car.",
    contextZh: "我们在车里坐了好几个小时，我的腿都快坐僵了。到了服务区，我下车走了几步，朋友留在车里。",
  },
].map((card) => {
  const original = window.sceneCards.find((scene) => scene.id === card.id);
  return { ...original, audio: `../audio/${card.id}-elevenlabs-christopher.mp3`, ...card };
});
const decks = { "#review": reviewCards, "#trial": trialCards };
const deck = decks[location.hash] || window.sceneCards;
const photo = document.querySelector("#listen-photo");
const sentence = document.querySelector("#listen-sentence");
const previous = document.querySelector("#listen-previous");
const play = document.querySelector("#listen-play");
const next = document.querySelector("#listen-next");
const contextToggle = document.querySelector("#listen-context-toggle");
const contextPanel = document.querySelector("#listen-context");
const contextEnglish = document.querySelector("#listen-context-en");
const contextChinese = document.querySelector("#listen-context-zh");
const usagePanel = document.querySelector("#listen-usage");
const usageEnglish = document.querySelector("#listen-usage-en");
const usageChinese = document.querySelector("#listen-usage-zh");
const audio = document.querySelector("#listen-audio");
const errorMessage = document.querySelector("#listen-error");
const position = document.querySelector("#listen-position");
let current = 0;
let playRequest = 0;

function showScene(index) {
  if (index < 0 || index >= deck.length) return;

  playRequest += 1;
  audio.pause();
  errorMessage.hidden = true;
  current = index;
  const card = deck[current];
  photo.src = card.photo || `../images/${card.id}.webp`;
  sentence.textContent = card.sentence;
  contextEnglish.textContent = card.context;
  contextChinese.textContent = card.contextZh;
  usageEnglish.textContent = card.usage?.en || "";
  usageChinese.textContent = card.usage?.zh || "";
  usagePanel.hidden = !card.usage;
  setContextOpen(false);
  const source = card.audio;
  play.disabled = !source;
  if (source) {
    audio.src = window.sceneAudioSources?.[source] || source;
  } else {
    audio.removeAttribute("src");
    audio.load();
    errorMessage.textContent = "Audio pending.";
    errorMessage.hidden = false;
  }
  previous.disabled = current === 0;
  next.disabled = current === deck.length - 1;
  position.textContent = `${current + 1} / ${deck.length}`;
}

function setContextOpen(open) {
  contextPanel.hidden = !open;
  contextToggle.setAttribute("aria-expanded", String(open));
}

async function playScene() {
  const request = ++playRequest;
  errorMessage.hidden = true;
  try {
    audio.currentTime = 0;
    await audio.play();
  } catch {
    if (request !== playRequest) return;
    errorMessage.textContent = "Audio couldn’t play. Try pressing Play again.";
    errorMessage.hidden = false;
  }
}

previous.addEventListener("click", () => showScene(current - 1));
play.addEventListener("click", playScene);
next.addEventListener("click", () => showScene(current + 1));
contextToggle.addEventListener("click", () => setContextOpen(contextPanel.hidden));
const start = deck.findIndex((card) => "#" + card.id === location.hash);
showScene(Math.max(0, start));
