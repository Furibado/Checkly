import { useState } from 'react'
import {
  Alert, Button, Checkbox, Chip, MenuItem, Paper, Stack, Table, TableBody,
  TableCell, TableContainer, TableHead, TableRow, TextField, Typography,
} from '@mui/material'
import { Link, useSearchParams } from 'react-router'
import type { Assignment } from '../entities/assignment/assignment'
import { formatDeadline } from '../entities/assignment/assignment'
import type { TeacherReviewedWork } from '../entities/review/teacherReviewedWorks'
import type { DistributionOptions, ReviewAssignment, RosterStudent } from '../app/api'
import PageFrame from '../shared/ui/PageFrame'

interface Props {
  works: TeacherReviewedWork[]
  assignments: Assignment[]
  roster: RosterStudent[]
  onPreview: (options: DistributionOptions) => Promise<ReviewAssignment[]>
  onDistribute: (options: DistributionOptions, assignments: ReviewAssignment[]) => Promise<void>
}

type AssignmentWorksProps = Omit<Props, 'assignments'> & { assignment: Assignment }

function AssignmentWorks({ works, assignment, roster, onPreview, onDistribute }: AssignmentWorksProps) {
  const [selected, setSelected] = useState<number[]>([])
  const [reviewers, setReviewers] = useState('1')
  const [preview, setPreview] = useState<ReviewAssignment[]>([])
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const workingIds = works.map((work) => work.id)
  const workById = new Map(works.map((work) => [work.id, work]))
  const submittedNames = new Set(works.map((work) => work.authorName))
  const missing = roster.filter((student) => !submittedNames.has(student.username))
  const currentSelection = selected.filter((id) => workById.has(id))
  const reviewerCount = Number(reviewers)
  const validCount = Number.isInteger(reviewerCount) && reviewerCount >= 1 && reviewerCount <= 100

  function selectWorks(ids: number[]) {
    setSelected(ids)
    setPreview([])
    setMessage('')
    setError('')
  }

  function options(ids: number[]): DistributionOptions {
    return { assignment_id: assignment.id, submission_ids: ids, reviewers_per_work: reviewerCount }
  }

  async function showPreview() {
    if (pending || !validCount || currentSelection.length === 0) return
    selectWorks(currentSelection)
    setPending(true)
    try {
      const rows = await onPreview(options(currentSelection))
      setPreview(rows)
      if (rows.length === 0) setMessage('У выбранных работ уже достаточно рецензентов.')
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Не удалось подготовить распределение.')
    } finally {
      setPending(false)
    }
  }

  async function confirm() {
    if (pending || preview.length === 0) return
    setPending(true)
    setError('')
    try {
      await onDistribute(options(currentSelection), preview)
      setMessage(`Добавлено назначений: ${preview.length}.`)
      setPreview([])
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Не удалось сохранить распределение.')
    } finally {
      setPending(false)
    }
  }

  return (
    <>
      <Paper variant="outlined" sx={{ p: { xs: 2, sm: 3 } }}>
        <Stack spacing={2}>
          <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: 'wrap' }}>
            <Chip label={assignment.group} size="small" />
            <Chip label={`Сдано: ${works.length}`} size="small" />
            <Chip label={`Не сдали: ${missing.length}`} size="small" />
            <Chip label={`С опозданием: ${works.filter((work) => work.isLate).length}`} size="small" color="warning" />
          </Stack>
          <Typography variant="body2">Срок сдачи — {formatDeadline(assignment.submissionDeadline)}</Typography>
          {works.length > 0 && (
            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5} sx={{ alignItems: { sm: 'center' } }}>
              <TextField
                label="Рецензентов на работу"
                type="number"
                size="small"
                value={reviewers}
                error={!validCount}
                disabled={pending}
                onChange={(event) => { setReviewers(event.target.value); setPreview([]); setError(''); setMessage('') }}
                slotProps={{ htmlInput: { min: 1, max: 100, step: 1 } }}
                sx={{ minWidth: 200 }}
              />
              <Button
                variant="contained" disabled={!validCount || currentSelection.length === 0 || pending}
                onClick={() => { void showPreview() }}
              >
                Распределить выбранные ({currentSelection.length})
              </Button>
            </Stack>
          )}
          {error && <Alert severity="error">{error}</Alert>}
          {message && <Alert severity="success" role="status">{message}</Alert>}
        </Stack>
      </Paper>

      {preview.length > 0 && (
        <Paper variant="outlined" sx={{ p: { xs: 2, sm: 3 } }}>
          <Stack spacing={2}>
            <Typography component="h2" variant="h6">Предварительное распределение</Typography>
            {preview.map((row, index) => {
              const work = workById.get(row.submission_id)
              const unavailable = new Set(work?.reviews.map((review) => review.reviewerName))
              for (const [otherIndex, other] of preview.entries()) {
                if (otherIndex !== index && other.submission_id === row.submission_id) {
                  unavailable.add(other.reviewer_username)
                }
              }
              return (
                <Stack key={`${row.submission_id}-${index}`} direction={{ xs: 'column', sm: 'row' }} spacing={1}
                  sx={{ alignItems: { sm: 'center' }, justifyContent: 'space-between' }}>
                  <Typography>№{row.submission_id} · {work?.authorName}</Typography>
                  <TextField
                    label={`Рецензент работы №${row.submission_id}`}
                    select size="small" disabled={pending} value={row.reviewer_username}
                    onChange={(event) => {
                      const username = event.target.value
                      setPreview((previous) => previous.map((item, itemIndex) =>
                        itemIndex === index ? { ...item, reviewer_username: username } : item))
                    }}
                    sx={{ minWidth: 200 }}
                  >
                    {roster.filter((student) => student.username !== work?.authorName && !unavailable.has(student.username))
                      .map((student) => <MenuItem key={student.username} value={student.username}>{student.username}</MenuItem>)}
                  </TextField>
                </Stack>
              )
            })}
            <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: 'wrap' }}>
              <Button variant="contained" disabled={pending} onClick={() => { void confirm() }}>
                Подтвердить назначения
              </Button>
              <Button disabled={pending} onClick={() => setPreview([])}>Отменить</Button>
            </Stack>
          </Stack>
        </Paper>
      )}

      <Typography component="h2" variant="h6">Сданные работы</Typography>
      {works.length === 0 ? <Typography>По этому заданию ещё нет сдач.</Typography> : (
        <TableContainer component={Paper} variant="outlined">
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell padding="checkbox">
                  <Checkbox
                    checked={currentSelection.length === works.length}
                    indeterminate={currentSelection.length > 0 && currentSelection.length < works.length}
                    disabled={pending} slotProps={{ input: { 'aria-label': 'Выбрать все работы' } }}
                    onChange={(_, checked) => selectWorks(checked ? workingIds : [])}
                  />
                </TableCell>
                <TableCell>Работа</TableCell>
                <TableCell>Сдача</TableCell>
                <TableCell>Рецензии</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {works.map((work) => (
                <TableRow key={work.id} selected={currentSelection.includes(work.id)}>
                  <TableCell padding="checkbox">
                    <Checkbox
                      checked={currentSelection.includes(work.id)} disabled={pending}
                      slotProps={{ input: { 'aria-label': `Выбрать работу №${work.id}` } }}
                      onChange={(_, checked) => selectWorks(checked
                        ? [...currentSelection, work.id] : currentSelection.filter((id) => id !== work.id))}
                    />
                  </TableCell>
                  <TableCell>
                    <Button component={Link} to={`/teacher/reviews/${work.id}`} sx={{ textTransform: 'none', px: 0 }}>
                      №{work.id} · {work.authorName}
                    </Button>
                    <Typography variant="body2" sx={{ overflowWrap: 'anywhere', minWidth: 110 }}>{work.fileName}</Typography>
                  </TableCell>
                  <TableCell>
                    <Typography variant="body2">{formatDeadline(work.submittedAt)}</Typography>
                    {work.isLate && <Chip label="Сдана с опозданием" color="warning" size="small" />}
                  </TableCell>
                  <TableCell>{work.reviews.filter((review) => review.completed).length} из {work.reviews.length}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableContainer>
      )}

      <Paper variant="outlined" sx={{ p: { xs: 2, sm: 3 } }}>
        <Stack spacing={1}>
          <Typography component="h2" variant="h6">Не сдали работу</Typography>
          {missing.length > 0 ? (
            <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: 'wrap' }}>
              {missing.map((student) => <Chip key={student.username} label={student.username} size="small" />)}
            </Stack>
          ) : (
            <Typography>{roster.length ? 'Все студенты группы сдали работу.' : 'В группе пока нет студентов.'}</Typography>
          )}
        </Stack>
      </Paper>
    </>
  )
}

export default function TeacherReviewedWorksPage({ works, assignments, roster, onPreview, onDistribute }: Props) {
  const [params, setParams] = useSearchParams()
  const assignment = assignments.find((item) => item.id === Number(params.get('assignment'))) ?? assignments.at(-1)

  return (
    <PageFrame title="Сданные работы">
      {assignment ? (
        <>
          <TextField label="Задание" select value={assignment.id}
            onChange={(event) => setParams({ assignment: event.target.value })}>
            {[...assignments].reverse().map((item) => (
              <MenuItem key={item.id} value={item.id}>{item.title} · {item.group}</MenuItem>
            ))}
          </TextField>
          <AssignmentWorks
            key={assignment.id}
            assignment={assignment}
            works={works.filter((work) => work.assignment.id === assignment.id)}
            roster={roster.filter((student) => student.study_group === assignment.group)}
            onPreview={onPreview}
            onDistribute={onDistribute}
          />
        </>
      ) : <Typography>Опубликуйте задание, чтобы увидеть сдачи и распределить рецензии.</Typography>}
    </PageFrame>
  )
}
