<?php

namespace App\Services;

use App\Models\CodingAbnormalActivity;
use App\Models\CodingDailyLog;
use App\Models\CodingQuestion;
use App\Models\CodingTrackerSetting;
use App\Models\CodingWeeklyReport;
use App\Models\StudentCodingSolve;
use App\Models\StudentCodingTracker;
use App\Models\StudentProfile;
use Carbon\Carbon;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;

class DsaTrackerService
{
    public const TZ = 'Asia/Kolkata';

    /** Program topics in teaching order and the LeetCode tags mapped to each. */
    public const TOPIC_MAP = [
        'Arrays' => ['Array', 'Matrix', 'Prefix Sum'],
        'Strings' => ['String', 'String Matching'],
        'Hashing' => ['Hash Table', 'Hash Function', 'Counting'],
        'Sorting & searching' => ['Sorting', 'Binary Search', 'Counting Sort', 'Bucket Sort', 'Merge Sort', 'Quickselect', 'Radix Sort'],
        'Two pointers & sliding window' => ['Two Pointers', 'Sliding Window'],
        'Recursion & backtracking' => ['Recursion', 'Backtracking'],
        'Linked lists' => ['Linked List', 'Doubly-Linked List'],
        'Stacks & queues' => ['Stack', 'Queue', 'Monotonic Stack', 'Monotonic Queue'],
        'Trees including BST' => ['Tree', 'Binary Tree', 'Binary Search Tree'],
        'Heaps / priority queue' => ['Heap (Priority Queue)'],
        'Graphs' => ['Graph', 'Union Find', 'Topological Sort', 'Shortest Path', 'Minimum Spanning Tree', 'Strongly Connected Component', 'Eulerian Circuit', 'Biconnected Component'],
        'Greedy' => ['Greedy'],
        'Dynamic programming' => ['Dynamic Programming', 'Memoization'],
        'Bit manipulation' => ['Bit Manipulation', 'Bitmask'],
        'Tries' => ['Trie'],
        'Segment / Fenwick trees' => ['Segment Tree', 'Binary Indexed Tree'],
        'SQL / Database' => ['Database'],
    ];

    public const TOPIC_OTHER = 'Other';
    private const TREE_TAGS = ['Tree', 'Binary Tree', 'Binary Search Tree'];

    private const LC_URL = 'https://leetcode.com/graphql';
    private const LC_STUDENT_QUERY = 'query tracker($u: String!) { matchedUser(username: $u) { username submitStatsGlobal { acSubmissionNum { difficulty count } } } recentAcSubmissionList(username: $u, limit: 20) { id title titleSlug timestamp } }';
    private const LC_QUESTION_QUERY = 'query q($s: String!) { question(titleSlug: $s) { title difficulty topicTags { name } } }';

    public function programTopicNames(): array
    {
        return array_merge(array_keys(self::TOPIC_MAP), [self::TOPIC_OTHER]);
    }

    /** Maps LeetCode topic tags to CDC syllabus program topics (DFS/BFS counts as Graphs only on non-tree problems). */
    public function programTopics(array $tags): array
    {
        $hasTree = count(array_intersect($tags, self::TREE_TAGS)) > 0;
        $graphSearch = !$hasTree && (in_array('Depth-First Search', $tags, true) || in_array('Breadth-First Search', $tags, true));

        $out = [];
        foreach (self::TOPIC_MAP as $topic => $lcTags) {
            if (count(array_intersect($tags, $lcTags)) > 0 || ($topic === 'Graphs' && $graphSearch)) {
                $out[] = $topic;
            }
        }
        return $out ?: [self::TOPIC_OTHER];
    }

    /** Accepts username, "@username", or any LeetCode URL (leetcode.com/u/name/... or leetcode.com/name). */
    public function parseUsername(string $raw): string
    {
        $s = ltrim(trim($raw), '@');
        if ($s === '') {
            return '';
        }
        if (preg_match('/leetcode\.(?:com|cn)\/(.*)$/i', $s, $m)) {
            $parts = array_values(array_filter(preg_split('/[\/?#]/', $m[1]) ?: []));
            if (($parts[0] ?? '') === 'u') {
                return $parts[1] ?? '';
            }
            return $parts[0] ?? '';
        }
        $parts = preg_split('/[\/?#\s]/', $s) ?: [];
        return $parts[0] ?? '';
    }

    public function slugFromLink(string $raw): string
    {
        $s = trim($raw);
        if ($s === '') {
            return '';
        }
        if (preg_match('/\/problems\/([a-z0-9-]+)/i', $s, $m)) {
            return strtolower($m[1]);
        }
        return preg_match('/^[a-z0-9-]+$/i', $s) ? strtolower($s) : '';
    }

    /** Fetches Easy/Medium/Hard totals and recent accepted submissions from LeetCode GraphQL. */
    public function fetchStudent(string $username): array
    {
        if ($username === '') {
            return ['state' => 'not_found', 'detail' => 'Empty username'];
        }

        try {
            $resp = Http::timeout(6)
                ->withHeaders([
                    'Referer' => 'https://leetcode.com/',
                    'User-Agent' => 'Mozilla/5.0',
                ])
                ->post(self::LC_URL, [
                    'query' => self::LC_STUDENT_QUERY,
                    'variables' => ['u' => $username],
                ]);

            if (!$resp->ok()) {
                return ['state' => 'failed', 'detail' => 'HTTP ' . $resp->status() . ' (LeetCode may be blocking the request)'];
            }

            $body = $resp->json();
            if (!is_array($body)) {
                return ['state' => 'failed', 'detail' => 'Response was not JSON'];
            }

            $matched = $body['data']['matchedUser'] ?? null;
            $errMsg = collect($body['errors'] ?? [])->pluck('message')->filter()->implode('; ');
            if (!$matched) {
                if (preg_match('/does not exist|not found/i', $errMsg) || array_key_exists('matchedUser', $body['data'] ?? [])) {
                    return ['state' => 'not_found', 'detail' => $errMsg ?: 'LeetCode profile does not exist or is private.'];
                }
                return ['state' => 'failed', 'detail' => $errMsg ?: 'Empty response from LeetCode'];
            }

            $counts = ['Easy' => 0, 'Medium' => 0, 'Hard' => 0];
            foreach (($matched['submitStatsGlobal']['acSubmissionNum'] ?? []) as $row) {
                $diff = $row['difficulty'] ?? '';
                if (array_key_exists($diff, $counts)) {
                    $counts[$diff] = (int)($row['count'] ?? 0);
                }
            }

            $recent = collect($body['data']['recentAcSubmissionList'] ?? [])
                ->map(fn ($s) => [
                    'title' => trim((string)($s['title'] ?? '')),
                    'slug' => trim((string)($s['titleSlug'] ?? '')),
                    'ts' => (int)($s['timestamp'] ?? 0),
                ])
                ->filter(fn ($s) => $s['slug'] !== '')
                ->values()
                ->all();

            return [
                'state' => 'ok',
                'easy' => $counts['Easy'],
                'medium' => $counts['Medium'],
                'hard' => $counts['Hard'],
                'recent' => $recent,
            ];
        } catch (\Throwable $e) {
            return ['state' => 'failed', 'detail' => $e->getMessage()];
        }
    }

    /** Fetches title, difficulty, and mapped program topics for a problem slug (cached 24h). */
    public function fetchQuestion(string $slug): ?array
    {
        if ($slug === '') {
            return null;
        }
        return Cache::remember("lc_q_meta:{$slug}", 86400, function () use ($slug) {
            try {
                $resp = Http::timeout(5)
                    ->withHeaders([
                        'Referer' => 'https://leetcode.com/',
                        'User-Agent' => 'Mozilla/5.0',
                    ])
                    ->post(self::LC_URL, [
                        'query' => self::LC_QUESTION_QUERY,
                        'variables' => ['s' => $slug],
                    ]);
                if (!$resp->ok()) {
                    return null;
                }
                $q = $resp->json('data.question');
                if (!$q || empty($q['title'])) {
                    return null;
                }
                $tags = collect($q['topicTags'] ?? [])->pluck('name')->filter()->values()->all();
                return [
                    'title' => (string)$q['title'],
                    'difficulty' => in_array($q['difficulty'] ?? '', ['Easy', 'Medium', 'Hard'], true) ? $q['difficulty'] : 'Medium',
                    'tags' => $tags,
                    'topics' => $this->programTopics($tags),
                ];
            } catch (\Throwable) {
                return null;
            }
        });
    }

    public function refreshPostedQuestions(): void
    {
        CodingQuestion::where('is_active', true)->get()->each(function (CodingQuestion $q): void {
            $slug = $this->slugFromLink((string)$q->leetcode_url);
            if ($slug === '') {
                return;
            }
            if (!empty($q->title) && !empty($q->difficulty) && !empty($q->topics)) {
                return;
            }
            $meta = $this->fetchQuestion($slug);
            if ($meta) {
                $q->update([
                    'title' => $q->title ?: $meta['title'],
                    'difficulty' => $q->difficulty ?: $meta['difficulty'],
                    'topics' => !empty($q->topics) ? $q->topics : $meta['topics'],
                ]);
            }
        });
    }

    /** Reconciles duplicate handles first, then runs pending/manual/nightly pass across cohort. */
    public function runPass(string $mode = 'manual', ?array $remoteFetcher = null): array
    {
        $settings = CodingTrackerSetting::current();
        $now = Carbon::now(self::TZ);
        $today = $now->toDateString();
        $startDate = $settings->start_date->toDateString();
        $beforeStart = $today < $startDate;
        $startEpoch = Carbon::parse($startDate . ' 00:00:00', self::TZ)->timestamp;

        $this->refreshPostedQuestions();
        $this->reconcileDuplicates();

        $postedBySlug = CodingQuestion::where('is_active', true)->get()
            ->mapWithKeys(function ($q) {
                $slug = $this->slugFromLink((string)$q->leetcode_url);
                return $slug !== '' ? [$slug => $q] : [];
            });

        $profiles = StudentProfile::with(['user:id,name,email', 'codingTracker'])
            ->orderBy('id')
            ->get();

        $summary = ['mode' => $mode, 'checked' => 0, 'ok' => 0, 'failed' => 0, 'newSolves' => 0, 'abnormalCount' => 0];

        foreach ($profiles as $profile) {
            $tracker = $profile->codingTracker ?? StudentCodingTracker::firstOrCreate(
                ['student_profile_id' => $profile->id],
                ['tracking_status' => $profile->leetcode_username ? 'PENDING_CHECK' : 'NO_USERNAME_GIVEN']
            );

            if ($mode === 'pending' && $tracker->tracking_status === 'OK') {
                continue;
            }

            $res = $this->processStudent($profile, $tracker, $settings, [
                'mode' => $mode,
                'today' => $today,
                'now' => $now,
                'beforeStart' => $beforeStart,
                'startEpoch' => $startEpoch,
                'postedBySlug' => $postedBySlug,
            ], $remoteFetcher);

            $summary['checked']++;
            if ($tracker->fresh()->tracking_status === 'OK') {
                $summary['ok']++;
            } else {
                $summary['failed']++;
            }
            $summary['newSolves'] += $res['newSolves'];
            if ($res['abnormal']) {
                $summary['abnormalCount']++;
            }
        }

        if ($mode === 'nightly' && !$beforeStart && $now->dayOfWeek === Carbon::SUNDAY) {
            $this->recordWeeklySnapshot($today, (int)$now->weekOfYear, $settings);
        }

        $settings->update([
            'last_completed_at' => $now,
            'last_mode' => $mode,
        ]);

        return $summary;
    }

    /** Updates one student's tracker record, solves, daily log, and abnormal jump flag. */
    public function syncSingleProfile(StudentProfile $profile, string $mode = 'manual', ?array $overrideFetch = null): array
    {
        $settings = CodingTrackerSetting::current();
        $now = Carbon::now(self::TZ);
        $today = $now->toDateString();
        $startDate = $settings->start_date->toDateString();

        $tracker = $profile->codingTracker ?? StudentCodingTracker::firstOrCreate(
            ['student_profile_id' => $profile->id],
            ['tracking_status' => $profile->leetcode_username ? 'PENDING_CHECK' : 'NO_USERNAME_GIVEN']
        );

        $postedBySlug = CodingQuestion::where('is_active', true)->get()
            ->mapWithKeys(function ($q) {
                $slug = $this->slugFromLink((string)$q->leetcode_url);
                return $slug !== '' ? [$slug => $q] : [];
            });

        $fetcher = $overrideFetch !== null ? fn () => $overrideFetch : null;

        return $this->processStudent($profile, $tracker, $settings, [
            'mode' => $mode,
            'today' => $today,
            'now' => $now,
            'beforeStart' => $today < $startDate,
            'startEpoch' => Carbon::parse($startDate . ' 00:00:00', self::TZ)->timestamp,
            'postedBySlug' => $postedBySlug,
        ], $fetcher);
    }

    public function launchProgram(string $startDate, ?int $weeklyTarget = null, ?int $abnormalJump = null): array
    {
        $settings = CodingTrackerSetting::current();
        DB::transaction(function () use ($settings, $startDate, $weeklyTarget, $abnormalJump): void {
            $settings->update([
                'start_date' => $startDate,
                'weekly_target' => $weeklyTarget ?? $settings->weekly_target,
                'abnormal_jump' => $abnormalJump ?? $settings->abnormal_jump,
            ]);

            CodingDailyLog::query()->delete();
            CodingWeeklyReport::query()->delete();
            CodingAbnormalActivity::query()->delete();
            StudentCodingSolve::query()->delete();

            StudentCodingTracker::query()->update([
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
                'posted_done' => 0,
                'last_solved_on' => null,
                'tracking_status' => 'PENDING_CHECK',
            ]);

            StudentProfile::query()->each(function (StudentProfile $p): void {
                $stats = $p->coding_stats ?? [];
                $p->update([
                    'coding_stats' => array_merge($stats, [
                        'totalSolved' => 0,
                        'easySolved' => 0,
                        'mediumSolved' => 0,
                        'hardSolved' => 0,
                    ]),
                ]);
            });
        });

        return $this->runPass('manual');
    }

    private function reconcileDuplicates(): void
    {
        $profiles = StudentProfile::with('codingTracker')
            ->orderBy('id')
            ->get()
            ->sortBy(fn ($p) => [
                ($p->codingTracker?->tracking_status === 'OK') ? 0 : 1,
                $p->id,
            ]);

        $seen = [];
        foreach ($profiles as $profile) {
            $handle = strtolower(trim((string)$profile->leetcode_username));
            $tracker = $profile->codingTracker ?? StudentCodingTracker::firstOrCreate(
                ['student_profile_id' => $profile->id],
                ['tracking_status' => $handle === '' ? 'NO_USERNAME_GIVEN' : 'PENDING_CHECK']
            );

            if ($handle === '') {
                $tracker->update(['tracking_status' => 'NO_USERNAME_GIVEN', 'status_detail' => null]);
                continue;
            }

            if (isset($seen[$handle])) {
                $tracker->update([
                    'tracking_status' => 'DUPLICATE_USERNAME',
                    'status_detail' => "Duplicate username (also {$seen[$handle]})",
                ]);
            } else {
                $seen[$handle] = $profile->reg_number;
                if ($tracker->tracking_status === 'DUPLICATE_USERNAME') {
                    $tracker->update(['tracking_status' => 'PENDING_CHECK', 'status_detail' => null]);
                }
            }
        }
    }

    private function processStudent(
        StudentProfile $profile,
        StudentCodingTracker $tracker,
        CodingTrackerSetting $settings,
        array $ctx,
        ?callable $remoteFetcher = null
    ): array {
        $handle = trim((string)$profile->leetcode_username);
        if ($handle === '') {
            $tracker->update(['tracking_status' => 'NO_USERNAME_GIVEN', 'status_detail' => 'No LeetCode username registered']);
            return ['newSolves' => 0, 'abnormal' => false];
        }
        if ($tracker->tracking_status === 'DUPLICATE_USERNAME') {
            return ['newSolves' => 0, 'abnormal' => false];
        }

        $r = $remoteFetcher ? $remoteFetcher($handle, $profile) : $this->fetchStudent($handle);
        if (($r['state'] ?? '') === 'not_found') {
            $tracker->update([
                'tracking_status' => 'USERNAME_NOT_FOUND',
                'status_detail' => $r['detail'] ?? 'Profile not found',
                'last_checked_at' => $ctx['now'],
            ]);
            return ['newSolves' => 0, 'abnormal' => false];
        }
        if (($r['state'] ?? '') !== 'ok') {
            $tracker->update([
                'tracking_status' => 'FETCH_FAILED',
                'status_detail' => $r['detail'] ?? 'Fetch failed - will retry',
            ]);
            return ['newSolves' => 0, 'abnormal' => false];
        }

        $prevCheckedAt = $tracker->last_checked_at;
        $prevTotal = $tracker->cur_easy !== null
            ? ($tracker->cur_easy + $tracker->cur_medium + $tracker->cur_hard)
            : null;
        $prev = [$tracker->cur_easy ?? 0, $tracker->cur_medium ?? 0, $tracker->cur_hard ?? 0];

        $easy = (int)($r['easy'] ?? 0);
        $medium = (int)($r['medium'] ?? 0);
        $hard = (int)($r['hard'] ?? 0);
        $curTotal = $easy + $medium + $hard;

        $baseE = $tracker->base_easy;
        $baseM = $tracker->base_medium;
        $baseH = $tracker->base_hard;
        $wkE = $tracker->wk_easy;
        $wkM = $tracker->wk_medium;
        $wkH = $tracker->wk_hard;

        if ($ctx['beforeStart'] || $baseE === null) {
            $baseE = $easy;
            $baseM = $medium;
            $baseH = $hard;
            $wkE = $easy;
            $wkM = $medium;
            $wkH = $hard;
        }

        $lastSolvedOn = $tracker->last_solved_on;
        if (!$ctx['beforeStart'] && $prevTotal !== null && $curTotal > $prevTotal) {
            $lastSolvedOn = $ctx['today'];
        }

        $abnormal = false;
        if (!$ctx['beforeStart'] && $prevTotal !== null && ($curTotal - $prevTotal) >= $settings->abnormal_jump) {
            CodingAbnormalActivity::create([
                'detected_date' => $ctx['today'],
                'student_profile_id' => $profile->id,
                'jump_count' => $curTotal - $prevTotal,
                'easy_delta' => $easy - $prev[0],
                'medium_delta' => $medium - $prev[1],
                'hard_delta' => $hard - $prev[2],
                'previous_checked_at' => $prevCheckedAt,
            ]);
            $abnormal = true;
        }

        $sinceE = max(0, $easy - (int)$baseE);
        $sinceM = max(0, $medium - (int)$baseM);
        $sinceH = max(0, $hard - (int)$baseH);
        $sinceTotal = $sinceE + $sinceM + $sinceH;
        $wkTotal = (int)$wkE + (int)$wkM + (int)$wkH;
        $weekSolved = max(0, $curTotal - $wkTotal);

        $newSolves = 0;
        $existingSlugs = StudentCodingSolve::where('student_profile_id', $profile->id)
            ->pluck('problem_slug')
            ->filter()
            ->map(fn ($s) => strtolower($s))
            ->all();
        $existingTitles = StudentCodingSolve::where('student_profile_id', $profile->id)
            ->pluck('title')
            ->map(fn ($t) => strtolower($t))
            ->all();

        foreach (array_reverse($r['recent'] ?? []) as $item) {
            $slug = strtolower(trim((string)($item['slug'] ?? '')));
            $ts = (int)($item['ts'] ?? 0);
            if ($slug === '' || ($ts > 0 && $ts < $ctx['startEpoch'])) {
                continue;
            }
            if (in_array($slug, $existingSlugs, true)) {
                continue;
            }

            /** @var CodingQuestion|null $postedQ */
            $postedQ = $ctx['postedBySlug']->get($slug);
            $meta = (!$postedQ && empty($item['difficulty'])) ? $this->fetchQuestion($slug) : null;

            $title = $postedQ?->title
                ?? ($meta['title'] ?? null)
                ?? trim((string)($item['title'] ?? str_replace('-', ' ', ucfirst($slug))));

            if (in_array(strtolower($title), $existingTitles, true)) {
                continue;
            }

            $difficulty = $postedQ?->difficulty
                ?? ($meta['difficulty'] ?? ($item['difficulty'] ?? 'Medium'));
            $topics = $postedQ?->topics
                ?? ($meta['topics'] ?? ($item['topics'] ?? [self::TOPIC_OTHER]));
            $lcTags = $meta['tags'] ?? ($item['tags'] ?? []);

            StudentCodingSolve::create([
                'student_profile_id' => $profile->id,
                'coding_question_id' => $postedQ?->id,
                'title' => $title,
                'problem_slug' => $slug,
                'leetcode_url' => "https://leetcode.com/problems/{$slug}/",
                'difficulty' => $difficulty,
                'topics' => $topics,
                'leetcode_tags' => $lcTags,
                'solved_at' => $ts > 0 ? Carbon::createFromTimestamp($ts, self::TZ) : $ctx['now'],
            ]);

            $existingSlugs[] = $slug;
            $existingTitles[] = strtolower($title);
            $newSolves++;
        }

        $postedDone = StudentCodingSolve::where('student_profile_id', $profile->id)
            ->whereNotNull('coding_question_id')
            ->count();

        $tracker->update([
            'tracking_status' => 'OK',
            'status_detail' => null,
            'cur_easy' => $easy,
            'cur_medium' => $medium,
            'cur_hard' => $hard,
            'base_easy' => $baseE,
            'base_medium' => $baseM,
            'base_hard' => $baseH,
            'wk_easy' => $wkE,
            'wk_medium' => $wkM,
            'wk_hard' => $wkH,
            'since_start_easy' => $sinceE,
            'since_start_medium' => $sinceM,
            'since_start_hard' => $sinceH,
            'since_start_total' => $sinceTotal,
            'solved_this_week' => $weekSolved,
            'posted_done' => $postedDone,
            'last_solved_on' => $lastSolvedOn,
            'last_checked_at' => $ctx['now'],
        ]);

        $profile->update([
            'coding_stats' => array_merge($profile->coding_stats ?? [], [
                'leetcodeTotal' => $curTotal,
                'leetcodeEasy' => $easy,
                'leetcodeMedium' => $medium,
                'leetcodeHard' => $hard,
                'trackingStatus' => 'OK',
                'lastLiveSyncAt' => $ctx['now']->toIso8601String(),
            ]),
        ]);

        if ($ctx['mode'] === 'nightly' && !$ctx['beforeStart']) {
            CodingDailyLog::updateOrCreate(
                ['log_date' => $ctx['today'], 'student_profile_id' => $profile->id],
                ['easy' => $easy, 'medium' => $medium, 'hard' => $hard, 'total' => $curTotal]
            );
        }

        return ['newSolves' => $newSolves, 'abnormal' => $abnormal];
    }

    public function recordWeeklySnapshot(string $weekEnding, int $weekNumber, CodingTrackerSetting $settings): void
    {
        $trackers = StudentCodingTracker::with('studentProfile')->get();
        foreach ($trackers as $tracker) {
            $tracked = $tracker->tracking_status === 'OK' && $tracker->cur_easy !== null && $tracker->wk_easy !== null;
            if (!$tracked) {
                CodingWeeklyReport::updateOrCreate(
                    ['week_ending' => $weekEnding, 'student_profile_id' => $tracker->student_profile_id],
                    [
                        'week_number' => $weekNumber,
                        'easy' => 0,
                        'medium' => 0,
                        'hard' => 0,
                        'solved_this_week' => 0,
                        'total_since_start' => $tracker->since_start_total,
                        'posted_done' => $tracker->posted_done,
                        'target_met' => false,
                        'flag' => 'Not tracked: ' . $tracker->tracking_status,
                    ]
                );
                continue;
            }

            $e = max(0, (int)$tracker->cur_easy - (int)$tracker->wk_easy);
            $m = max(0, (int)$tracker->cur_medium - (int)$tracker->wk_medium);
            $h = max(0, (int)$tracker->cur_hard - (int)$tracker->wk_hard);
            $week = $e + $m + $h;
            $targetMet = $week >= $settings->weekly_target;

            CodingWeeklyReport::updateOrCreate(
                ['week_ending' => $weekEnding, 'student_profile_id' => $tracker->student_profile_id],
                [
                    'week_number' => $weekNumber,
                    'easy' => $e,
                    'medium' => $m,
                    'hard' => $h,
                    'solved_this_week' => $week,
                    'total_since_start' => $tracker->since_start_total,
                    'posted_done' => $tracker->posted_done,
                    'target_met' => $targetMet,
                    'flag' => $targetMet ? '' : "Below target ({$settings->weekly_target})",
                ]
            );

            $tracker->update([
                'wk_easy' => $tracker->cur_easy,
                'wk_medium' => $tracker->cur_medium,
                'wk_hard' => $tracker->cur_hard,
                'solved_this_week' => 0,
            ]);
        }
    }
}
