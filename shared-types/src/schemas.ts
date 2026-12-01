import { z } from 'zod';

export const RoleEnum = z.enum([
  'STUDENT',
  'GUIDE',
  'ADMIN_SUPER',
  'ADMIN_PLACEMENT',
  'ADMIN_INTERNSHIP',
  'ADMIN_STAFF',
]);
export type Role = z.infer<typeof RoleEnum>;

export const PortalScopeEnum = z.enum(['student', 'guide', 'admin']);
export type PortalScope = z.infer<typeof PortalScopeEnum>;

export const GoogleLoginSchema = z.object({
  idToken: z.string().min(10).optional(),
  email: z.string().email().optional(),
  portal: PortalScopeEnum.optional(),
});
export type GoogleLoginInput = z.infer<typeof GoogleLoginSchema>;

export const DirectSessionSchema = z.object({
  portal: PortalScopeEnum,
});
export type DirectSessionInput = z.infer<typeof DirectSessionSchema>;

export const UpdateStudentPersonalSchema = z.object({
  phone: z.string().min(6).max(30).optional(),
  address: z.string().max(400).optional(),
  dob: z.string().optional(),
  gender: z.string().max(20).optional(),
});
export type UpdateStudentPersonalInput = z.infer<typeof UpdateStudentPersonalSchema>;

export const UpdateSkillsSchema = z.object({
  technicalSkills: z.array(z.string()).default([]),
  nonTechnicalSkills: z.array(z.string()).default([]),
  programmingLanguages: z.array(z.string()).default([]),
  toolsAndTechnologies: z.array(z.string()).default([]),
  projects: z
    .array(
      z.object({
        id: z.string(),
        title: z.string().min(1),
        description: z.string(),
        technologies: z.array(z.string()).default([]),
        githubUrl: z.string().optional(),
        featured: z.boolean().optional(),
      })
    )
    .default([]),
  certifications: z
    .array(
      z.object({
        id: z.string(),
        title: z.string().min(1),
        issuer: z.string(),
        date: z.string().optional(),
      })
    )
    .default([]),
  achievements: z.array(z.string()).default([]),
});
export type UpdateSkillsInput = z.infer<typeof UpdateSkillsSchema>;

export const CorrectionRequestSchema = z.object({
  field: z.string().min(1).max(80),
  currentValue: z.string().max(120),
  requestedValue: z.string().min(1).max(120),
  reason: z.string().min(5).max(500),
});
export type CorrectionRequestInput = z.infer<typeof CorrectionRequestSchema>;

export const InternshipSubmitSchema = z.object({
  track: z.enum(['summer_internship', 'hybrid_internship', 'semester_internship']),
  companyName: z.string().min(2).max(160),
  roleTitle: z.string().min(2).max(160),
  workProfile: z.string().min(5).max(2000),
  durationWeeks: z.coerce.number().int().min(1).max(104),
  stipend: z.string().max(80).optional(),
  mode: z.enum(['Onsite', 'Remote', 'Hybrid']).default('Hybrid'),
  semester: z.string().max(40).optional(),
  startDate: z.string().min(4),
  endDate: z.string().min(4),
});
export type InternshipSubmitInput = z.infer<typeof InternshipSubmitSchema>;

export const InternshipReviewSchema = z.object({
  decision: z.enum(['APPROVED', 'REJECTED', 'CHANGES_REQUESTED']),
  remarks: z.string().max(1000).optional(),
});
export type InternshipReviewInput = z.infer<typeof InternshipReviewSchema>;

export const CreateCompanySchema = z.object({
  name: z.string().min(2).max(150),
  industry: z.string().min(2).max(100).default('Software & Cloud'),
  tier: z.enum(['marquee', 'super_dream', 'dream', 'core']).default('dream'),
  workLocation: z.string().max(120).default('Bengaluru'),
  applicationDeadline: z.string().min(4),
  roleTitle: z.string().min(2).max(150),
  jobType: z.enum(['Full-time', 'Internship', 'Internship + Full-time']).default('Full-time'),
  packageLpa: z.coerce.number().min(0).default(10),
  stipend: z.string().max(80).optional(),
  minCgpa: z.coerce.number().min(0).max(10).default(7.5),
  minTenth: z.coerce.number().min(0).max(100).default(70),
  minTwelfth: z.coerce.number().min(0).max(100).default(70),
  maxActiveBacklogs: z.coerce.number().int().min(0).default(0),
  allowedBranches: z.array(z.string()).default(['CSE', 'IT', 'AIML', 'ECE']),
  minCodingSolved: z.coerce.number().int().min(0).default(0),
});
export type CreateCompanyInput = z.infer<typeof CreateCompanySchema>;

export const ChatMessageSchema = z.object({
  message: z.string().trim().min(1).max(2000),
});
export type ChatMessageInput = z.infer<typeof ChatMessageSchema>;

export const BroadcastChatSchema = z.object({
  message: z.string().trim().min(1).max(2000),
  studentProfileIds: z.array(z.number().int()).optional(),
});

export const NoticeSchema = z.object({
  title: z.string().trim().min(2).max(200),
  content: z.string().trim().min(2).max(5000),
  category: z.string().max(40).default('General'),
  priority: z.enum(['Normal', 'High', 'Urgent']).default('Normal'),
  targetPortal: z.enum(['all', 'student', 'guide']).default('student'),
  targetStudentProfileId: z.number().int().nullable().optional(),
  targetBranches: z.array(z.string()).nullable().optional(),
  expiryDate: z.string().nullable().optional(),
});
export type NoticeInput = z.infer<typeof NoticeSchema>;

export const PostCodingQuestionSchema = z.object({
  title: z.string().max(180).optional(),
  leetcodeUrl: z.string().url().max(500),
  difficulty: z.enum(['Easy', 'Medium', 'Hard']).optional(),
  topics: z.array(z.string()).optional(),
  dueDate: z.string().min(4),
});
export type PostCodingQuestionInput = z.infer<typeof PostCodingQuestionSchema>;

export const CodingVerifySchema = z.object({
  username: z.string().min(1).max(200),
});

export const TrackerLaunchSchema = z.object({
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  weeklyTarget: z.coerce.number().int().min(1).max(200).optional(),
  abnormalJump: z.coerce.number().int().min(2).max(500).optional(),
});

export const MouSchema = z.object({
  organizationName: z.string().min(2).max(160),
  agreementDate: z.string().min(4),
  expiryDate: z.string().min(4),
  contactPerson: z.string().min(2).max(120),
  contactEmail: z.string().email().max(160),
  collaborationType: z.string().min(2).max(100),
  status: z.enum(['ACTIVE', 'EXPIRED', 'RENEWAL_DUE']).default('ACTIVE'),
});

export const ConsultancySchema = z.object({
  industryPartner: z.string().min(2).max(160),
  projectTitle: z.string().min(2).max(200),
  facultyCoordinator: z.string().min(2).max(120),
  duration: z.string().min(2).max(80),
  budget: z.string().max(80).default('₹5,00,000'),
  status: z.enum(['ONGOING', 'COMPLETED', 'PROPOSED']).default('ONGOING'),
});
