/** Mirrors the agent's session naming: "<folder> [- label] [- machine]". */
export function sessionLabelPreview(folderName, label, machineName) {
  const clean = (s) => (s || '').replace(/[^A-Za-z0-9 ._()@-]+/g, '').replace(/\s+/g, ' ').trim();
  return [folderName, label, machineName].map(clean).filter(Boolean).join(' - ');
}
