import { api } from '../api.js';
import { el } from '../dom.js';

const MAX_IMAGES = 6;
const ACCEPT = 'image/png,image/jpeg,image/webp,image/gif';

const imageFiles = (files) => [...(files || [])].filter((f) => ACCEPT.split(',').includes(f.type));

/** Images for a prompt: pasted screenshots or picked files, uploaded right away and shown as thumbnails. */
export function attachmentPicker(ids = []) {
  const items = ids.map((id) => ({ id, url: `/api/attachment?id=${encodeURIComponent(id)}` }));
  let pending = 0;

  const list = el('div', { class: 'attachments' });
  const status = el('span', { class: 'hint' });
  const input = el('input', {
    type: 'file', accept: ACCEPT, multiple: true, hidden: true,
    onChange: () => { addFiles(imageFiles(input.files)); input.value = ''; },
  });
  const add = el('button', { type: 'button', class: 'small-button', onClick: () => input.click() }, 'Add image');

  function render() {
    list.replaceChildren(
      ...items.map((item, i) => el('div', { class: 'attachment' },
        el('img', { src: item.url, alt: 'Attached image' }),
        el('button', {
          type: 'button', class: 'attachment-remove', 'aria-label': 'Remove image',
          onClick: () => { items.splice(i, 1); render(); },
        }, '×'))),
      ...Array.from({ length: pending }, () => el('div', { class: 'attachment loading' }, 'Uploading…')));
    list.hidden = !items.length && !pending;
  }

  async function addFiles(files) {
    for (const file of files) {
      if (items.length + pending >= MAX_IMAGES) {
        status.textContent = `Up to ${MAX_IMAGES} images`;
        return;
      }
      pending += 1;
      render();
      try {
        const { attachment } = await api.uploadAttachment(file);
        items.push({ id: attachment.id, url: URL.createObjectURL(file) });
        status.textContent = '';
      } catch (error) {
        status.textContent = error.message;
      } finally {
        pending -= 1;
        render();
      }
    }
  }

  // Keeps pasted text when the clipboard holds both, e.g. an image copied from a web page
  function onPaste(event) {
    const files = imageFiles(event.clipboardData?.files);
    if (!files.length) return;
    if (!event.clipboardData.getData('text/plain')) event.preventDefault();
    addFiles(files);
  }

  render();
  return {
    node: el('div', { class: 'attachment-picker' }, list,
      el('div', { class: 'attachment-actions' }, add, el('span', { class: 'hint' }, 'or paste a screenshot'), status), input),
    ids: () => items.map((item) => item.id),
    busy: () => pending > 0,
    listen: (target) => target.addEventListener('paste', onPaste),
  };
}
