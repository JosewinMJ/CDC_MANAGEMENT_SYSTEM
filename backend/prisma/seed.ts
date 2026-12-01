import 'dotenv/config';
import { prisma, disconnectDb } from '../src/lib/prisma.js';

async function main() {
  const existing = await prisma.user.count();
  if (existing > 0) {
    console.log('Seed skipped: users already present.');
    return;
  }

  const admin = await prisma.user.create({
    data: {
      name: 'Dr. S. Varma (CDC Director)',
      email: 'cdc.admin@vit.ac.in',
      role: 'ADMIN_SUPER',
      phone: '+91 98765 00001',
      department: 'Career Development Centre',
    },
  });

  const guide1 = await prisma.user.create({
    data: {
      name: 'Dr. K. Ramanathan',
      email: 'k.ramanathan@vit.ac.in',
      role: 'GUIDE',
      phone: '+91 98765 11001',
      department: 'CSE',
      facultyProfile: {
        create: {
          employeeId: 'FAC-201',
          designation: 'Professor & Senior Faculty Guide',
          coordinatorRole: 'faculty_guide',
          assignedBatches: '2026,2027',
        },
      },
    },
  });

  const guide2 = await prisma.user.create({
    data: {
      name: 'Prof. Kavita Nair',
      email: 'kavita.nair@cdc.edu',
      role: 'GUIDE',
      phone: '+91 98765 11002',
      department: 'IT',
      facultyProfile: {
        create: {
          employeeId: 'FAC-101',
          designation: 'Associate Professor',
          coordinatorRole: 'dept_coordinator',
          assignedBatches: '2027',
          canManageDrives: true,
        },
      },
    },
  });

  const stu1 = await prisma.user.create({
    data: {
      name: 'User',
      email: 'user@vitstudent.ac.in',
      role: 'STUDENT',
      phone: '+91 94451 98765',
      department: 'CSE',
      studentProfile: {
        create: {
          regNumber: '21BCE1042',
          dob: '2004-05-14',
          gender: 'Female',
          address: 'No. 42, Green Avenue, Chennai',
          assignedGuideId: guide1.id,
          programme: 'B.Tech Computer Science and Engineering',
          branch: 'CSE',
          tenthPercentage: 92.4,
          twelfthPercentage: 89.6,
          currentCgpa: 8.42,
          leetcodeUsername: 'user_dev',
          placementStatus: 'shortlisted',
          skills: {
            technicalSkills: ['React', 'TypeScript', 'PostgreSQL', 'Express', 'Prisma'],
            nonTechnicalSkills: ['Technical Communication', 'Team Leadership'],
            programmingLanguages: ['TypeScript', 'Java', 'Python'],
            toolsAndTechnologies: ['Git', 'Vite', 'Docker', 'Redis'],
            projects: [],
            certifications: [],
            achievements: ['Smart India Hackathon Finalist 2025'],
          },
          parentContact: {
            name: 'Raghavan S',
            relationship: 'Father',
            phone: '+91 98400 12345',
            isVerified: true,
            preferredChannel: 'WhatsApp',
          },
        },
      },
    },
    include: { studentProfile: true },
  });

  await prisma.user.create({
    data: {
      name: 'Aarav Kulkarni',
      email: 'aarav.k@vitstudent.ac.in',
      role: 'STUDENT',
      department: 'CSE',
      studentProfile: {
        create: {
          regNumber: '21BCE1088',
          assignedGuideId: guide1.id,
          branch: 'CSE',
          tenthPercentage: 94.0,
          twelfthPercentage: 91.5,
          currentCgpa: 9.15,
          leetcodeUsername: 'aarav_cp',
          placementStatus: 'placed',
          placedCompany: 'Google Cloud India',
          packageLpa: 24.5,
        },
      },
    },
  });

  await prisma.user.create({
    data: {
      name: 'Rohan Verma',
      email: 'rohan.v@vitstudent.ac.in',
      role: 'STUDENT',
      department: 'IT',
      studentProfile: {
        create: {
          regNumber: '21BIT0045',
          assignedGuideId: guide2.id,
          branch: 'IT',
          tenthPercentage: 85.0,
          twelfthPercentage: 82.0,
          currentCgpa: 7.8,
          verificationStatus: 'PENDING_VERIFICATION',
          leetcodeUsername: 'rohan_it',
        },
      },
    },
  });

  const company = await prisma.company.create({
    data: {
      name: 'Infosys Limited',
      industry: 'Enterprise IT & Cloud',
      tier: 'dream',
      workLocation: 'Bengaluru',
      applicationDeadline: '2026-12-22',
      roles: {
        create: {
          roleCode: 'role-infy-sp',
          roleTitle: 'Specialist Programmer (SP)',
          jobType: 'Full-time',
          packageCtc: '9.5 LPA',
          packageLpa: 9.5,
          minCgpa: 7.5,
          minTenth: 75,
          minTwelfth: 75,
          allowedBranches: ['CSE', 'IT', 'AIML', 'ECE'],
        },
      },
    },
    include: { roles: true },
  });

  await prisma.company.create({
    data: {
      name: 'Razorpay',
      industry: 'Fintech',
      tier: 'super_dream',
      workLocation: 'Bengaluru',
      applicationDeadline: '2026-12-28',
      roles: {
        create: {
          roleCode: 'role-rzp-sde',
          roleTitle: 'SDE - 1',
          jobType: 'Full-time',
          packageCtc: '21.0 LPA',
          packageLpa: 21.0,
          minCgpa: 8.0,
          allowedBranches: ['CSE', 'IT', 'AIML'],
        },
      },
    },
  });

  await prisma.application.create({
    data: {
      studentProfileId: stu1.studentProfile!.id,
      companyId: company.id,
      jobRoleId: company.roles[0].id,
      status: 'SHORTLISTED',
      nextStage: 'Technical Interview Round 1',
    },
  });

  await prisma.internship.create({
    data: {
      studentProfileId: stu1.studentProfile!.id,
      track: 'hybrid_internship',
      companyName: 'Cognizant Cloud Labs',
      roleTitle: 'Full Stack Intern',
      workProfile: 'React 19 + Node.js microservices architecture.',
      durationWeeks: 12,
      stipend: '₹25,000 / month',
      startDate: '2026-12-15',
      endDate: '2027-03-15',
      facultyGuideId: guide1.id,
      status: 'PENDING_GUIDE_REVIEW',
    },
  });

  await prisma.codingTrackerSetting.create({
    data: { startDate: '2026-11-19', weeklyTarget: 10, abnormalJump: 20 },
  });

  const q1 = await prisma.codingQuestion.create({
    data: {
      title: '1. Two Sum',
      leetcodeUrl: 'https://leetcode.com/problems/two-sum/',
      difficulty: 'Easy',
      topics: ['Arrays', 'Hashing'],
      postedDate: '2026-11-28',
      dueDate: '2026-12-10',
      postedById: admin.id,
    },
  });

  await prisma.studentCodingSolve.create({
    data: {
      studentProfileId: stu1.studentProfile!.id,
      codingQuestionId: q1.id,
      title: q1.title,
      problemSlug: 'two-sum',
      leetcodeUrl: q1.leetcodeUrl,
      difficulty: q1.difficulty,
      topics: q1.topics as any,
    },
  });

  await prisma.mentorMessage.create({
    data: {
      studentProfileId: stu1.studentProfile!.id,
      guideUserId: guide1.id,
      senderUserId: guide1.id,
      senderRole: 'GUIDE',
      senderName: guide1.name,
      message: 'Welcome to the Mentor Chat. Keep practicing your weekly DSA set!',
    },
  });

  await prisma.notice.create({
    data: {
      title: 'Razorpay SDE-1 Registrations Open',
      content: 'Eligible 2027 batch students can submit their placement applications before deadline.',
      publisherName: admin.name,
      publisherRole: 'CDC Administrator',
      category: 'Placement',
      priority: 'Urgent',
      targetPortal: 'all',
    },
  });

  await prisma.mou.create({
    data: {
      organizationName: 'Infosys Limited',
      agreementDate: '2026-07-01',
      expiryDate: '2029-06-30',
      contactPerson: 'Ananya Rao',
      contactEmail: 'campus@infosys.example',
      collaborationType: 'Placement & Training',
    },
  });

  await prisma.consultancyRecord.create({
    data: {
      industryPartner: 'Bosch Mobility Labs',
      projectTitle: 'Telemetry Analytics Platform',
      facultyCoordinator: guide1.name,
      duration: '6 Months',
      budget: '₹6,50,000',
    },
  });

  console.log('Seed completed cleanly.');
}

main()
  .catch(err => {
    console.error(err);
    process.exit(1);
  })
  .finally(disconnectDb);
