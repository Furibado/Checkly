import { useCallback, useEffect, useState } from 'react'
import { createTheme, CssBaseline, ThemeProvider } from '@mui/material'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router'
import AppHeader from './AppHeader'
import {
  ApiError, assignReview, confirmDistribution, currentUser, deleteAssignment, deleteReview, deleteSubmission,
  loadRoster, loadWorkspace, previewDistribution, saveAssignment, signIn, signOut, signUp, submitAssignment,
  submitReview, toAssignment, toReview,
} from './api'
import type { DistributionOptions, ReviewAssignment, User } from './api'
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
    loadWorkspace(user.role).then((result) => {
      if (active) setData(result)
    }).catch((error: unknown) => {
      if (!active) return
      if (error instanceof ApiError && error.status === 401) onExpired()
      else setError(error instanceof ApiError ? error.message : 'Не удалось загрузить данные Checkly.')
    })
    return () => { active = false }
  }, [attempt, onExpired, user.role])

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

  async function saveAssignmentDraft(draft: AssignmentDraft, assignmentId?: number) {
    await updateWorkspace(async () => {
      const saved = await saveAssignment(draft, assignmentId)
      setData((previous) => previous && {
        ...previous,
        assignments: assignmentId === undefined
          ? [...previous.assignments, saved]
          : previous.assignments.map((item) => item.id === saved.id ? saved : item),
      })
      if (assignmentId === undefined) {
        void loadRoster().then((roster) => {
          setData((previous) => previous && { ...previous, roster })
        }).catch(() => {})
      }
    })
  }

  async function removeAssignment(assignmentId: number) {
    await updateWorkspace(async () => {
      await deleteAssignment(assignmentId)
      setData((previous) => previous && {
        ...previous,
        assignments: previous.assignments.filter((item) => item.id !== assignmentId),
      })
    })
  }

  async function saveSubmission(assignmentId: number, file: File, submissionId?: number, restore?: boolean) {
    await updateWorkspace(async () => {
      const result = await submitAssignment(assignmentId, file, submissionId, restore)
      setData((previous) => previous && {
        ...previous,
        submissions: submissionId === undefined
          ? [...previous.submissions, result]
          : previous.submissions.map((item) => item.id === result.id ? result : item),
      })
    })
  }

  async function removeSubmission(submissionId: number) {
    await updateWorkspace(async () => {
      await deleteSubmission(submissionId)
      setData((previous) => previous && {
        ...previous,
        submissions: previous.submissions.filter((item) => item.id !== submissionId),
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

  async function cancelReview(reviewId: number) {
    await updateWorkspace(async () => {
      await deleteReview(reviewId)
      setData((previous) => previous && {
        ...previous,
        reviews: previous.reviews.filter((item) => item.id !== reviewId),
      })
    })
  }

  async function distributeReviews(options: DistributionOptions, assignments: ReviewAssignment[]) {
    await updateWorkspace(async () => {
      const created = await confirmDistribution(options, assignments)
      setData((previous) => previous && { ...previous, reviews: [...previous.reviews, ...created] })
    })
  }

  if (error) return <DataStatus status="error" message={error} onRetry={retry} />
  if (!data) return <DataStatus status="loading" />

  const { submissions, reviews } = data
  const ownSubmissions = new Map(submissions.map((submission) => [submission.assignment_id, submission]))
  const assignments = data.assignments.map((assignment) => toAssignment(
    assignment, user.role === 'student' ? ownSubmissions.get(assignment.id) : undefined,
  ))
  if (user.role === 'teacher') {
    const assignmentsById = new Map(assignments.map((assignment) => [assignment.id, assignment]))
    const works = new Map<number, TeacherReviewedWork>()
    for (const submission of submissions) {
      const assignment = assignmentsById.get(submission.assignment_id)
      if (!assignment) continue
      works.set(submission.id, {
        id: submission.id,
        assignment,
        authorName: submission.author_name ?? 'Автор не указан',
        fileName: submission.file_name,
        hasFile: submission.has_file,
        isLate: Date.parse(submission.submitted_at) > Date.parse(assignment.submissionDeadline),
        submittedAt: submission.submitted_at,
        reviews: [],
      })
    }
    for (const item of reviews) {
      works.get(item.submission_id)?.reviews.push({
        ...toReview(item), reviewerName: item.reviewer_name ?? 'Рецензент не указан',
      })
    }
    const reviewedWorks = [...works.values()]
    return (
      <Routes>
        <Route path="/teacher/assignments" element={<TeacherAssignmentsPage assignments={assignments} onDelete={removeAssignment} />} />
        <Route path="/teacher/assignments/new" element={<NewAssignmentPage assignments={assignments} onSave={saveAssignmentDraft} />} />
        <Route path="/teacher/assignments/:assignmentId/edit" element={<NewAssignmentPage assignments={assignments} onSave={saveAssignmentDraft} />} />
        <Route path="/teacher/reviews" element={<TeacherReviewedWorksPage
          works={reviewedWorks}
          assignments={assignments}
          roster={data.roster}
          onPreview={previewDistribution}
          onDistribute={distributeReviews}
        />} />
        <Route path="/teacher/reviews/:workId" element={<TeacherReviewedWorkPage
          works={reviewedWorks}
          roster={data.roster}
          onAssign={saveReviewAssignment}
          onCancel={cancelReview}
        />} />
        <Route path="*" element={<Navigate to="/teacher/assignments" replace />} />
      </Routes>
    )
  }

  const assigned = reviews.filter((review) => review.assigned_to_me).map(toReview)
  const received = reviews.filter((review) => review.received_by_me).map(toReview)
  return (
    <Routes>
      <Route path="/assignments" element={<AssignmentsPage assignments={assignments} group={user.study_group} />} />
      <Route path="/assignments/:assignmentId" element={<AssignmentDetailsPage
        assignments={assignments} submissions={submissions} onSubmit={saveSubmission} onDelete={removeSubmission}
      />} />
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
