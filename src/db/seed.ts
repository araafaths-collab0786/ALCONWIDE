import 'dotenv/config';
import { eq } from 'drizzle-orm';
import { db } from './index.ts';
import {
  alumniProfiles,
  alumniSkills,
  availabilitySlots,
  careerMilestones,
  colleges,
  skills,
  users,
} from './schema.ts';

function formatDateOffset(daysOffset: number): string {
  const date = new Date();
  date.setUTCDate(date.getUTCDate() + daysOffset);
  return date.toISOString().slice(0, 10);
}

interface SeedAlumnus {
  email: string;
  fullName: string;
  collegeName: string;
  department: string;
  graduationBatch: number;
  currentCompany: string;
  currentJobRole: string;
  yearsExperience: number;
  salaryPackage: string | null;
  shareSalary: boolean;
  bio: string;
  linkedinUrl: string;
  avatarUrl: string | null;
  isFeatured: boolean;
  successStory: string | null;
  skills: string[];
  milestones: Array<{ year: string; title: string; organization: string; description: string }>;
}

const SEED_COLLEGES = [
  { name: 'K.S.R College of Engineering', domain: 'ksrce.ac.in', city: 'Tiruchengode' },
  { name: 'Alcon Institute of Technology', domain: 'alcon.edu', city: 'Bengaluru' },
  { name: 'St. Claire School of Engineering', domain: 'stclaire.edu', city: 'Pune' },
  { name: 'Westbridge College of Arts & Science', domain: 'westbridge.edu', city: 'Chennai' },
];

const SEED_ALUMNI: SeedAlumnus[] = [
  {
    email: 'ananya.patel@alcon.edu',
    fullName: 'Ananya Patel',
    collegeName: 'Alcon Institute of Technology',
    department: 'Computer Science',
    graduationBatch: 2016,
    currentCompany: 'Stripe',
    currentJobRole: 'Staff Software Engineer',
    yearsExperience: 9,
    salaryPackage: '$245,000 / yr',
    shareSalary: true,
    bio: 'I lead payment reliability systems at Stripe and enjoy helping Alcon undergraduates navigate system design interviews, internships, and early-career engineering growth.',
    linkedinUrl: 'https://linkedin.com/in/ananya-patel-alcon',
    avatarUrl: '/src/assets/images/alumni_ananya_patel_1798610390225.jpg',
    isFeatured: true,
    successStory:
      'After three mentorship calls reviewing distributed systems fundamentals with Ananya, I secured a summer internship that converted into a full-time backend offer.',
    skills: ['System Design', 'Distributed Systems', 'Go', 'Backend Architecture', 'Career Transitions'],
    milestones: [
      {
        year: '2016',
        title: 'B.Tech in Computer Science',
        organization: 'Alcon Institute of Technology',
        description: 'Graduated with honours; led the Systems Research Society.',
      },
      {
        year: '2016',
        title: 'Software Engineer',
        organization: 'Atlassian',
        description: 'Built core issue-tracking APIs serving 100k+ workspaces.',
      },
      {
        year: '2019',
        title: 'Senior Software Engineer',
        organization: 'Datadog',
        description: 'Designed high-throughput log ingestion pipelines.',
      },
      {
        year: '2022',
        title: 'Staff Software Engineer',
        organization: 'Stripe',
        description: 'Leading global ledger reliability and cross-region resilience.',
      },
    ],
  },
  {
    email: 'marcus.chen@alcon.edu',
    fullName: 'Marcus Chen',
    collegeName: 'Alcon Institute of Technology',
    department: 'Electronics & Communication',
    graduationBatch: 2014,
    currentCompany: 'Notion',
    currentJobRole: 'Director of Product',
    yearsExperience: 11,
    salaryPackage: null,
    shareSalary: false,
    bio: 'Transitioned from embedded engineering to product management. Happy to mentor students exploring product strategy, case studies, and moving from engineering to PM roles.',
    linkedinUrl: 'https://linkedin.com/in/marcus-chen-alcon',
    avatarUrl: '/src/assets/images/alumni_marcus_chen_1798610391514.jpg',
    isFeatured: true,
    successStory:
      'Marcus helped me reframe my robotics capstone into a compelling product portfolio. Within two months I landed my first Associate Product Manager role.',
    skills: ['Product Strategy', 'Roadmapping', 'User Research', 'Engineering to PM', 'Interview Prep'],
    milestones: [
      {
        year: '2014',
        title: 'B.Tech in Electronics & Communication',
        organization: 'Alcon Institute of Technology',
        description: 'Captain of the Robotics & Embedded Design lab.',
      },
      {
        year: '2014',
        title: 'Hardware Systems Analyst',
        organization: 'Qualcomm',
        description: 'Collaborated across firmware and mobile platform teams.',
      },
      {
        year: '2017',
        title: 'Product Manager',
        organization: 'Slack',
        description: 'Owned enterprise workflow builder adoption.',
      },
      {
        year: '2022',
        title: 'Director of Product',
        organization: 'Notion',
        description: 'Directing collaborative knowledge and AI workspace experiences.',
      },
    ],
  },
  {
    email: 'priya.nair@alcon.edu',
    fullName: 'Priya Nair',
    collegeName: 'Alcon Institute of Technology',
    department: 'Data Science',
    graduationBatch: 2018,
    currentCompany: 'Spotify',
    currentJobRole: 'Principal Data Scientist',
    yearsExperience: 7,
    salaryPackage: '$210,000 / yr',
    shareSalary: true,
    bio: 'Specializing in recommendation modeling, experimentation, and causal inference. I mentor students applying for ML fellowships, graduate studies, and applied science roles.',
    linkedinUrl: 'https://linkedin.com/in/priya-nair-alcon',
    avatarUrl: '/src/assets/images/alumni_priya_nair_1798610393635.jpg',
    isFeatured: true,
    successStory:
      'Priya walked me through real-world A/B testing pitfalls and critiqued my thesis draft. That guidance gave me the clarity to clear my final data science panel.',
    skills: ['Machine Learning', 'Python', 'Experimentation', 'Causal Inference', 'Grad School Prep'],
    milestones: [
      {
        year: '2018',
        title: 'B.Tech in Data Science',
        organization: 'Alcon Institute of Technology',
        description: 'Published undergraduate paper on graph recommendations.',
      },
      {
        year: '2018',
        title: 'Data Scientist',
        organization: 'Uber',
        description: 'Improved marketplace pricing and ETA estimation models.',
      },
      {
        year: '2021',
        title: 'Senior Data Scientist',
        organization: 'Airbnb',
        description: 'Led search ranking experiments across Europe and APAC.',
      },
      {
        year: '2024',
        title: 'Principal Data Scientist',
        organization: 'Spotify',
        description: 'Guiding discovery personalization for 600M+ listeners.',
      },
    ],
  },
  {
    email: 'david.okafor@alcon.edu',
    fullName: 'David Okafor',
    collegeName: 'Alcon Institute of Technology',
    department: 'Information Technology',
    graduationBatch: 2015,
    currentCompany: 'Shopify',
    currentJobRole: 'Engineering Manager',
    yearsExperience: 10,
    salaryPackage: '$228,000 / yr',
    shareSalary: true,
    bio: 'I hire and grow full-stack and platform engineering teams. Let us talk about practical resumes, open-source contributions, negotiation, and building resilient habits early.',
    linkedinUrl: 'https://linkedin.com/in/david-okafor-alcon',
    avatarUrl: '/src/assets/images/alumni_david_okafor_1798610392483.jpg',
    isFeatured: true,
    successStory:
      'Talking with David before my final round changed how I negotiated my first offer and gave me lasting confidence stepping into a global engineering team.',
    skills: ['Engineering Leadership', 'Full-Stack Web', 'Ruby & TypeScript', 'Resume Review', 'Negotiation'],
    milestones: [
      {
        year: '2015',
        title: 'B.Tech in Information Technology',
        organization: 'Alcon Institute of Technology',
        description: 'Organised the annual Alcon Open Source Sprint.',
      },
      {
        year: '2015',
        title: 'Full-Stack Developer',
        organization: 'GitLab',
        description: 'Shipped CI/CD visibility tooling for enterprise teams.',
      },
      {
        year: '2019',
        title: 'Tech Lead',
        organization: 'Linear',
        description: 'Architected real-time sync engine foundations.',
      },
      {
        year: '2022',
        title: 'Engineering Manager',
        organization: 'Shopify',
        description: 'Supporting merchant checkout performance across three squads.',
      },
    ],
  },
  {
    email: 'kavya.reddy@alcon.edu',
    fullName: 'Kavya Reddy',
    collegeName: 'Alcon Institute of Technology',
    department: 'Mechanical Engineering',
    graduationBatch: 2017,
    currentCompany: 'Rivian',
    currentJobRole: 'Lead Thermal Systems Engineer',
    yearsExperience: 8,
    salaryPackage: null,
    shareSalary: false,
    bio: 'Focused on EV battery thermal management and sustainable mobility. Always glad to speak with core engineering students considering clean-tech and hardware careers.',
    linkedinUrl: 'https://linkedin.com/in/kavya-reddy-alcon',
    avatarUrl: null,
    isFeatured: false,
    successStory: null,
    skills: ['Thermal Engineering', 'CAD & Simulation', 'EV Battery Systems', 'Hardware Prototyping'],
    milestones: [
      {
        year: '2017',
        title: 'B.Tech in Mechanical Engineering',
        organization: 'Alcon Institute of Technology',
        description: 'Led the solar-electric student vehicle thermal sub-team.',
      },
      {
        year: '2017',
        title: 'Design Engineer',
        organization: 'Bosch',
        description: 'Worked on precision automotive cooling modules.',
      },
      {
        year: '2021',
        title: 'Lead Thermal Systems Engineer',
        organization: 'Rivian',
        description: 'Leading cold-weather battery conditioning architecture.',
      },
    ],
  },
  {
    email: 'rohan.mehta@alcon.edu',
    fullName: 'Rohan Mehta',
    collegeName: 'Alcon Institute of Technology',
    department: 'Computer Science',
    graduationBatch: 2019,
    currentCompany: 'Figma',
    currentJobRole: 'Senior Frontend Engineer',
    yearsExperience: 6,
    salaryPackage: '$195,000 / yr',
    shareSalary: true,
    bio: 'Obsessed with design systems, rendering performance, and accessible interfaces. Available for portfolio critiques, frontend architecture chats, and mock interviews.',
    linkedinUrl: 'https://linkedin.com/in/rohan-mehta-alcon',
    avatarUrl: null,
    isFeatured: false,
    successStory: null,
    skills: ['React & TypeScript', 'Design Systems', 'Web Performance', 'Accessibility', 'Portfolio Review'],
    milestones: [
      {
        year: '2019',
        title: 'B.Tech in Computer Science',
        organization: 'Alcon Institute of Technology',
        description: 'Design head for the college technology festival.',
      },
      {
        year: '2019',
        title: 'UI Engineer',
        organization: 'Razorpay',
        description: 'Built reusable checkout components across 40k merchants.',
      },
      {
        year: '2022',
        title: 'Senior Frontend Engineer',
        organization: 'Figma',
        description: 'Working on vector editing performance and plugin APIs.',
      },
    ],
  },
  {
    email: 'elena.fernandes@stclaire.edu',
    fullName: 'Elena Fernandes',
    collegeName: 'St. Claire School of Engineering',
    department: 'Computer Science',
    graduationBatch: 2016,
    currentCompany: 'Cloudflare',
    currentJobRole: 'Principal Security Architect',
    yearsExperience: 9,
    salaryPackage: null,
    shareSalary: false,
    bio: 'Cloud security specialist mentoring St. Claire students exploring cybersecurity, cryptography, and infrastructure engineering.',
    linkedinUrl: 'https://linkedin.com/in/elena-fernandes-scse',
    avatarUrl: null,
    isFeatured: false,
    successStory: null,
    skills: ['Security Architecture', 'Cloud Infrastructure', 'Cryptography'],
    milestones: [
      {
        year: '2016',
        title: 'B.E. in Computer Science',
        organization: 'St. Claire School of Engineering',
        description: 'Founded the campus capture-the-flag team.',
      },
      {
        year: '2020',
        title: 'Principal Security Architect',
        organization: 'Cloudflare',
        description: 'Leading zero-trust edge identity architecture.',
      },
    ],
  },
  {
    email: 'karthik.subramanian@ksrce.ac.in',
    fullName: 'Karthik Subramanian',
    collegeName: 'K.S.R College of Engineering',
    department: 'Computer Science and Engineering',
    graduationBatch: 2017,
    currentCompany: 'Zoho',
    currentJobRole: 'Senior Member Technical Staff',
    yearsExperience: 8,
    salaryPackage: '22 LPA',
    shareSalary: true,
    bio: 'Proud K.S.R College of Engineering alumnus building large-scale SaaS collaboration apps at Zoho. I mentor juniors on DSA, product-company placements, and backend system design.',
    linkedinUrl: 'https://linkedin.com/in/karthik-subramanian-ksrce',
    avatarUrl: null,
    isFeatured: true,
    successStory:
      'Karthik guided me through mock coding rounds and helped refine my final-year project explanation. That preparation helped me clear my placement interview confidently.',
    skills: ['Java', 'System Design', 'Backend Engineering', 'DSA & Placements', 'SaaS Architecture'],
    milestones: [
      {
        year: '2017',
        title: 'B.E. in Computer Science and Engineering',
        organization: 'K.S.R College of Engineering',
        description: 'Placement coordinator and active coding club lead.',
      },
      {
        year: '2017',
        title: 'Member Technical Staff',
        organization: 'Zoho',
        description: 'Built real-time notification and sync services.',
      },
      {
        year: '2021',
        title: 'Senior Member Technical Staff',
        organization: 'Zoho',
        description: 'Leading performance architecture for enterprise suite.',
      },
    ],
  },
  {
    email: 'divya.krishnan@ksrce.ac.in',
    fullName: 'Divya Krishnan',
    collegeName: 'K.S.R College of Engineering',
    department: 'Electronics and Communication',
    graduationBatch: 2018,
    currentCompany: 'Freshworks',
    currentJobRole: 'Senior Product Manager',
    yearsExperience: 7,
    salaryPackage: null,
    shareSalary: false,
    bio: 'Started in ECE at K.S.R and moved into SaaS product management. Happy to help students explore product careers, internships, communication skills, and resume storytelling.',
    linkedinUrl: 'https://linkedin.com/in/divya-krishnan-ksrce',
    avatarUrl: null,
    isFeatured: false,
    successStory: null,
    skills: ['Product Management', 'User Research', 'SaaS Growth', 'Resume Review', 'Career Guidance'],
    milestones: [
      {
        year: '2018',
        title: 'B.E. in Electronics and Communication',
        organization: 'K.S.R College of Engineering',
        description: 'Co-organized national technical symposium and workshops.',
      },
      {
        year: '2018',
        title: 'Business Analyst',
        organization: 'TCS',
        description: 'Mapped enterprise banking workflows and analytics dashboards.',
      },
      {
        year: '2022',
        title: 'Senior Product Manager',
        organization: 'Freshworks',
        description: 'Owning customer automation and omnichannel workflows.',
      },
    ],
  },
  {
    email: 'aravind.vel@ksrce.ac.in',
    fullName: 'Aravind Vel',
    collegeName: 'K.S.R College of Engineering',
    department: 'Information Technology',
    graduationBatch: 2019,
    currentCompany: 'Amazon',
    currentJobRole: 'Software Development Engineer II',
    yearsExperience: 6,
    salaryPackage: '34 LPA',
    shareSalary: true,
    bio: 'Working on distributed fulfillment systems at Amazon. Glad to coach K.S.R students on cloud fundamentals, behavioral interviews, and preparing for global tech roles.',
    linkedinUrl: 'https://linkedin.com/in/aravind-vel-ksrce',
    avatarUrl: null,
    isFeatured: false,
    successStory: null,
    skills: ['AWS Cloud', 'Distributed Systems', 'Node.js & TypeScript', 'Interview Prep', 'Algorithms'],
    milestones: [
      {
        year: '2019',
        title: 'B.Tech in Information Technology',
        organization: 'K.S.R College of Engineering',
        description: 'Top finalist in Smart India Hackathon.',
      },
      {
        year: '2019',
        title: 'Software Engineer',
        organization: 'PayPal',
        description: 'Worked on checkout risk pipelines.',
      },
      {
        year: '2022',
        title: 'Software Development Engineer II',
        organization: 'Amazon',
        description: 'Building resilient logistics scheduling services.',
      },
    ],
  },
];

export async function runSeed() {
  console.log('Seeding Alcon Wide colleges, alumni profiles, and slots...');

  const collegeMap = new Map<string, number>();
  for (const col of SEED_COLLEGES) {
    await db
      .insert(colleges)
      .values(col)
      .onConflictDoNothing({ target: colleges.name });
    const [row] = await db
      .select()
      .from(colleges)
      .where(eq(colleges.name, col.name))
      .limit(1);
    if (row) collegeMap.set(col.name, row.id);
  }

  for (const entry of SEED_ALUMNI) {
    const collegeId = collegeMap.get(entry.collegeName);
    if (!collegeId) continue;

    await db
      .insert(users)
      .values({
        email: entry.email,
        passwordHash: null,
        fullName: entry.fullName,
        role: 'alumni',
        collegeId,
        department: entry.department,
        graduationYear: entry.graduationBatch,
        avatarUrl: entry.avatarUrl,
        collegeEmailVerified: true,
      })
      .onConflictDoNothing({ target: users.email });

    const [userRow] = await db
      .select()
      .from(users)
      .where(eq(users.email, entry.email))
      .limit(1);
    if (!userRow) continue;

    await db
      .insert(alumniProfiles)
      .values({
        userId: userRow.id,
        collegeId,
        department: entry.department,
        graduationBatch: entry.graduationBatch,
        currentCompany: entry.currentCompany,
        currentJobRole: entry.currentJobRole,
        yearsExperience: entry.yearsExperience,
        salaryPackage: entry.salaryPackage,
        shareSalary: entry.shareSalary,
        bio: entry.bio,
        linkedinUrl: entry.linkedinUrl,
        avatarUrl: entry.avatarUrl,
        isFeatured: entry.isFeatured,
        successStory: entry.successStory,
      })
      .onConflictDoNothing({ target: alumniProfiles.userId });

    const [profileRow] = await db
      .select()
      .from(alumniProfiles)
      .where(eq(alumniProfiles.userId, userRow.id))
      .limit(1);
    if (!profileRow) continue;

    for (const skillName of entry.skills) {
      await db
        .insert(skills)
        .values({ name: skillName })
        .onConflictDoNothing({ target: skills.name });
      const [skillRow] = await db
        .select()
        .from(skills)
        .where(eq(skills.name, skillName))
        .limit(1);
      if (skillRow) {
        await db
          .insert(alumniSkills)
          .values({ alumniProfileId: profileRow.id, skillId: skillRow.id })
          .onConflictDoNothing();
      }
    }

    const existingMilestones = await db
      .select()
      .from(careerMilestones)
      .where(eq(careerMilestones.alumniProfileId, profileRow.id));
    if (existingMilestones.length === 0) {
      for (let i = 0; i < entry.milestones.length; i += 1) {
        const m = entry.milestones[i];
        await db.insert(careerMilestones).values({
          alumniProfileId: profileRow.id,
          year: m.year,
          title: m.title,
          organization: m.organization,
          description: m.description,
          sortOrder: i,
        });
      }
    }

    // Seed upcoming availability slots across the next 5 days
    const slotTemplates = [
      { dayOffset: 1, startTime: '10:00', endTime: '10:45' },
      { dayOffset: 1, startTime: '15:00', endTime: '15:45' },
      { dayOffset: 2, startTime: '11:00', endTime: '11:45' },
      { dayOffset: 3, startTime: '16:00', endTime: '16:45' },
      { dayOffset: 4, startTime: '14:00', endTime: '14:45' },
    ];
    for (const tpl of slotTemplates) {
      await db
        .insert(availabilitySlots)
        .values({
          alumniUserId: userRow.id,
          slotDate: formatDateOffset(tpl.dayOffset),
          startTime: tpl.startTime,
          endTime: tpl.endTime,
          isBooked: false,
        })
        .onConflictDoNothing();
    }
  }

  console.log('Seed completed.');
}

// Allow direct CLI execution via `npx tsx src/db/seed.ts`
const isMainModule =
  typeof process !== 'undefined' &&
  Array.isArray(process.argv) &&
  process.argv[1]?.endsWith('seed.ts');

if (isMainModule) {
  import('dotenv').then(async (dotenv) => {
    dotenv.config();
    try {
      await runSeed();
      process.exit(0);
    } catch (error) {
      console.error('Seed failed:', error);
      process.exit(1);
    }
  });
}
