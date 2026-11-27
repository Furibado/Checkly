import type { Assignment, AssignmentDraft, StudyGroup } from '../entities/assignment/assignment'
import type { Review, ReviewFeedback } from '../entities/review/reviewData'

export type Role = 'student' | 'teacher'

export interface User {
  username: string
  role: Role
  study_group: StudyGroup | null
}

export interface Credentials {
  username: string
  password: string
}

export interface Registration extends Credentials {
  role: Role
  study_group?: StudyGroup
}

interface Token {
  access_token: string
}

interface AssignmentResponse {
  id: number
  title: string
  description: string
  study_group: StudyGroup
  submission_deadline: string
  review_deadline: string
}

export interface SubmissionResponse {
  id: number
  assignment_id: number
  file_name: string
}

export interface ReviewResponse {
  id: number
  assignment_id: number
  submission_id: number
  file_name: string
  completed: boolean
  reviewed_at: string | null
  strengths: string | null
  remarks: string | null
  recommendations: string | null
  completeness_score: number | null
  correctness_score: number | null
  usability_score: number | null
  assigned_to_me: boolean
  received_by_me: boolean
  author_name: string | null
  reviewer_name: string | null
}

export class ApiError extends Error {
  readonly status: number

  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

let token: string | null = null
let refreshInProgress: Promise<void> | null = null
let sessionVersion = 0

async function request<T>(path: string, options: RequestInit = {}, accessToken?: string | null): Promise<T> {
  const headers = new Headers(options.headers)
  if (options.body) headers.set('Content-Type', 'application/json')
  if (accessToken) headers.set('Authorization', `Bearer ${accessToken}`)
  const response = await fetch(`/api${path}`, { ...options, headers, credentials: 'same-origin' })
  if (!response.ok) {
    const body = await response.json().catch(() => null)
    const detail = body?.detail
    const validation = Array.isArray(detail) ? detail.find((issue) => issue.type === 'value_error')?.msg : null
    const message = typeof detail === 'string' ? detail
      : typeof validation === 'string' ? validation.replace(/^Value error, /, '')
      : response.status >= 500 ? 'Ошибка сервера Checkly.'
      : 'Не удалось выполнить запрос. Проверьте введённые данные.'
    throw new ApiError(response.status, message)
  }
  if (response.status === 204) return undefined as T
  return response.json()
}

function refresh(): Promise<void> {
  if (!refreshInProgress) {
    const version = sessionVersion
    refreshInProgress = request<Token>('/auth/refresh', { method: 'POST' })
      .then((data) => {
        if (version === sessionVersion) token = data.access_token
      })
      .finally(() => { refreshInProgress = null })
  }
  return refreshInProgress
}

async function authorized<T>(path: string, options?: RequestInit): Promise<T> {
  const version = sessionVersion
  const previousToken = token
  if (previousToken !== null) {
    try {
      return await request<T>(path, options, previousToken)
    } catch (error) {
      if (!(error instanceof ApiError) || error.status !== 401) throw error
    }
  }
  if (version !== sessionVersion) throw new ApiError(401, 'Войдите в Checkly.')
  if (token === previousToken || token === null) await refresh()
  if (version !== sessionVersion || token === null) throw new ApiError(401, 'Войдите в Checkly.')
  return request<T>(path, options, token)
}

export function currentUser() {
  return authorized<User>('/auth/me')
}

export async function signIn(credentials: Credentials) {
  const result = await request<Token>('/auth/login', { method: 'POST', body: JSON.stringify(credentials) })
  sessionVersion += 1
  token = result.access_token
  return currentUser()
}

export async function signUp(registration: Registration) {
  await request<User>('/auth/register', { method: 'POST', body: JSON.stringify(registration) })
  return signIn({ username: registration.username, password: registration.password })
}

export async function signOut() {
  await request<void>('/auth/logout', { method: 'POST' })
  sessionVersion += 1
  token = null
}

export function toAssignment(data: AssignmentResponse, fileName: string | null): Assignment {
  return {
    id: data.id,
    title: data.title,
    description: data.description,
    group: data.study_group,
    submissionDeadline: data.submission_deadline,
    reviewDeadline: data.review_deadline,
    fileName,
  }
}

export async function loadWorkspace() {
  const [assignments, submissions, reviews] = await Promise.all([
    authorized<AssignmentResponse[]>('/assignments'),
    authorized<SubmissionResponse[]>('/submissions'),
    authorized<ReviewResponse[]>('/reviews'),
  ])
  return { assignments, submissions, reviews }
}

export async function publishAssignment(draft: AssignmentDraft) {
  const result = await authorized<AssignmentResponse>('/assignments', {
    method: 'POST',
    body: JSON.stringify({
      title: draft.title,
      description: draft.description,
      study_group: draft.group,
      submission_deadline: draft.submissionDeadline,
      review_deadline: draft.reviewDeadline,
    }),
  })
  return result
}

export function submitAssignment(assignmentId: number, fileName: string) {
  return authorized<SubmissionResponse>('/submissions', {
    method: 'POST',
    body: JSON.stringify({ assignment_id: assignmentId, file_name: fileName }),
  })
}

export function submitReview(reviewId: number, feedback: ReviewFeedback) {
  const [completeness_score, correctness_score, usability_score] = feedback.scores
  return authorized<ReviewResponse>(`/reviews/${reviewId}`, {
    method: 'PUT',
    body: JSON.stringify({
      strengths: feedback.strengths,
      remarks: feedback.remarks,
      recommendations: feedback.recommendations,
      completeness_score, correctness_score, usability_score,
    }),
  })
}

export function toReview(item: ReviewResponse): Review {
  return {
    id: item.id,
    assignmentId: item.assignment_id,
    workNumber: item.submission_id,
    fileName: item.file_name,
    completed: item.completed,
    reviewedAt: item.reviewed_at ? new Date(item.reviewed_at).toLocaleString('ru-RU') : '',
    strengths: item.strengths ?? '',
    remarks: item.remarks ?? '',
    recommendations: item.recommendations ?? '',
    scores: item.completed
      ? [item.completeness_score ?? 0, item.correctness_score ?? 0, item.usability_score ?? 0]
      : [],
  }
}


export function assignReview(submissionId: number, username: string) {
  return authorized<ReviewResponse>('/reviews', {
    method: 'POST',
    body: JSON.stringify({ submission_id: submissionId, reviewer_username: username }),
  })
}
