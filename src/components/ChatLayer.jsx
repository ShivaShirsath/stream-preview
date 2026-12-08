import { useEffect, useState } from 'react';
import { api } from '../lib/api';
import { parseYouTubeId } from '../lib/layers';
import { startPolling } from '../lib/resume';

// Sample emoji images (YouTube's own) so the editor preview shows how they look.
const SAMPLE_EMOJIS = {
  ':cat-orange-whistling:': { url: 'https://yt3.ggpht.com/0ocqEmuhrKCK87_J21lBkvjW70wRGC32-Buwk6TP4352CgcNjL6ug8zcsel6JiPbE58xhq5g=w96-h96-c-k-nd' },
  ':virtualhug:': { url: 'https://yt3.ggpht.com/U1TjOZlqtS58NGqQhE8VWDptPSrmJNkrbVRp_8jI4f84QqIGflq2Ibu7YmuOg5MmVYnpevc=w96-h96-c-k-nd' },
};

const SAMPLE = [
  { id: 's1', author: 'PixelPanda', text: 'Let’s gooo! 🔥🔥', member: true },
  { id: 's2', author: 'Stream Bot', text: 'Remember to like & subscribe!', moderator: true },
  { id: 's3', author: 'NovaGamer', text: 'that play was insane 😱' },
  { id: 's4', author: 'Shiva', text: 'Welcome everyone 👋', owner: true },
  { id: 's5', author: 'LunaWaves', text: 'Here’s some support!', amount: '₹500.00', tier: 3 },
  { id: 's6', author: 'ByteRider', text: 'GG 👏 :virtualhug: :cat-orange-whistling:' },
];

// Supporter events that arrive without a message.
const EVENT_TEXT = {
  newSponsorEvent: (m) => `just became a member${m.level ? ` (${m.level})` : ''} 🎉`,
  membershipGiftingEvent: (m) => `gifted ${m.gifts} memberships 🎁`,
  giftMembershipReceivedEvent: () => 'received a gifted membership 🎁',
  memberMilestoneChatEvent: (m) => `member for ${m.months} months 🏅`,
  superStickerEvent: () => 'sent a Super Sticker',
};

function initials(name = '?') {
  return name.replace(/[^\p{L}\p{N}]/gu, '').slice(0, 1).toUpperCase() || '?';
}

// Turns :shortcode: into the YouTube emoji image (or Unicode character) when the server knows it.
function MessageText({ text, emojis }) {
  if (!text || !emojis) return text;
  return text.split(/(:[\w-]+:)/).map((part, i) => {
    const e = i % 2 ? emojis[part] : null;
    if (!e) return part;
    if (e.char) return e.char;
    return <img key={i} className="chat-emoji" src={e.url} alt={part} title={part} referrerPolicy="no-referrer" draggable={false} />;
  });
}

function Message({ m, chat, fading, emojis }) {
  const role = m.owner ? 'owner' : m.moderator ? 'mod' : m.member ? 'member' : '';
  return (
    <div className={`chat-msg ${role} ${m.amount ? 'super' : ''} ${fading ? 'fading' : ''}`}>
      {chat.avatars &&
        (m.avatar ? (
          <img className="chat-avatar" src={m.avatar} alt="" referrerPolicy="no-referrer" />
        ) : (
          <span className="chat-avatar fallback">{initials(m.author)}</span>
        ))}
      <div className="chat-body">
        <span className="chat-author">
          {m.author}
          {m.owner && <i className="chat-badge">HOST</i>}
          {m.moderator && <i className="chat-badge">MOD</i>}
          {m.member && <i className="chat-badge">MEMBER</i>}
          {m.amount && <i className="chat-badge amount">{m.amount}</i>}
        </span>
        <span className="chat-text">
          {m.text ? <MessageText text={m.text} emojis={emojis} /> : EVENT_TEXT[m.type]?.(m)}
        </span>
      </div>
    </div>
  );
}

function useLiveChat(videoId, chat, enabled) {
  const [messages, setMessages] = useState([]);
  const [emojis, setEmojis] = useState({});
  const [status, setStatus] = useState('idle');
  const [now, setNow] = useState(() => Date.now());
  const max = Math.max(1, Number(chat.maxMessages) || 12);
  const hideAfter = Number(chat.hideAfter) || 0;

  useEffect(() => {
    if (!enabled || !videoId) return undefined;
    let stopped = false;
    let first = true;
    const seen = new Set();
    setMessages([]);
    setStatus('connecting');

    // The server shares one YouTube poller per video, so this only reads the shared buffer.
    // startPolling times requests out and re-polls at once when the streaming app returns
    // from the background, so chat never stays frozen after a pause.
    const stop = startPolling(async (signal) => {
      const every = Math.max(3, Number(chat.pollSeconds) || 5) * 1000;
      try {
        const data = await api.chat({ v: videoId }, signal);
        if (stopped) return every;
        // Emoji images can arrive a poll after their message, so keep every one seen.
        if (data.emojis && Object.keys(data.emojis).length) setEmojis((prev) => ({ ...prev, ...data.emojis }));
        const fresh = data.messages.filter((m) => !seen.has(m.id));
        fresh.forEach((m) => seen.add(m.id));
        // On first connect only show the most recent backlog.
        const incoming = first ? fresh.slice(-max) : fresh;
        first = false;
        if (incoming.length) {
          const at = Date.now();
          setMessages((prev) => [...prev, ...incoming.map((m) => ({ ...m, at }))].slice(-max));
        }
        setStatus(data.warning || 'live');
        return every;
      } catch (err) {
        if (stopped || err.aborted) return every;
        const code = err.data?.error || 'error';
        setStatus(code);
        // Config problems won't fix themselves quickly: check again only once a minute.
        return code === 'missing_key' || code === 'bad_video' ? 60000 : Math.max(every, 10000);
      }
    });
    return () => {
      stopped = true;
      stop();
    };
  }, [videoId, enabled, max, chat.pollSeconds]);

  // Auto-hide: fade messages older than `hideAfter` seconds, then drop them.
  useEffect(() => {
    if (!hideAfter) return undefined;
    const t = setInterval(() => {
      const ts = Date.now();
      setNow(ts);
      setMessages((prev) => {
        const next = prev.filter((m) => ts - m.at < hideAfter * 1000 + 700);
        return next.length === prev.length ? prev : next;
      });
    }, 500);
    return () => clearInterval(t);
  }, [hideAfter]);

  const isFading = (m) => hideAfter > 0 && m.at && now - m.at > hideAfter * 1000;
  return { messages, emojis, status, isFading };
}

const STATUS_TEXT = {
  connecting: 'Connecting to YouTube chat…',
  missing_key: 'Styled chat needs YOUTUBE_API_KEY on the server',
  not_live: 'Waiting for the stream to go live…',
  bad_video: 'Invalid YouTube video URL / ID',
  liveChatEnded: 'Live chat has ended',
  quotaExceeded: 'YouTube API daily quota used up — retrying every 5 min',
  dailyLimitExceeded: 'YouTube API daily quota used up — retrying every 5 min',
  error: 'Chat connection problem — retrying…',
};

export default function ChatLayer({ layer, editor, stream }) {
  const chat = layer.chat || {};
  // The layer's own video, else the overlay's YouTube stream URL.
  const videoId = parseYouTubeId(chat.video || stream?.video);
  const showLive = !editor || chat.liveInEditor;
  const { messages, emojis, status, isFading } = useLiveChat(videoId, chat, chat.mode === 'api' && showLive);
  const [host, setHost] = useState('');
  useEffect(() => setHost(window.location.hostname), []);

  const style = { '--chat-font': `${chat.fontSize || 22}px`, borderRadius: layer.radius || 0 };

  if (chat.mode === 'embed') {
    if (!videoId || !showLive) {
      return (
        <div className={`chat chat-${chat.theme} chat-placeholder`} style={style}>
          <span>📺 YouTube chat embed{videoId ? ` · ${videoId}` : ' · add a live video URL'}</span>
        </div>
      );
    }
    const src = `https://www.youtube.com/live_chat?v=${videoId}&embed_domain=${host}${chat.darkEmbed ? '&dark_theme=1' : ''}`;
    return <iframe className="chat-embed" title="YouTube live chat" src={host ? src : undefined} style={style} />;
  }

  const list = showLive ? messages : SAMPLE.slice(-(Number(chat.maxMessages) || 12));
  const note = showLive && !messages.length ? (videoId ? STATUS_TEXT[status] : 'Add a YouTube live video URL') : null;

  return (
    <div className={`chat chat-${chat.theme || 'glass'}`} style={style}>
      <div className="chat-list">
        {note && editor && <div className="chat-note">{note}</div>}
        {list.map((m) => (
          <Message key={m.id} m={m} chat={chat} emojis={showLive ? emojis : SAMPLE_EMOJIS} fading={showLive && isFading(m)} />
        ))}
      </div>
    </div>
  );
}
