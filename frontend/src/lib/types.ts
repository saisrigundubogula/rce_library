// Hand-written mirrors of the Pydantic models in backend/models/models.py.
// Nothing infers across the Python boundary — keep these in sync in the same edit.

export interface User {
  id: string;
  full_name: string;
  student_id: string;
  email: string;
  department: string;
  year_of_study: string;
  role: string;
  created_at: string;
}

export interface CategoryInfo {
  slug: string;
  name: string;
  description: string;
  color: string;
  book_count: number;
  total_copies: number;
}

export interface Book {
  id: string;
  book_code: string;
  isbn: string;
  title: string;
  author: string;
  publisher: string;
  edition: string;
  publication_year: number | null;
  category: string;
  category_name: string;
  subject: string;
  description: string;
  cover_path: string | null;
  cover_lookup_status: "available" | "unavailable" | null;
  total_copies: number;
  available_copies: number;
  shelf_number: string;
  rack_number: string;
  floor: string;
  featured: boolean;
  times_borrowed: number;
  created_at: string;
}

export interface BookListResponse {
  items: Book[];
  total: number;
  page: number;
  limit: number;
}

export interface BorrowRequest {
  id: string;
  book_id: string;
  book_title: string;
  book_code: string;
  student_user_id: string;
  student_ref: string;
  student_name: string;
  status: "pending" | "approved" | "rejected";
  note: string | null;
  rejection_reason: string | null;
  created_at: string;
  decided_at: string | null;
}

export interface BorrowTransaction {
  id: string;
  book_id: string;
  book_title: string;
  book_code: string;
  student_user_id: string;
  student_ref: string;
  student_name: string;
  borrow_date: string;
  due_date: string;
  return_date: string | null;
  status: "active" | "returned";
  renewed: boolean;
  renewal_status: "pending" | "approved" | "rejected" | null;
  renewal_requested_at: string | null;
  renewal_reason: string | null;
}

export interface StreakMonth {
  month: string;
  label: string;
  count: number;
}

export interface Badge {
  id: string;
  name: string;
  description: string;
  earned: boolean;
  progress: number;
  target: number;
}

export interface Achievements {
  current_streak: number;
  best_streak: number;
  streak_active_this_month: boolean;
  total_borrowed: number;
  months: StreakMonth[];
  badges: Badge[];
}

export interface DepartmentStanding {
  rank: number;
  department: string;
  students: number;
  active_readers: number;
  books_this_month: number;
  avg_streak: number;
  top_streak: number;
  is_mine: boolean;
}

export interface Leaderboard {
  month_label: string;
  departments: DepartmentStanding[];
  my_department: string | null;
  my_streak: number;
  my_rank_in_department: number | null;
  department_size: number;
}

export interface Notification {
  id: string;
  student_user_id: string;
  title: string;
  body: string;
  kind: "info" | "success" | "warning";
  is_read: boolean;
  created_at: string;
}

export interface StudentRow {
  id: string;
  full_name: string;
  student_id: string;
  email: string;
  department: string;
  year_of_study: string;
  active_borrows: number;
  created_at: string;
}

export interface StudentHistory {
  student: StudentRow;
  transactions: BorrowTransaction[];
}

export interface TrendPoint {
  month: string;
  borrowed: number;
  returned: number;
}

export interface CategorySlice {
  category: string;
  name: string;
  titles: number;
  copies: number;
}

export interface LibraryStats {
  total_titles: number;
  total_copies: number;
  available_copies: number;
  borrowed_copies: number;
  registered_students: number;
  average_rating: number;
  feedback_count: number;
  popular_categories: CategoryInfo[];
}

export interface AdminStats {
  total_titles: number;
  total_copies: number;
  available_copies: number;
  borrowed_copies: number;
  registered_students: number;
  pending_requests: number;
  overdue_count: number;
  active_loans: number;
  average_rating: number;
  trend: TrendPoint[];
  category_distribution: CategorySlice[];
  available_titles: number;
  unavailable_titles: number;
  most_borrowed_books: BookPopularity[];
}

export interface BookPopularity {
  id: string;
  title: string;
  author: string;
  times_borrowed: number;
  total_copies: number;
  available_copies: number;
}

export interface RecentActivity {
  id: string;
  event: string;
  title: string;
  detail: string;
  status: string;
  created_at: string;
}

export interface FeedbackItem {
  id: string;
  rating: number;
  category: string;
  message: string;
  book_suggestion: string | null;
  name: string | null;
  email: string | null;
  student_ref: string | null;
  created_at: string;
}

export interface FeedbackList {
  items: FeedbackItem[];
  average_rating: number;
  total: number;
}

export interface ReminderRun {
  id: string;
  trigger: "schedule" | "manual";
  started_at: string;
  finished_at: string | null;
  emails_sent: number;
  items: number;
  failures: number;
  deferred: number;
  last_error: string | null;
  recipients: string[];
}
// ---- Password reset (mirrors backend/models/models.py) ----
export interface ResetTokenStatus {
  valid: boolean;
  email_hint: string | null;
}

export interface MessageResponse {
  ok: boolean;
  message: string;
}
