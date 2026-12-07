// YouTube live chat proxy (official YouTube Data API v3). Keeps the API key server-side.
// Requires the YOUTUBE_API_KEY environment variable.
import { json } from './_lib.js';

const API = 'https://www.googleapis.com/youtube/v3';

export async function GET(request) {
  const url = new URL(request.url);
  const key = process.env.YOUTUBE_API_KEY;

  if (url.searchParams.has('status')) return json({ apiKey: Boolean(key) });
  if (!key) return json({ error: 'missing_key', message: 'YOUTUBE_API_KEY is not configured' }, { status: 503 });

  const videoId = url.searchParams.get('v') || '';
  let chatId = url.searchParams.get('chatId') || '';
  const pageToken = url.searchParams.get('pageToken') || '';

  if (!chatId) {
    if (!/^[\w-]{11}$/.test(videoId)) return json({ error: 'bad_video', message: 'Invalid video ID' }, { status: 400 });
    const r = await fetch(`${API}/videos?part=liveStreamingDetails&id=${videoId}&key=${key}`);
    const data = await r.json();
    if (!r.ok) return json({ error: 'youtube_error', message: data?.error?.message }, { status: 502 });
    chatId = data.items?.[0]?.liveStreamingDetails?.activeLiveChatId;
    if (!chatId) {
      return json({ error: 'not_live', message: 'This video has no active live chat (not live, ended, or chat disabled)' }, { status: 404 });
    }
  }

  const params = new URLSearchParams({ liveChatId: chatId, part: 'snippet,authorDetails', maxResults: '200', key });
  if (pageToken) params.set('pageToken', pageToken);
  const r = await fetch(`${API}/liveChat/messages?${params}`);
  const data = await r.json();
  if (!r.ok) {
    const reason = data?.error?.errors?.[0]?.reason;
    const status = reason === 'liveChatEnded' || reason === 'liveChatNotFound' ? 410 : 502;
    return json({ error: reason || 'youtube_error', message: data?.error?.message }, { status });
  }

  const messages = (data.items || [])
    .map((item) => {
      const s = item.snippet || {};
      const a = item.authorDetails || {};
      return {
        id: item.id,
        type: s.type,
        text: s.displayMessage || s.textMessageDetails?.messageText || '',
        amount: s.superChatDetails?.amountDisplayString || s.superStickerDetails?.amountDisplayString || '',
        tier: s.superChatDetails?.tier || s.superStickerDetails?.tier || 0,
        publishedAt: s.publishedAt,
        author: a.displayName,
        avatar: a.profileImageUrl,
        owner: a.isChatOwner,
        moderator: a.isChatModerator,
        member: a.isChatSponsor,
        verified: a.isVerified,
      };
    })
    .filter((m) => m.text || m.amount);

  return json({
    chatId,
    nextPageToken: data.nextPageToken,
    pollingIntervalMillis: data.pollingIntervalMillis || 5000,
    messages,
  });
}
