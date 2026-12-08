/**
 * The user-facing part of a Keep a Changelog file: the release sections only. The preamble is
 * written for developers (links to repository files), and empty sections such as a bare
 * "Unreleased" heading say nothing to users. Version headings lose the brackets that link them
 * to compare URLs, and the trailing link definitions are dropped.
 */
export function releaseNotes(markdown: string): string {
  const lines = markdown.replace(/\r\n/g, '\n').split('\n')
  const first = lines.findIndex((line) => line.startsWith('## '))
  if (first < 0) return ''
  const sections: string[][] = []
  for (const line of lines.slice(first)) {
    if (/^\[[^\]]+\]:\s*\S+/.test(line)) continue
    if (line.startsWith('## ')) sections.push([line.replace(/^##\s+\[([^\]]+)\]/, '## $1')])
    else sections.at(-1)?.push(line)
  }
  return sections
    .filter((section) => section.slice(1).some((line) => line.trim() !== ''))
    .map((section) => section.join('\n').trim())
    .join('\n\n')
}
