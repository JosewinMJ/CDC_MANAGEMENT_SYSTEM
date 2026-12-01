<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void
    {
        Schema::create('coding_tracker_settings', function (Blueprint $table) {
            $table->id();
            $table->date('start_date');
            $table->unsignedInteger('weekly_target')->default(10);
            $table->unsignedInteger('abnormal_jump')->default(20);
            $table->timestamp('last_completed_at')->nullable();
            $table->string('last_mode', 30)->nullable();
            $table->timestamps();
        });

        Schema::create('student_coding_trackers', function (Blueprint $table) {
            $table->id();
            $table->foreignId('student_profile_id')->constrained('student_profiles')->cascadeOnDelete();
            $table->string('tracking_status', 40)->default('PENDING_CHECK');
            $table->string('status_detail', 255)->nullable();
            $table->unsignedInteger('cur_easy')->nullable();
            $table->unsignedInteger('cur_medium')->nullable();
            $table->unsignedInteger('cur_hard')->nullable();
            $table->unsignedInteger('base_easy')->nullable();
            $table->unsignedInteger('base_medium')->nullable();
            $table->unsignedInteger('base_hard')->nullable();
            $table->unsignedInteger('wk_easy')->nullable();
            $table->unsignedInteger('wk_medium')->nullable();
            $table->unsignedInteger('wk_hard')->nullable();
            $table->unsignedInteger('since_start_easy')->default(0);
            $table->unsignedInteger('since_start_medium')->default(0);
            $table->unsignedInteger('since_start_hard')->default(0);
            $table->unsignedInteger('since_start_total')->default(0);
            $table->unsignedInteger('solved_this_week')->default(0);
            $table->unsignedInteger('posted_done')->default(0);
            $table->date('last_solved_on')->nullable();
            $table->timestamp('last_checked_at')->nullable();
            $table->timestamps();
            $table->unique('student_profile_id', 'uq_sct_profile');
        });

        Schema::table('student_coding_solves', function (Blueprint $table) {
            $table->string('problem_slug', 180)->nullable()->after('title');
            $table->json('leetcode_tags')->nullable()->after('topics');
        });

        Schema::create('coding_daily_logs', function (Blueprint $table) {
            $table->id();
            $table->date('log_date');
            $table->foreignId('student_profile_id')->constrained('student_profiles')->cascadeOnDelete();
            $table->unsignedInteger('easy')->default(0);
            $table->unsignedInteger('medium')->default(0);
            $table->unsignedInteger('hard')->default(0);
            $table->unsignedInteger('total')->default(0);
            $table->timestamps();
            $table->unique(['log_date', 'student_profile_id'], 'uq_cdl_date_stu');
        });

        Schema::create('coding_weekly_reports', function (Blueprint $table) {
            $table->id();
            $table->date('week_ending');
            $table->unsignedSmallInteger('week_number');
            $table->foreignId('student_profile_id')->constrained('student_profiles')->cascadeOnDelete();
            $table->unsignedInteger('easy')->default(0);
            $table->unsignedInteger('medium')->default(0);
            $table->unsignedInteger('hard')->default(0);
            $table->unsignedInteger('solved_this_week')->default(0);
            $table->unsignedInteger('total_since_start')->default(0);
            $table->unsignedInteger('posted_done')->default(0);
            $table->boolean('target_met')->default(false);
            $table->string('flag', 120)->nullable();
            $table->timestamps();
            $table->unique(['week_ending', 'student_profile_id'], 'uq_cwr_end_stu');
        });

        Schema::create('coding_abnormal_activities', function (Blueprint $table) {
            $table->id();
            $table->date('detected_date');
            $table->foreignId('student_profile_id')->constrained('student_profiles')->cascadeOnDelete();
            $table->unsignedInteger('jump_count');
            $table->integer('easy_delta')->default(0);
            $table->integer('medium_delta')->default(0);
            $table->integer('hard_delta')->default(0);
            $table->timestamp('previous_checked_at')->nullable();
            $table->string('reviewer_note', 500)->nullable();
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('coding_abnormal_activities');
        Schema::dropIfExists('coding_weekly_reports');
        Schema::dropIfExists('coding_daily_logs');
        Schema::table('student_coding_solves', function (Blueprint $table) {
            $table->dropColumn(['problem_slug', 'leetcode_tags']);
        });
        Schema::dropIfExists('student_coding_trackers');
        Schema::dropIfExists('coding_tracker_settings');
    }
};
