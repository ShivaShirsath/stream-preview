// Issues client-upload tokens so the admin panel can upload images, videos and sounds straight to Vercel Blob.
import { handleUpload } from '@vercel/blob/client';
import { json, verifyToken } from './_lib.js';

const ALLOWED = [
  'image/png',
  'image/jpeg',
  'image/gif',
  'image/webp',
  'image/apng',
  'image/avif',
  'image/svg+xml',
  // Video layers and alert sounds
  'video/mp4',
  'video/webm',
  'audio/mpeg',
  'audio/ogg',
  'audio/wav',
  'audio/mp4',
];

export async function POST(request) {
  try {
    const body = await request.json();
    const result = await handleUpload({
      body,
      request,
      onBeforeGenerateToken: async (pathname, clientPayload) => {
        const user = verifyToken(clientPayload);
        if (!user) throw new Error('Unauthorized');
        if (!pathname.startsWith(`assets/${user}/`)) throw new Error('Invalid upload path');
        return {
          allowedContentTypes: ALLOWED,
          maximumSizeInBytes: 25 * 1024 * 1024,
          addRandomSuffix: true,
        };
      },
    });
    return json(result);
  } catch (err) {
    return json({ error: err.message || 'Upload failed' }, { status: 400 });
  }
}
