export const rubric = [
  'Полнота выполнения требований',
  'Корректность работы интерфейса',
  'Удобство и оформление',
]

export interface Review {
  id: number
  assignmentId: number
  workNumber: number
  fileName: string
  hasFile: boolean
  isLate: boolean
  completed: boolean
  reviewedAt: string
  strengths: string
  remarks: string
  recommendations: string
  scores: number[]
}

export type ReviewFeedback = Pick<Review, 'strengths' | 'remarks' | 'recommendations' | 'scores'>
