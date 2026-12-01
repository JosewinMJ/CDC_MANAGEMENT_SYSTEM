import { describe, expect, it } from 'vitest';
import {
  evaluateStudentEligibility,
  GoogleLoginSchema,
  DirectSessionSchema,
  CreateCompanySchema,
  InternshipSubmitSchema,
} from './index.js';

describe('@cdc/shared-types schemas & eligibility', () => {
  it('marks verified eligible student with high CGPA as ELIGIBLE', () => {
    const result = evaluateStudentEligibility(
      {
        verificationStatus: 'VERIFIED',
        currentCgpa: 8.9,
        tenthPercentage: 91,
        twelfthPercentage: 89,
        activeBacklogs: 0,
        historicalBacklogs: 0,
        branch: 'CSE',
        degree: 'B.Tech',
        graduationYear: 2026,
        codingSolvedTotal: 150,
      },
      {
        minCgpa: 7.5,
        minTenthMarks: 75,
        minTwelfthMarks: 75,
        maxActiveBacklogs: 0,
        maxHistoricalBacklogs: 0,
        allowedBranches: ['CSE', 'IT'],
        allowedDegrees: ['B.Tech'],
        allowedGraduationYears: [2026],
        minCodingProblemsSolved: 50,
      }
    );

    expect(result.overallStatus).toBe('ELIGIBLE');
    expect(result.summaryReason).toBeNull();
  });

  it('collects failing criteria cleanly when NOT_ELIGIBLE', () => {
    const result = evaluateStudentEligibility(
      {
        verificationStatus: 'VERIFIED',
        currentCgpa: 6.4,
        tenthPercentage: 65,
        twelfthPercentage: 68,
        activeBacklogs: 2,
        historicalBacklogs: 2,
        branch: 'MECH',
        degree: 'B.Tech',
        graduationYear: 2027,
        codingSolvedTotal: 10,
      },
      {
        minCgpa: 7.5,
        minTenthMarks: 70,
        minTwelfthMarks: 70,
        maxActiveBacklogs: 0,
        maxHistoricalBacklogs: 1,
        allowedBranches: ['CSE', 'ECE'],
        allowedDegrees: ['B.Tech'],
        allowedGraduationYears: [2026],
        minCodingProblemsSolved: 40,
      }
    );

    expect(result.overallStatus).toBe('NOT_ELIGIBLE');
    expect(result.summaryReason).toBeTruthy();
    expect(result.criteria.cgpa.passed).toBe(false);
    expect(result.criteria.branch.passed).toBe(false);
  });

  it('returns PENDING_VERIFICATION when student dossier is unverified', () => {
    const result = evaluateStudentEligibility(
      {
        verificationStatus: 'PENDING_VERIFICATION',
        currentCgpa: 9.2,
        tenthPercentage: 94,
        twelfthPercentage: 95,
        activeBacklogs: 0,
        historicalBacklogs: 0,
        branch: 'CSE',
        degree: 'B.Tech',
        graduationYear: 2026,
        codingSolvedTotal: 200,
      },
      {
        minCgpa: 7.0,
        minTenthMarks: 70,
        minTwelfthMarks: 70,
        maxActiveBacklogs: 0,
        maxHistoricalBacklogs: 0,
        allowedBranches: ['ALL'],
        allowedDegrees: ['B.Tech'],
        allowedGraduationYears: [2026],
      }
    );

    expect(result.overallStatus).toBe('PENDING_VERIFICATION');
  });

  it('validates Zod schemas across auth and core payloads', () => {
    expect(DirectSessionSchema.parse({ portal: 'student' })).toEqual({ portal: 'student' });
    expect(() => GoogleLoginSchema.parse({ portal: 'unknown' })).toThrow();
    expect(() =>
      CreateCompanySchema.parse({
        name: 'A',
        roleTitle: 'SDE',
        packageLpa: -1,
      })
    ).toThrow();
    expect(
      InternshipSubmitSchema.parse({
        track: 'summer_internship',
        companyName: 'TechNova',
        roleTitle: 'SDE Intern',
        workProfile: 'Full-stack TypeScript web platform engineering',
        durationWeeks: 8,
        stipend: 'INR 35,000/month',
        mode: 'Hybrid',
        startDate: '2026-05-01',
        endDate: '2026-07-01',
      }).companyName
    ).toBe('TechNova');
  });
});
