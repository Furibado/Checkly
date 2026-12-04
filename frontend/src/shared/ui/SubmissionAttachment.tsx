import { useState } from 'react'
import { Alert, Button, Stack, Typography } from '@mui/material'
import { fetchSubmissionFile } from '../../app/api'

interface Props {
  id: number
  name: string
  available: boolean
  unavailableMessage?: string
}

export default function SubmissionAttachment({ id, name, available, unavailableMessage }: Props) {
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')

  async function openFile(preview: boolean) {
    if (pending) return
    setError('')
    const tab = preview ? window.open('', '_blank') : null
    if (preview && !tab) {
      setError('Разрешите открытие новой вкладки или скачайте файл.')
      return
    }
    if (tab) tab.opener = null
    setPending(true)
    try {
      const file = await fetchSubmissionFile(id)
      const url = URL.createObjectURL(file)
      if (tab) {
        tab.location.replace(url)
      } else {
        const link = document.createElement('a')
        link.href = url
        link.download = name
        link.click()
      }
      window.setTimeout(() => URL.revokeObjectURL(url), 60_000)
    } catch (error) {
      tab?.close()
      setError(error instanceof Error ? error.message : 'Не удалось открыть файл.')
    } finally {
      setPending(false)
    }
  }

  return (
    <Stack spacing={0.5} sx={{ minWidth: 0 }}>
      <Typography sx={{ overflowWrap: 'anywhere' }}>{name}</Typography>
      {available ? (
        <Stack direction="row" spacing={0.5} useFlexGap sx={{ flexWrap: 'wrap' }}>
          {name.toLowerCase().endsWith('.pdf') && (
            <Button size="small" disabled={pending} onClick={() => { void openFile(true) }}>Открыть PDF</Button>
          )}
          <Button size="small" disabled={pending} onClick={() => { void openFile(false) }}>Скачать</Button>
        </Stack>
      ) : (
        <Typography variant="body2" color="text.secondary">
          {unavailableMessage ?? 'Сохранено только имя файла.'}
        </Typography>
      )}
      {error && <Alert severity="error">{error}</Alert>}
    </Stack>
  )
}
