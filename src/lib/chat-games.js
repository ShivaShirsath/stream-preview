// Chat logic shared by the overlay widgets and their live controls in the studio, so both agree on
// who entered a giveaway, which messages count as questions, and so on.

const time = (m) => Date.parse(m.publishedAt) || m.at || 0;
const isChat = (m) => m.type === 'textMessageEvent' || m.type === 'superChatEvent' || m.type === 'memberMilestoneChatEvent';

// Unique viewers who typed `keyword` (e.g. !join) between openedAt and closedAt.
export function entrants(messages, { keyword, openedAt, closedAt, membersOnly } = {}) {
  if (!openedAt) return [];
  const kw = String(keyword || '').trim().toLowerCase();
  const seen = new Map();
  for (const m of messages || []) {
    if (!isChat(m) || !m.author) continue;
    const t = time(m);
    if (t < openedAt || (closedAt && t > closedAt)) continue;
    if (membersOnly && !m.member && !m.owner) continue;
    const text = (m.text || '').trim().toLowerCase();
    if (kw && !(text === kw || text.startsWith(`${kw} `))) continue;
    if (!seen.has(m.author)) seen.set(m.author, { name: m.author, avatar: m.avatar || '' });
  }
  return [...seen.values()];
}

export const pickRandom = (list) => list[Math.floor(Math.random() * list.length)];

// Q&A / featured message: does this chat message belong in the list?
export function qnaMatch(m, { source, prefix }) {
  if (!m.text && !m.amount) return false;
  switch (source) {
    case 'all':
      return isChat(m);
    case 'supers':
      return m.type === 'superChatEvent' || m.type === 'superStickerEvent';
    case 'members':
      return isChat(m) && (m.member || m.type === 'memberMilestoneChatEvent');
    default: {
      const t = (m.text || '').trim();
      const p = String(prefix || '').trim().toLowerCase();
      return isChat(m) && ((p && t.toLowerCase().startsWith(p)) || /\?\s*$/.test(t));
    }
  }
}
export function cleanQuestion(text, prefix) {
  const p = String(prefix || '').trim();
  const t = String(text || '').trim();
  return p && t.toLowerCase().startsWith(p.toLowerCase()) ? t.slice(p.length).trim() : t;
}

// A frozen copy of a chat message for the overlay config (keeps saves small). YouTube emojis used in
// it are kept as image URLs so the overlay can draw them.
export function featuredFrom(m, prefix, emojis = {}) {
  const text = cleanQuestion(m.text, prefix);
  const used = {};
  for (const code of text.match(/:[\w-]+:/g) || []) {
    const e = emojis[code];
    if (e) used[code] = e.url || e.char || '';
  }
  return { id: m.id, author: m.author, avatar: m.avatar || '', text, amount: m.amount || '', emojis: used, at: Date.now() };
}

// Words for the word cloud. Common filler words in English and Hindi/Marathi (romanised) are skipped.
const STOP = new Set(
  `a an the and or but if then so to of in on at by for with from up out is are was were be been am i im i'm me my we our you your u ur he she it its they them this that these those what which who how why when where
  do does did doing done have has had not no yes yeah ya yep ok okay oh lol lmao haha hahaha xd hi hello hey bro sir mam
  can could will would should just like get got go going one all any some very really too also more most much many now here there
  hai ho hu hun ka ki ke ko se me mai main tu tum aap ye yeh wo woh kya kyu kyun to bhi na nahi nhi tha thi the hoga raha rahe rahi kar karo
  ek aur par pe toh bhai ji haa han ha mera meri mere tera teri tere apna kuch sab abhi bas acha accha`.split(/\s+/),
);
export function wordCounts(messages, { since = 0, minLength = 3, ignore = '' } = {}) {
  const extra = new Set(String(ignore).toLowerCase().split(/[\s,]+/).filter(Boolean));
  const counts = new Map();
  for (const m of messages || []) {
    if (!isChat(m) || !m.text || time(m) < since || /^\s*!/.test(m.text)) continue; // skip !commands
    const words = new Set(
      m.text
        .toLowerCase()
        .replace(/https?:\/\/\S+/g, ' ')
        .replace(/:[\w-]+:/g, ' ')
        .match(/[\p{L}\p{N}']+/gu) || [],
    );
    for (let w of words) {
      w = w.replace(/^'+|'+$/g, '');
      if (w.length < minLength || STOP.has(w) || extra.has(w) || /^\d+$/.test(w)) continue;
      counts.set(w, (counts.get(w) || 0) + 1);
    }
  }
  return [...counts.entries()].sort((a, b) => b[1] - a[1]);
}

const BOOSTED = new Set(['superChatEvent', 'superStickerEvent', 'newSponsorEvent', 'memberMilestoneChatEvent', 'membershipGiftingEvent']);
// Chat speed for the hype meter: weighted messages in the last minute.
export function hypeRate(messages, now, boost = 5) {
  let rate = 0;
  for (const m of messages || []) {
    if (now - time(m) > 60000) continue;
    if (m.type === 'textMessageEvent') rate += 1;
    else if (BOOSTED.has(m.type)) rate += boost; // Super Chats, stickers, members and gifts count extra
  }
  return rate;
}
