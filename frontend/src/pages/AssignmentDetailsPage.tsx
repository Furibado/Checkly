import { useState } from 'react'
import {
  Accordion,
  AccordionDetails,
  AccordionSummary,
  Alert,
  Button,
  Chip,
  Paper,
  Stack,
  Typography,
} from '@mui/material'
import { Link as RouterLink, useParams } from 'react-router'
import PageFrame from '../shared/ui/PageFrame'
import { rubric } from '../entities/review/reviewData'
import { formatDeadline } from '../entities/assignment/assignment'
import type { Assignment } from '../entities/assignment/assignment'
import SubmissionForm from '../features/submit-assignment/SubmissionForm'
import type { SubmissionResponse } from '../app/api'
import DeleteButton from '../shared/ui/DeleteButton'
import SubmissionAttachment from '../shared/ui/SubmissionAttachment'

interface AssignmentDetailsPageProps {
  assignments: Assignment[]
  submissions: SubmissionResponse[]
  onSubmit: (id: number, file: File, submissionId?: number, restore?: boolean) => Promise<void>
  onDelete: (submissionId: number) => Promise<void>
}

function AssignmentDetailsPage({ assignments, submissions, onSubmit, onDelete }: AssignmentDetailsPageProps) {
  const { assignmentId } = useParams()
  const [notice, setNotice] = useState<{ assignmentId: number; text: string }>()
  const [replacingSubmissionId, setReplacingSubmissionId] = useState<number>()
  const [restoringSubmissionId, setRestoringSubmissionId] = useState<number>()

  const assignment = assignments.find(
    (item) => item.id === Number(assignmentId),
  )

  if (!assignment) {
    return (
      <PageFrame
        title="Задание не найдено"
        backTo="/assignments"
        backLabel="К заданиям"
      >
        <Typography>
          Проверьте адрес или выберите задание из списка.
        </Typography>
      </PageFrame>
    )
  }

  const submission = submissions.find((item) => item.assignment_id === assignment.id)
  const replacing = submission !== undefined && replacingSubmissionId === submission.id
  const restoring = submission !== undefined && restoringSubmissionId === submission.id

  return (
    <PageFrame
      title={assignment.title}
      backTo="/assignments"
      backLabel="К заданиям"
    >
      <Paper variant="outlined" sx={{ p: 3 }}>
        <Stack spacing={2}>
          <Typography component="h2" variant="h6">
            Описание и требования
          </Typography>

          <Typography sx={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>
            {assignment.description}
          </Typography>

          <Typography>
            Приложите один файл в формате ZIP или PDF.
          </Typography>

          <Typography sx={{ fontWeight: 600 }}>
            Сдать до: {formatDeadline(assignment.submissionDeadline)}
          </Typography>
          <Typography>
            Проверить до: {formatDeadline(assignment.reviewDeadline)}
          </Typography>
        </Stack>
      </Paper>

      <Accordion disableGutters>
        <AccordionSummary expandIcon={<span>⌄</span>}>
          <Typography>Критерии оценивания</Typography>
        </AccordionSummary>

        <AccordionDetails>
          <Stack spacing={1}>
            {rubric.map((criterion) => (
              <Typography key={criterion}>
                {criterion} — от 0 до 5 баллов
              </Typography>
            ))}

            <Typography sx={{ fontWeight: 600 }}>
              Максимум: {rubric.length * 5} баллов
            </Typography>
          </Stack>
        </AccordionDetails>
      </Accordion>

      <Paper variant="outlined" sx={{ p: 3 }}>
        <Stack spacing={2} sx={{ alignItems: 'flex-start' }}>
          <Typography component="h2" variant="h6">
            Моя работа
          </Typography>

          <Chip
            label={submission ? 'Сдана' : 'Не сдана'}
            color={submission ? 'success' : 'default'}
          />

          {notice?.assignmentId === assignment.id && (
            <Alert severity="success" role="status" className="submission-confirmation">
              {notice.text}
            </Alert>
          )}
          {submission ? (
            <>
              {submission.is_late && <Chip label="Сдана с опозданием" color="warning" size="small" />}
              <SubmissionAttachment id={submission.id} name={submission.file_name} available={submission.has_file} />

              <Button
                component={RouterLink}
                to={`/results/${assignment.id}`}
                variant="outlined"
              >
                Посмотреть результаты
              </Button>
              {submission.can_restore_file && !restoring && !replacing && (
                <Button onClick={() => { setNotice(undefined); setRestoringSubmissionId(submission.id) }}>
                  Прикрепить исходный файл
                </Button>
              )}
              {restoring && submission.can_restore_file ? (
                <SubmissionForm
                  key={`restore-${submission.id}`}
                  originalFileName={submission.file_name}
                  onCancel={() => setRestoringSubmissionId(undefined)}
                  onSubmit={async (file) => {
                    await onSubmit(assignment.id, file, submission.id, true)
                    setRestoringSubmissionId(undefined)
                    setNotice({ assignmentId: assignment.id, text: 'Исходный файл прикреплён.' })
                  }}
                />
              ) : submission.has_reviews ? (
                <Alert severity="info">
                  По работе назначена рецензия. Заменить файл или отозвать сдачу сейчас нельзя.
                </Alert>
              ) : replacing ? (
                <SubmissionForm
                  key={submission.id}
                  onCancel={() => setReplacingSubmissionId(undefined)}
                  onSubmit={async (fileName) => {
                    await onSubmit(assignment.id, fileName, submission.id)
                    setReplacingSubmissionId(undefined)
                    setNotice({ assignmentId: assignment.id, text: 'Файл заменён.' })
                  }}
                />
              ) : (
                <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: 'wrap' }}>
                  <Button onClick={() => { setNotice(undefined); setReplacingSubmissionId(submission.id) }}>
                    Заменить файл
                  </Button>
                  <DeleteButton
                    label="Отозвать сдачу"
                    description="Сданная работа будет удалена. После этого её можно сдать снова."
                    onDelete={async () => {
                      await onDelete(submission.id)
                      setNotice({ assignmentId: assignment.id, text: 'Сдача отозвана.' })
                    }}
                  />
                </Stack>
              )}
            </>
          ) : (
            <SubmissionForm
              key={assignment.id}
              onSubmit={async (fileName) => {
                await onSubmit(assignment.id, fileName)
                setNotice({ assignmentId: assignment.id, text: 'Работа сдана.' })
              }}
            />
          )}
        </Stack>
      </Paper>
    </PageFrame>
  )
}

export default AssignmentDetailsPage
