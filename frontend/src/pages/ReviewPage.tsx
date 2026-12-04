import {
  Chip,
  Paper,
  Stack,
  Typography,
} from '@mui/material'
import { useNavigate, useParams } from 'react-router'
import PageFrame from '../shared/ui/PageFrame'
import { formatDeadline } from '../entities/assignment/assignment'
import ReviewForm from '../features/submit-review/ReviewForm'
import type { Review, ReviewFeedback } from '../entities/review/reviewData'
import type { Assignment } from '../entities/assignment/assignment'
import SubmissionAttachment from '../shared/ui/SubmissionAttachment'

interface ReviewPageProps {
  assignments: Assignment[]
  reviews: Review[]
  onSubmit: (id: number, feedback: ReviewFeedback) => Promise<void>
}

function ReviewPage({ assignments, reviews, onSubmit }: ReviewPageProps) {
  const { reviewId } = useParams()
  const navigate = useNavigate()

  const review = reviews.find(
    (item) => item.id === Number(reviewId) && !item.completed,
  )

  if (!review) {
    return (
      <PageFrame
        title="Проверка недоступна"
        backTo="/reviews"
        backLabel="К проверкам"
      >
        <Typography>
          Проверка не найдена или уже завершена.
        </Typography>
      </PageFrame>
    )
  }

  const assignment = assignments.find(
    (item) => item.id === review.assignmentId,
  )

  return (
    <PageFrame
      title={`Проверка работы №${review.workNumber}`}
      backTo="/reviews"
      backLabel="К проверкам"
    >
      <Paper variant="outlined" sx={{ p: 3 }}>
        <Stack spacing={2}>
          <Typography component="h2" variant="h6">
            {assignment?.title ?? 'Задание'}
          </Typography>

          <Typography>{assignment?.description}</Typography>

          {assignment && (
            <Typography>Проверить до: {formatDeadline(assignment.reviewDeadline)}</Typography>
          )}

          {review.isLate && <Chip label="Сдана с опозданием" color="warning" size="small" sx={{ alignSelf: 'flex-start' }} />}
          <SubmissionAttachment
            id={review.workNumber}
            name={review.fileName}
            available={review.hasFile}
            unavailableMessage="У старой сдачи сохранилось только имя файла. Попросите автора прикрепить исходный файл."
          />
        </Stack>
      </Paper>

      <ReviewForm
        key={review.id}
        onSubmit={async (feedback) => {
          await onSubmit(review.id, feedback)
          navigate('/my-reviews', { replace: true })
        }}
      />
    </PageFrame>
  )
}

export default ReviewPage
