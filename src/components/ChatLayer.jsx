import { useEffect, useState } from 'react';
import { api } from '../lib/api';
import { parseYouTubeId } from '../lib/layers';

const SAMPLE = [
  { id: 's1', author: 'PixelPanda', text: 'Let’s gooo! 🔥🔥', member: true },
  { id: 's2', author: 'Stream Bot', text: 'Remember to like & subscribe!', moderator: true },
  { id: 's3', author: 'NovaGamer', text: 'that play was insane 😱' },
  { id: 's4', author: 'Shiva', text: 'Welcome everyone 👋', owner: true },
  { id: 's5', author: 'LunaWaves', text: 'Here’s some support!', amount: '₹500.00', tier: 3 },
  { id: 's6', author: 'ByteRider', text: 'GG 👏' },
];

function initials(name = '?') {
  return name.replace(/[^\p{L}\p{N}]/gu, '').slice(0, 1).toUpperCase() || '?';
}

function Message({ m, chat, fading }) {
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
        <span className="chat-text">{m.text}</span>
      </div>
    </div>
  );
}

function useLiveChat(videoId, chat, enabled) {
  const [messages, setMessages] = useState([]);
  const [status, setStatus] = useState('idle');
  const [now, setNow] = useState(() => Date.now());
  const max = Math.max(1, Number(chat.maxMessages) || 12);
  const hideAfter = Number(chat.hideAfter) || 0;

  useEffect(() => {
    if (!enabled || !videoId) return undefined;
    let stopped = false;
    let timer;
    let first = true;
    const seen = new Set();
    setMessages([]);
    setStatus('connecting');

    // The server shares one YouTube poller per video, so this only reads the shared buffer.
    const poll = async () => {
      const every = Math.max(3, Number(chat.pollSeconds) || 5) * 1000;
      try {
        const data = await api.chat({ v: videoId });
        if (stopped) return;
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
        timer = setTimeout(poll, every);
      } catch (err) {
        if (stopped) return;
        const code = err.data?.error || 'error';
        setStatus(code);
        if (code === 'missing_key' || code === 'bad_video') return; // nothing to retry
        timer = setTimeout(poll, Math.max(every, 10000));
      }
    };
    poll();
    return () => {
      stopped = true;
      clearTimeout(timer);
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
  return { messages, status, isFading };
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

export default function ChatLayer({ layer, editor }) {
  const chat = layer.chat || {};
  const videoId = parseYouTubeId(chat.video);
  const showLive = !editor || chat.liveInEditor;
  const { messages, status, isFading } = useLiveChat(videoId, chat, chat.mode === 'api' && showLive);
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
          <Message key={m.id} m={m} chat={chat} fading={showLive && isFading(m)} />
        ))}
      </div>
    </div>
  );
}
