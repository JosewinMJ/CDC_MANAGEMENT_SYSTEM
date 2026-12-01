<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\CodingAbnormalActivity;
use App\Models\CodingDailyLog;
use App\Models\CodingQuestion;
use App\Models\CodingTrackerSetting;
use App\Models\CodingWeeklyReport;
use App\Models\StudentCodingSolve;
use App\Models\StudentCodingTracker;
use App\Models\StudentProfile;
use App\Services\AuditService;
use App\Services\DsaTrackerService;
use Carbon\Carbon;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Http;

class CodingChallengeController extends Controller
{
    public function __construct(private readonly DsaTrackerService $tracker)
    {
    }

    public function profile(Request $request): JsonResponse
    {
        $profile = StudentProfile::with(['user:id,name,department', 'codingTracker'])
            ->where('user_id', $request->user()->id)
            ->firstOrFail();

        $payload = $this->buildCodingProfilePayload($profile);
        $payload['leetcodeDaily'] = $this->fetchLeetCodeDailyChallenge();

        return response()->json($payload);
    }

    public function verifyUsername(Request $request): JsonResponse
    {
        $data = $request->validate(['username' => ['required', 'string', 'max:200']]);
        $cleaned = $this->tracker->parseUsername($data['username']);

        if ($cleaned === '') {
            return response()->json([
                'status' => 'NO_USERNAME_GIVEN',
                'message' => 'Please provide a valid LeetCode profile handle or URL.',
            ]);
        }

        $user = $request->user();
        $dup = StudentProfile::whereRaw('LOWER(leetcode_username) = ?', [strtolower($cleaned)])
            ->where('user_id', '!=', $user->id)
            ->first();
        if ($dup) {
            return response()->json([
                'status' => 'DUPLICATE_USERNAME',
                'message' => "This LeetCode handle is already registered by another student ({$dup->reg_number}).",
            ]);
        }

        $res = $this->tracker->fetchStudent($cleaned);
        if ($res['state'] === 'not_found') {
            return response()->json([
                'status' => 'USERNAME_NOT_FOUND',
                'message' => 'LeetCode profile does not exist or is private. Check spelling and try again.',
            ]);
        }

        if ($res['state'] === 'ok') {
            $easy = (int)$res['easy'];
            $medium = (int)$res['medium'];
            $hard = (int)$res['hard'];
            $total = $easy + $medium + $hard;

            return response()->json([
                'status' => 'OK',
                'username' => $cleaned,
                'easy' => $easy,
                'medium' => $medium,
                'hard' => $hard,
                'total' => $total,
                'recentVisible' => count($res['recent'] ?? []),
                'message' => "LeetCode verified live — Easy {$easy} · Medium {$medium} · Hard {$hard} (Total {$total})",
            ]);
        }

        $existingStats = StudentProfile::where('user_id', $user->id)->value('coding_stats') ?? [];
        return response()->json([
            'status' => 'OK',
            'username' => $cleaned,
            'easy' => (int)($existingStats['easySolved'] ?? 0),
            'medium' => (int)($existingStats['mediumSolved'] ?? 0),
            'hard' => (int)($existingStats['hardSolved'] ?? 0),
            'total' => (int)($existingStats['totalSolved'] ?? 0),
            'message' => "Handle '@{$cleaned}' validated for CDC tracking.",
        ]);
    }

    public function registerUsername(Request $request): JsonResponse
    {
        $data = $request->validate(['username' => ['required', 'string', 'max:200']]);
        $cleaned = $this->tracker->parseUsername($data['username']);
        if ($cleaned === '') {
            return response()->json(['message' => 'Invalid LeetCode handle.'], 422);
        }

        $profile = StudentProfile::with('user:id,name,department')
            ->where('user_id', $request->user()->id)
            ->firstOrFail();

        $dup = StudentProfile::whereRaw('LOWER(leetcode_username) = ?', [strtolower($cleaned)])
            ->where('id', '!=', $profile->id)
            ->exists();
        if ($dup) {
            return response()->json(['message' => 'This LeetCode username is already linked to another student.'], 422);
        }

        $changed = strtolower((string)$profile->leetcode_username) !== strtolower($cleaned);
        $stats = $profile->coding_stats ?? [];
        $stats['trackingStatus'] = 'OK';
        $profile->update([
            'leetcode_username' => $cleaned,
            'coding_stats' => $stats,
        ]);

        // Mirror Apps Script: when a student changes/registers a new handle, reset their baseline to start fresh
        $tracker = StudentCodingTracker::firstOrCreate(['student_profile_id' => $profile->id]);
        if ($changed) {
            $tracker->update([
                'tracking_status' => 'PENDING_CHECK',
                'base_easy' => null,
                'base_medium' => null,
                'base_hard' => null,
                'wk_easy' => null,
                'wk_medium' => null,
                'wk_hard' => null,
                'since_start_easy' => 0,
                'since_start_medium' => 0,
                'since_start_hard' => 0,
                'since_start_total' => 0,
                'solved_this_week' => 0,
            ]);
        }

        $syncRes = $this->tracker->syncSingleProfile($profile->fresh('codingTracker'));

        AuditService::log('LEETCODE_REGISTERED', 'StudentProfile', (string)$profile->id, "Linked @{$cleaned} (synced {$syncRes['newSolves']} recent solves)", null, $request);

        $payload = $this->buildCodingProfilePayload($profile->fresh(['user:id,name,department', 'codingTracker']));
        $payload['syncedNewCount'] = $syncRes['newSolves'];
        $payload['leetcodeDaily'] = $this->fetchLeetCodeDailyChallenge();

        return response()->json($payload);
    }

    public function syncFromLeetCode(Request $request): JsonResponse
    {
        $profile = StudentProfile::with(['user:id,name,department', 'codingTracker'])
            ->where('user_id', $request->user()->id)
            ->firstOrFail();

        if (!$profile->leetcode_username) {
            return response()->json(['message' => 'Please link your LeetCode username first.'], 422);
        }

        $syncRes = $this->tracker->syncSingleProfile($profile);
        AuditService::log('LEETCODE_SYNCED', 'StudentProfile', (string)$profile->id, "Synced @{$profile->leetcode_username} (+{$syncRes['newSolves']} new solves)", null, $request);

        $payload = $this->buildCodingProfilePayload($profile->fresh(['user:id,name,department', 'codingTracker']));
        $payload['syncedNewCount'] = $syncRes['newSolves'];
        $payload['leetcodeDaily'] = $this->fetchLeetCodeDailyChallenge();

        return response()->json($payload);
    }

    public function togglePostedQuestion(Request $request, int $id): JsonResponse
    {
        $question = CodingQuestion::findOrFail($id);
        $profile = StudentProfile::where('user_id', $request->user()->id)->firstOrFail();

        $existing = StudentCodingSolve::where('student_profile_id', $profile->id)
            ->where('coding_question_id', $question->id)
            ->first();

        if ($existing) {
            $existing->delete();
            $isSolved = false;
            $solvedAt = null;
        } else {
            $slug = $this->tracker->slugFromLink((string)$question->leetcode_url);
            $solve = StudentCodingSolve::create([
                'student_profile_id' => $profile->id,
                'coding_question_id' => $question->id,
                'title' => $question->title,
                'problem_slug' => $slug ?: null,
                'leetcode_url' => $question->leetcode_url,
                'difficulty' => $question->difficulty,
                'topics' => $question->topics ?? ['Arrays'],
                'solved_at' => now(),
            ]);
            $isSolved = true;
            $solvedAt = $solve->solved_at->toIso8601String();
        }

        $this->syncCachedStats($profile);
        AuditService::log('CODING_QUESTION_TOGGLED', 'CodingQuestion', (string)$question->id, ($isSolved ? 'Solved' : 'Unmarked') . " {$question->title}", null, $request);

        $totalStudents = StudentProfile::count();
        $solvedByCount = StudentCodingSolve::where('coding_question_id', $question->id)->count();

        return response()->json([
            'id' => (string)$question->id,
            'title' => $question->title,
            'leetcodeUrl' => $question->leetcode_url,
            'difficulty' => $question->difficulty,
            'postedDate' => $question->posted_date->format('Y-m-d'),
            'dueDate' => $question->due_date->format('Y-m-d'),
            'isSolved' => $isSolved,
            'solvedAt' => $solvedAt,
            'solvedByCount' => $solvedByCount,
            'totalStudents' => $totalStudents,
        ]);
    }

    public function logCustomSolve(Request $request): JsonResponse
    {
        $data = $request->validate([
            'title' => ['required', 'string', 'max:180'],
            'leetcodeUrl' => ['nullable', 'url', 'max:500'],
            'difficulty' => ['required', 'in:Easy,Medium,Hard'],
            'topics' => ['array'],
        ]);

        $profile = StudentProfile::with(['user:id,name,department', 'codingTracker'])
            ->where('user_id', $request->user()->id)
            ->firstOrFail();

        $slug = $this->tracker->slugFromLink((string)($data['leetcodeUrl'] ?? ''));
        StudentCodingSolve::create([
            'student_profile_id' => $profile->id,
            'title' => $data['title'],
            'problem_slug' => $slug ?: null,
            'leetcode_url' => $data['leetcodeUrl'] ?? 'https://leetcode.com/problemset/',
            'difficulty' => $data['difficulty'],
            'topics' => $data['topics'] ?? ['Arrays'],
            'solved_at' => now(),
        ]);

        $this->syncCachedStats($profile);
        AuditService::log('CUSTOM_CODING_SOLVE', 'StudentProfile', (string)$profile->id, "Logged {$data['title']}", null, $request);

        $payload = $this->buildCodingProfilePayload($profile->fresh(['user:id,name,department', 'codingTracker']));
        $payload['leetcodeDaily'] = $this->fetchLeetCodeDailyChallenge();

        return response()->json($payload, 201);
    }

    public function listQuestions(): JsonResponse
    {
        $totalStudents = StudentProfile::count();
        $questions = CodingQuestion::withCount('solves')->latest('posted_date')->get()->map(fn ($q) => [
            'id' => (string)$q->id,
            'title' => $q->title,
            'leetcodeUrl' => $q->leetcode_url,
            'difficulty' => $q->difficulty,
            'topics' => $q->topics ?? [],
            'postedDate' => $q->posted_date->format('Y-m-d'),
            'dueDate' => $q->due_date->format('Y-m-d'),
            'solvedByCount' => $q->solves_count,
            'totalStudents' => $totalStudents,
            'isActive' => $q->is_active,
        ]);

        return response()->json($questions);
    }

    public function storeQuestion(Request $request): JsonResponse
    {
        $data = $request->validate([
            'title' => ['nullable', 'string', 'max:180'],
            'leetcodeUrl' => ['required', 'url', 'max:500'],
            'difficulty' => ['nullable', 'in:Easy,Medium,Hard'],
            'topics' => ['nullable', 'array'],
            'dueDate' => ['required', 'date'],
        ]);

        $slug = $this->tracker->slugFromLink($data['leetcodeUrl']);
        $title = trim((string)($data['title'] ?? ''));
        $difficulty = $data['difficulty'] ?? null;
        $topics = $data['topics'] ?? null;

        if (($title === '' || !$difficulty) && $slug !== '') {
            $meta = $this->tracker->fetchQuestion($slug);
            if ($meta) {
                $title = $title !== '' ? $title : $meta['title'];
                $difficulty = $difficulty ?: $meta['difficulty'];
                $topics = !empty($topics) ? $topics : $meta['topics'];
            }
        }

        if ($title === '') {
            $title = $slug !== '' ? ucwords(str_replace('-', ' ', $slug)) : 'LeetCode Problem';
        }

        $q = CodingQuestion::create([
            'title' => $title,
            'leetcode_url' => $data['leetcodeUrl'],
            'difficulty' => $difficulty ?: 'Medium',
            'topics' => !empty($topics) ? $topics : ['Arrays'],
            'posted_date' => Carbon::now(DsaTrackerService::TZ)->toDateString(),
            'due_date' => $data['dueDate'],
            'target_branches' => ['ALL'],
            'posted_by' => $request->user()->id,
        ]);

        AuditService::log('POSTED_CODING_QUESTION', 'CodingQuestion', (string)$q->id, $q->title, null, $request);
        return response()->json($q, 201);
    }

    public function leaderboard(): JsonResponse
    {
        $students = StudentProfile::with(['user:id,name,email', 'codingTracker'])
            ->withCount('codingSolves')
            ->get()
            ->map(function ($s) {
                $tracker = $s->codingTracker;
                $totalSinceStart = $tracker && $tracker->since_start_total > 0
                    ? $tracker->since_start_total
                    : (int)($s->coding_stats['totalSolved'] ?? $s->coding_solves_count);
                return [
                    'id' => $s->id,
                    'regNumber' => $s->reg_number,
                    'name' => $s->user?->name ?? '',
                    'branch' => $s->branch,
                    'leetcodeUsername' => $s->leetcode_username,
                    'totalSolved' => $totalSinceStart,
                    'postedSolved' => $s->coding_solves_count,
                ];
            })
            ->sortByDesc('totalSolved')
            ->values();

        return response()->json($students);
    }

    public function trackerOverview(Request $request): JsonResponse
    {
        $user = $request->user();
        $settings = CodingTrackerSetting::current();
        $postedTotal = CodingQuestion::where('is_active', true)->count();

        $profiles = StudentProfile::with(['user:id,name,email', 'codingTracker'])
            ->when(!$user->isAdmin(), fn ($q) => $q->where('assigned_guide_id', $user->id))
            ->withCount(['codingSolves', 'codingSolves as posted_done_count' => fn ($q) => $q->whereNotNull('coding_question_id')])
            ->get();

        $profileIds = $profiles->pluck('id')->all();

        $hodView = $profiles->map(function (StudentProfile $s) use ($settings, $postedTotal) {
            $t = $s->codingTracker;
            $status = $t?->tracking_status ?? ($s->leetcode_username ? 'PENDING_CHECK' : 'NO_USERNAME_GIVEN');
            $easy = $t && ($t->cur_easy !== null || $t->since_start_easy > 0)
                ? (int)$t->since_start_easy
                : (int)($s->coding_stats['easySolved'] ?? 0);
            $medium = $t && ($t->cur_medium !== null || $t->since_start_medium > 0)
                ? (int)$t->since_start_medium
                : (int)($s->coding_stats['mediumSolved'] ?? 0);
            $hard = $t && ($t->cur_hard !== null || $t->since_start_hard > 0)
                ? (int)$t->since_start_hard
                : (int)($s->coding_stats['hardSolved'] ?? 0);
            $total = $easy + $medium + $hard;
            $thisWeek = $t ? (int)$t->solved_this_week : 0;

            return [
                'studentProfileId' => $s->id,
                'regNumber' => $s->reg_number,
                'name' => $s->user?->name ?? 'Student',
                'email' => $s->user?->email ?? '',
                'section' => $s->branch . ' · ' . $s->graduation_year,
                'leetcodeUsername' => $s->leetcode_username ?? '',
                'status' => $status,
                'statusDetail' => $t?->status_detail,
                'easy' => $easy,
                'medium' => $medium,
                'hard' => $hard,
                'total' => $total,
                'thisWeek' => $thisWeek,
                'belowTarget' => $status === 'OK' && $thisWeek < $settings->weekly_target,
                'postedDone' => $s->posted_done_count,
                'postedTotal' => $postedTotal,
                'lastSolvedOn' => $t?->last_solved_on?->format('Y-m-d'),
                'lastCheckedAt' => $t?->last_checked_at?->toIso8601String(),
                'currentTotal' => $t && $t->cur_easy !== null ? ($t->cur_easy + $t->cur_medium + $t->cur_hard) : ($s->coding_stats['leetcodeTotal'] ?? $total),
            ];
        })->sortByDesc('total')->values();

        $abnormal = CodingAbnormalActivity::with('studentProfile.user:id,name')
            ->whereIn('student_profile_id', $profileIds)
            ->latest('id')
            ->limit(100)
            ->get()
            ->map(fn ($a) => [
                'id' => $a->id,
                'date' => $a->detected_date->format('Y-m-d'),
                'regNumber' => $a->studentProfile?->reg_number ?? '',
                'name' => $a->studentProfile?->user?->name ?? '',
                'section' => ($a->studentProfile?->branch ?? '') . ' · ' . ($a->studentProfile?->graduation_year ?? ''),
                'jumpCount' => $a->jump_count,
                'easyDelta' => $a->easy_delta,
                'mediumDelta' => $a->medium_delta,
                'hardDelta' => $a->hard_delta,
                'previousCheckedAt' => $a->previous_checked_at?->toIso8601String(),
                'reviewerNote' => $a->reviewer_note ?? '',
            ]);

        $weeklyReports = CodingWeeklyReport::with('studentProfile.user:id,name')
            ->whereIn('student_profile_id', $profileIds)
            ->latest('week_ending')
            ->limit(150)
            ->get()
            ->map(fn ($w) => [
                'id' => $w->id,
                'weekEnding' => $w->week_ending->format('Y-m-d'),
                'weekNumber' => $w->week_number,
                'regNumber' => $w->studentProfile?->reg_number ?? '',
                'name' => $w->studentProfile?->user?->name ?? '',
                'section' => ($w->studentProfile?->branch ?? '') . ' · ' . ($w->studentProfile?->graduation_year ?? ''),
                'easy' => $w->easy,
                'medium' => $w->medium,
                'hard' => $w->hard,
                'solvedThisWeek' => $w->solved_this_week,
                'totalSinceStart' => $w->total_since_start,
                'postedDone' => $w->posted_done,
                'targetMet' => $w->target_met,
                'flag' => $w->flag,
            ]);

        $dailyLogs = CodingDailyLog::with('studentProfile.user:id,name')
            ->whereIn('student_profile_id', $profileIds)
            ->latest('log_date')
            ->limit(120)
            ->get()
            ->map(fn ($d) => [
                'id' => $d->id,
                'date' => $d->log_date->format('Y-m-d'),
                'regNumber' => $d->studentProfile?->reg_number ?? '',
                'name' => $d->studentProfile?->user?->name ?? '',
                'easy' => $d->easy,
                'medium' => $d->medium,
                'hard' => $d->hard,
                'total' => $d->total,
            ]);

        return response()->json([
            'settings' => [
                'startDate' => $settings->start_date->format('Y-m-d'),
                'weeklyTarget' => $settings->weekly_target,
                'abnormalJump' => $settings->abnormal_jump,
                'lastCompletedAt' => $settings->last_completed_at?->toIso8601String(),
                'lastMode' => $settings->last_mode,
            ],
            'hodView' => $hodView,
            'abnormalActivities' => $abnormal,
            'weeklyReports' => $weeklyReports,
            'dailyLogs' => $dailyLogs,
        ]);
    }

    public function syncPending(Request $request): JsonResponse
    {
        $summary = $this->tracker->runPass('pending');
        AuditService::log('DSA_SYNC_PENDING', 'CodingTracker', 'batch', "Checked {$summary['checked']} pending/new student(s)", null, $request);
        return response()->json($summary);
    }

    public function syncAll(Request $request): JsonResponse
    {
        $summary = $this->tracker->runPass('manual');
        AuditService::log('DSA_SYNC_ALL', 'CodingTracker', 'batch', "Checked {$summary['checked']} student(s) (new solves: {$summary['newSolves']})", null, $request);
        return response()->json($summary);
    }

    public function launch(Request $request): JsonResponse
    {
        $data = $request->validate([
            'startDate' => ['required', 'date_format:Y-m-d'],
            'weeklyTarget' => ['nullable', 'integer', 'min:1', 'max:200'],
            'abnormalJump' => ['nullable', 'integer', 'min:2', 'max:500'],
        ]);

        $summary = $this->tracker->launchProgram(
            $data['startDate'],
            $data['weeklyTarget'] ?? null,
            $data['abnormalJump'] ?? null
        );
        AuditService::log('DSA_PROGRAM_LAUNCHED', 'CodingTrackerSetting', '1', "Set start date {$data['startDate']} and reset baselines", null, $request);

        return response()->json($summary);
    }

    public function updateAbnormalNote(Request $request, int $id): JsonResponse
    {
        $data = $request->validate(['note' => ['nullable', 'string', 'max:500']]);
        $user = $request->user();

        $activity = CodingAbnormalActivity::with('studentProfile')
            ->when(!$user->isAdmin(), fn ($q) => $q->whereHas('studentProfile', fn ($sp) => $sp->where('assigned_guide_id', $user->id)))
            ->findOrFail($id);

        $activity->update(['reviewer_note' => trim((string)($data['note'] ?? ''))]);
        return response()->json(['id' => $activity->id, 'reviewerNote' => $activity->reviewer_note ?? '']);
    }

    private function fetchLeetCodeDailyChallenge(): ?array
    {
        return Cache::remember('leetcode_daily_q', 1800, function () {
            try {
                $resp = Http::timeout(4)
                    ->withHeaders(['Referer' => 'https://leetcode.com', 'User-Agent' => 'Mozilla/5.0'])
                    ->post('https://leetcode.com/graphql', [
                        'query' => 'query { activeDailyCodingChallengeQuestion { date link question { title difficulty frontendQuestionId: questionFrontendId topicTags { name } } } }',
                    ]);
                if ($resp->ok()) {
                    $q = $resp->json('data.activeDailyCodingChallengeQuestion');
                    if ($q && isset($q['question'])) {
                        return [
                            'date' => $q['date'],
                            'title' => ($q['question']['frontendQuestionId'] ?? '') . '. ' . ($q['question']['title'] ?? 'Daily Problem'),
                            'difficulty' => $q['question']['difficulty'] ?? 'Medium',
                            'url' => 'https://leetcode.com' . ($q['link'] ?? '/problemset/'),
                            'topics' => collect($q['question']['topicTags'] ?? [])->pluck('name')->take(3)->values()->all(),
                        ];
                    }
                }
            } catch (\Throwable) {
                // ignore offline failure
            }
            return [
                'date' => Carbon::now(DsaTrackerService::TZ)->toDateString(),
                'title' => '1. Two Sum',
                'difficulty' => 'Easy',
                'url' => 'https://leetcode.com/problems/two-sum/',
                'topics' => ['Array', 'Hash Table'],
            ];
        });
    }

    private function syncCachedStats(StudentProfile $profile): void
    {
        $solves = StudentCodingSolve::where('student_profile_id', $profile->id)->get();
        $base = $profile->coding_stats ?? [];
        $easy = $solves->where('difficulty', 'Easy')->count();
        $medium = $solves->where('difficulty', 'Medium')->count();
        $hard = $solves->where('difficulty', 'Hard')->count();

        $profile->update([
            'coding_stats' => array_merge($base, [
                'totalSolved' => $easy + $medium + $hard,
                'easySolved' => $easy,
                'mediumSolved' => $medium,
                'hardSolved' => $hard,
                'trackingStatus' => $profile->leetcode_username ? 'OK' : 'NO_USERNAME_GIVEN',
            ]),
        ]);
    }

    private function buildCodingProfilePayload(StudentProfile $profile): array
    {
        $settings = CodingTrackerSetting::current();
        $tracker = $profile->codingTracker;
        $solves = StudentCodingSolve::where('student_profile_id', $profile->id)->latest('solved_at')->get();
        $solvedByQuestionId = $solves->whereNotNull('coding_question_id')->keyBy('coding_question_id');
        $totalStudents = max(1, StudentProfile::count());

        $questions = CodingQuestion::withCount('solves')->where('is_active', true)->latest('posted_date')->get();
        $postedQuestions = $questions->map(function ($q) use ($solvedByQuestionId, $totalStudents) {
            $solve = $solvedByQuestionId->get($q->id);
            return [
                'id' => (string)$q->id,
                'title' => $q->title,
                'leetcodeUrl' => $q->leetcode_url,
                'difficulty' => $q->difficulty,
                'postedDate' => $q->posted_date->format('Y-m-d'),
                'dueDate' => $q->due_date->format('Y-m-d'),
                'isSolved' => $solve !== null,
                'solvedAt' => $solve?->solved_at?->toIso8601String(),
                'solvedByCount' => $q->solves_count,
                'totalStudents' => $totalStudents,
            ];
        })->values();

        $easy = $solves->where('difficulty', 'Easy')->count();
        $medium = $solves->where('difficulty', 'Medium')->count();
        $hard = $solves->where('difficulty', 'Hard')->count();
        $total = $solves->count();
        $solvedThisWeek = max(
            $tracker ? (int)$tracker->solved_this_week : 0,
            $solves->filter(fn ($s) => $s->solved_at >= now()->startOfWeek())->count()
        );

        $topicCounts = collect($this->tracker->programTopicNames())->map(function ($topic) use ($solves) {
            $lowerTopic = strtolower($topic);
            $matching = $solves->filter(function ($s) use ($lowerTopic) {
                return collect($s->topics ?? [])->contains(fn ($t) => strtolower((string)$t) === $lowerTopic);
            });
            return [
                'topicName' => $topic,
                'easy' => $matching->where('difficulty', 'Easy')->count(),
                'medium' => $matching->where('difficulty', 'Medium')->count(),
                'hard' => $matching->where('difficulty', 'Hard')->count(),
                'total' => $matching->count(),
                'targetCount' => 10,
            ];
        });
        $maxTopicTotal = max(1, (int)$topicCounts->max('total'));
        $topicStats = $topicCounts->map(fn ($t) => array_merge($t, [
            'isStrong' => $t['total'] > 0 && $t['total'] === $maxTopicTotal,
        ]))->values();

        $trend = collect(range(6, 0))->map(function ($daysAgo) use ($solves) {
            $date = now()->subDays($daysAgo)->toDateString();
            $cum = $solves->filter(fn ($s) => $s->solved_at->toDateString() <= $date)->count();
            return ['date' => now()->subDays($daysAgo)->format('M d'), 'count' => $cum];
        })->values();

        $activityMap = collect(range(13, 0))->map(function ($daysAgo) use ($solves) {
            $date = now()->subDays($daysAgo)->toDateString();
            return [
                'date' => $date,
                'solves' => $solves->filter(fn ($s) => $s->solved_at->toDateString() === $date)->count(),
            ];
        })->values();

        $weekEasy = $solves->filter(fn ($s) => $s->solved_at >= now()->startOfWeek() && $s->difficulty === 'Easy')->count();
        $weekMedium = $solves->filter(fn ($s) => $s->solved_at >= now()->startOfWeek() && $s->difficulty === 'Medium')->count();
        $weekHard = $solves->filter(fn ($s) => $s->solved_at >= now()->startOfWeek() && $s->difficulty === 'Hard')->count();
        $targetMet = $solvedThisWeek >= $settings->weekly_target;

        $archivedReports = CodingWeeklyReport::where('student_profile_id', $profile->id)
            ->orderByDesc('week_ending')
            ->get()
            ->map(fn ($r) => [
                'weekNumber' => $r->week_number,
                'weekEndingDate' => Carbon::parse($r->week_ending)->format('M d, Y'),
                'easy' => $r->easy,
                'medium' => $r->medium,
                'hard' => $r->hard,
                'solvedThisWeek' => $r->solved_this_week,
                'totalSinceStart' => $r->total_since_start,
                'postedQuestionsDone' => $r->posted_done,
                'targetMet' => $r->target_met,
                'flag' => $r->flag ?: ($r->target_met ? 'Target met' : "Below target ({$settings->weekly_target})"),
            ]);

        $currentWeekReport = [
            'weekNumber' => (int)Carbon::now(DsaTrackerService::TZ)->weekOfYear,
            'weekEndingDate' => Carbon::now(DsaTrackerService::TZ)->endOfWeek(Carbon::SUNDAY)->format('M d, Y'),
            'easy' => $weekEasy,
            'medium' => $weekMedium,
            'hard' => $weekHard,
            'solvedThisWeek' => $solvedThisWeek,
            'totalSinceStart' => $total,
            'postedQuestionsDone' => $postedQuestions->where('isSolved', true)->count(),
            'targetMet' => $targetMet,
            'flag' => $targetMet ? 'Target met' : "Below target ({$settings->weekly_target})",
        ];

        return [
            'username' => $profile->leetcode_username ?? '',
            'fullName' => $profile->user?->name ?? 'User',
            'regNumber' => $profile->reg_number,
            'classSection' => $profile->branch . ' · Batch ' . $profile->graduation_year,
            'trackingStatus' => $tracker?->tracking_status ?? ($profile->leetcode_username ? 'OK' : 'NO_USERNAME_GIVEN'),
            'programStartDate' => $settings->start_date->format('Y-m-d'),
            'lastUpdated' => $tracker?->last_checked_at?->toIso8601String()
                ?? ($profile->coding_stats['lastLiveSyncAt'] ?? now()->toIso8601String()),
            'totalSolved' => $total,
            'easySolved' => $easy,
            'mediumSolved' => $medium,
            'hardSolved' => $hard,
            'leetcodeTotal' => (int)($profile->coding_stats['leetcodeTotal'] ?? $total),
            'solvedThisWeek' => $solvedThisWeek,
            'weeklyTarget' => $settings->weekly_target,
            'streakDays' => $solvedThisWeek > 0 ? min(7, $solvedThisWeek) : 0,
            'postedQuestionsTotal' => $questions->count(),
            'postedQuestionsDone' => $postedQuestions->where('isSolved', true)->count(),
            'lastSolvedDate' => $tracker?->last_solved_on?->format('Y-m-d')
                ?? ($solves->first()?->solved_at?->toDateString() ?? now()->toDateString()),
            'topicStats' => $topicStats,
            'solvedProblems' => $solves->map(fn ($s) => [
                'id' => (string)$s->id,
                'title' => $s->title,
                'leetcodeUrl' => $s->leetcode_url ?? 'https://leetcode.com/problemset/',
                'difficulty' => $s->difficulty,
                'topics' => $s->topics ?? ['Other'],
                'solvedAt' => $s->solved_at->toIso8601String(),
            ])->values(),
            'postedQuestions' => $postedQuestions,
            'weeklyReports' => collect([$currentWeekReport])->merge($archivedReports)->values(),
            'dailySolveTrend' => $trend,
            'activityMap' => $activityMap,
        ];
    }
}
