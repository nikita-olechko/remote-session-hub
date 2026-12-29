import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

export const IMAGE_TYPES = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp', 'image/gif': 'gif' };
export const MAX_ATTACHMENT_BYTES = 10 * 1024 * 1024;
export const MAX_ATTACHMENTS = 6;
const ID = /^[0-9a-f]{32}$/;
const MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000;

export const isAttachmentId = (id) => typeof id === 'string' && ID.test(id);

/** Images kept on disk as `<id>.<ext>`, shared by the hub (uploads) and agents (copies sent with commands). */
export function createAttachmentStore(dir) {
  const fileFor = (id) => {
    if (!isAttachmentId(id)) return null;
    const ext = Object.values(IMAGE_TYPES).find((e) => fs.existsSync(path.join(dir, `${id}.${e}`)));
    return ext ? path.join(dir, `${id}.${ext}`) : null;
  };
  const typeOf = (file) => Object.keys(IMAGE_TYPES).find((t) => file.endsWith(`.${IMAGE_TYPES[t]}`));

  return {
    write(id, type, data) {
      if (!isAttachmentId(id) || !IMAGE_TYPES[type]) throw new Error('Unsupported attachment');
      if (data.length > MAX_ATTACHMENT_BYTES) throw new Error('Images are limited to 10 MB');
      fs.mkdirSync(dir, { recursive: true });
      const file = path.join(dir, `${id}.${IMAGE_TYPES[type]}`);
      fs.writeFileSync(file, data);
      return file;
    },

    save(type, data) {
      const id = crypto.randomBytes(16).toString('hex');
      this.write(id, type, data);
      return { id, type, size: data.length };
    },

    has: (id) => Boolean(fileFor(id)),
    path: fileFor,

    read(id) {
      const file = fileFor(id);
      return file ? { id, type: typeOf(file), data: fs.readFileSync(file) } : null;
    },

    /** Removes images older than a month; tasks and history entries that used them lose them. */
    prune() {
      if (!fs.existsSync(dir)) return;
      for (const name of fs.readdirSync(dir)) {
        const file = path.join(dir, name);
        if (Date.now() - fs.statSync(file).mtimeMs > MAX_AGE_MS) fs.rmSync(file, { force: true });
      }
    },
  };
}
