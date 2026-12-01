export interface EligibilityCriteria {
  minCgpa: number;
  minTenthMarks: number;
  minTwelfthMarks: number;
  maxActiveBacklogs: number;
  maxHistoricalBacklogs: number;
  allowedBranches: string[];
  allowedDegrees: string[];
  allowedGraduationYears: number[];
  minCodingProblemsSolved?: number;
}

export interface StudentEligibilityInput {
  branch: string;
  degree: string;
  graduationYear: number;
  currentCgpa: number;
  tenthPercentage: number;
  twelfthPercentage: number;
  activeBacklogs: number;
  historicalBacklogs: number;
  verificationStatus: 'VERIFIED' | 'PENDING_VERIFICATION' | 'REJECTED';
  codingSolvedTotal: number;
}

export type EligibilityStatus = 'ELIGIBLE' | 'NOT_ELIGIBLE' | 'PENDING_VERIFICATION';

export interface CriterionEvaluation {
  label: string;
  passed: boolean;
  studentValue: string | number;
  requiredValue: string | number;
  reason?: string;
}

export interface EligibilityEvaluation {
  overallStatus: EligibilityStatus;
  summaryReason: string | null;
  criteria: Record<string, CriterionEvaluation>;
}

export function evaluateStudentEligibility(
  student: StudentEligibilityInput,
  criteria: EligibilityCriteria
): EligibilityEvaluation {
  const checks: Record<string, CriterionEvaluation> = {
    cgpa: {
      label: 'Minimum CGPA',
      passed: student.currentCgpa >= criteria.minCgpa,
      studentValue: student.currentCgpa,
      requiredValue: criteria.minCgpa,
      reason:
        student.currentCgpa < criteria.minCgpa
          ? `CGPA ${student.currentCgpa} is below the required ${criteria.minCgpa}`
          : undefined,
    },
    tenthMarks: {
      label: '10th Percentage',
      passed: student.tenthPercentage >= criteria.minTenthMarks,
      studentValue: `${student.tenthPercentage}%`,
      requiredValue: `${criteria.minTenthMarks}%`,
      reason:
        student.tenthPercentage < criteria.minTenthMarks
          ? `10th percentage ${student.tenthPercentage}% < ${criteria.minTenthMarks}%`
          : undefined,
    },
    twelfthMarks: {
      label: '12th Percentage',
      passed: student.twelfthPercentage >= criteria.minTwelfthMarks,
      studentValue: `${student.twelfthPercentage}%`,
      requiredValue: `${criteria.minTwelfthMarks}%`,
      reason:
        student.twelfthPercentage < criteria.minTwelfthMarks
          ? `12th percentage ${student.twelfthPercentage}% < ${criteria.minTwelfthMarks}%`
          : undefined,
    },
    activeBacklogs: {
      label: 'Active Backlogs',
      passed: student.activeBacklogs <= criteria.maxActiveBacklogs,
      studentValue: student.activeBacklogs,
      requiredValue: `<= ${criteria.maxActiveBacklogs}`,
      reason:
        student.activeBacklogs > criteria.maxActiveBacklogs
          ? `${student.activeBacklogs} active backlog(s) exceed maximum ${criteria.maxActiveBacklogs}`
          : undefined,
    },
    branch: {
      label: 'Eligible Branch',
      passed:
        criteria.allowedBranches.includes('ALL') ||
        criteria.allowedBranches.includes(student.branch.toUpperCase()),
      studentValue: student.branch,
      requiredValue: criteria.allowedBranches.join(', '),
      reason:
        !criteria.allowedBranches.includes('ALL') &&
        !criteria.allowedBranches.includes(student.branch.toUpperCase())
          ? `Branch ${student.branch} not in allowed list`
          : undefined,
    },
    graduationYear: {
      label: 'Graduation Batch',
      passed: criteria.allowedGraduationYears.includes(student.graduationYear),
      studentValue: student.graduationYear,
      requiredValue: criteria.allowedGraduationYears.join(', '),
      reason: !criteria.allowedGraduationYears.includes(student.graduationYear)
        ? `Batch ${student.graduationYear} does not match`
        : undefined,
    },
    verification: {
      label: 'Academic Verification',
      passed: student.verificationStatus === 'VERIFIED',
      studentValue: student.verificationStatus,
      requiredValue: 'VERIFIED',
      reason:
        student.verificationStatus !== 'VERIFIED'
          ? 'Academic details pending verification'
          : undefined,
    },
  };

  if (criteria.minCodingProblemsSolved && criteria.minCodingProblemsSolved > 0) {
    checks.coding = {
      label: 'Coding Practice',
      passed: student.codingSolvedTotal >= criteria.minCodingProblemsSolved,
      studentValue: student.codingSolvedTotal,
      requiredValue: criteria.minCodingProblemsSolved,
      reason:
        student.codingSolvedTotal < criteria.minCodingProblemsSolved
          ? `Solved ${student.codingSolvedTotal} problems (< ${criteria.minCodingProblemsSolved})`
          : undefined,
    };
  }

  const failedReasons = Object.values(checks)
    .filter((c) => !c.passed && c.reason)
    .map((c) => c.reason as string);

  if (student.verificationStatus !== 'VERIFIED') {
    return {
      overallStatus: 'PENDING_VERIFICATION',
      summaryReason: checks.verification.reason || 'Pending verification',
      criteria: checks,
    };
  }

  return {
    overallStatus: failedReasons.length === 0 ? 'ELIGIBLE' : 'NOT_ELIGIBLE',
    summaryReason: failedReasons.length === 0 ? null : failedReasons.join('; '),
    criteria: checks,
  };
}
