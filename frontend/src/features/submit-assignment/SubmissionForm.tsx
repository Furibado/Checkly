import { useState } from 'react'
import type { FormEvent } from 'react'
import { Alert, Button, Stack, Typography } from '@mui/material'

interface SubmissionFormProps {
  onSubmit: (file: File) => Promise<void>
  onCancel?: () => void
  originalFileName?: string
}

export default function SubmissionForm({ onSubmit, onCancel, originalFileName }: SubmissionFormProps) {
  const [fileError, setFileError] = useState('')
  const [saveError, setSaveError] = useState('')
  const [pending, setPending] = useState(false)

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (pending) return
    setSaveError('')
    const file = new FormData(event.currentTarget).get('assignmentFile')
    if (!(file instanceof File) || !file.name) {
      setFileError('Выберите файл работы.')
      return
    }
    if (!/\.(zip|pdf)$/i.test(file.name)) {
      setFileError('Выберите файл в формате ZIP или PDF.')
      return
    }
    if (originalFileName && file.name !== originalFileName) {
      setFileError(`Выберите исходный файл «${originalFileName}».`)
      return
    }
    if (file.size === 0) {
      setFileError('Выбранный файл пуст.')
      return
    }
    if (file.size > 25 * 1024 * 1024) {
      setFileError('Файл должен быть не больше 25 МБ.')
      return
    }
    setPending(true)
    try {
      await onSubmit(file)
    } catch (error) {
      setSaveError(error instanceof Error ? error.message : 'Не удалось сохранить работу. Попробуйте ещё раз.')
    } finally {
      setPending(false)
    }
  }

  return (
    <Stack
      component="form"
      spacing={2}
      onSubmit={handleSubmit}
      sx={{ alignItems: 'flex-start', width: '100%' }}
    >
      <Typography component="label" variant="body2" sx={{ maxWidth: '100%' }}>
        Файл работы
        <input
          type="file"
          name="assignmentFile"
          accept=".zip,.pdf"
          aria-invalid={Boolean(fileError)}
          aria-describedby={fileError ? 'assignment-file-error' : undefined}
          onChange={() => setFileError('')}
          style={{ display: 'block', marginTop: 8, maxWidth: '100%' }}
        />
      </Typography>
      {fileError && (
        <Typography id="assignment-file-error" variant="body2" color="error" role="alert">
          {fileError}
        </Typography>
      )}
      {saveError && <Alert severity="error">{saveError}</Alert>}
      <Stack direction="row" spacing={1}>
        <Button type="submit" variant="contained" disabled={pending}>
          {originalFileName ? 'Прикрепить файл' : onCancel ? 'Сохранить новый файл' : 'Отправить работу'}
        </Button>
        {onCancel && <Button disabled={pending} onClick={onCancel}>Отмена</Button>}
      </Stack>
    </Stack>
  )
}
