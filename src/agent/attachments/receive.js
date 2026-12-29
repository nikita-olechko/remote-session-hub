import { createAttachmentStore } from '../../shared/attachments.js';
import { paths } from '../../shared/paths.js';

const store = createAttachmentStore(paths.attachments);

export const pruneAttachments = () => store.prune();

function saveAll(attachments) {
  if (!Array.isArray(attachments)) return [];
  return attachments.map((a) => {
    try {
      return store.path(a.id) || store.write(a.id, a.type, Buffer.from(a.data, 'base64'));
    } catch {
      return null;
    }
  }).filter(Boolean);
}

/** Saves the images sent with a command and lists their paths after the prompt so the session can open them. */
export function withAttachments(prompt, attachments) {
  const files = saveAll(attachments);
  if (!files.length) return prompt;
  const heading = files.length > 1 ? 'Attached images' : 'Attached image';
  return `${prompt}\n\n${heading} (open with the Read tool):\n${files.map((f) => `- ${f}`).join('\n')}`;
}
