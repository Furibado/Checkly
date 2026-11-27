import { Typography } from '@mui/material'
import { useParams } from 'react-router'
import PageFrame from '../shared/ui/PageFrame'
import ReviewDetails from '../entities/review/ReviewDetails'
import type { Assignment } from '../entities/assignment/assignment'
import type { Review } from '../entities/review/reviewData'

function ResultDetailsPage({ assignments, reviews }: { assignments: Assignment[]; reviews: Review[] }) {
  const { assignmentId } = useParams()

  const assignment = assignments.find(
    (item) => item.id === Number(assignmentId) && item.fileName !== null,
  )

  const feedback = reviews.filter(
    (review) => review.assignmentId === assignment?.id,
  )

  return (
    <PageFrame
      title={assignment
        ? `Результаты: ${assignment.title}`
        : 'Работа не найдена'}
      backTo="/results"
      backLabel="К результатам"
    >
      {!assignment ? (
        <Typography>Выберите сданную работу из списка.</Typography>
      ) : (
        <>
          <Typography sx={{ overflowWrap: 'anywhere' }}>
            Файл: {assignment.fileName}
          </Typography>

          {feedback.length === 0 && (
            <Typography>
              Пока нет отзывов. Работа ожидает проверки.
            </Typography>
          )}

          {feedback.map((review, index) => (
            <ReviewDetails
              key={review.id}
              author={'Рецензент №' + (index + 1)}
              strengths={review.strengths}
              remarks={review.remarks}
              recommendations={review.recommendations}
              scores={review.scores}
            />
          ))}
        </>
      )}
    </PageFrame>
  )
}

export default ResultDetailsPage
