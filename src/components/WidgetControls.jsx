// Live controls shown in the studio's settings panel for the chat games: they read the real chat
// (only while the widget is selected) and save the result into the layer, which every open overlay
// then shows within a few seconds. { now: true } saves straight away instead of after the usual pause.
import { useChatFeed } from '../lib/feeds';
import { parseYouTubeId } from '../lib/layers';
import { cleanQuestion, entrants, featuredFrom, pickRandom, qnaMatch } from '../lib/chat-games';
import { lines } from '../lib/widget-fields';


function useStudioChat(layer, stream, enabled = true) {
  const videoId = parseYouTubeId(layer.video || stream?.video);
  const feed = useChatFeed(videoId, enabled);
  return { videoId, feed };
}

function FeedStatus({ videoId, feed }) {
  let note = null;
  if (!videoId) note = 'Add your YouTube live link under “YouTube stream” in the left panel to see chat here.';
  else if (!feed) note = 'Connecting to live chat…';
  else if (feed.status === 'missing_key') note = 'Live chat isn’t available on this server (no YouTube API key). It works on the deployed site.';
  else if (feed.status === 'bad_video') note = 'That link isn’t a live stream with chat.';
  else if (feed.status && feed.status !== 'live') note = `Chat: ${feed.status}`;
  return note && <div className="wc-note">{note}</div>;
}

function People({ list }) {
  if (!list.length) return null;
  return (
    <ul className="wc-people">
      {list
        .slice(-150)
        .reverse()
        .map((e) => (
          <li key={e.name}>
            {e.avatar ? <img src={e.avatar} alt="" referrerPolicy="no-referrer" /> : <span>{e.name[0]}</span>}
            {e.name}
          </li>
        ))}
    </ul>
  );
}

export function GiveawayControl({ layer: l, update, stream }) {
  const { videoId, feed } = useStudioChat(l, stream);
  const list = entrants(feed?.messages, l);
  const state = l.winner ? `Winner: ${l.winner.name}` : !l.openedAt ? 'Not started' : l.closedAt ? 'Entries closed' : 'Entries open';
  const pick = () => {
    const pool = list.filter((e) => !(l.winners || []).includes(e.name));
    const from = pool.length ? pool : list;
    if (!from.length) return;
    const w = pickRandom(from);
    update({ winner: { ...w, at: Date.now() }, winners: [...(l.winners || []), w.name].slice(-50), closedAt: l.closedAt || Date.now() }, { now: true });
  };
  return (
    <div className="wc">
      <div className="wc-status">
        <b>{state}</b> · {list.length} entered
      </div>
      <div className="wc-buttons">
        <button type="button" className="mk-btn mk-btn--sm mk-btn--primary" onClick={() => update({ openedAt: Date.now(), closedAt: 0, winner: null, winners: [] }, { now: true })}>
          {l.openedAt ? '↺ New giveaway' : '▶ Open entries'}
        </button>
        {l.openedAt > 0 && !l.closedAt && (
          <button type="button" className="mk-btn mk-btn--sm" onClick={() => update({ closedAt: Date.now() }, { now: true })}>
            ⏸ Close entries
          </button>
        )}
        <button type="button" className="mk-btn mk-btn--sm mk-btn--primary" disabled={!list.length} onClick={pick}>
          🎲 {l.winner ? 'Re-roll' : 'Pick winner'}
        </button>
        {l.winner && (
          <button type="button" className="mk-btn mk-btn--sm" onClick={() => update({ winner: null }, { now: true })}>
            Hide winner
          </button>
        )}
      </div>
      <FeedStatus videoId={videoId} feed={feed} />
      <People list={list} />
      <small className="muted">Keep this widget selected while entries are open so every entry is seen. Re-roll skips people who already won.</small>
    </div>
  );
}

export function QnaControl({ layer: l, update, stream }) {
  const { videoId, feed } = useStudioChat(l, stream);
  const list = (feed?.messages || [])
    .filter((m) => qnaMatch(m, l))
    .slice(-40)
    .reverse();
  return (
    <div className="wc">
      {l.featured ? (
        <div className="wc-featured">
          <span>
            <b>On stream:</b> {l.featured.author}: {l.featured.text}
          </span>
          <button type="button" className="mk-btn mk-btn--sm" onClick={() => update({ featured: null }, { now: true })}>
            Hide
          </button>
        </div>
      ) : (
        <div className="wc-status">Nothing on stream. Pick a message below.</div>
      )}
      <FeedStatus videoId={videoId} feed={feed} />
      {list.length > 0 ? (
        <ul className="wc-msgs">
          {list.map((m) => (
            <li key={m.id} className={l.featured?.id === m.id ? 'on' : ''}>
              <span>
                <b>{m.author}</b> {m.amount && <em>{m.amount}</em>} {cleanQuestion(m.text, l.prefix)}
              </span>
              <button type="button" className="mk-btn mk-btn--sm" onClick={() => update({ featured: featuredFrom(m, l.prefix, feed?.emojis) }, { now: true })}>
                Show
              </button>
            </li>
          ))}
        </ul>
      ) : (
        feed?.status === 'live' && <div className="wc-note">No matching messages yet.</div>
      )}
    </div>
  );
}

export function WheelControl({ layer: l, update, stream }) {
  const chatMode = l.source === 'chat';
  const { videoId, feed } = useStudioChat(l, stream, chatMode);
  const people = chatMode ? entrants(feed?.messages, { keyword: l.keyword, openedAt: l.openedAt }) : [];
  const items = (chatMode ? people.map((e) => e.name) : lines(l.items)).slice(0, 40);
  const spin = () => items.length && update({ spin: { at: Date.now(), items, index: Math.floor(Math.random() * items.length) } }, { now: true });
  const result = l.spin?.items?.[l.spin.index];
  return (
    <div className="wc">
      {chatMode && (
        <>
          <div className="wc-status">
            <b>{l.openedAt ? `${people.length} joined` : 'Not collecting names yet'}</b>
          </div>
          <button type="button" className="mk-btn mk-btn--sm mk-btn--block" onClick={() => update({ openedAt: Date.now(), spin: null }, { now: true })}>
            {l.openedAt ? '↺ Start over (clear names)' : '▶ Start collecting names'}
          </button>
          <FeedStatus videoId={videoId} feed={feed} />
        </>
      )}
      <button type="button" className="mk-btn mk-btn--primary mk-btn--block" disabled={!items.length} onClick={spin}>
        🎡 Spin the wheel
      </button>
      {result && (
        <div className="wc-note">
          Last result: <b>{result}</b>
        </div>
      )}
      {chatMode && <People list={people} />}
    </div>
  );
}
