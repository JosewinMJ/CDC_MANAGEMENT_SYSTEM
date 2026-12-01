<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\AcademicCorrection;
use App\Models\Application;
use App\Models\AuditLog;
use App\Models\Company;
use App\Models\DataSyncLog;
use App\Models\FacultyProfile;
use App\Models\Internship;
use App\Models\JobRole;
use App\Models\Notice;
use App\Models\StudentDocument;
use App\Models\StudentProfile;
use App\Models\User;
use App\Services\AuditService;
use App\Services\EligibilityService;
use App\Services\SpreadsheetService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;

class AdminPortalController extends Controller
{
    public function dashboard(Request $request): JsonResponse
    {
        $year = trim((string)$request->query('academic_year', ''));
        $stuQuery = StudentProfile::query()->when($year !== '' && $year !== 'ALL', fn ($q) => $q->where('academic_year', $year));
        $appQuery = Application::query()->when($year !== '' && $year !== 'ALL', fn ($q) => $q->where('academic_year', $year));
        $intQuery = Internship::query()->when($year !== '' && $year !== 'ALL', fn ($q) => $q->where('academic_year', $year));
        $compQuery = Company::query()->when($year !== '' && $year !== 'ALL', fn ($q) => $q->where('academic_year', $year));

        $totalStudents = (clone $stuQuery)->count();
        $placedStudents = (clone $stuQuery)->where('placement_status', 'placed')->count();
        $shortlisted = (clone $stuQuery)->where('placement_status', 'shortlisted')->count();
        $avgLpa = round((float)((clone $stuQuery)->where('package_lpa', '>', 0)->avg('package_lpa') ?? 0), 2);
        $maxLpa = round((float)((clone $stuQuery)->max('package_lpa') ?? 0), 2);

        $incompleteProfiles = (clone $stuQuery)
            ->where(fn ($q) => $q->where('verification_status', '!=', 'VERIFIED')
                ->orWhereDoesntHave('documents', fn ($d) => $d->where('category', 'Resume')))
            ->count();

        $deptStats = (clone $stuQuery)->select('branch', DB::raw('COUNT(*) as total'), DB::raw("SUM(CASE WHEN placement_status='placed' THEN 1 ELSE 0 END) as placed"))
            ->groupBy('branch')
            ->orderByDesc('total')
            ->get();

        return response()->json([
            'kpis' => [
                'totalStudents' => $totalStudents,
                'placedStudents' => $placedStudents,
                'shortlistedStudents' => $shortlisted,
                'placementRate' => $totalStudents > 0 ? round(($placedStudents / $totalStudents) * 100, 1) : 0,
                'avgLpa' => $avgLpa,
                'maxLpa' => $maxLpa,
                'totalFaculty' => FacultyProfile::count(),
                'totalCompanies' => (clone $compQuery)->count(),
                'upcomingDrives' => (clone $compQuery)->whereDate('application_deadline', '>=', now()->toDateString())->count(),
                'totalApplications' => (clone $appQuery)->count(),
                'pendingCorrections' => AcademicCorrection::where('status', 'PENDING')->count(),
                'pendingInternships' => (clone $intQuery)->whereIn('status', ['PENDING_GUIDE_REVIEW', 'PENDING_CDC_APPROVAL'])->count(),
                'pendingDocuments' => StudentDocument::where('verification_status', 'PENDING_VERIFICATION')->count(),
                'incompleteProfiles' => $incompleteProfiles,
                'completedInternships' => (clone $intQuery)->where('status', 'COMPLETED')->count(),
                'ppoConversions' => (clone $intQuery)->where('ppo_converted', true)->count(),
            ],
            'departmentBreakdown' => $deptStats,
            'recentAudits' => AuditLog::latest()->limit(10)->get(),
            'recentSyncs' => DataSyncLog::latest()->limit(8)->get(),
            'academicYears' => ['ALL', '2024-2025', '2025-2026', '2026-2027'],
        ]);
    }

    public function students(Request $request): JsonResponse
    {
        $q = trim((string)$request->query('q', ''));
        $branch = trim((string)$request->query('branch', ''));
        $year = trim((string)$request->query('academic_year', ''));
        $guideId = trim((string)$request->query('guide_id', ''));

        $students = StudentProfile::with([
            'user:id,name,email,phone,department,is_active',
            'assignedGuide:id,name,email',
            'documents:id,student_profile_id,name,category,verification_status,file_url',
        ])
            ->when($q !== '', function ($query) use ($q) {
                $query->where(function ($sub) use ($q) {
                    $sub->where('reg_number', 'like', "%{$q}%")
                        ->orWhere('branch', 'like', "%{$q}%")
                        ->orWhereHas('user', fn ($u) => $u->where('name', 'like', "%{$q}%")->orWhere('email', 'like', "%{$q}%"));
                });
            })
            ->when($branch !== '' && $branch !== 'ALL', fn ($query) => $query->where('branch', strtoupper($branch)))
            ->when($year !== '' && $year !== 'ALL', fn ($query) => $query->where('academic_year', $year))
            ->when($guideId !== '', fn ($query) => $query->where('assigned_guide_id', $guideId))
            ->orderBy('branch')
            ->orderBy('reg_number')
            ->get();

        return response()->json($students);
    }

    public function storeStudent(Request $request): JsonResponse
    {
        $data = $request->validate([
            'reg_number' => ['required', 'string', 'max:40', 'unique:student_profiles,reg_number'],
            'name' => ['required', 'string', 'max:120'],
            'email' => ['required', 'email', 'unique:users,email'],
            'phone' => ['nullable', 'string', 'max:30'],
            'branch' => ['required', 'string', 'max:40'],
            'degree' => ['nullable', 'string', 'max:60'],
            'graduation_year' => ['integer'],
            'current_cgpa' => ['numeric', 'min:0', 'max:10'],
            'active_backlogs' => ['integer', 'min:0'],
            'placement_status' => ['in:unplaced,shortlisted,placed,opted_out'],
            'placed_company' => ['nullable', 'string', 'max:150'],
            'package_lpa' => ['nullable', 'numeric'],
            'assigned_guide_id' => ['nullable', 'exists:users,id'],
            'password' => ['nullable', 'string', 'min:8'],
        ]);

        $profile = DB::transaction(function () use ($data) {
            $user = User::create([
                'name' => $data['name'],
                'email' => $data['email'],
                'password' => Hash::make($data['password'] ?? 'Portal@1234'),
                'role' => 'STUDENT',
                'phone' => $data['phone'] ?? null,
                'department' => strtoupper($data['branch']),
                'must_change_password' => empty($data['password']),
            ]);
            return StudentProfile::create([
                'user_id' => $user->id,
                'reg_number' => $data['reg_number'],
                'branch' => strtoupper($data['branch']),
                'degree' => $data['degree'] ?? 'B.Tech',
                'graduation_year' => $data['graduation_year'] ?? 2027,
                'current_cgpa' => $data['current_cgpa'] ?? 0,
                'active_backlogs' => $data['active_backlogs'] ?? 0,
                'verification_status' => 'VERIFIED',
                'placement_status' => $data['placement_status'] ?? 'unplaced',
                'placed_company' => $data['placed_company'] ?? null,
                'package_lpa' => $data['package_lpa'] ?? null,
                'assigned_guide_id' => $data['assigned_guide_id'] ?? null,
            ]);
        });

        AuditService::log('ADMIN_CREATED_STUDENT', 'StudentProfile', (string)$profile->id, "Created {$profile->reg_number}", null, $request);
        return response()->json($profile->load(['user', 'assignedGuide']), 201);
    }

    public function updateStudent(Request $request, int $id): JsonResponse
    {
        $profile = StudentProfile::with('user')->findOrFail($id);
        $data = $request->validate([
            'name' => ['sometimes', 'string', 'max:120'],
            'phone' => ['nullable', 'string', 'max:30'],
            'branch' => ['sometimes', 'string', 'max:40'],
            'current_cgpa' => ['sometimes', 'numeric', 'min:0', 'max:10'],
            'active_backlogs' => ['sometimes', 'integer', 'min:0'],
            'verification_status' => ['sometimes', 'in:NOT_UPLOADED,PENDING_VERIFICATION,VERIFIED,REJECTED'],
            'placement_status' => ['sometimes', 'in:unplaced,shortlisted,placed,opted_out'],
            'placed_company' => ['nullable', 'string', 'max:150'],
            'package_lpa' => ['nullable', 'numeric'],
            'assigned_guide_id' => ['nullable', 'exists:users,id'],
        ]);

        if (isset($data['name']) || array_key_exists('phone', $data) || isset($data['branch'])) {
            $profile->user->update([
                'name' => $data['name'] ?? $profile->user->name,
                'phone' => array_key_exists('phone', $data) ? $data['phone'] : $profile->user->phone,
                'department' => isset($data['branch']) ? strtoupper($data['branch']) : $profile->user->department,
            ]);
        }

        $profile->update(collect($data)->except(['name', 'phone'])->toArray());
        if (($data['verification_status'] ?? '') === 'VERIFIED') {
            $profile->update(['verified_by' => $request->user()->name, 'verified_at' => now()]);
        }

        AuditService::log('ADMIN_UPDATED_STUDENT', 'StudentProfile', (string)$profile->id, "Updated {$profile->reg_number}", null, $request);
        return response()->json($profile->fresh(['user', 'assignedGuide']));
    }

    public function deleteStudent(Request $request, int $id): JsonResponse
    {
        $profile = StudentProfile::findOrFail($id);
        $reg = $profile->reg_number;
        $profile->delete();
        AuditService::log('ADMIN_SOFT_DELETED_STUDENT', 'StudentProfile', (string)$id, "Archived {$reg}", null, $request);
        return response()->json(['message' => "Student {$reg} archived."]);
    }

    public function faculty(): JsonResponse
    {
        $list = FacultyProfile::with([
            'user:id,name,email,phone,department,is_active',
            'user.mentoredStudents:id,assigned_guide_id,reg_number,branch,placement_status',
            'user.mentoredStudents.user:id,name',
        ])->orderBy('employee_id')->get();
        return response()->json($list);
    }

    public function updateFaculty(Request $request, int $id): JsonResponse
    {
        $fac = FacultyProfile::with('user')->findOrFail($id);
        $data = $request->validate([
            'designation' => ['sometimes', 'string', 'max:100'],
            'coordinator_role' => ['sometimes', 'in:tpo_head,dept_coordinator,placement_faculty,faculty_guide,trainer'],
            'assigned_batches' => ['nullable', 'string', 'max:120'],
            'can_manage_drives' => ['sometimes', 'boolean'],
            'can_verify_students' => ['sometimes', 'boolean'],
            'portal_active' => ['sometimes', 'boolean'],
        ]);
        $fac->update($data);
        if (array_key_exists('portal_active', $data)) {
            $fac->user->update(['is_active' => $data['portal_active']]);
        }
        AuditService::log('ADMIN_UPDATED_FACULTY', 'FacultyProfile', (string)$fac->id, "Updated permissions for {$fac->employee_id}", null, $request);
        return response()->json($fac->fresh('user'));
    }

    public function storeFaculty(Request $request): JsonResponse
    {
        $data = $request->validate([
            'employee_id' => ['required', 'string', 'max:40', 'unique:faculty_profiles,employee_id'],
            'name' => ['required', 'string', 'max:120'],
            'email' => ['required', 'email', 'unique:users,email'],
            'phone' => ['nullable', 'string', 'max:30'],
            'department' => ['required', 'string', 'max:80'],
            'designation' => ['nullable', 'string', 'max:100'],
            'coordinator_role' => ['in:tpo_head,dept_coordinator,placement_faculty,faculty_guide,trainer'],
            'assigned_batches' => ['nullable', 'string', 'max:120'],
            'can_manage_drives' => ['boolean'],
        ]);

        $fac = DB::transaction(function () use ($data) {
            $user = User::create([
                'name' => $data['name'],
                'email' => $data['email'],
                'password' => Hash::make('Portal@1234'),
                'role' => 'GUIDE',
                'phone' => $data['phone'] ?? null,
                'department' => strtoupper($data['department']),
                'must_change_password' => true,
            ]);
            return FacultyProfile::create([
                'user_id' => $user->id,
                'employee_id' => $data['employee_id'],
                'designation' => $data['designation'] ?? 'Assistant Professor',
                'coordinator_role' => $data['coordinator_role'] ?? 'faculty_guide',
                'assigned_batches' => $data['assigned_batches'] ?? '2027',
                'can_manage_drives' => $data['can_manage_drives'] ?? false,
            ]);
        });

        AuditService::log('ADMIN_CREATED_FACULTY', 'FacultyProfile', (string)$fac->id, "Added {$fac->employee_id}", null, $request);
        return response()->json($fac->load('user'), 201);
    }

    public function storeCompany(Request $request): JsonResponse
    {
        $data = $request->validate([
            'name' => ['required', 'string', 'max:160'],
            'industry' => ['required', 'string', 'max:100'],
            'tier' => ['in:super_dream,dream,core,startup,mass'],
            'description' => ['nullable', 'string', 'max:2000'],
            'website' => ['nullable', 'string', 'max:255'],
            'location' => ['nullable', 'string', 'max:120'],
            'hr_name' => ['nullable', 'string', 'max:120'],
            'hr_email' => ['nullable', 'email'],
            'application_deadline' => ['required', 'date'],
            'academic_year' => ['nullable', 'string', 'max:20'],
            'role_title' => ['required', 'string', 'max:140'],
            'job_type' => ['in:Full-time,Internship,Internship + Full-time'],
            'package_lpa' => ['required', 'numeric', 'min:0'],
            'stipend' => ['nullable', 'string', 'max:60'],
            'bond_period' => ['nullable', 'string', 'max:60'],
            'min_cgpa' => ['numeric', 'min:0', 'max:10'],
            'min_tenth' => ['numeric', 'min:0', 'max:100'],
            'min_twelfth' => ['numeric', 'min:0', 'max:100'],
            'max_backlogs' => ['integer', 'min:0'],
            'max_historical_backlogs' => ['integer', 'min:0'],
            'min_coding_solved' => ['integer', 'min:0'],
            'allowed_branches' => ['array'],
            'allowed_degrees' => ['array'],
        ]);

        $company = DB::transaction(function () use ($data) {
            $branches = $data['allowed_branches'] ?? ['CSE', 'IT'];
            $comp = Company::create([
                'slug_code' => 'comp-' . Str::slug($data['name']) . '-' . rand(100, 999),
                'name' => $data['name'],
                'industry' => $data['industry'],
                'tier' => $data['tier'] ?? 'core',
                'description' => $data['description'] ?? null,
                'website' => $data['website'] ?? null,
                'location' => $data['location'] ?? 'Bengaluru',
                'hr_name' => $data['hr_name'] ?? null,
                'hr_email' => $data['hr_email'] ?? null,
                'application_deadline' => $data['application_deadline'],
                'departments' => $branches,
                'academic_year' => $data['academic_year'] ?? '2026-2027',
            ]);

            JobRole::create([
                'company_id' => $comp->id,
                'role_code' => 'role-' . Str::slug($data['name']) . '-' . rand(100, 999),
                'role_title' => $data['role_title'],
                'job_type' => $data['job_type'] ?? 'Full-time',
                'package_ctc' => $data['package_lpa'] . ' LPA',
                'package_lpa' => $data['package_lpa'],
                'stipend' => $data['stipend'] ?? null,
                'bond_period' => $data['bond_period'] ?? null,
                'work_location' => $data['location'] ?? 'Bengaluru',
                'eligibility_criteria' => [
                    'minCgpa' => $data['min_cgpa'] ?? 7.0,
                    'minTenthMarks' => $data['min_tenth'] ?? 60,
                    'minTwelfthMarks' => $data['min_twelfth'] ?? 60,
                    'maxActiveBacklogs' => $data['max_backlogs'] ?? 0,
                    'maxHistoricalBacklogs' => $data['max_historical_backlogs'] ?? 2,
                    'minCodingProblemsSolved' => $data['min_coding_solved'] ?? 0,
                    'allowedBranches' => $branches,
                    'allowedDegrees' => $data['allowed_degrees'] ?? ['B.Tech'],
                    'allowedGraduationYears' => [2027],
                ],
            ]);

            return $comp;
        });

        AuditService::log('ADMIN_CREATED_COMPANY_DRIVE', 'Company', (string)$company->id, "Published {$company->name}", null, $request);
        return response()->json($company->load('roles'), 201);
    }

    public function updateCompany(Request $request, int $id): JsonResponse
    {
        $company = Company::findOrFail($id);
        $data = $request->validate([
            'name' => ['sometimes', 'string', 'max:160'],
            'industry' => ['sometimes', 'string', 'max:100'],
            'tier' => ['sometimes', 'in:super_dream,dream,core,startup,mass'],
            'location' => ['nullable', 'string', 'max:120'],
            'application_deadline' => ['sometimes', 'date'],
            'description' => ['nullable', 'string', 'max:2000'],
            'departments' => ['sometimes', 'array'],
            'is_verified' => ['sometimes', 'boolean'],
        ]);
        $company->update($data);
        AuditService::log('ADMIN_UPDATED_COMPANY', 'Company', (string)$company->id, "Updated {$company->name}", null, $request);
        return response()->json($company->fresh('roles'));
    }

    public function addCompanyRole(Request $request, int $id): JsonResponse
    {
        $company = Company::findOrFail($id);
        $data = $request->validate([
            'role_title' => ['required', 'string', 'max:140'],
            'job_type' => ['in:Full-time,Internship,Internship + Full-time'],
            'package_lpa' => ['required', 'numeric', 'min:0'],
            'stipend' => ['nullable', 'string', 'max:60'],
            'work_location' => ['nullable', 'string', 'max:120'],
            'bond_period' => ['nullable', 'string', 'max:60'],
            'min_cgpa' => ['numeric', 'min:0', 'max:10'],
            'max_backlogs' => ['integer', 'min:0'],
            'allowed_branches' => ['array'],
        ]);
        $role = JobRole::create([
            'company_id' => $company->id,
            'role_code' => 'role-' . Str::slug($company->name) . '-' . rand(100, 999),
            'role_title' => $data['role_title'],
            'job_type' => $data['job_type'] ?? 'Full-time',
            'package_ctc' => $data['package_lpa'] . ' LPA',
            'package_lpa' => $data['package_lpa'],
            'stipend' => $data['stipend'] ?? null,
            'bond_period' => $data['bond_period'] ?? null,
            'work_location' => $data['work_location'] ?? ($company->location ?? 'Bengaluru'),
            'eligibility_criteria' => [
                'minCgpa' => $data['min_cgpa'] ?? 7.0,
                'minTenthMarks' => 60,
                'minTwelfthMarks' => 60,
                'maxActiveBacklogs' => $data['max_backlogs'] ?? 0,
                'allowedBranches' => $data['allowed_branches'] ?? ($company->departments ?? ['CSE', 'IT']),
            ],
        ]);
        AuditService::log('ADMIN_ADDED_JOB_ROLE', 'JobRole', (string)$role->id, "{$company->name}: {$role->role_title}", null, $request);
        return response()->json($role, 201);
    }

    public function updateJobRole(Request $request, int $id): JsonResponse
    {
        $role = JobRole::findOrFail($id);
        $data = $request->validate([
            'status' => ['sometimes', 'in:open,upcoming,closed,completed'],
            'package_lpa' => ['sometimes', 'numeric', 'min:0'],
            'stipend' => ['nullable', 'string', 'max:60'],
        ]);
        if (isset($data['package_lpa'])) {
            $data['package_ctc'] = $data['package_lpa'] . ' LPA';
        }
        $role->update($data);
        AuditService::log('ADMIN_UPDATED_JOB_ROLE', 'JobRole', (string)$role->id, "Role status/terms updated", null, $request);
        return response()->json($role->fresh());
    }

    public function companyEligibilitySummary(int $id): JsonResponse
    {
        $company = Company::with('roles')->findOrFail($id);
        $students = StudentProfile::with('user:id,name,email')->orderBy('reg_number')->get();
        $role = $company->roles->first();
        if (!$role) {
            return response()->json(['company' => $company->name, 'summary' => []]);
        }
        $rows = $students->map(function ($s) use ($role) {
            $eval = EligibilityService::evaluate($s, $role);
            return [
                'studentId' => $s->id,
                'regNumber' => $s->reg_number,
                'name' => $s->user?->name ?? 'Student',
                'branch' => $s->branch,
                'cgpa' => $s->current_cgpa,
                'status' => $eval['overallStatus'],
                'reason' => $eval['summaryReason'],
            ];
        });
        return response()->json(['company' => $company->name, 'role' => $role->role_title, 'summary' => $rows]);
    }

    public function markInternshipPpo(Request $request, int $id): JsonResponse
    {
        $data = $request->validate(['ppo_converted' => ['required', 'boolean']]);
        $internship = Internship::findOrFail($id);
        $internship->update(['ppo_converted' => $data['ppo_converted']]);
        AuditService::log('ADMIN_UPDATED_PPO_STATUS', 'Internship', (string)$id, 'PPO converted: ' . ($data['ppo_converted'] ? 'Yes' : 'No'), null, $request);
        return response()->json($internship);
    }

    public function applications(): JsonResponse
    {
        return response()->json(Application::with(['studentProfile.user:id,name,email', 'company:id,name', 'jobRole:id,role_title,package_ctc,package_lpa'])->latest()->get());
    }

    public function advanceApplicationStage(Request $request, int $id): JsonResponse
    {
        $data = $request->validate([
            'status' => ['required', 'in:APPLIED,ASSESSMENT_SCHEDULED,SHORTLISTED,INTERVIEW_SCHEDULED,SELECTED,NOT_SELECTED,WAITLISTED'],
            'remarks' => ['nullable', 'string', 'max:255'],
        ]);

        $app = Application::with(['company', 'jobRole', 'studentProfile'])->findOrFail($id);
        $timeline = $app->timeline ?? [];
        $timeline[] = [
            'stage' => $data['status'],
            'date' => now()->toIso8601String(),
            'completed' => true,
            'remarks' => $data['remarks'] ?? null,
        ];
        $app->update(['status' => $data['status'], 'remarks' => $data['remarks'] ?? null, 'timeline' => $timeline]);

        if ($data['status'] === 'SELECTED') {
            $app->studentProfile->update([
                'placement_status' => 'placed',
                'placed_company' => $app->company->name,
                'package_lpa' => $app->jobRole->package_lpa,
            ]);
        } elseif ($data['status'] === 'SHORTLISTED' && $app->studentProfile->placement_status === 'unplaced') {
            $app->studentProfile->update(['placement_status' => 'shortlisted']);
        }

        AuditService::log('ADMIN_ADVANCED_APPLICATION', 'Application', (string)$app->id, "Moved to {$data['status']}", $data['remarks'] ?? null, $request);
        return response()->json($app->fresh(['studentProfile.user:id,name,email', 'company:id,name', 'jobRole:id,role_title,package_ctc']));
    }

    public function corrections(): JsonResponse
    {
        return response()->json(AcademicCorrection::with('studentProfile.user:id,name,email')->latest()->get());
    }

    public function reviewCorrection(Request $request, int $id): JsonResponse
    {
        $data = $request->validate([
            'status' => ['required', 'in:APPROVED,REJECTED'],
            'remarks' => ['nullable', 'string', 'max:500'],
        ]);

        $ticket = AcademicCorrection::with('studentProfile')->findOrFail($id);
        $ticket->update([
            'status' => $data['status'],
            'reviewed_by' => $request->user()->name,
            'reviewed_at' => now(),
            'remarks' => $data['remarks'] ?? null,
        ]);

        if ($data['status'] === 'APPROVED' && in_array($ticket->field, ['currentCgpa', 'tenthPercentage', 'twelfthPercentage', 'activeBacklogs'], true)) {
            $col = match ($ticket->field) {
                'currentCgpa' => 'current_cgpa',
                'tenthPercentage' => 'tenth_percentage',
                'twelfthPercentage' => 'twelfth_percentage',
                'activeBacklogs' => 'active_backlogs',
            };
            $ticket->studentProfile->update([$col => (float)$ticket->requested_value]);
        }

        AuditService::log("CORRECTION_{$data['status']}", 'AcademicCorrection', (string)$ticket->id, "{$ticket->field} -> {$ticket->requested_value}", $data['remarks'] ?? null, $request);
        return response()->json($ticket->fresh('studentProfile.user:id,name,email'));
    }

    public function notices(): JsonResponse
    {
        $list = Notice::latest()->get()->map(function ($n) {
            $n->read_count = count($n->read_by_student_ids ?? []);
            return $n;
        });
        return response()->json($list);
    }

    public function publishNotice(Request $request): JsonResponse
    {
        $data = $request->validate([
            'title' => ['required', 'string', 'max:200'],
            'content' => ['required', 'string'],
            'category' => ['string', 'max:40'],
            'priority' => ['in:Normal,High,Urgent'],
            'target_portal' => ['in:all,student,guide'],
            'target_branches' => ['nullable', 'array'],
            'target_academic_year' => ['nullable', 'string', 'max:20'],
            'target_student_profile_id' => ['nullable', 'integer'],
            'expiry_date' => ['nullable', 'date'],
            'attachment_name' => ['nullable', 'string', 'max:255'],
        ]);

        $notice = Notice::create([
            'title' => $data['title'],
            'content' => $data['content'],
            'publisher_name' => $request->user()->name,
            'publisher_role' => 'CDC Administrator',
            'category' => $data['category'] ?? 'General',
            'priority' => $data['priority'] ?? 'Normal',
            'is_important' => ($data['priority'] ?? 'Normal') !== 'Normal',
            'target_portal' => $data['target_portal'] ?? 'all',
            'target_branches' => $data['target_branches'] ?? null,
            'target_academic_year' => $data['target_academic_year'] ?? null,
            'target_student_profile_id' => $data['target_student_profile_id'] ?? null,
            'expiry_date' => $data['expiry_date'] ?? null,
            'attachment_name' => $data['attachment_name'] ?? null,
            'read_by_student_ids' => [],
        ]);

        AuditService::log('ADMIN_PUBLISHED_NOTICE', 'Notice', (string)$notice->id, $notice->title, null, $request);
        return response()->json($notice, 201);
    }

    public function importSheet(Request $request): JsonResponse
    {
        $request->validate([
            'file' => ['required', 'file', 'mimes:csv,txt,xlsx,xls'],
            'scope' => ['in:auto,students,faculty,companies'],
            'default_password' => ['nullable', 'string', 'min:6'],
        ]);

        $file = $request->file('file');
        $ext = strtolower($file->getClientOriginalExtension());
        if ($ext === 'txt') {
            $ext = 'csv';
        }
        $res = SpreadsheetService::importSheet(
            $request->input('scope', 'auto'),
            $file->getRealPath(),
            $ext,
            $request->input('default_password') ?: 'Portal@1234',
            $request->user()->email
        );

        AuditService::log('ADMIN_SHEET_IMPORT', $res['detected_scope'], null, "Inserted {$res['inserted']}, Updated {$res['updated']}", null, $request);
        return response()->json($res);
    }

    public function exportSheet(Request $request): Response
    {
        $scope = (string)$request->query('scope', 'students');
        $format = (string)$request->query('format', 'csv');
        $dataset = SpreadsheetService::getExportDataset($scope);

        if ($format === 'excel') {
            $content = SpreadsheetService::buildExcelXml($dataset['title'], $dataset['headers'], $dataset['rows']);
            $fname = $dataset['filename'] . '_' . date('Ymd_His') . '.xls';
            $mime = 'application/vnd.ms-excel; charset=UTF-8';
        } else {
            $content = SpreadsheetService::buildCsv($dataset['headers'], $dataset['rows']);
            $fname = $dataset['filename'] . '_' . date('Ymd_His') . '.csv';
            $mime = 'text/csv; charset=UTF-8';
        }

        DataSyncLog::create([
            'portal_scope' => $scope,
            'direction' => 'export',
            'format' => $format === 'excel' ? 'xls' : 'csv',
            'record_count' => count($dataset['rows']),
            'file_name' => $fname,
            'actor_email' => $request->user()->email,
            'status' => 'success',
        ]);
        AuditService::log('ADMIN_SHEET_EXPORT', $scope, null, "Exported {$fname}", null, $request);

        return response($content, 200, [
            'Content-Type' => $mime,
            'Content-Disposition' => 'attachment; filename="' . $fname . '"',
        ]);
    }

    public function auditLogs(): JsonResponse
    {
        return response()->json([
            'audits' => AuditLog::latest()->limit(60)->get(),
            'syncs' => DataSyncLog::latest()->limit(30)->get(),
        ]);
    }

    public function backupSql(Request $request): Response
    {
        $pdo = DB::connection()->getPdo();
        $isSqlite = DB::getDriverName() === 'sqlite';
        $sql = "-- CDC Industrial Laravel Database Backup\n-- Generated: " . now()->toDateTimeString() . "\n\n";

        if ($isSqlite) {
            $tables = $pdo->query("SELECT name, sql FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'")->fetchAll(\PDO::FETCH_NUM);
            foreach ($tables as [$tbl, $ddl]) {
                $sql .= "DROP TABLE IF EXISTS \"{$tbl}\";\n{$ddl};\n\n";
                foreach ($pdo->query("SELECT * FROM \"{$tbl}\"")->fetchAll(\PDO::FETCH_ASSOC) as $r) {
                    $cols = array_map(static fn ($c) => '"' . str_replace('"', '', $c) . '"', array_keys($r));
                    $vals = array_map(static fn ($v) => $v === null ? 'NULL' : $pdo->quote((string)$v), array_values($r));
                    $sql .= "INSERT INTO \"{$tbl}\" (" . implode(', ', $cols) . ") VALUES (" . implode(', ', $vals) . ");\n";
                }
                $sql .= "\n";
            }
        } else {
            $tables = $pdo->query("SHOW FULL TABLES WHERE Table_type = 'BASE TABLE'")->fetchAll(\PDO::FETCH_NUM);
            $sql .= "SET FOREIGN_KEY_CHECKS=0;\n\n";
            foreach ($tables as $t) {
                $tbl = str_replace('`', '', $t[0]);
                $create = $pdo->query("SHOW CREATE TABLE `{$tbl}`")->fetch(\PDO::FETCH_NUM);
                $sql .= "DROP TABLE IF EXISTS `{$tbl}`;\n" . $create[1] . ";\n\n";
                foreach ($pdo->query("SELECT * FROM `{$tbl}`")->fetchAll(\PDO::FETCH_ASSOC) as $r) {
                    $cols = array_map(static fn ($c) => '`' . str_replace('`', '', $c) . '`', array_keys($r));
                    $vals = array_map(static fn ($v) => $v === null ? 'NULL' : $pdo->quote((string)$v), array_values($r));
                    $sql .= "INSERT INTO `{$tbl}` (" . implode(', ', $cols) . ") VALUES (" . implode(', ', $vals) . ");\n";
                }
                $sql .= "\n";
            }
            $sql .= "SET FOREIGN_KEY_CHECKS=1;\n";
        }
        $fname = 'cdc_industrial_backup_' . date('Ymd_His') . '.sql';
        AuditService::log('ADMIN_SQL_BACKUP', 'Database', 'cdc_industrial', "Downloaded {$fname}", null, $request);

        return response($sql, 200, [
            'Content-Type' => 'application/sql; charset=UTF-8',
            'Content-Disposition' => 'attachment; filename="' . $fname . '"',
        ]);
    }
}
