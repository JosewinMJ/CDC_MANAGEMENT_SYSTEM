-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateTable
CREATE TABLE "users" (
    "id" SERIAL NOT NULL,
    "name" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "google_id" TEXT,
    "role" TEXT NOT NULL DEFAULT 'STUDENT',
    "phone" TEXT,
    "department" TEXT,
    "avatar_url" TEXT,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "last_login_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "student_profiles" (
    "id" SERIAL NOT NULL,
    "user_id" INTEGER NOT NULL,
    "reg_number" TEXT NOT NULL,
    "dob" TEXT,
    "gender" TEXT,
    "address" TEXT,
    "academic_year" TEXT NOT NULL DEFAULT '2026-2027',
    "assigned_guide_id" INTEGER,
    "degree" TEXT NOT NULL DEFAULT 'B.Tech',
    "programme" TEXT,
    "branch" TEXT NOT NULL,
    "graduation_year" INTEGER NOT NULL DEFAULT 2027,
    "semester" INTEGER NOT NULL DEFAULT 7,
    "tenth_percentage" DOUBLE PRECISION,
    "twelfth_percentage" DOUBLE PRECISION,
    "current_cgpa" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "active_backlogs" INTEGER NOT NULL DEFAULT 0,
    "historical_backlogs" INTEGER NOT NULL DEFAULT 0,
    "semester_results" JSONB NOT NULL DEFAULT '[]',
    "verification_status" TEXT NOT NULL DEFAULT 'VERIFIED',
    "verified_by" TEXT,
    "placement_status" TEXT NOT NULL DEFAULT 'unplaced',
    "placed_company" TEXT,
    "package_lpa" DOUBLE PRECISION,
    "skills" JSONB NOT NULL DEFAULT '{}',
    "parent_contact" JSONB NOT NULL DEFAULT '{}',
    "leetcode_username" TEXT,
    "coding_stats" JSONB NOT NULL DEFAULT '{}',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "student_profiles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "faculty_profiles" (
    "id" SERIAL NOT NULL,
    "user_id" INTEGER NOT NULL,
    "employee_id" TEXT NOT NULL,
    "designation" TEXT NOT NULL DEFAULT 'Assistant Professor',
    "coordinator_role" TEXT NOT NULL DEFAULT 'faculty_guide',
    "assigned_batches" TEXT NOT NULL DEFAULT '2027',
    "can_manage_drives" BOOLEAN NOT NULL DEFAULT false,
    "can_verify_students" BOOLEAN NOT NULL DEFAULT true,
    "portal_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "faculty_profiles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "student_documents" (
    "id" SERIAL NOT NULL,
    "student_profile_id" INTEGER NOT NULL,
    "name" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "storage_path" TEXT NOT NULL,
    "storage_bucket" TEXT NOT NULL DEFAULT 'local',
    "mime_type" TEXT,
    "file_size" TEXT,
    "verification_status" TEXT NOT NULL DEFAULT 'PENDING_VERIFICATION',
    "verified_by" TEXT,
    "rejection_reason" TEXT,
    "internship_id" INTEGER,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "student_documents_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "academic_corrections" (
    "id" SERIAL NOT NULL,
    "student_profile_id" INTEGER NOT NULL,
    "field" TEXT NOT NULL,
    "current_value" TEXT NOT NULL,
    "requested_value" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "admin_remarks" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "academic_corrections_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "companies" (
    "id" SERIAL NOT NULL,
    "name" TEXT NOT NULL,
    "industry" TEXT NOT NULL,
    "tier" TEXT NOT NULL DEFAULT 'dream',
    "description" TEXT,
    "work_location" TEXT,
    "application_deadline" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "companies_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "job_roles" (
    "id" SERIAL NOT NULL,
    "company_id" INTEGER NOT NULL,
    "role_code" TEXT NOT NULL,
    "role_title" TEXT NOT NULL,
    "job_type" TEXT NOT NULL DEFAULT 'Full-time',
    "package_ctc" TEXT NOT NULL,
    "package_lpa" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "stipend" TEXT,
    "min_cgpa" DOUBLE PRECISION NOT NULL DEFAULT 7.0,
    "min_tenth" DOUBLE PRECISION NOT NULL DEFAULT 70,
    "min_twelfth" DOUBLE PRECISION NOT NULL DEFAULT 70,
    "max_active_backlogs" INTEGER NOT NULL DEFAULT 0,
    "allowed_branches" JSONB NOT NULL DEFAULT '["CSE","IT"]',
    "min_coding_solved" INTEGER NOT NULL DEFAULT 0,
    "status" TEXT NOT NULL DEFAULT 'open',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "job_roles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "applications" (
    "id" SERIAL NOT NULL,
    "student_profile_id" INTEGER NOT NULL,
    "company_id" INTEGER NOT NULL,
    "job_role_id" INTEGER NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'APPLIED',
    "next_stage" TEXT,
    "remarks" TEXT,
    "applied_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "applications_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "internships" (
    "id" SERIAL NOT NULL,
    "student_profile_id" INTEGER NOT NULL,
    "track" TEXT NOT NULL,
    "company_name" TEXT NOT NULL,
    "role_title" TEXT NOT NULL,
    "work_profile" TEXT NOT NULL,
    "duration_weeks" INTEGER NOT NULL,
    "stipend" TEXT,
    "mode" TEXT NOT NULL DEFAULT 'Hybrid',
    "semester" TEXT,
    "start_date" TEXT NOT NULL,
    "end_date" TEXT NOT NULL,
    "faculty_guide_id" INTEGER,
    "status" TEXT NOT NULL DEFAULT 'PENDING_GUIDE_REVIEW',
    "converted_to_ppo" BOOLEAN NOT NULL DEFAULT false,
    "completion_doc_name" TEXT,
    "steps" JSONB NOT NULL DEFAULT '[]',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "internships_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "coding_questions" (
    "id" SERIAL NOT NULL,
    "title" TEXT NOT NULL,
    "leetcode_url" TEXT NOT NULL,
    "difficulty" TEXT NOT NULL DEFAULT 'Easy',
    "topics" JSONB NOT NULL DEFAULT '[]',
    "posted_date" TEXT NOT NULL,
    "due_date" TEXT NOT NULL,
    "posted_by" INTEGER,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "coding_questions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "student_coding_solves" (
    "id" SERIAL NOT NULL,
    "student_profile_id" INTEGER NOT NULL,
    "coding_question_id" INTEGER,
    "title" TEXT NOT NULL,
    "problem_slug" TEXT,
    "leetcode_url" TEXT,
    "difficulty" TEXT NOT NULL DEFAULT 'Medium',
    "topics" JSONB NOT NULL DEFAULT '[]',
    "leetcode_tags" JSONB NOT NULL DEFAULT '[]',
    "solved_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "student_coding_solves_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "coding_tracker_settings" (
    "id" SERIAL NOT NULL,
    "start_date" TEXT NOT NULL DEFAULT '2026-11-19',
    "weekly_target" INTEGER NOT NULL DEFAULT 10,
    "abnormal_jump" INTEGER NOT NULL DEFAULT 20,
    "last_completed_at" TIMESTAMP(3),
    "last_mode" TEXT,

    CONSTRAINT "coding_tracker_settings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "student_coding_trackers" (
    "id" SERIAL NOT NULL,
    "student_profile_id" INTEGER NOT NULL,
    "tracking_status" TEXT NOT NULL DEFAULT 'PENDING_CHECK',
    "status_detail" TEXT,
    "cur_easy" INTEGER,
    "cur_medium" INTEGER,
    "cur_hard" INTEGER,
    "base_easy" INTEGER,
    "base_medium" INTEGER,
    "base_hard" INTEGER,
    "wk_easy" INTEGER,
    "wk_medium" INTEGER,
    "wk_hard" INTEGER,
    "since_start_easy" INTEGER NOT NULL DEFAULT 0,
    "since_start_medium" INTEGER NOT NULL DEFAULT 0,
    "since_start_hard" INTEGER NOT NULL DEFAULT 0,
    "since_start_total" INTEGER NOT NULL DEFAULT 0,
    "solved_this_week" INTEGER NOT NULL DEFAULT 0,
    "posted_done" INTEGER NOT NULL DEFAULT 0,
    "last_solved_on" TEXT,
    "last_checked_at" TIMESTAMP(3),

    CONSTRAINT "student_coding_trackers_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "coding_daily_logs" (
    "id" SERIAL NOT NULL,
    "log_date" TEXT NOT NULL,
    "student_profile_id" INTEGER NOT NULL,
    "easy" INTEGER NOT NULL DEFAULT 0,
    "medium" INTEGER NOT NULL DEFAULT 0,
    "hard" INTEGER NOT NULL DEFAULT 0,
    "total" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "coding_daily_logs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "coding_weekly_reports" (
    "id" SERIAL NOT NULL,
    "week_ending" TEXT NOT NULL,
    "week_number" INTEGER NOT NULL,
    "student_profile_id" INTEGER NOT NULL,
    "easy" INTEGER NOT NULL DEFAULT 0,
    "medium" INTEGER NOT NULL DEFAULT 0,
    "hard" INTEGER NOT NULL DEFAULT 0,
    "solved_this_week" INTEGER NOT NULL DEFAULT 0,
    "total_since_start" INTEGER NOT NULL DEFAULT 0,
    "posted_done" INTEGER NOT NULL DEFAULT 0,
    "target_met" BOOLEAN NOT NULL DEFAULT false,
    "flag" TEXT,

    CONSTRAINT "coding_weekly_reports_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "coding_abnormal_activities" (
    "id" SERIAL NOT NULL,
    "detected_date" TEXT NOT NULL,
    "student_profile_id" INTEGER NOT NULL,
    "jump_count" INTEGER NOT NULL,
    "easy_delta" INTEGER NOT NULL DEFAULT 0,
    "medium_delta" INTEGER NOT NULL DEFAULT 0,
    "hard_delta" INTEGER NOT NULL DEFAULT 0,
    "previous_checked_at" TIMESTAMP(3),
    "reviewer_note" TEXT,

    CONSTRAINT "coding_abnormal_activities_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "interviews" (
    "id" SERIAL NOT NULL,
    "student_profile_id" INTEGER NOT NULL,
    "company_id" INTEGER,
    "company_name" TEXT NOT NULL,
    "role_title" TEXT NOT NULL,
    "round_name" TEXT NOT NULL,
    "scheduled_date" TEXT NOT NULL,
    "scheduled_time" TEXT NOT NULL,
    "venue_or_link" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'Scheduled',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "interviews_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "calendar_events" (
    "id" SERIAL NOT NULL,
    "title" TEXT NOT NULL,
    "date" TEXT NOT NULL,
    "time" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "company_name" TEXT,
    "venue_or_link" TEXT,
    "action_url" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "calendar_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "parent_alerts" (
    "id" SERIAL NOT NULL,
    "student_profile_id" INTEGER NOT NULL,
    "company_name" TEXT NOT NULL,
    "alert_type" TEXT NOT NULL,
    "channel" TEXT NOT NULL,
    "scheduled_date" TEXT NOT NULL,
    "delivery_status" TEXT NOT NULL DEFAULT 'SCHEDULED',
    "sample_message" TEXT NOT NULL,

    CONSTRAINT "parent_alerts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "mentoring_remarks" (
    "id" SERIAL NOT NULL,
    "student_profile_id" INTEGER NOT NULL,
    "author_user_id" INTEGER NOT NULL,
    "author_name" TEXT NOT NULL,
    "author_role" TEXT NOT NULL,
    "category" TEXT NOT NULL DEFAULT 'mentoring',
    "remark" TEXT NOT NULL,
    "is_confidential" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "mentoring_remarks_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "mentor_messages" (
    "id" SERIAL NOT NULL,
    "student_profile_id" INTEGER NOT NULL,
    "guide_user_id" INTEGER NOT NULL,
    "sender_user_id" INTEGER NOT NULL,
    "sender_role" TEXT NOT NULL,
    "sender_name" TEXT NOT NULL,
    "message" TEXT NOT NULL,
    "read_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "mentor_messages_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "notices" (
    "id" SERIAL NOT NULL,
    "title" TEXT NOT NULL,
    "content" TEXT NOT NULL,
    "publisher_name" TEXT NOT NULL,
    "publisher_role" TEXT NOT NULL,
    "category" TEXT NOT NULL DEFAULT 'General',
    "priority" TEXT NOT NULL DEFAULT 'Normal',
    "target_portal" TEXT NOT NULL DEFAULT 'all',
    "target_branches" JSONB,
    "target_student_profile_id" INTEGER,
    "target_guide_user_id" INTEGER,
    "expiry_date" TEXT,
    "read_by_student_ids" JSONB NOT NULL DEFAULT '[]',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "notices_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "mous" (
    "id" SERIAL NOT NULL,
    "organization_name" TEXT NOT NULL,
    "agreement_date" TEXT NOT NULL,
    "expiry_date" TEXT NOT NULL,
    "contact_person" TEXT NOT NULL,
    "contact_email" TEXT NOT NULL,
    "collaboration_type" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "mous_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "consultancy_records" (
    "id" SERIAL NOT NULL,
    "industry_partner" TEXT NOT NULL,
    "project_title" TEXT NOT NULL,
    "faculty_coordinator" TEXT NOT NULL,
    "duration" TEXT NOT NULL,
    "budget" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'ONGOING',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "consultancy_records_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "audit_logs" (
    "id" SERIAL NOT NULL,
    "actor_id" INTEGER,
    "actor_name" TEXT,
    "action" TEXT NOT NULL,
    "entity" TEXT NOT NULL,
    "entity_id" TEXT NOT NULL,
    "details" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "audit_logs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");

-- CreateIndex
CREATE UNIQUE INDEX "student_profiles_user_id_key" ON "student_profiles"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "student_profiles_reg_number_key" ON "student_profiles"("reg_number");

-- CreateIndex
CREATE UNIQUE INDEX "faculty_profiles_user_id_key" ON "faculty_profiles"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "faculty_profiles_employee_id_key" ON "faculty_profiles"("employee_id");

-- CreateIndex
CREATE UNIQUE INDEX "job_roles_role_code_key" ON "job_roles"("role_code");

-- CreateIndex
CREATE UNIQUE INDEX "applications_student_profile_id_job_role_id_key" ON "applications"("student_profile_id", "job_role_id");

-- CreateIndex
CREATE UNIQUE INDEX "student_coding_solves_student_profile_id_coding_question_id_key" ON "student_coding_solves"("student_profile_id", "coding_question_id");

-- CreateIndex
CREATE UNIQUE INDEX "student_coding_trackers_student_profile_id_key" ON "student_coding_trackers"("student_profile_id");

-- CreateIndex
CREATE UNIQUE INDEX "coding_daily_logs_log_date_student_profile_id_key" ON "coding_daily_logs"("log_date", "student_profile_id");

-- CreateIndex
CREATE UNIQUE INDEX "coding_weekly_reports_week_ending_student_profile_id_key" ON "coding_weekly_reports"("week_ending", "student_profile_id");

-- AddForeignKey
ALTER TABLE "student_profiles" ADD CONSTRAINT "student_profiles_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "student_profiles" ADD CONSTRAINT "student_profiles_assigned_guide_id_fkey" FOREIGN KEY ("assigned_guide_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "faculty_profiles" ADD CONSTRAINT "faculty_profiles_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "student_documents" ADD CONSTRAINT "student_documents_student_profile_id_fkey" FOREIGN KEY ("student_profile_id") REFERENCES "student_profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "academic_corrections" ADD CONSTRAINT "academic_corrections_student_profile_id_fkey" FOREIGN KEY ("student_profile_id") REFERENCES "student_profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "job_roles" ADD CONSTRAINT "job_roles_company_id_fkey" FOREIGN KEY ("company_id") REFERENCES "companies"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "applications" ADD CONSTRAINT "applications_student_profile_id_fkey" FOREIGN KEY ("student_profile_id") REFERENCES "student_profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "applications" ADD CONSTRAINT "applications_company_id_fkey" FOREIGN KEY ("company_id") REFERENCES "companies"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "applications" ADD CONSTRAINT "applications_job_role_id_fkey" FOREIGN KEY ("job_role_id") REFERENCES "job_roles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "internships" ADD CONSTRAINT "internships_student_profile_id_fkey" FOREIGN KEY ("student_profile_id") REFERENCES "student_profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "internships" ADD CONSTRAINT "internships_faculty_guide_id_fkey" FOREIGN KEY ("faculty_guide_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "coding_questions" ADD CONSTRAINT "coding_questions_posted_by_fkey" FOREIGN KEY ("posted_by") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "student_coding_solves" ADD CONSTRAINT "student_coding_solves_student_profile_id_fkey" FOREIGN KEY ("student_profile_id") REFERENCES "student_profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "student_coding_solves" ADD CONSTRAINT "student_coding_solves_coding_question_id_fkey" FOREIGN KEY ("coding_question_id") REFERENCES "coding_questions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "student_coding_trackers" ADD CONSTRAINT "student_coding_trackers_student_profile_id_fkey" FOREIGN KEY ("student_profile_id") REFERENCES "student_profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "coding_daily_logs" ADD CONSTRAINT "coding_daily_logs_student_profile_id_fkey" FOREIGN KEY ("student_profile_id") REFERENCES "student_profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "coding_weekly_reports" ADD CONSTRAINT "coding_weekly_reports_student_profile_id_fkey" FOREIGN KEY ("student_profile_id") REFERENCES "student_profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "coding_abnormal_activities" ADD CONSTRAINT "coding_abnormal_activities_student_profile_id_fkey" FOREIGN KEY ("student_profile_id") REFERENCES "student_profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "interviews" ADD CONSTRAINT "interviews_student_profile_id_fkey" FOREIGN KEY ("student_profile_id") REFERENCES "student_profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "interviews" ADD CONSTRAINT "interviews_company_id_fkey" FOREIGN KEY ("company_id") REFERENCES "companies"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "parent_alerts" ADD CONSTRAINT "parent_alerts_student_profile_id_fkey" FOREIGN KEY ("student_profile_id") REFERENCES "student_profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "mentoring_remarks" ADD CONSTRAINT "mentoring_remarks_student_profile_id_fkey" FOREIGN KEY ("student_profile_id") REFERENCES "student_profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "mentor_messages" ADD CONSTRAINT "mentor_messages_student_profile_id_fkey" FOREIGN KEY ("student_profile_id") REFERENCES "student_profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_actor_id_fkey" FOREIGN KEY ("actor_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
