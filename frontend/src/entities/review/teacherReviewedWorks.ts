import type { Assignment } from '../assignment/assignment'
import type { ReviewFeedback } from './reviewData'

interface TeacherReview extends ReviewFeedback {
  id: number
  reviewerName: string
  reviewedAt?: string
}

export interface TeacherReviewedWork {
  id: number
  assignment: Assignment
  authorName: string
  fileName: string
  reviews: TeacherReview[]
}
