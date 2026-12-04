import { Typography } from '@mui/material'
import { useNavigate, useParams } from 'react-router'
import type { Assignment, AssignmentDraft } from '../entities/assignment/assignment'
import AssignmentForm from '../features/publish-assignment/AssignmentForm'
import PageFrame from '../shared/ui/PageFrame'

interface Props {
  assignments: Assignment[]
  onSave: (draft: AssignmentDraft, assignmentId?: number) => Promise<void>
}

export default function NewAssignmentPage({ assignments, onSave }: Props) {
  const navigate = useNavigate()
  const { assignmentId } = useParams()
  const assignment = assignments.find(({ id }) => id === Number(assignmentId))
  const missing = assignmentId !== undefined && !assignment
  const title = missing ? 'Задание не найдено' : assignment ? 'Редактирование задания' : 'Новое задание'

  return (
    <PageFrame title={title} backTo="/teacher/assignments" backLabel="К моим заданиям">
      {missing ? <Typography>Выберите задание из списка.</Typography> : (
      <AssignmentForm key={assignment?.id ?? 'new'} initial={assignment} onSave={async (draft) => {
        await onSave(draft, assignment?.id)
        navigate('/teacher/assignments', { replace: true })
      }} />)}
    </PageFrame>
  )
}
