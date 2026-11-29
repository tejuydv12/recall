import { GRADES, newCard, review, waitLabel, dueCards, isLearned, forecast, parseLines, cleanDecks, MINUTE } from "./logic.js";

const $ = (id) => document.getElementById(id);
const KEY = "recall-decks";
const STARTER = [
  { name: "Computer networks", cards: [
    ["What does DNS do?", "Turns domain names into IP addresses."],
    ["TCP or UDP: which guarantees delivery?", "TCP. It acknowledges and resends lost segments."],
    ["How many layers are in the OSI model?", "Seven: physical, data link, network, transport, session, presentation, application."],
    ["What is the default port for HTTPS?", "443"],
    ["What does a subnet mask do?", "Separates the network part of an IP address from the host part."],
  ] },
  { name: "Databases", cards: [
    ["What does ACID stand for?", "Atomicity, consistency, isolation, durability."],
    ["What makes a primary key valid?", "It is unique for every row and never null."],
    ["Which normal form removes partial dependencies?", "Second normal form (2NF)."],
    ["INNER JOIN or LEFT JOIN: which keeps unmatched left rows?", "LEFT JOIN. Missing right-side values become NULL."],
  ] },
];

let nextId = 1;
const starter = () => STARTER.map((d) => ({ name: d.name, cards: d.cards.map(([f, b]) => newCard(nextId++, f, b)) }));
function read() {
  try { return cleanDecks(JSON.parse(localStorage.getItem(KEY))); } catch { return null; }
}
let decks = read() || starter();
nextId = Math.max(0, ...decks.flatMap((d) => d.cards.map((c) => c.id))) + 1;
let session = null;

function save() {
  try { localStorage.setItem(KEY, JSON.stringify(decks)); } catch { notice("This browser is blocking storage, so progress will not be saved."); }
}
function notice(text) { $("notice").textContent = text; }

function el(tag, className, ...children) {
  const node = document.createElement(tag);
  node.className = className;
  node.append(...children);
  return node;
}

/* ---------- Decks ---------- */
function renderHome() {
  session = null;
  for (const [id, on] of [["home", true], ["homeTools", true], ["study", false], ["backBtn", false]]) $(id).hidden = !on;
  const now = Date.now();

  $("decks").replaceChildren(...decks.map((deck) => {
    const due = dueCards(deck, now).length;
    const start = el("button", "btn", due ? `Study ${due} ${due === 1 ? "card" : "cards"}` : "Nothing due");
    start.type = "button";
    start.disabled = !due;
    start.addEventListener("click", () => startStudy(deck));
    const remove = el("button", "rounded-xl px-3 py-2 font-semibold hover:bg-mist", "Delete");
    remove.type = "button";
    remove.setAttribute("aria-label", `Delete deck ${deck.name}`);
    remove.addEventListener("click", () => {
      if (!confirm(`Delete “${deck.name}” and its ${deck.cards.length} cards? This cannot be undone.`)) return;
      decks = decks.filter((d) => d !== deck);
      save();
      renderHome();
      notice(`${deck.name} deleted.`);
    });
    return el("li", "flex flex-col gap-4 rounded-3xl bg-white p-6",
      el("div", "", el("h3", "break-words text-xl font-semibold", deck.name), el("p", "", `${deck.cards.length} cards, ${deck.cards.filter(isLearned).length} learned`)),
      el("div", "mt-auto flex justify-between gap-3", start, remove));
  }));
  if (!decks.length) $("decks").append(el("li", "", "No decks yet. Add your first cards below."));
  $("deckNames").replaceChildren(...decks.map((d) => new Option(d.name)));

  const days = forecast(decks, now);
  const most = Math.max(1, ...days.map((d) => d.count));
  $("week").replaceChildren(...days.map((d, i) => {
    const bar = el("div", "w-full rounded-t-lg bg-indigo");
    bar.style.height = d.count ? `${Math.max(4, (d.count / most) * 100)}%` : "2px";
    return el("li", "grid h-full grid-rows-[1fr_auto] text-center",
      el("div", "flex min-h-0 flex-col justify-end", el("span", "font-semibold", String(d.count)), el("div", "flex min-h-0 flex-1 items-end", bar)),
      el("span", "pt-1 text-base", i ? new Date(d.start).toLocaleDateString("en", { weekday: "short" }) : "Today"));
  }));
}

$("addForm").addEventListener("submit", (e) => {
  e.preventDefault();
  const name = $("deckName").value.trim();
  const { good, bad } = parseLines($("lines").value);
  if (!name) { notice("Name the deck first."); return $("deckName").focus(); }
  if (bad.length) return notice(`Check line ${bad.join(", ")}. Each line needs a question, then |, then an answer.`);
  if (!good.length) return notice("Add at least one card.");
  let deck = decks.find((d) => d.name.toLowerCase() === name.toLowerCase());
  if (!deck) decks.push((deck = { name, cards: [] }));
  deck.cards.push(...good.map(([f, b]) => newCard(nextId++, f, b)));
  save();
  $("addForm").reset();
  renderHome();
  notice(`${good.length} ${good.length === 1 ? "card" : "cards"} added to ${deck.name}.`);
});

/* ---------- Study ---------- */
function startStudy(deck) {
  session = { deck, done: 0, open: false, card: null };
  notice("");
  for (const [id, on] of [["home", false], ["homeTools", false], ["study", true], ["backBtn", true]]) $(id).hidden = !on;
  $("studyName").textContent = deck.name;
  nextCard();
}

function nextCard() {
  // Cards due within ten minutes are still part of this sitting.
  const queue = dueCards(session.deck, Date.now() + 10 * MINUTE);
  session.card = queue.find((c) => c !== session.card) || queue[0] || null;
  session.open = false;
  const finished = !session.card;
  for (const id of ["card", "keys"]) $(id).hidden = finished;
  $("grades").hidden = true;
  $("done").hidden = !finished;
  $("left").textContent = finished ? "" : `${queue.length} left`;
  if (finished) {
    $("doneText").textContent = `Done for now. You made ${session.done} ${session.done === 1 ? "review" : "reviews"}.`;
    return $("doneBtn").focus();
  }
  $("front").textContent = session.card.front;
  $("back").hidden = true;
  $("hint").hidden = false;
  $("card").focus();
}

function reveal() {
  if (!session?.card || session.open) return;
  session.open = true;
  $("back").textContent = session.card.back;
  $("back").hidden = false;
  $("hint").hidden = true;
  const now = Date.now();
  $("grades").replaceChildren(...GRADES.map((grade) => {
    const b = el("button", "grade", el("span", "block capitalize", grade), el("span", "block text-base font-normal", waitLabel(review(session.card, grade, now).due - now)));
    b.type = "button";
    b.dataset.grade = grade;
    b.addEventListener("click", () => answer(grade));
    return b;
  }));
  $("grades").hidden = false;
}

function answer(grade) {
  if (!session?.open) return;
  const { deck, card } = session;
  const updated = review(card, grade, Date.now());
  deck.cards[deck.cards.indexOf(card)] = updated;
  session.card = updated;
  session.done++;
  save();
  nextCard();
}

$("card").addEventListener("click", reveal);
$("backBtn").addEventListener("click", renderHome);
$("doneBtn").addEventListener("click", renderHome);
document.addEventListener("keydown", (e) => {
  if (!session?.card || e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.key === " " && !session.open && e.target.id !== "card" && e.target.tagName !== "BUTTON") { e.preventDefault(); reveal(); }
  const grade = GRADES[Number(e.key) - 1];
  if (grade && session.open) answer(grade);
});

/* ---------- Backup ---------- */
$("exportBtn").addEventListener("click", () => {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob([JSON.stringify(decks, null, 2)], { type: "application/json" }));
  link.download = "recall-backup.json";
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
});
$("importFile").addEventListener("change", async (e) => {
  const [file] = e.target.files;
  e.target.value = "";
  if (!file) return;
  let loaded = null;
  try { loaded = cleanDecks(JSON.parse(await file.text())); } catch { /* reported below */ }
  if (!loaded) return notice("That file is not a Recall backup.");
  if (decks.length && !confirm("Replace your current decks with this backup?")) return;
  decks = loaded;
  nextId = Math.max(0, ...decks.flatMap((d) => d.cards.map((c) => c.id))) + 1;
  save();
  renderHome();
  notice("Backup loaded.");
});

renderHome();
