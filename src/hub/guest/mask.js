/** Stands in for hidden text; the page draws it blurred. Fixed length, so it says nothing about the original. */
export const MASK = '█'.repeat(8);

const JOB_TITLE = /\b(?:applications?|auto-?apply|resume|cover letter|interview|recruiter|hiring|jobs?)\b/i;

const words = (text) => text.split(/[\s\-_/]+/).filter((w) => /[\p{L}\p{N}]/u.test(w));

/** The first word of a name with the rest masked; a first word that only repeats the group gives way to the next. */
export function firstWord(name, group = '') {
  if (typeof name !== 'string' || !name) return name ?? null;
  const [first, second, ...rest] = words(name);
  if (!first) return MASK;
  if (!second) return first;
  if (group && first.toLowerCase() === group.toLowerCase()) return rest.length ? `${second} ${MASK}` : second;
  return `${first} ${MASK}`;
}

const maskAll = (name) => (name ? MASK : name ?? null);

/** Names shown for work in a project. Job applications, and folders that aren't listed projects, are masked in full. */
export function maskNames({ projectName, name }, projects) {
  const known = projects.find((p) => p.name === projectName);
  const hidden = !known || JOB_TITLE.test(name || '');
  return hidden
    ? { projectName: MASK, name: maskAll(name) }
    : { projectName: firstWord(projectName, known.group), name: firstWord(name) };
}
