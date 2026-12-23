import type { Project, Section } from '../../data/projects'
/** The words stay in projects.ts. A page asks for a section by its title and decides where it goes. */
export function sections(project: Project) {
  return (title: string): Section => {
    const s = project.study?.find((x) => x.title === title)
    if (!s) throw new Error(`${project.slug} has no section called "${title}"`)
    return s
  }
}
/** Decisions are written as one short sentence and its reason: the sentence becomes the heading. */
export const lead = (text: string): [string, string] => {
  const i = text.indexOf('. ')
  return i < 0 ? [text, ''] : [text.slice(0, i), text.slice(i + 2)]
}
