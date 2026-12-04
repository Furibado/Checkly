import { useState } from 'react'
import { Alert, Button, Dialog, DialogActions, DialogContent, DialogContentText, DialogTitle } from '@mui/material'

interface Props {
  label: string
  description: string
  onDelete: () => Promise<void>
  disabled?: boolean
}

export default function DeleteButton({ label, description, onDelete, disabled }: Props) {
  const [open, setOpen] = useState(false)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')

  async function confirm() {
    if (pending) return
    setPending(true)
    setError('')
    try {
      await onDelete()
      setOpen(false)
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Не удалось выполнить удаление.')
    } finally {
      setPending(false)
    }
  }

  return (
    <>
      <Button color="error" disabled={disabled} onClick={() => { setError(''); setOpen(true) }}>{label}</Button>
      <Dialog open={open} onClose={() => { if (!pending) setOpen(false) }}>
        <DialogTitle>{label}?</DialogTitle>
        <DialogContent>
          <DialogContentText>{description}</DialogContentText>
          {error && <Alert severity="error" sx={{ mt: 2 }}>{error}</Alert>}
        </DialogContent>
        <DialogActions>
          <Button autoFocus disabled={pending} onClick={() => setOpen(false)}>Отмена</Button>
          <Button color="error" disabled={pending} onClick={confirm}>{label}</Button>
        </DialogActions>
      </Dialog>
    </>
  )
}
