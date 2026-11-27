import { useCallback, useEffect, useState } from 'react'
import { createTheme, CssBaseline, ThemeProvider } from '@mui/material'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router'
import AppHeader from './AppHeader'
import {
  ApiError, assignReview, currentUser, loadWorkspace, publishAssignment, signIn, signOut, signUp, submitAssignment, submitReview, toAssignment, toReview,
} from './api'
import type { User } from './api'
import AuthPage from '../pages/AuthPage'
import AssignmentsPage from '../pages/AssignmentsPage'
import AssignmentDetailsPage from '../pages/AssignmentDetailsPage'
import ReviewsPage from '../pages/ReviewsPage'
import ReviewPage from '../pages/ReviewPage'
import MyReviewsPage from '../pages/MyReviewsPage'
import MyReviewDetailsPage from '../pages/MyReviewDetailsPage'
import ResultsPage from '../pages/ResultsPage'
import ResultDetailsPage from '../pages/ResultDetailsPage'
import NewAssignmentPage from '../pages/NewAssignmentPage'
import TeacherAssignmentsPage from '../pages/TeacherAssignmentsPage'
import TeacherReviewedWorksPage from '../pages/TeacherReviewedWorksPage'
import TeacherReviewedWorkPage from '../pages/TeacherReviewedWorkPage'
import DataStatus from '../shared/ui/DataStatus'
import type { AssignmentDraft } from '../entities/assignment/assignment'
import type { ReviewFeedback } from '../entities/review/reviewData'
import type { TeacherReviewedWork } from '../entities/review/teacherReviewedWorks'

const theme = createTheme({
  palette: { mode: 'light', background: { default: '#f5f7fb' } },
  typography: { fontFamily: 'system-ui, "Segoe UI", sans-serif' },
})
type WorkspaceData = Awaited<ReturnType<typeof loadWorkspace>>

function Workspace({ user, onExpired }: { user: User; onExpired: () => void }) {
  const [data, setData] = useState<WorkspaceData | null>(null)
  const [error, setError] = useState('')
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let active = true
    loadWorkspace().then((result) => {
      if (active) setData(result)
    }).catch((error: unknown) => {
      if (!active) return
      if (error instanceof ApiError && error.status === 401) onExpired()
      else setError('Не удалось загрузить данные Checkly.')
    })
    return () => { active = false }
  }, [attempt, onExpired])

  function retry() {
    setError('')
    setAttempt((value) => value + 1)
  }

  async function updateWorkspace(update: () => Promise<void>) {
    try {
      await update()
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) onExpired()
      throw error
    }
  }

  async function saveAssignment(draft: AssignmentDraft) {
    await updateWorkspace(async () => {
      const created = await publishAssignment(draft)
      setData((previous) => previous && { ...previous, assignments: [...previous.assignments, created] })
    })
  }

  async function saveSubmission(assignmentId: number, fileName: string) {
    await updateWorkspace(async () => {
      const result = await submitAssignment(assignmentId, fileName)
      setData((previous) => previous && {
        ...previous,
        submissions: [...previous.submissions, result],
      })
    })
  }

  async function saveReview(reviewId: number, feedback: ReviewFeedback) {
    await updateWorkspace(async () => {
      const result = await submitReview(reviewId, feedback)
      setData((previous) => previous && {
        ...previous,
        reviews: previous.reviews.map((review) => review.id === result.id ? result : review),
      })
    })
  }

  async function saveReviewAssignment(submissionId: number, username: string) {
    await updateWorkspace(async () => {
      const result = await assignReview(submissionId, username)
      setData((previous) => previous && { ...previous, reviews: [...previous.reviews, result] })
    })
  }

  if (error) return <DataStatus status="error" message={error} onRetry={retry} />
  if (!data) return <DataStatus status="loading" />

  const { submissions, reviews } = data
  const files = new Map(submissions.map((submission) => [submission.assignment_id, submission.file_name]))
  const assignments = data.assignments.map((assignment) => toAssignment(
    assignment, user.role === 'student' ? files.get(assignment.id) ?? null : null,
  ))
  if (user.role === 'teacher') {
    const assignmentsById = new Map(assignments.map((assignment) => [assignment.id, assignment]))
    const works = new Map<number, TeacherReviewedWork>()
    for (const item of reviews) {
      const assignment = assignmentsById.get(item.assignment_id)
      if (!item.completed || !assignment) continue
      const work = works.get(item.submission_id) ?? {
        id: item.submission_id,
        assignment,
        authorName: item.author_name ?? 'Автор не указан',
        fileName: item.file_name,
        reviews: [],
      }
      work.reviews.push({ ...toReview(item), reviewerName: item.reviewer_name ?? 'Рецензент не указан' })
      works.set(work.id, work)
    }
    const reviewedWorks = [...works.values()]
    return (
      <Routes>
        <Route path="/teacher/assignments" element={<TeacherAssignmentsPage assignments={assignments} />} />
        <Route path="/teacher/assignments/new" element={<NewAssignmentPage onPublish={saveAssignment} />} />
        <Route path="/teacher/reviews" element={<TeacherReviewedWorksPage
          works={reviewedWorks}
          submissions={submissions}
          assignments={assignments}
          onAssign={saveReviewAssignment}
        />} />
        <Route path="/teacher/reviews/:workId" element={<TeacherReviewedWorkPage works={reviewedWorks} />} />
        <Route path="*" element={<Navigate to="/teacher/assignments" replace />} />
      </Routes>
    )
  }

  const assigned = reviews.filter((review) => review.assigned_to_me).map(toReview)
  const received = reviews.filter((review) => review.received_by_me).map(toReview)
  return (
    <Routes>
      <Route path="/assignments" element={<AssignmentsPage assignments={assignments} group={user.study_group} />} />
      <Route path="/assignments/:assignmentId" element={<AssignmentDetailsPage assignments={assignments} onSubmit={saveSubmission} />} />
      <Route path="/reviews" element={<ReviewsPage assignments={assignments} reviews={assigned} />} />
      <Route path="/reviews/:reviewId" element={<ReviewPage assignments={assignments} reviews={assigned} onSubmit={saveReview} />} />
      <Route path="/my-reviews" element={<MyReviewsPage assignments={assignments} reviews={assigned} />} />
      <Route path="/my-reviews/:reviewId" element={<MyReviewDetailsPage assignments={assignments} reviews={assigned} />} />
      <Route path="/results" element={<ResultsPage assignments={assignments} reviews={received} />} />
      <Route path="/results/:assignmentId" element={<ResultDetailsPage assignments={assignments} reviews={received} />} />
      <Route path="*" element={<Navigate to="/assignments" replace />} />
    </Routes>
  )
}

function App() {
  const [user, setUser] = useState<User | null>(null)
  const [ready, setReady] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const [error, setError] = useState('')
  const [signingOut, setSigningOut] = useState(false)

  useEffect(() => {
    let active = true
    currentUser().then((result) => {
      if (active) setUser(result)
    }).catch((error: unknown) => {
      if (active && (!(error instanceof ApiError) || error.status !== 401)) {
        setError('Не удалось проверить сессию. Проверьте, что сервер Checkly запущен.')
      }
    }).finally(() => {
      if (active) setReady(true)
    })
    return () => { active = false }
  }, [attempt])

  const onExpired = useCallback(() => setUser(null), [])

  async function logout() {
    setSigningOut(true)
    try {
      await signOut()
      setUser(null)
    } catch {
      setError('Не удалось выйти из Checkly. Попробуйте ещё раз.')
    } finally {
      setSigningOut(false)
    }
  }

  function retry() {
    setError('')
    setReady(false)
    setAttempt((value) => value + 1)
  }

  return (
    <ThemeProvider theme={theme}>
      <CssBaseline />
      <BrowserRouter>
        <AppHeader user={user} onLogout={() => { setError(''); void logout() }} signingOut={signingOut} />
        {!ready ? <DataStatus status="loading" /> : error && !user
          ? <DataStatus status="error" message={error} onRetry={retry} />
          : user
            ? <>
              {error && <DataStatus status="error" message={error} onRetry={() => { setError(''); void logout() }} />}
              <Workspace user={user} onExpired={onExpired} />
            </>
            : <Routes>
              <Route path="/login" element={<AuthPage key="login" mode="login" signIn={signIn} signUp={signUp} onSuccess={setUser} />} />
              <Route path="/register" element={<AuthPage key="register" mode="register" signIn={signIn} signUp={signUp} onSuccess={setUser} />} />
              <Route path="*" element={<Navigate to="/login" replace />} />
            </Routes>}
      </BrowserRouter>
    </ThemeProvider>
  )
}

export default App
