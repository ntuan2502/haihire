import { type OrgLanguage, SourcingChannel } from "@haihire/shared";

export type SeedStageName =
  "APPLIED" | "SCREENING" | "INTERVIEW" | "OFFER" | "HIRED" | "REJECTED";

export interface SeedPipelineStageDef {
  name: string;
  category: SeedStageName;
  orderIndex: number;
  color: string;
  isTerminal: boolean;
}

export interface BaseJobConfig {
  title: string;
  department: string;
  description: string;
  requirements: string;
}

export interface SeedCandidateTemplate {
  name: string;
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  gender: "MALE" | "FEMALE" | "OTHER";
  dateOfBirth: Date;
}

export interface SeedTrackingLinkTemplate {
  name: string;
  source: SourcingChannel;
  customSource?: string | null;
  jobIndex: number | null;
  campaign?: string | null;
  medium?: string | null;
  utmSource?: string | null;
  utmMedium?: string | null;
  utmCampaign?: string | null;
  utmTerm?: string | null;
  utmContent?: string | null;
  clicksCount: number;
  isActive: boolean;
  ageDays: number;
  token: string;
}

export interface SeedLocaleCopy {
  jobDescriptionHeading: string;
  jobRequirementsHeading: string;
  defaultTargetRole: string;
  officeLocation: string;
  officeMapUrl: string;
  completedInterviewNote: (round: number) => string;
  upcomingInterviewNote: (round: number) => string;
  scorecardFeedback: (round: number) => string;
  candidateNoteKanban: string;
  candidateNoteTestApp: string;
  candidateNoteScenario: (tag: string) => string;
  candidateNoteDefault: string;
  appNoteKanban: string;
  appNoteTestApp: string;
  appNoteApplied: string;
  appNoteInterviewPending: string;
  appNoteInterviewActive: string;
  appNoteOfferOrHired: (rounds: number) => string;
  appNoteRejectedScreen: string;
  appNoteRejectedAfterInterview: (rounds: number) => string;
  directSourceDetails: string;
  activityAppliedTitle: string;
  activityAppliedDescription: (channel: string) => string;
  activityInterviewTitle: (round: number) => string;
  activityInterviewDescription: (interviewer: string, type: string) => string;
  activityCareerSiteActor: string;
}

const STAGE_META: ReadonlyArray<{
  category: SeedStageName;
  orderIndex: number;
  color: string;
  isTerminal: boolean;
  vi: string;
  en: string;
}> = [
  {
    category: "APPLIED",
    orderIndex: 0,
    color: "#64748b",
    isTerminal: false,
    vi: "Ứng tuyển",
    en: "Applied",
  },
  {
    category: "SCREENING",
    orderIndex: 1,
    color: "#0284c7",
    isTerminal: false,
    vi: "Sàng lọc",
    en: "Screening",
  },
  {
    category: "INTERVIEW",
    orderIndex: 2,
    color: "#d97706",
    isTerminal: false,
    vi: "Phỏng vấn",
    en: "Interview",
  },
  {
    category: "OFFER",
    orderIndex: 3,
    color: "#7c3aed",
    isTerminal: false,
    vi: "Đề nghị",
    en: "Offer",
  },
  {
    category: "HIRED",
    orderIndex: 4,
    color: "#16a34a",
    isTerminal: true,
    vi: "Đã tuyển",
    en: "Hired",
  },
  {
    category: "REJECTED",
    orderIndex: 5,
    color: "#dc2626",
    isTerminal: true,
    vi: "Từ chối",
    en: "Rejected",
  },
];

export const SEED_PIPELINE_STAGES_BY_LOCALE: Record<
  OrgLanguage,
  readonly SeedPipelineStageDef[]
> = {
  vi: STAGE_META.map((s) => ({
    name: s.vi,
    category: s.category,
    orderIndex: s.orderIndex,
    color: s.color,
    isTerminal: s.isTerminal,
  })),
  en: STAGE_META.map((s) => ({
    name: s.en,
    category: s.category,
    orderIndex: s.orderIndex,
    color: s.color,
    isTerminal: s.isTerminal,
  })),
};

export const LOCATIONS_BY_LOCALE: Record<OrgLanguage, readonly string[]> = {
  vi: [
    "Hà Nội, Việt Nam",
    "TP. Hồ Chí Minh, Việt Nam",
    "Đà Nẵng, Việt Nam",
    "Làm việc từ xa (Việt Nam)",
    "Hà Nội / Hybrid",
    "TP. Hồ Chí Minh / Hybrid",
  ],
  en: [
    "San Francisco, CA",
    "New York, NY",
    "Austin, TX",
    "London, UK",
    "Singapore / Remote",
    "Global Remote",
  ],
};

export const SALARY_RANGES_BY_LOCALE: Record<OrgLanguage, readonly string[]> = {
  vi: [
    "25,000,000 - 38,000,000 VND / tháng",
    "35,000,000 - 52,000,000 VND / tháng",
    "45,000,000 - 70,000,000 VND / tháng",
    "55,000,000 - 85,000,000 VND / tháng",
    "70,000,000 - 105,000,000 VND / tháng",
    "30,000,000 - 45,000,000 VND / tháng",
    "Thỏa thuận",
  ],
  en: [
    "$85,000 - $115,000 / year",
    "$110,000 - $145,000 / year",
    "$135,000 - $175,000 / year",
    "$155,000 - $205,000 / year",
    "$175,000 - $230,000 / year",
    "$4,500 - $6,500 / month",
    "Negotiable",
  ],
};

export const SEED_COPY_BY_LOCALE: Record<OrgLanguage, SeedLocaleCopy> = {
  vi: {
    jobDescriptionHeading: "Mô tả công việc",
    jobRequirementsHeading: "Yêu cầu ứng viên",
    defaultTargetRole: "Chuyên viên Phần mềm & Sản phẩm",
    officeLocation: "Tầng 5, Tòa nhà Keangnam Landmark 72, Hà Nội",
    officeMapUrl: "https://maps.google.com/?q=Keangnam+Landmark+72+Hanoi",
    completedInterviewNote: (round) =>
      `Vòng ${round} đã hoàn thành. Đánh giá ứng viên đáp ứng tốt tiêu chuẩn.`,
    upcomingInterviewNote: (round) =>
      `Lịch hẹn phỏng vấn Vòng ${round}. Vui lòng kiểm tra tài liệu trước cuộc họp.`,
    scorecardFeedback: (round) => `Ứng viên hoàn thành xuất sắc vòng ${round}.`,
    candidateNoteKanban: "Ứng viên mẫu cho kiểm thử kéo thả Kanban.",
    candidateNoteTestApp: "Ứng viên mẫu phục vụ kiểm thử tự động.",
    candidateNoteScenario: (tag) =>
      `Hồ sơ kiểm thử chấm điểm AI kịch bản [${tag}].`,
    candidateNoteDefault: "Ứng viên tiềm năng trong kho nhân tài.",
    appNoteKanban: "Đơn ứng tuyển phục vụ kiểm thử kéo thả Kanban E2E.",
    appNoteTestApp: "Đơn ứng tuyển giai đoạn Sàng lọc phục vụ kiểm thử E2E.",
    appNoteApplied:
      "Hồ sơ nộp trực tuyến qua Trang Tuyển dụng. Đánh giá sơ loại đạt chuẩn.",
    appNoteInterviewPending:
      "Chờ lên lịch phỏng vấn chuyên sâu. Đã hoàn thành sơ vấn qua điện thoại.",
    appNoteInterviewActive: "Đang trong quy trình phỏng vấn.",
    appNoteOfferOrHired: (rounds) =>
      `Đánh giá xuất sắc qua ${rounds} vòng phỏng vấn. Đã gửi thư đề nghị nhận việc.`,
    appNoteRejectedScreen:
      "Từ chối từ vòng hồ sơ: Kỹ năng hoặc số năm kinh nghiệm chưa đáp ứng yêu cầu tối thiểu.",
    appNoteRejectedAfterInterview: (rounds) =>
      `Không đạt sau ${rounds} vòng phỏng vấn chuyên môn.`,
    directSourceDetails: "Ứng tuyển trực tiếp từ Trang Tuyển dụng",
    activityAppliedTitle: "Hồ sơ ứng tuyển mới",
    activityAppliedDescription: (channel) =>
      `Ứng viên đã nộp hồ sơ (${channel}).`,
    activityInterviewTitle: (round) => `Đặt lịch phỏng vấn Vòng ${round}`,
    activityInterviewDescription: (interviewer, type) =>
      `Phân công ${interviewer} phỏng vấn (${type}).`,
    activityCareerSiteActor: "Trang Tuyển dụng",
  },
  en: {
    jobDescriptionHeading: "Job Description",
    jobRequirementsHeading: "Requirements",
    defaultTargetRole: "Software & Product Specialist",
    officeLocation: "Suite 1400, 548 Market St, San Francisco, CA",
    officeMapUrl: "https://maps.google.com/?q=548+Market+St+San+Francisco+CA",
    completedInterviewNote: (round) =>
      `Round ${round} completed. Candidate met the evaluation rubric expectations.`,
    upcomingInterviewNote: (round) =>
      `Round ${round} interview scheduled. Please review the dossier ahead of the session.`,
    scorecardFeedback: (round) =>
      `Strong performance and technical depth demonstrated in round ${round}.`,
    candidateNoteKanban: "Seeded candidate for Kanban workflow testing.",
    candidateNoteTestApp: "Seeded candidate for automated verification suites.",
    candidateNoteScenario: (tag) => `AI scoring verification profile [${tag}].`,
    candidateNoteDefault: "Promising candidate saved in the talent pool.",
    appNoteKanban: "Application seeded for Kanban drag-and-drop testing.",
    appNoteTestApp:
      "Application seeded in Screening stage for E2E verification.",
    appNoteApplied:
      "Submitted online via Careers Portal. Initial profile screening passed.",
    appNoteInterviewPending:
      "Awaiting technical interview scheduling. Phone screen completed.",
    appNoteInterviewActive:
      "Currently progressing through active interview rounds.",
    appNoteOfferOrHired: (rounds) =>
      `Top evaluation across ${rounds} interview rounds. Offer letter extended.`,
    appNoteRejectedScreen:
      "Declined at resume review: skills or tenure below minimum role bar.",
    appNoteRejectedAfterInterview: (rounds) =>
      `Not selected following ${rounds} technical interview rounds.`,
    directSourceDetails: "Applied directly on Career Site",
    activityAppliedTitle: "New Application Submitted",
    activityAppliedDescription: (channel) =>
      `Candidate submitted an application (${channel}).`,
    activityInterviewTitle: (round) => `Round ${round} Interview Scheduled`,
    activityInterviewDescription: (interviewer, type) =>
      `Assigned ${interviewer} for ${type} interview.`,
    activityCareerSiteActor: "Career Site",
  },
};

export const BASE_JOB_CONFIGS_BY_LOCALE: Record<
  OrgLanguage,
  readonly BaseJobConfig[]
> = {
  vi: [
    {
      title: "Senior Full-Stack Engineer (React / Node.js)",
      department: "Kỹ thuật",
      description:
        "Tìm kiếm Senior Full-Stack Engineer phát triển nền tảng SaaS thế hệ mới.\nBạn sẽ thiết kế kiến trúc hệ thống, xây dựng tính năng cốt lõi và tối ưu hiệu năng từ Next.js đến Backend.",
      requirements:
        "- Tối thiểu 4 năm kinh nghiệm React, TypeScript, Next.js và Node.js/NestJS.\n- Thành thạo RESTful API, PostgreSQL, Redis và Prisma/TypeORM.\n- Quen thuộc với Docker và quy trình CI/CD.",
    },
    {
      title: "Senior Backend Engineer (NestJS / PostgreSQL)",
      department: "Kỹ thuật",
      description:
        "Tham gia đội ngũ kỹ thuật xây dựng hệ thống xử lý dữ liệu quy mô lớn với độ trễ thấp và bảo mật cao.\nPhụ trách thiết kế CSDL, tích hợp lưu trữ S3/MinIO và kiến trúc hướng sự kiện.",
      requirements:
        "- 4+ năm kinh nghiệm Backend với Node.js, NestJS và TypeScript.\n- Chuyên sâu tối ưu truy vấn PostgreSQL, indexing và caching.\n- Kinh nghiệm SSE, WebSockets và hàng đợi bất đồng bộ.",
    },
    {
      title: "Lead Frontend Architect (Next.js & Performance)",
      department: "Kỹ thuật",
      description:
        "Dẫn dắt kiến trúc giao diện người dùng, định hình Design System và chuẩn hóa trải nghiệm web.\nĐảm bảo hiệu suất Core Web Vitals tối ưu trên cả di động và máy tính.",
      requirements:
        "- 5+ năm phát triển Frontend với React 19, Next.js App Router, Tailwind CSS v4.\n- Am hiểu Performance Profiling, tối ưu bundle và Micro-frontends.\n- Khả năng mentoring và dẫn dắt đội ngũ Frontend.",
    },
    {
      title: "Senior Product Designer (UI/UX & Design System)",
      department: "Thiết kế",
      description:
        "Phụ trách toàn diện trải nghiệm người dùng từ nghiên cứu nhu cầu, dựng Wireframe đến hoàn thiện Prototype trên Figma.",
      requirements:
        "- 4+ năm thiết kế UI/UX cho sản phẩm B2B SaaS.\n- Thành thạo Figma, Design Tokens và xây dựng Design System.\n- Phối hợp chặt chẽ cùng đội ngũ Sản phẩm và Kỹ thuật.",
    },
    {
      title: "Senior Product Manager (B2B SaaS)",
      department: "Sản phẩm",
      description:
        "Định hướng tầm nhìn sản phẩm, xây dựng lộ trình phát triển và điều phối quy trình Agile/Scrum.",
      requirements:
        "- 3+ năm làm Product Manager cho phần mềm B2B SaaS.\n- Phân tích dữ liệu định lượng và định tính sắc bén.\n- Kỹ năng giao tiếp và làm việc với các bên liên quan.",
    },
    {
      title: "DevOps & Cloud Infrastructure Engineer (AWS / K8s)",
      department: "Vận hành Hệ thống",
      description:
        "Quản trị hạ tầng đám mây AWS, vận hành Docker/Kubernetes và đảm bảo độ sẵn sàng hệ thống đạt 99.99%.",
      requirements:
        "- 3+ năm quản trị hạ tầng Linux, AWS / GCP.\n- Thành thạo Terraform, Docker, Kubernetes và GitHub Actions.\n- Kinh nghiệm giám sát với Prometheus, Grafana.",
    },
    {
      title: "QA Automation Engineer (Playwright / Vitest)",
      department: "Kiểm thử Chất lượng",
      description:
        "Xây dựng khung kiểm thử tự động cho API và End-to-End UI, tích hợp chặt chẽ vào đường ống CI/CD.",
      requirements:
        "- 2+ năm viết E2E test với Playwright hoặc Cypress.\n- Thành thạo TypeScript, kiểm thử API với Vitest/Postman.\n- Tư duy kiểm thử chặt chẽ, chú trọng trải nghiệm người dùng.",
    },
    {
      title: "Growth Marketing Lead",
      department: "Marketing",
      description:
        "Hoạch định và triển khai chiến lược tăng trưởng B2B, tối ưu phễu chuyển đổi và quản lý các kênh truyền thông số.",
      requirements:
        "- 3+ năm kinh nghiệm Growth Marketing mảng Tech / SaaS.\n- Nắm vững Google Analytics, SEO, SEM, LinkedIn Ads.\n- Tư duy ra quyết định dựa trên số liệu.",
    },
    {
      title: "Senior Technical Recruiter (HR)",
      department: "Nhân sự",
      description:
        "Săn tìm và thu hút nhân tài công nghệ, quản lý quy trình phỏng vấn và nâng cao trải nghiệm ứng viên.",
      requirements:
        "- 3+ năm tuyển dụng các vị trí kỹ thuật IT.\n- Mạng lưới ứng viên rộng qua LinkedIn, GitHub.\n- Kỹ năng đàm phán đãi ngộ và phỏng vấn đánh giá.",
    },
    {
      title: "Enterprise Account Executive (SaaS Sales)",
      department: "Kinh doanh",
      description:
        "Mở rộng khách hàng doanh nghiệp tại Việt Nam và Đông Nam Á, đàm phán hợp đồng và phát triển đối tác chiến lược.",
      requirements:
        "- 4+ năm kinh nghiệm bán phần mềm doanh nghiệp B2B SaaS.\n- Thành tích vượt chỉ tiêu doanh số.\n- Giao tiếp tiếng Anh và đàm phán chuyên nghiệp.",
    },
    {
      title: "AI & LLM Solutions Engineer",
      department: "Kỹ thuật",
      description:
        "Nghiên cứu và tích hợp mô hình ngôn ngữ lớn (LLM), Agentic AI và RAG Pipelines tự động hóa quy trình tuyển dụng.",
      requirements:
        "- 3+ năm lập trình Python / TypeScript.\n- Am hiểu Prompt Engineering, Vector DB (pgvector) và đánh giá LLM.\n- Chú trọng độ chính xác và bảo mật dữ liệu doanh nghiệp.",
    },
    {
      title: "Mobile App Developer (React Native / iOS)",
      department: "Kỹ thuật",
      description:
        "Phát triển ứng dụng di động đa nền tảng cho nhà tuyển dụng và ứng viên với khả năng đồng bộ ngoại tuyến.",
      requirements:
        "- 3+ năm React Native, TypeScript và Redux/Zustand.\n- Thành thạo native modules iOS (Swift) hoặc Android (Kotlin).\n- Kinh nghiệm phát hành ứng dụng lên App Store & Google Play.",
    },
    {
      title: "Data Platform Engineer (ClickHouse / ETL)",
      department: "Nền tảng Dữ liệu",
      description:
        "Xây dựng Data Warehouse và hệ thống phân tích thời gian thực phục vụ báo cáo tuyển dụng quy mô lớn.",
      requirements:
        "- 3+ năm SQL nâng cao, ClickHouse, Kafka và dbt/Airflow.\n- Thành thạo thiết kế Star schema và tối ưu truy vấn phân tích.\n- Kinh nghiệm luồng dữ liệu batch và streaming.",
    },
    {
      title: "Information Security & SecOps Specialist",
      department: "An toàn Thông tin",
      description:
        "Đảm bảo tuân thủ chuẩn bảo mật (ISO 27001, SOC 2, OWASP), rà quét lỗ hổng và giám sát cảnh báo xâm nhập.",
      requirements:
        "- 3+ năm trong lĩnh vực An toàn thông tin.\n- Ưu tiên chứng chỉ CISSP, CEH hoặc AWS Security.\n- Kinh nghiệm Penetration Testing và xử lý sự cố ứng dụng web.",
    },
    {
      title: "Customer Success Lead (Enterprise Tier 1)",
      department: "Chăm sóc Khách hàng",
      description:
        "Đồng hành cùng khách hàng doanh nghiệp lớn trong quá trình triển khai, đào tạo và tối ưu tỷ lệ gia hạn hợp đồng.",
      requirements:
        "- 3+ năm Customer Success hoặc Account Management mảng B2B SaaS.\n- Kỹ năng lắng nghe và giải quyết vấn đề xuất sắc.\n- Phối hợp liên phòng ban xử lý yêu cầu sản phẩm.",
    },
    {
      title: "Technical Content Writer & Documentation",
      department: "Marketing",
      description:
        "Biên soạn tài liệu hướng dẫn kỹ thuật, API Documentation, bài viết chuyên môn và nghiên cứu tình huống.",
      requirements:
        "- 2+ năm viết nội dung công nghệ song ngữ.\n- Đọc hiểu kiến trúc phần mềm và tài liệu API.\n- Văn phong rõ ràng, chuẩn SEO.",
    },
    {
      title: "Engineering Manager (Platform Team)",
      department: "Kỹ thuật",
      description:
        "Quản lý và phát triển đội ngũ 10-15 kỹ sư, tối ưu năng suất chuyển giao và xây dựng văn hóa kỹ thuật vững mạnh.",
      requirements:
        "- 2+ năm quản lý đội ngũ kỹ sư phần mềm.\n- Nền tảng kỹ thuật vững về hệ thống phân tán.\n- Kỹ năng 1-on-1, phát triển lộ trình nghề nghiệp.",
    },
    {
      title: "UI/UX Interaction Designer",
      department: "Thiết kế",
      description:
        "Thiết kế vi tương tác, chuyển động giao diện và đảm bảo tiêu chuẩn khả năng tiếp cận (WCAG Accessibility).",
      requirements:
        "- 3+ năm thiết kế tương tác cho web và mobile app.\n- Thành thạo Figma, Framer hoặc ProtoPie.\n- Nắm vững nguyên tắc WCAG 2.1.",
    },
    {
      title: "Talent Acquisition Specialist",
      department: "Nhân sự",
      description:
        "Tìm kiếm, kết nối và quản lý phễu ứng viên cho các vị trí kinh doanh, vận hành và quản lý cấp trung.",
      requirements:
        "- 2+ năm tuyển dụng đa dạng khối ngành.\n- Sàng lọc hồ sơ nhanh và đánh giá năng lực hành vi.\n- Tác phong chuyên nghiệp, chủ động.",
    },
    {
      title: "Solutions Architect (Cloud Native)",
      department: "Kỹ thuật",
      description:
        "Tư vấn và thiết kế giải pháp tích hợp hệ thống ATS vào hạ tầng ERP / HRIS hiện có của doanh nghiệp.",
      requirements:
        "- 5+ năm kiến trúc đám mây và tích hợp doanh nghiệp.\n- Am hiểu SSO (SAML / OAuth2 / OIDC), webhook bảo mật và API Gateway.\n- Kỹ năng trình bày giải pháp với cấp điều hành.",
    },
  ],
  en: [
    {
      title: "Senior Full-Stack Engineer (React / Node.js)",
      department: "Engineering",
      description:
        "We are seeking a Senior Full-Stack Engineer to architect core SaaS capabilities.\nYou will design end-to-end features across Next.js frontend workflows and NestJS backend microservices.",
      requirements:
        "- 4+ years of production experience with React, TypeScript, Next.js, and Node.js/NestJS.\n- Deep fluency with RESTful APIs, PostgreSQL, Redis, and Prisma/TypeORM.\n- Strong systems design fundamentals with Docker and CI/CD pipelines.",
    },
    {
      title: "Senior Backend Engineer (NestJS / PostgreSQL)",
      department: "Engineering",
      description:
        "Join our core platform team building low-latency, high-security multi-tenant backend services.\nYou will own relational data modeling, S3/MinIO object storage pipelines, and event-driven workers.",
      requirements:
        "- 4+ years building TypeScript backend services in Node.js and NestJS.\n- Expertise in PostgreSQL query tuning, composite indexing, and caching.\n- Production experience with SSE, WebSockets, and BullMQ queues.",
    },
    {
      title: "Lead Frontend Architect (Next.js & Performance)",
      department: "Engineering",
      description:
        "Lead our frontend architecture, Design System standards, and web accessibility posture.\nDrive best-in-class Core Web Vitals across desktop and mobile experiences.",
      requirements:
        "- 5+ years crafting modern web apps with React 19, Next.js App Router, and Tailwind CSS v4.\n- Deep expertise in performance profiling, bundle splitting, and micro-frontends.\n- Proven track record mentoring senior frontend engineers.",
    },
    {
      title: "Senior Product Designer (UI/UX & Design System)",
      department: "Design",
      description:
        "Own end-to-end user experience from discovery interviews and wireframing to polished interactive Figma prototypes.",
      requirements:
        "- 4+ years designing B2B SaaS or enterprise workflow products.\n- Mastery of Figma, design tokens, and scalable component libraries.\n- Strong product thinking and close partnership with engineering.",
    },
    {
      title: "Senior Product Manager (B2B SaaS)",
      department: "Product",
      description:
        "Define product vision, prioritize the B2B SaaS roadmap, and partner with engineering and design in Agile sprints.",
      requirements:
        "- 3+ years of B2B SaaS product management experience.\n- Sharp quantitative funnel analysis and customer discovery skills.\n- Clear executive communication and stakeholder alignment.",
    },
    {
      title: "DevOps & Cloud Infrastructure Engineer (AWS / K8s)",
      department: "DevOps",
      description:
        "Manage multi-region AWS cloud infrastructure, container orchestration with Kubernetes, and 99.99% SLA reliability.",
      requirements:
        "- 3+ years operating Linux, AWS/GCP production environments.\n- Proficient with Terraform, Docker, Kubernetes, and GitHub Actions.\n- Hands-on observability with Prometheus, Grafana, and alerting.",
    },
    {
      title: "QA Automation Engineer (Playwright / Vitest)",
      department: "Quality Assurance",
      description:
        "Build automated API and End-to-End browser testing frameworks integrated directly into pull-request CI gates.",
      requirements:
        "- 2+ years writing E2E suites using Playwright or Cypress.\n- Solid TypeScript skills with Vitest, Jest, and contract testing.\n- Detail-oriented quality advocate focused on regression prevention.",
    },
    {
      title: "Growth Marketing Lead",
      department: "Marketing",
      description:
        "Plan and execute B2B user acquisition campaigns, optimize conversion funnels, and scale high-intent digital channels.",
      requirements:
        "- 3+ years leading B2B SaaS growth marketing programs.\n- Hands-on mastery of GA4, SEO/SEM, LinkedIn Ads, and attribution.\n- Rigorous experimentation and data-driven prioritization.",
    },
    {
      title: "Senior Technical Recruiter (HR)",
      department: "Human Resources",
      description:
        "Partner with engineering leaders to source top technical talent, streamline interview loops, and elevate candidate experience.",
      requirements:
        "- 3+ years full-cycle technical recruiting for SWE, PM, and Design roles.\n- Strong sourcing network across LinkedIn and GitHub.\n- Skilled at structured evaluation and offer negotiation.",
    },
    {
      title: "Enterprise Account Executive (SaaS Sales)",
      department: "Sales",
      description:
        "Expand enterprise accounts globally, run consultative product demos, and close multi-year SaaS partnerships.",
      requirements:
        "- 4+ years closing B2B enterprise software deals.\n- Proven track record exceeding annual quota targets.\n- Fluency in MEDDIC qualification and executive negotiation.",
    },
    {
      title: "AI & LLM Solutions Engineer",
      department: "Engineering",
      description:
        "Design and ship production LLM pipelines, structured evaluation rubrics, and RAG workflows for intelligent recruiting automation.",
      requirements:
        "- 3+ years shipping Python and TypeScript production systems.\n- Deep hands-on experience with prompt engineering, pgvector, and evals.\n- Strong focus on determinism, guardrails, and tenant privacy.",
    },
    {
      title: "Mobile App Developer (React Native / iOS)",
      department: "Engineering",
      description:
        "Build cross-platform mobile apps for hiring managers and interviewers with fast offline-capable workflows.",
      requirements:
        "- 3+ years with React Native, TypeScript, and modern state management.\n- Familiarity with native iOS (Swift) or Android (Kotlin) modules.\n- Experience shipping and maintaining apps on App Store and Google Play.",
    },
    {
      title: "Data Platform Engineer (ClickHouse / ETL)",
      department: "Data Platform",
      description:
        "Architect analytical warehouses and real-time event pipelines powering high-volume hiring metrics.",
      requirements:
        "- 3+ years with advanced SQL, ClickHouse, Kafka, and dbt/Airflow.\n- Proven experience modeling star schemas and tuning analytical queries.\n- Background building reliable batch and streaming ETL jobs.",
    },
    {
      title: "Information Security & SecOps Specialist",
      department: "Security",
      description:
        "Drive ISO 27001 / SOC 2 readiness, OWASP hardening, vulnerability triage, and intrusion alerting.",
      requirements:
        "- 3+ years in application or infrastructure security.\n- Security certifications (CISSP, CEH, or AWS Security) preferred.\n- Hands-on web penetration testing and incident remediation.",
    },
    {
      title: "Customer Success Lead (Enterprise Tier 1)",
      department: "Customer Success",
      description:
        "Guide flagship enterprise accounts through onboarding, admin enablement, and quarterly business reviews.",
      requirements:
        "- 3+ years in B2B SaaS Customer Success or Account Management.\n- Strong consultative problem-solving and executive relationship skills.\n- Cross-functional collaboration to champion customer roadmap feedback.",
    },
    {
      title: "Technical Content Writer & Documentation",
      department: "Marketing",
      description:
        "Author clear developer documentation, OpenAPI guides, engineering blog posts, and B2B customer case studies.",
      requirements:
        "- 2+ years producing B2B technical content and API docs.\n- Ability to read codebases, architecture diagrams, and OpenAPI specs.\n- Crisp, structured, SEO-aware editorial craft.",
    },
    {
      title: "Engineering Manager (Platform Team)",
      department: "Engineering",
      description:
        "Lead and mentor a team of 10-15 engineers, elevate delivery velocity, and foster healthy engineering culture.",
      requirements:
        "- 2+ years managing high-performing software engineering teams.\n- Strong technical foundation in distributed SaaS architectures.\n- Skilled in 1-on-1 coaching, career ladders, and execution clarity.",
    },
    {
      title: "UI/UX Interaction Designer",
      department: "Design",
      description:
        "Craft fluid micro-interactions, purposeful motion systems, and WCAG-compliant accessible web interfaces.",
      requirements:
        "- 3+ years specializing in interaction and motion design.\n- Fluent in Figma, ProtoPie, Framer, or interactive web prototyping.\n- Solid grounding in WCAG 2.1 AA accessibility standards.",
    },
    {
      title: "Talent Acquisition Specialist",
      department: "Human Resources",
      description:
        "Source, screen, and manage candidate pipelines across operations, GTM, and mid-level business roles.",
      requirements:
        "- 2+ years running full-cycle corporate recruiting.\n- Fast resume triage and structured behavioral interviewing skills.\n- Organized, responsive, and candidate-centric.",
    },
    {
      title: "Solutions Architect (Cloud Native)",
      department: "Engineering",
      description:
        "Design tailored enterprise integration architectures connecting our ATS with customer HRIS and ERP stacks.",
      requirements:
        "- 5+ years in cloud architecture and enterprise systems integration.\n- Deep expertise with SAML/OIDC SSO, webhook security, and API gateways.\n- Executive presence working directly with customer CTO/CIO teams.",
    },
  ],
};

interface BilingualTrackingSpec {
  nameVi: string;
  nameEn: string;
  source: SourcingChannel;
  customSourceVi?: string | null;
  customSourceEn?: string | null;
  jobIndex: number | null;
  campaign: string;
  medium: string;
  utmSource: string;
  utmMedium: string;
  utmCampaign: string;
  utmTerm: string | null;
  utmContent: string | null;
  clicksCount: number;
  isActive: boolean;
  ageDays: number;
  token: string;
}

const TRACKING_LINK_SPECS: readonly BilingualTrackingSpec[] = [
  {
    nameVi: "LinkedIn - Chiến dịch Tuyển dụng Tech Q3",
    nameEn: "LinkedIn - Tech Hiring Campaign Q3",
    source: SourcingChannel.LINKEDIN,
    jobIndex: 0,
    campaign: "tech-q3-2026",
    medium: "social",
    utmSource: "linkedin",
    utmMedium: "social",
    utmCampaign: "tech-q3-2026",
    utmTerm: "fullstack-lead",
    utmContent: "sponsored-feed-ad",
    clicksCount: 840,
    isActive: true,
    ageDays: 45,
    token: "lnk-li-q3-fullstack",
  },
  {
    nameVi: "LinkedIn - Nhắn tin trực tiếp Recruiter InMail",
    nameEn: "LinkedIn - Recruiter Direct InMail",
    source: SourcingChannel.LINKEDIN,
    jobIndex: 1,
    campaign: "inmail-backend-direct",
    medium: "inmail",
    utmSource: "linkedin",
    utmMedium: "inmail",
    utmCampaign: "inmail-backend-direct",
    utmTerm: "senior-backend",
    utmContent: "talent-solutions-msg",
    clicksCount: 260,
    isActive: true,
    ageDays: 30,
    token: "lnk-li-inmail-backend",
  },
  {
    nameVi: "Indeed - Tin tài trợ Lập trình viên Backend",
    nameEn: "Indeed - Sponsored Backend Developer",
    source: SourcingChannel.INDEED,
    jobIndex: 1,
    campaign: "indeed-sponsored",
    medium: "job-board",
    utmSource: "indeed",
    utmMedium: "job-board",
    utmCampaign: "indeed-sponsored",
    utmTerm: "backend-nodejs",
    utmContent: "premium-placement",
    clicksCount: 520,
    isActive: true,
    ageDays: 40,
    token: "lnk-indeed-backend",
  },
  {
    nameVi: "Google for Jobs - Lập chỉ mục tự nhiên",
    nameEn: "Google for Jobs - Organic Indexing",
    source: SourcingChannel.GOOGLE_JOBS,
    jobIndex: null,
    campaign: "google-jobs-schema",
    medium: "job-board",
    utmSource: "google-jobs",
    utmMedium: "job-board",
    utmCampaign: "google-jobs-schema",
    utmTerm: "job-search",
    utmContent: "rich-snippet",
    clicksCount: 920,
    isActive: true,
    ageDays: 55,
    token: "lnk-google-organic",
  },
  {
    nameVi: "Facebook - Cộng đồng Lập trình viên JS/TS",
    nameEn: "Facebook - JS/TS Engineering Community",
    source: SourcingChannel.FACEBOOK,
    jobIndex: 0,
    campaign: "fb-community-post",
    medium: "social",
    utmSource: "facebook",
    utmMedium: "social",
    utmCampaign: "fb-community-post",
    utmTerm: "reactjs-devs",
    utmContent: "pinned-post",
    clicksCount: 460,
    isActive: true,
    ageDays: 35,
    token: "lnk-fb-js-community",
  },
  {
    nameVi: "X / Twitter - Chuỗi bài tuyển dụng từ Founder",
    nameEn: "X / Twitter - Founder Hiring Thread",
    source: SourcingChannel.TWITTER_X,
    jobIndex: 0,
    campaign: "twitter-founder-q3",
    medium: "social",
    utmSource: "twitter",
    utmMedium: "social",
    utmCampaign: "twitter-founder-q3",
    utmTerm: "tech-lead",
    utmContent: "retweet-thread",
    clicksCount: 380,
    isActive: true,
    ageDays: 28,
    token: "lnk-x-founder-thread",
  },
  {
    nameVi: "Reddit - Nhóm r/forhire & công nghệ Việt Nam",
    nameEn: "Reddit - r/forhire & Engineering Threads",
    source: SourcingChannel.REDDIT,
    jobIndex: 3,
    campaign: "reddit-monthly-hiring",
    medium: "social",
    utmSource: "reddit",
    utmMedium: "social",
    utmCampaign: "reddit-monthly-hiring",
    utmTerm: "product-designer",
    utmContent: "monthly-thread-comment",
    clicksCount: 195,
    isActive: true,
    ageDays: 20,
    token: "lnk-reddit-qa-job",
  },
  {
    nameVi: "WeWorkRemotely - Tìm kiếm ứng viên Remote",
    nameEn: "WeWorkRemotely - Remote Global Search",
    source: SourcingChannel.WE_WORK_REMOTELY,
    jobIndex: 0,
    campaign: "wwr-featured-listing",
    medium: "job-board",
    utmSource: "weworkremotely",
    utmMedium: "job-board",
    utmCampaign: "wwr-featured-listing",
    utmTerm: "remote-fullstack",
    utmContent: "highlighted-listing",
    clicksCount: 620,
    isActive: true,
    ageDays: 42,
    token: "lnk-wwr-remote-dev",
  },
  {
    nameVi: "Stack Overflow - Kênh tuyển dụng Kỹ sư trực tiếp",
    nameEn: "Stack Overflow - Developer Talent Direct",
    source: SourcingChannel.STACK_OVERFLOW,
    jobIndex: 4,
    campaign: "stackoverflow-talent",
    medium: "job-board",
    utmSource: "stackoverflow",
    utmMedium: "job-board",
    utmCampaign: "stackoverflow-talent",
    utmTerm: "product-manager",
    utmContent: "sidebar-banner",
    clicksCount: 290,
    isActive: true,
    ageDays: 32,
    token: "lnk-so-talent-direct",
  },
  {
    nameVi: "Glassdoor - Hồ sơ Nhà tuyển dụng Xác thực",
    nameEn: "Glassdoor - Verified Employer Profile",
    source: SourcingChannel.GLASSDOOR,
    jobIndex: null,
    campaign: "glassdoor-brand-hub",
    medium: "job-board",
    utmSource: "glassdoor",
    utmMedium: "job-board",
    utmCampaign: "glassdoor-brand-hub",
    utmTerm: "company-review",
    utmContent: "profile-cta",
    clicksCount: 410,
    isActive: true,
    ageDays: 50,
    token: "lnk-glassdoor-hub",
  },
  {
    nameVi: "Handshake - Kết nối Sinh viên & Mới tốt nghiệp",
    nameEn: "Handshake - Campus & New Grad Outreach",
    source: SourcingChannel.HANDSHAKE,
    jobIndex: 5,
    campaign: "handshake-fall-grad",
    medium: "university",
    utmSource: "handshake",
    utmMedium: "university",
    utmCampaign: "handshake-fall-grad",
    utmTerm: "cloud-devops",
    utmContent: "campus-fair-link",
    clicksCount: 165,
    isActive: true,
    ageDays: 18,
    token: "lnk-handshake-grad",
  },
  {
    nameVi: "Email - Bản tin Cơ hội nghề nghiệp hàng tháng",
    nameEn: "Email - Monthly Tech Talent Newsletter",
    source: SourcingChannel.EMAIL,
    jobIndex: null,
    campaign: "talent-newsletter-aug2026",
    medium: "email",
    utmSource: "email",
    utmMedium: "email",
    utmCampaign: "talent-newsletter-aug2026",
    utmTerm: "tech-digest",
    utmContent: "open-positions-section",
    clicksCount: 340,
    isActive: true,
    ageDays: 35,
    token: "lnk-email-newsletter",
  },
  {
    nameVi: "Giới thiệu nội bộ - Chương trình Thưởng nhân viên",
    nameEn: "Referral - Internal Employee Referral Program",
    source: SourcingChannel.REFERRAL,
    jobIndex: null,
    campaign: "internal-referral-2026",
    medium: "referral",
    utmSource: "referral",
    utmMedium: "referral",
    utmCampaign: "internal-referral-2026",
    utmTerm: "staff-referral",
    utmContent: "slack-announcement",
    clicksCount: 280,
    isActive: true,
    ageDays: 60,
    token: "lnk-internal-referral",
  },
  {
    nameVi: "Headhunt - Adecco Vietnam Săn nhân tài cấp cao",
    nameEn: "Agency - Robert Half Executive Search",
    source: SourcingChannel.AGENCY,
    jobIndex: 6,
    campaign: "agency-exec-search",
    medium: "agency",
    utmSource: "agency",
    utmMedium: "agency",
    utmCampaign: "agency-exec-search",
    utmTerm: "qa-automation",
    utmContent: "executive-search",
    clicksCount: 110,
    isActive: true,
    ageDays: 22,
    token: "lnk-agency-adecco",
  },
  {
    nameVi: "Trang Tuyển dụng - Cổng Việc làm Chính thức",
    nameEn: "Career Site - Official Hiring Portal",
    source: SourcingChannel.CAREER_SITE,
    jobIndex: null,
    campaign: "careers-direct-brand",
    medium: "career-portal",
    utmSource: "careers-site",
    utmMedium: "career-portal",
    utmCampaign: "careers-direct-brand",
    utmTerm: "open-roles",
    utmContent: "navbar-apply-now",
    clicksCount: 1450,
    isActive: true,
    ageDays: 70,
    token: "lnk-career-site-main",
  },
  {
    nameVi: "Sự kiện Startup - Hội nghị TechInAsia Vietnam",
    nameEn: "SaaS Summit - SaaStr Annual Hiring Booth",
    source: SourcingChannel.OTHER,
    customSourceVi: "TechInAsia Việt Nam",
    customSourceEn: "SaaStr Annual 2026",
    jobIndex: 8,
    campaign: "event-hiring-2026",
    medium: "event-partner",
    utmSource: "event-partner",
    utmMedium: "event-partner",
    utmCampaign: "event-hiring-2026",
    utmTerm: "tech-recruiter",
    utmContent: "event-directory",
    clicksCount: 180,
    isActive: true,
    ageDays: 16,
    token: "lnk-techinasia-fair",
  },
  {
    nameVi: "LinkedIn - Solutions Architect (Đã tạm dừng)",
    nameEn: "LinkedIn - Senior Cloud Architect (Paused)",
    source: SourcingChannel.LINKEDIN,
    jobIndex: 9,
    campaign: "li-arch-paused",
    medium: "social",
    utmSource: "linkedin",
    utmMedium: "social",
    utmCampaign: "li-arch-paused",
    utmTerm: "enterprise-sales",
    utmContent: "sponsored-feed",
    clicksCount: 95,
    isActive: false,
    ageDays: 60,
    token: "lnk-li-arch-paused",
  },
  {
    nameVi: "X / Twitter - Chiến dịch mới mở (Chưa có lượt nhấp)",
    nameEn: "X / Twitter - Newly Launched Campaign (Zero Clicks)",
    source: SourcingChannel.TWITTER_X,
    jobIndex: 1,
    campaign: "twitter-fresh-launch",
    medium: "social",
    utmSource: "twitter",
    utmMedium: "social",
    utmCampaign: "twitter-fresh-launch",
    utmTerm: "backend-hire",
    utmContent: "fresh-post",
    clicksCount: 0,
    isActive: true,
    ageDays: 1,
    token: "lnk-x-fresh-zero",
  },
  {
    nameVi: "LinkedIn - Trang Doanh nghiệp Chính thức",
    nameEn: "LinkedIn - Official Company Page Life",
    source: SourcingChannel.LINKEDIN,
    jobIndex: null,
    campaign: "company-page-hiring",
    medium: "social",
    utmSource: "linkedin",
    utmMedium: "social",
    utmCampaign: "company-page-hiring",
    utmTerm: "tech-careers",
    utmContent: "header-button",
    clicksCount: 650,
    isActive: true,
    ageDays: 60,
    token: "lnk-li-org-page",
  },
  {
    nameVi: "Indeed - Đồng bộ Nguồn tin Miễn phí",
    nameEn: "Indeed - Free Organic Feed Sync",
    source: SourcingChannel.INDEED,
    jobIndex: null,
    campaign: "indeed-organic-feed",
    medium: "job-board",
    utmSource: "indeed",
    utmMedium: "job-board",
    utmCampaign: "indeed-organic-feed",
    utmTerm: null,
    utmContent: null,
    clicksCount: 310,
    isActive: true,
    ageDays: 50,
    token: "lnk-indeed-feed",
  },
  {
    nameVi: "Facebook - Quảng cáo Nhắm lại Ứng viên Tech",
    nameEn: "Facebook - Ads Retargeting Tech Talent",
    source: SourcingChannel.FACEBOOK,
    jobIndex: 2,
    campaign: "fb-retargeting-devops",
    medium: "paid-social",
    utmSource: "facebook",
    utmMedium: "paid-social",
    utmCampaign: "fb-retargeting-devops",
    utmTerm: "frontend-lead",
    utmContent: "carousel-ad",
    clicksCount: 230,
    isActive: true,
    ageDays: 25,
    token: "lnk-fb-devops-ads",
  },
  {
    nameVi: "Ngày hội Việc làm - ĐH Bách Khoa TP.HCM",
    nameEn: "University Fair - UC Berkeley Career Fair",
    source: SourcingChannel.OTHER,
    customSourceVi: "ĐH Bách Khoa TP.HCM - Job Fair",
    customSourceEn: "UC Berkeley Career Fair",
    jobIndex: 7,
    campaign: "jobfair-2026",
    medium: "offline-event",
    utmSource: "jobfair",
    utmMedium: "offline-event",
    utmCampaign: "jobfair-2026",
    utmTerm: "growth-marketing",
    utmContent: "booth-qr-code",
    clicksCount: 220,
    isActive: true,
    ageDays: 14,
    token: "lnk-bk-jobfair-2026",
  },
  {
    nameVi: "Triển lãm Công nghệ - TopDev Tech Expo 2026",
    nameEn: "Tech Expo - TechCrunch Disrupt 2026",
    source: SourcingChannel.OTHER,
    customSourceVi: "TopDev Tech Expo Việt Nam",
    customSourceEn: "TechCrunch Disrupt 2026",
    jobIndex: null,
    campaign: "techexpo-autumn",
    medium: "sponsorship",
    utmSource: "techexpo",
    utmMedium: "sponsorship",
    utmCampaign: "techexpo-autumn",
    utmTerm: "all-tech-roles",
    utmContent: "flyer-badge-qr",
    clicksCount: 430,
    isActive: true,
    ageDays: 26,
    token: "lnk-topdev-expo",
  },
  {
    nameVi: "Indeed - Chiến dịch cũ (Đã đóng)",
    nameEn: "Indeed - Closed Position Promotion",
    source: SourcingChannel.INDEED,
    jobIndex: 2,
    campaign: "indeed-old",
    medium: "job-board",
    utmSource: "indeed",
    utmMedium: "job-board",
    utmCampaign: "indeed-old",
    utmTerm: "frontend-old",
    utmContent: "standard-listing",
    clicksCount: 120,
    isActive: false,
    ageDays: 65,
    token: "lnk-indeed-devops-closed",
  },
];

export const SEED_TRACKING_LINKS_BY_LOCALE: Record<
  OrgLanguage,
  readonly SeedTrackingLinkTemplate[]
> = {
  vi: TRACKING_LINK_SPECS.map((item) => ({
    name: item.nameVi,
    source: item.source,
    customSource: item.customSourceVi ?? null,
    jobIndex: item.jobIndex,
    campaign: item.campaign,
    medium: item.medium,
    utmSource: item.utmSource,
    utmMedium: item.utmMedium,
    utmCampaign: item.utmCampaign,
    utmTerm: item.utmTerm,
    utmContent: item.utmContent,
    clicksCount: item.clicksCount,
    isActive: item.isActive,
    ageDays: item.ageDays,
    token: item.token,
  })),
  en: TRACKING_LINK_SPECS.map((item) => ({
    name: item.nameEn,
    source: item.source,
    customSource: item.customSourceEn ?? null,
    jobIndex: item.jobIndex,
    campaign: item.campaign,
    medium: item.medium,
    utmSource: item.utmSource,
    utmMedium: item.utmMedium,
    utmCampaign: item.utmCampaign,
    utmTerm: item.utmTerm,
    utmContent: item.utmContent,
    clicksCount: item.clicksCount,
    isActive: item.isActive,
    ageDays: item.ageDays,
    token: item.token,
  })),
};

const VIETNAMESE_LAST_NAMES = [
  "Nguyễn",
  "Trần",
  "Lê",
  "Phạm",
  "Hoàng",
  "Huỳnh",
  "Phan",
  "Vũ",
  "Võ",
  "Đặng",
  "Bùi",
  "Đỗ",
  "Hồ",
  "Ngô",
  "Dương",
  "Lý",
  "Đoàn",
  "Trịnh",
  "Lưu",
  "Mai",
] as const;
const VIETNAMESE_MIDDLE_NAMES = [
  "Văn",
  "Thị",
  "Hồng",
  "Minh",
  "Đức",
  "Hoàng",
  "Thanh",
  "Quốc",
  "Gia",
  "Hải",
  "Đình",
  "Xuân",
  "Ngọc",
  "Tuấn",
  "Bảo",
  "Anh",
  "Phương",
  "Thu",
  "Khánh",
  "Hữu",
] as const;
const VIETNAMESE_FIRST_NAMES = [
  "An",
  "Bình",
  "Cường",
  "Dũng",
  "Em",
  "Phong",
  "Giang",
  "Hương",
  "Huy",
  "Khoa",
  "Linh",
  "Minh",
  "Nam",
  "Oanh",
  "Phúc",
  "Quân",
  "Sơn",
  "Trang",
  "Tùng",
  "Uyên",
  "Việt",
  "Xuân",
  "Yến",
  "Thắng",
  "Thảo",
  "Hà",
  "Kiên",
  "Tú",
  "Hậu",
  "Loan",
] as const;

const INTL_FIRST_NAMES = [
  "James",
  "Alexander",
  "Sarah",
  "Emily",
  "Michael",
  "David",
  "Jessica",
  "Daniel",
  "Sophia",
  "Lucas",
  "Oliver",
  "Emma",
  "Ethan",
  "Liam",
  "Ava",
  "Noah",
  "Chloe",
  "Mason",
  "Grace",
  "Logan",
  "Benjamin",
  "Charlotte",
  "Henry",
  "Amelia",
] as const;
const INTL_LAST_NAMES = [
  "Smith",
  "Johnson",
  "Williams",
  "Brown",
  "Jones",
  "Miller",
  "Davis",
  "Wilson",
  "Anderson",
  "Taylor",
  "Thomas",
  "Moore",
  "Jackson",
  "Martin",
  "Lee",
  "Perez",
  "Thompson",
  "White",
  "Harris",
  "Sanchez",
  "Clark",
  "Ramirez",
  "Lewis",
  "Robinson",
] as const;

const FEMALE_HINTS = [
  "Thị",
  "Hồng",
  "Thảo",
  "Hương",
  "Trang",
  "Uyên",
  "Yến",
  "Loan",
  "Oanh",
  "Linh",
  "Sarah",
  "Emily",
  "Jessica",
  "Sophia",
  "Emma",
  "Ava",
  "Chloe",
  "Grace",
  "Charlotte",
  "Amelia",
];
const MALE_HINTS = [
  "Văn",
  "Đức",
  "Hoàng",
  "Quốc",
  "Hải",
  "Tuấn",
  "Dũng",
  "Cường",
  "Nam",
  "Thắng",
  "Kiên",
  "Tú",
  "James",
  "Alexander",
  "Michael",
  "David",
  "Daniel",
  "Lucas",
  "Oliver",
  "Ethan",
  "Liam",
  "Noah",
  "Mason",
  "Logan",
  "Benjamin",
  "Henry",
];

function getCandidateDemographics(
  name: string,
  index: number,
): { gender: "MALE" | "FEMALE" | "OTHER"; dateOfBirth: Date } {
  let gender: "MALE" | "FEMALE" | "OTHER" = index % 2 === 0 ? "MALE" : "FEMALE";
  if (FEMALE_HINTS.some((h) => name.includes(h))) gender = "FEMALE";
  else if (MALE_HINTS.some((h) => name.includes(h))) gender = "MALE";
  const birthYear = 1988 + (index % 15);
  const birthMonth = (index % 12) + 1;
  const birthDay = ((index * 3) % 27) + 1;
  return {
    gender,
    dateOfBirth: new Date(Date.UTC(birthYear, birthMonth - 1, birthDay)),
  };
}

export function buildCandidatePoolForLocale(
  locale: OrgLanguage,
  count: number,
): SeedCandidateTemplate[] {
  const result: SeedCandidateTemplate[] = [];
  if (locale === "vi") {
    let idx = 0;
    for (const ln of VIETNAMESE_LAST_NAMES) {
      for (const mn of VIETNAMESE_MIDDLE_NAMES) {
        for (const fn of VIETNAMESE_FIRST_NAMES) {
          if (result.length >= count) return result;
          idx++;
          const name = `${ln} ${mn} ${fn}`;
          const slug = name
            .normalize("NFD")
            .replace(/[\u0300-\u036f]/g, "")
            .replace(/[đĐ]/g, "d")
            .toLowerCase()
            .replace(/[^a-z0-9]/g, ".");
          const demo = getCandidateDemographics(name, idx);
          result.push({
            name,
            firstName: fn,
            lastName: `${ln} ${mn}`,
            email: `${slug}.${idx + 10}@example.com`,
            phone: `09${String(10000000 + idx * 137).slice(-8)}`,
            ...demo,
          });
        }
      }
    }
    return result;
  }

  let idx = 0;
  for (const fn of INTL_FIRST_NAMES) {
    for (const ln of INTL_LAST_NAMES) {
      if (result.length >= count) return result;
      idx++;
      const name = `${fn} ${ln}`;
      const slug = name.toLowerCase().replace(/[^a-z0-9]/g, ".");
      const demo = getCandidateDemographics(name, idx);
      result.push({
        name,
        firstName: fn,
        lastName: ln,
        email: `${slug}.${idx + 500}@example.com`,
        phone: `+1-415-555-${String(1000 + idx * 17).slice(-4)}`,
        ...demo,
      });
    }
  }
  return result;
}
