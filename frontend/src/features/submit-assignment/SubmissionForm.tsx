import { useState } from 'react'
import type { FormEvent } from 'react'
import { Alert, Button, Stack, Typography } from '@mui/material'

interface SubmissionFormProps {
  onSubmit: (fileName: string) => Promise<void>
}

export default function SubmissionForm({ onSubmit }: SubmissionFormProps) {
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
    if (file.size === 0) {
      setFileError('Выбранный файл пуст.')
      return
    }
    setPending(true)
    try {
      await onSubmit(file.name)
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
      <Button type="submit" variant="contained" disabled={pending}>Отправить работу</Button>
    </Stack>
  )
}
