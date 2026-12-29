import { IMAGE_TYPES, MAX_ATTACHMENT_BYTES } from '../../shared/attachments.js';
import { HttpError, readBody, sendJson } from '../http/respond.js';

export function attachmentRoutes({ attachments, requireSession }) {
  return {
    'POST /api/attachments': async (req, res) => {
      requireSession(req);
      const type = (req.headers['content-type'] || '').split(';')[0].trim().toLowerCase();
      if (!IMAGE_TYPES[type]) throw new HttpError(415, 'Only PNG, JPEG, WebP and GIF images can be attached');
      const data = await readBody(req, MAX_ATTACHMENT_BYTES);
      if (!data.length) throw new HttpError(400, 'Empty image');
      sendJson(res, 200, { attachment: attachments.save(type, data) });
    },

    'GET /api/attachment': (req, res) => {
      requireSession(req);
      const image = attachments.read(new URL(req.url, 'http://x').searchParams.get('id'));
      if (!image) throw new HttpError(404, 'Image not found');
      res.writeHead(200, { 'Content-Type': image.type, 'Cache-Control': 'private, max-age=86400', 'X-Content-Type-Options': 'nosniff' });
      res.end(image.data);
    },
  };
}
