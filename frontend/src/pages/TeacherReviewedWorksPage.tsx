import { useState } from 'react'
import type { FormEvent } from 'react'
import { Alert, Button, Chip, MenuItem, Paper, Stack, TextField, Typography } from '@mui/material'
import { Link } from 'react-router'
import type { TeacherReviewedWork } from '../entities/review/teacherReviewedWorks'
import PageFrame from '../shared/ui/PageFrame'
import type { Assignment } from '../entities/assignment/assignment'
import type { SubmissionResponse } from '../app/api'

interface Props {
  works: TeacherReviewedWork[]
  submissions: SubmissionResponse[]
  assignments: Assignment[]
  onAssign: (submissionId: number, username: string) => Promise<void>
}

export default function TeacherReviewedWorksPage({ works, submissions, assignments, onAssign }: Props) {
  const [pending, setPending] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [selected, setSelected] = useState('')

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (pending) return
    const form = event.currentTarget
    const username = String(new FormData(form).get('username') ?? '').trim()
    if (!selected || !username) return
    setPending(true)
    setError('')
    setMessage('')
    try {
      await onAssign(Number(selected), username)
      form.reset()
      setSelected('')
      setMessage('Рецензия назначена.')
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Не удалось назначить рецензию.')
    } finally {
      setPending(false)
    }
  }

  const titles = new Map(assignments.map((assignment) => [assignment.id, assignment.title]))
  return (
    <PageFrame title="Проверенные работы">
      {submissions.length > 0 && (
        <Paper variant="outlined" sx={{ p: { xs: 2, sm: 3 } }}>
          <Stack
            component="form"
            spacing={2}
            onSubmit={submit}
            sx={{ '& .MuiFormLabel-asterisk': { display: 'none' } }}
          >
            <Typography component="h2" variant="h6">Назначить рецензию</Typography>
            <TextField select required label="Сданная работа" value={selected}
              onChange={(event) => setSelected(event.target.value)}>
              {submissions.map((submission) => (
                <MenuItem key={submission.id} value={String(submission.id)}>
                  №{submission.id} · {titles.get(submission.assignment_id)} · {submission.file_name}
                </MenuItem>
              ))}
            </TextField>
            <TextField required name="username" label="Логин рецензента" />
            {error && <Alert severity="error">{error}</Alert>}
            {message && <Alert severity="success">{message}</Alert>}
            <Button type="submit" variant="contained" disabled={pending} sx={{ alignSelf: 'flex-start' }}>
              Назначить рецензию
            </Button>
          </Stack>
        </Paper>
      )}
      {works.length === 0 && <Typography>Пока нет работ с завершёнными проверками.</Typography>}
      {works.map((work) => (
        <Paper key={work.id} variant="outlined" sx={{ p: { xs: 2, sm: 3 } }}>
          <Stack spacing={1.5} sx={{ alignItems: 'flex-start', overflowWrap: 'anywhere' }}>
            <Chip label={work.assignment.group} size="small" />
            <Typography component="h2" variant="h6">{work.assignment.title}</Typography>
            <Typography>Автор: {work.authorName}</Typography>
            <Typography>Файл: {work.fileName}</Typography>
            <Typography>
              Проверили: {work.reviews.map((review) => review.reviewerName).join(', ')}
            </Typography>
            <Button component={Link} to={`/teacher/reviews/${work.id}`} variant="outlined">
              Посмотреть отзывы
            </Button>
          </Stack>
        </Paper>
      ))}
    </PageFrame>
  )
}
