// Spaced repetition, based on SM-2 with short learning steps.
export const MINUTE = 60_000;
export const DAY = 86_400_000;
export const GRADES = ["again", "hard", "good", "easy"];

export const newCard = (id, front, back) => ({ id, front, back, ease: 2.5, interval: 0, due: 0, reviews: 0, lapses: 0 });

// Returns the card as it would be after this grade. Never changes the original.
export function review(card, grade, now) {
  const next = { ...card, reviews: card.reviews + 1 };
  const inDays = (days) => { next.interval = Math.min(365, days); next.due = now + next.interval * DAY; };
  if (grade === "again") {
    next.ease = Math.max(1.3, card.ease - 0.2);
    next.lapses += card.interval ? 1 : 0;
    next.interval = 0;
    next.due = now + MINUTE;
  } else if (!card.interval) {
    if (grade === "hard") next.due = now + 10 * MINUTE;
    else inDays(grade === "easy" ? 4 : 1);
  } else if (grade === "hard") {
    next.ease = Math.max(1.3, card.ease - 0.15);
    inDays(Math.max(card.interval + 1, Math.round(card.interval * 1.2)));
  } else {
    const bonus = grade === "easy" ? 1.3 : 1;
    const hard = Math.max(card.interval + 1, Math.round(card.interval * 1.2));
    const good = Math.max(hard + 1, Math.round(card.interval * card.ease));
    inDays(grade === "easy" ? Math.max(good + 1, Math.round(card.interval * card.ease * bonus)) : good);
    if (grade === "easy") next.ease = card.ease + 0.15;
  }
  return next;
}

export function waitLabel(ms) {
  if (ms < 60 * MINUTE) return `${Math.max(1, Math.round(ms / MINUTE))} min`;
  if (ms < DAY) return `${Math.round(ms / (60 * MINUTE))} h`;
  const days = Math.round(ms / DAY);
  if (days < 31) return `${days} ${days === 1 ? "day" : "days"}`;
  const months = Math.round(days / 30);
  return months < 12 ? `${months} ${months === 1 ? "month" : "months"}` : "1 year";
}

export const dueCards = (deck, now) => deck.cards.filter((c) => c.due <= now).sort((a, b) => a.due - b.due);
export const isLearned = (card) => card.interval >= 7;

// Cards falling due today and on each of the next six days.
export function forecast(decks, now) {
  const midnight = new Date(now);
  midnight.setHours(0, 0, 0, 0);
  const starts = Array.from({ length: 8 }, (_, i) => new Date(midnight.getFullYear(), midnight.getMonth(), midnight.getDate() + i).getTime());
  return starts.slice(0, 7).map((start, i) => ({
    start,
    count: decks.flatMap((d) => d.cards).filter((c) => c.due < starts[i + 1] && (i === 0 || c.due >= start)).length,
  }));
}

// One card per line: question | answer
export function parseLines(text) {
  const good = [];
  const bad = [];
  text.split("\n").forEach((line, i) => {
    if (!line.trim()) return;
    const at = line.indexOf("|");
    const front = line.slice(0, at).trim();
    const back = line.slice(at + 1).trim();
    if (at < 1 || !front || !back) bad.push(i + 1);
    else good.push([front.slice(0, 500), back.slice(0, 1000)]);
  });
  return { good, bad };
}

export function cleanDecks(data) {
  if (!Array.isArray(data) || data.length > 100) return null;
  const num = (v, low, high, fallback) => (Number.isFinite(v) ? Math.min(high, Math.max(low, v)) : fallback);
  const text = (v, max) => (typeof v === "string" ? v.trim().slice(0, max) : "");
  const decks = [];
  let id = 1;
  for (const d of data) {
    const name = text(d?.name, 60);
    if (!name || !Array.isArray(d.cards) || d.cards.length > 5000) return null;
    const cards = [];
    for (const c of d.cards) {
      const front = text(c?.front, 500);
      const back = text(c?.back, 1000);
      if (!front || !back) return null;
      cards.push({ id: id++, front, back, ease: num(c.ease, 1.3, 5, 2.5), interval: num(c.interval, 0, 365, 0), due: num(c.due, 0, 8e15, 0), reviews: num(c.reviews, 0, 1e6, 0), lapses: num(c.lapses, 0, 1e6, 0) });
    }
    decks.push({ name, cards });
  }
  return decks;
}
