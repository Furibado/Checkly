import { useState } from 'react'
import { Alert, Button, Chip, MenuItem, Paper, Stack, TextField, Typography } from '@mui/material'
import { useParams } from 'react-router'
import ReviewDetails from '../entities/review/ReviewDetails'
import type { TeacherReviewedWork } from '../entities/review/teacherReviewedWorks'
import { formatDeadline } from '../entities/assignment/assignment'
import type { RosterStudent } from '../app/api'
import PageFrame from '../shared/ui/PageFrame'
import DeleteButton from '../shared/ui/DeleteButton'
import SubmissionAttachment from '../shared/ui/SubmissionAttachment'

interface Props {
  works: TeacherReviewedWork[]
  roster: RosterStudent[]
  onAssign: (submissionId: number, username: string) => Promise<void>
  onCancel: (reviewId: number) => Promise<void>
}

function ManualAssignment({ work, roster, onAssign }: {
  work: TeacherReviewedWork
  roster: RosterStudent[]
  onAssign: Props['onAssign']
}) {
  const [username, setUsername] = useState('')
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const assigned = new Set(work.reviews.map((review) => review.reviewerName))
  const candidates = roster.filter((student) => student.study_group === work.assignment.group
    && student.username !== work.authorName && !assigned.has(student.username))
  if (!candidates.length) return null

  async function assign() {
    if (!username || pending) return
    setPending(true)
    setError('')
    try {
      await onAssign(work.id, username)
      setUsername('')
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Не удалось назначить рецензию.')
    } finally {
      setPending(false)
    }
  }

  return (
    <Paper variant="outlined" sx={{ p: { xs: 2, sm: 3 } }}>
      <Stack spacing={2}>
        <Typography component="h2" variant="h6">Назначить рецензента вручную</Typography>
        <TextField select label="Рецензент" value={username} disabled={pending}
          onChange={(event) => setUsername(event.target.value)}>
          {candidates.map((student) => <MenuItem key={student.username} value={student.username}>{student.username}</MenuItem>)}
        </TextField>
        <Button variant="contained" disabled={!username || pending} sx={{ alignSelf: 'flex-start' }}
          onClick={() => { void assign() }}>Назначить</Button>
        {error && <Alert severity="error">{error}</Alert>}
      </Stack>
    </Paper>
  )
}

export default function TeacherReviewedWorkPage({ works, roster, onAssign, onCancel }: Props) {
  const { workId } = useParams()
  const work = works.find((item) => item.id === Number(workId))

  return (
    <PageFrame
      title={work?.assignment.title ?? 'Работа не найдена'}
      backTo={work ? `/teacher/reviews?assignment=${work.assignment.id}` : '/teacher/reviews'}
      backLabel="К сданным работам"
    >
      {work ? (
        <>
          <Paper variant="outlined" sx={{ p: { xs: 2, sm: 3 } }}>
            <Stack spacing={1.5} sx={{ alignItems: 'flex-start', overflowWrap: 'anywhere' }}>
              <Chip label={work.assignment.group} size="small" />
              <Typography>Автор: {work.authorName}</Typography>
              <Typography>Сдано: {formatDeadline(work.submittedAt)}</Typography>
              {work.isLate && <Chip label="Сдана с опозданием" color="warning" size="small" />}
              <SubmissionAttachment id={work.id} name={work.fileName} available={work.hasFile} />
            </Stack>
          </Paper>
          <ManualAssignment key={work.id} work={work} roster={roster} onAssign={onAssign} />
          {work.reviews.length === 0 && <Typography>Рецензенты ещё не назначены.</Typography>}
          {work.reviews.map((review) => review.completed ? (
            <ReviewDetails
              key={review.id}
              author={`Рецензент: ${review.reviewerName}`}
              reviewedAt={review.reviewedAt}
              strengths={review.strengths}
              remarks={review.remarks}
              recommendations={review.recommendations}
              scores={review.scores}
            />
          ) : (
            <Paper key={review.id} variant="outlined" sx={{ p: { xs: 2, sm: 3 } }}>
              <Stack spacing={1} sx={{ alignItems: 'flex-start' }}>
                <Typography>Рецензент: {review.reviewerName}</Typography>
                <Chip label="Ожидает проверки" size="small" />
                <DeleteButton
                  label="Снять назначение"
                  description={`Работа исчезнет из списка проверок у ${review.reviewerName}.`}
                  onDelete={() => onCancel(review.id)}
                />
              </Stack>
            </Paper>
          ))}
        </>
      ) : (
        <Typography>Выберите работу из списка сдач.</Typography>
      )}
    </PageFrame>
  )
}
