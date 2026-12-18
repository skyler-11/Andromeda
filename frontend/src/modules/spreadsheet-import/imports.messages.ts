export const IMPORT_TEXT = {
  title: (title: string) => `Import ${title.toLowerCase()}`,
  description: 'Add many records at once from an Excel workbook. Every row is checked before anything is saved.',
  progress: 'Import progress',
  steps: ['Upload', 'Review', 'Complete'],
  total: 'Total rows',
  prepare: {
    title: 'Prepare your workbook',
    description: (rows: number, size: string) =>
      `Put these column headings in the first row of the first sheet. Up to ${rows.toLocaleString()} rows and ${size}; other columns are ignored.`,
    required: 'Required',
    template: 'Download template',
  },
  choose: {
    title: 'Upload workbook',
    label: 'Excel workbook (.xlsx)',
    drop: 'Drop your workbook here',
    browse: 'Choose file',
    checking: 'Checking the workbook…',
  },
  review: {
    title: 'Review and import',
    replace: 'Replace file',
    back: 'Back',
    all: 'All',
    filter: 'Filter workbook rows',
    itemLabel: { one: 'row', other: 'rows' },
    allValid: (count: number) => `All ${count.toLocaleString()} ${count === 1 ? 'row is' : 'rows are'} ready to import.`,
    someInvalid: (invalid: number, total: number) =>
      `${invalid.toLocaleString()} of ${total.toLocaleString()} rows have problems. Fix them in the workbook and choose it again, or skip them.`,
    noneValid: 'No row can be imported. Fix the problems in the workbook and choose it again.',
    file: (name: string, sheet: string) => `${name}, sheet "${sheet}"`,
    ignored: (headers: string) => `Ignored columns: ${headers}`,
    caption: 'Rows in the workbook',
    row: 'Row',
    problems: 'Problems',
    ok: 'Ready',
    skip: (count: number) => `Skip the ${count.toLocaleString()} ${count === 1 ? 'row' : 'rows'} with problems`,
    skipHint: 'Only the rows marked Ready are imported.',
    import: (count: number) => `Import ${count.toLocaleString()} ${count === 1 ? 'row' : 'rows'}`,
  },
  done: {
    title: 'Import complete',
    saved: 'Imported',
    skipped: 'Skipped',
    continue: 'Done',
    again: 'Import another file',
  },
  notXlsx: 'Choose an Excel workbook saved as .xlsx.',
  changed: 'The file changed since it was checked, so it was checked again. Review the rows and import again.',
} as const

export const IMPORT_ERROR_CODES = { fileChanged: 'IMPORT_FILE_CHANGED' } as const
