import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'

import { ApiError } from '@/platform/api/client'
import { remoteState } from '@/platform/api/query'

import * as importsApi from './imports.api'
import type { ImportPreview, ImportResult } from './imports.api'
import { IMPORT_ERROR_CODES } from './imports.messages'

type Checked = { file: File; preview: ImportPreview }

export function useImportDefinition(key: string) {
  return remoteState(
    useQuery({
      queryKey: ['imports', key],
      queryFn: ({ signal }) => importsApi.getImport(key, signal),
    }),
  )
}

/**
 * One import from choosing a file to saving it. The browser keeps the file: importing sends it
 * again with the checksum from the check, so the server stores nothing in between.
 */
export function useImportFlow(key: string) {
  const queryClient = useQueryClient()
  const [checked, setChecked] = useState<Checked | null>(null)
  const [result, setResult] = useState<{ data: ImportResult; message: string; fileName: string } | null>(null)
  const [changed, setChanged] = useState(false)

  const check = useMutation({
    mutationFn: (file: File) => importsApi.previewImport(key, file),
    onMutate: () => {
      setChecked(null)
      setResult(null)
    },
    onSuccess: (preview, file) => setChecked({ file, preview }),
  })

  const save = useMutation({
    mutationFn: ({ file, preview, skipInvalid }: Checked & { skipInvalid: boolean }) =>
      importsApi.commitImport(key, file, preview.sha256, skipInvalid),
    onSuccess: (saved, { preview }) => {
      setResult({ ...saved, fileName: preview.fileName })
      setChecked(null)
      // The module cannot know which feature lists show the new records, so all are refreshed.
      void queryClient.invalidateQueries()
    },
    onError: (error, { file }) => {
      if (error instanceof ApiError && error.errorCode === IMPORT_ERROR_CODES.fileChanged) {
        setChanged(true)
        check.mutate(file)
      }
    },
  })

  function choose(file: File) {
    setChanged(false)
    save.reset()
    check.mutate(file)
  }

  function reset() {
    setChecked(null)
    setResult(null)
    setChanged(false)
    check.reset()
    save.reset()
  }

  const saveError = save.error instanceof ApiError && save.error.errorCode === IMPORT_ERROR_CODES.fileChanged ? null : save.error

  return {
    checked,
    result,
    changed,
    checking: check.isPending,
    checkError: check.error,
    saving: save.isPending,
    saveError,
    choose,
    reset,
    save: (skipInvalid: boolean) => checked && save.mutate({ ...checked, skipInvalid }),
  }
}
