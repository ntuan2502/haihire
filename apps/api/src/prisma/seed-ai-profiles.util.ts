import type {
  JobApplicationFormConfig,
  JobScoringConfig,
  OrgLanguage,
  ScreeningAnswerItem,
  ScreeningQuestion,
} from "@haihire/shared";
import type {
  CandidateCvTemplateInput,
  SeedCvExperienceEntry,
  SeedCvProjectEntry,
} from "./seed-cv-pdf.util.ts";

export interface SeedJobBlueprintTemplates {
  applicationFormConfig: JobApplicationFormConfig;
  scoringConfig: JobScoringConfig;
}

export type AiTestScenarioKind =
  | "strong"
  | "good"
  | "junior"
  | "mismatch"
  | "no_cv"
  | "scanned"
  | "truncated"
  | "prompt_injection";

interface DomainCvProfile {
  skills: string[];
  experiences: SeedCvExperienceEntry[];
  projects: SeedCvProjectEntry[];
  certifications: string[];
  education: string;
}

/**
 * Generates domain-specific Application Form questions and AI Scoring Criteria for each of the 20 base roles.
 * Intentionally leaves role indices 6 (QA Automation) and 7 (Growth Marketing) without scoring criteria
 * so users can test "Generate criteria with AI" and balanced fallback scoring.
 */
export function buildJobBlueprintTemplates(
  roleIndex: number,
  roleTitle: string,
  department: string,
  locale: OrgLanguage = "vi",
): SeedJobBlueprintTemplates {
  const normalizedIdx = ((roleIndex % 20) + 20) % 20;
  const formConfig = buildApplicationFormForRole(
    normalizedIdx,
    roleTitle,
    department,
    locale,
  );
  const scoringConfig = buildScoringConfigForRole(
    normalizedIdx,
    roleTitle,
    department,
    locale,
  );
  return {
    applicationFormConfig: formConfig,
    scoringConfig,
  };
}

function buildApplicationFormForRole(
  idx: number,
  roleTitle: string,
  department: string,
  locale: OrgLanguage,
): JobApplicationFormConfig {
  const sharedMode = idx === 0 || idx === 1 ? "optional" : "required";

  const roleQuestionsMap: Record<number, ScreeningQuestion[]> =
    locale === "vi"
      ? {
          0: [
            {
              id: "fs-years",
              text: "Số năm kinh nghiệm sản xuất với React, TypeScript và Node.js/NestJS?",
              type: "number",
              required: true,
            },
            {
              id: "fs-stack",
              text: "Những công nghệ nào bạn đã trực tiếp vận hành ở môi trường Production?",
              type: "multiple_choice",
              required: true,
              options: [
                "React / Next.js App Router",
                "NestJS / Express TypeScript",
                "PostgreSQL & Prisma / TypeORM",
                "Redis & Message Queues (BullMQ)",
                "Docker & CI/CD Pipelines",
              ],
            },
            {
              id: "fs-arch",
              text: "Mô tả một bài toán tối ưu hiệu năng Frontend hoặc Backend API mà bạn từng giải quyết (kèm số liệu đo lường nếu có).",
              type: "long_text",
              required: true,
            },
            {
              id: "fs-notice",
              text: "Thời gian sẵn sàng nhận việc nếu trúng tuyển?",
              type: "single_choice",
              required: true,
              options: [
                "Nhận việc ngay",
                "Sau 15 ngày",
                "Sau 30 ngày",
                "Thỏa thuận",
              ],
            },
            {
              id: "fs-hybrid",
              text: "Bạn có sẵn sàng tham gia làm việc Hybrid cùng team tại văn phòng 2-3 ngày/tuần không?",
              type: "yes_no",
              required: false,
            },
          ],
          1: [
            {
              id: "be-years",
              text: "Số năm kinh nghiệm chuyên sâu với Node.js / NestJS và PostgreSQL?",
              type: "number",
              required: true,
            },
            {
              id: "be-patterns",
              text: "Những mẫu thiết kế & hạ tầng Backend nào bạn đã triển khai thực tế?",
              type: "multiple_choice",
              required: true,
              options: [
                "PostgreSQL Indexing & Query Tuning",
                "Row-Level Security / Multi-tenancy",
                "BullMQ / Kafka Background Queues",
                "Server-Sent Events (SSE) / WebSockets",
                "MinIO / AWS S3 Object Storage",
              ],
            },
            {
              id: "be-scale",
              text: "Chia sẻ kinh nghiệm thiết kế database migration không downtime hoặc xử lý queue retry / dead-letter.",
              type: "long_text",
              required: true,
            },
            {
              id: "be-english",
              text: "Mức độ tự tin đọc tài liệu kiến trúc và viết RFC bằng tiếng Anh?",
              type: "single_choice",
              required: true,
              options: [
                "Thành thạo hoàn toàn",
                "Đọc viết kỹ thuật tốt",
                "Cơ bản",
              ],
            },
            {
              id: "be-start-date",
              text: "Ngày dự kiến sớm nhất bạn có thể bắt đầu nhận việc?",
              type: "date",
              required: false,
            },
            {
              id: "be-headline",
              text: "Một câu tóm tắt điểm mạnh kỹ thuật lớn nhất của bạn",
              type: "short_text",
              required: false,
            },
            {
              id: "be-system-doc",
              text: "Đính kèm sơ đồ kiến trúc hoặc tài liệu mẫu (PDF)",
              type: "file_upload",
              required: false,
            },
          ],
          2: [
            {
              id: "fe-years",
              text: "Số năm kinh nghiệm xây dựng Design System và tối ưu Core Web Vitals?",
              type: "number",
              required: true,
            },
            {
              id: "fe-stack",
              text: "Các kỹ thuật tối ưu Frontend bạn đã áp dụng thành công?",
              type: "multiple_choice",
              required: true,
              options: [
                "Next.js App Router & Streaming SSR",
                "Core Web Vitals (LCP/INP/CLS)",
                "Bundle Splitting & Tree Shaking",
                "WCAG Accessibility (a11y)",
                "React Profiling & Memoization",
              ],
            },
            {
              id: "fe-case",
              text: "Nêu ví dụ cụ thể bạn đã giảm bundle size hoặc cải thiện LCP cho một ứng dụng thực tế.",
              type: "long_text",
              required: true,
            },
          ],
          3: [
            {
              id: "pd-portfolio",
              text: "Đường dẫn Portfolio / Figma Case Studies của bạn",
              type: "url",
              required: false,
            },
            {
              id: "pd-years",
              text: "Số năm kinh nghiệm thiết kế sản phẩm B2B SaaS / Enterprise?",
              type: "number",
              required: true,
            },
            {
              id: "pd-methods",
              text: "Phương pháp nghiên cứu & xây dựng Design System bạn thường áp dụng?",
              type: "multiple_choice",
              required: true,
              options: [
                "Phỏng vấn người dùng & Usability Testing",
                "Design Tokens (Màu sắc/Khoảng cách/Typography)",
                "Figma Auto-Layout & Variants",
                "Tài liệu bàn giao cho Kỹ sư (Handoff)",
              ],
            },
            {
              id: "pd-impact",
              text: "Mô tả 1 case study thiết kế lại luồng phức tạp giúp cải thiện tỷ lệ hoàn thành tác vụ hoặc mức độ hài lòng người dùng.",
              type: "long_text",
              required: true,
            },
            {
              id: "pd-portfolio-pdf",
              text: "Tệp PDF Portfolio / Case Study bổ sung (không bắt buộc)",
              type: "file_upload",
              required: false,
            },
          ],
        }
      : {
          0: [
            {
              id: "fs-years",
              text: "How many years of production experience do you have with React, TypeScript, and Node.js/NestJS?",
              type: "number",
              required: true,
            },
            {
              id: "fs-stack",
              text: "Which technologies have you operated directly in production?",
              type: "multiple_choice",
              required: true,
              options: [
                "React / Next.js App Router",
                "NestJS / Express TypeScript",
                "PostgreSQL & Prisma / TypeORM",
                "Redis & Message Queues (BullMQ)",
                "Docker & CI/CD Pipelines",
              ],
            },
            {
              id: "fs-arch",
              text: "Describe a frontend or backend performance bottleneck you resolved in production (include metrics if available).",
              type: "long_text",
              required: true,
            },
            {
              id: "fs-notice",
              text: "What is your earliest availability to start if offered?",
              type: "single_choice",
              required: true,
              options: [
                "Immediately",
                "2 weeks notice",
                "1 month notice",
                "Flexible",
              ],
            },
            {
              id: "fs-hybrid",
              text: "Are you comfortable collaborating hybrid in-office 2-3 days per week?",
              type: "yes_no",
              required: false,
            },
          ],
          1: [
            {
              id: "be-years",
              text: "How many years of specialized experience do you have with Node.js / NestJS and PostgreSQL?",
              type: "number",
              required: true,
            },
            {
              id: "be-patterns",
              text: "Which backend infrastructure patterns have you designed and shipped?",
              type: "multiple_choice",
              required: true,
              options: [
                "PostgreSQL Indexing & Query Tuning",
                "Row-Level Security / Multi-tenancy",
                "BullMQ / Kafka Background Queues",
                "Server-Sent Events (SSE) / WebSockets",
                "MinIO / AWS S3 Object Storage",
              ],
            },
            {
              id: "be-scale",
              text: "Share your experience implementing zero-downtime schema migrations or queue retry / dead-letter handling.",
              type: "long_text",
              required: true,
            },
            {
              id: "be-english",
              text: "How comfortable are you authoring architecture RFCs and technical specs in English?",
              type: "single_choice",
              required: true,
              options: [
                "Native / Full Professional",
                "Strong Technical Writing",
                "Conversational",
              ],
            },
            {
              id: "be-start-date",
              text: "Earliest available start date?",
              type: "date",
              required: false,
            },
            {
              id: "be-headline",
              text: "One-line summary of your strongest backend engineering strength",
              type: "short_text",
              required: false,
            },
            {
              id: "be-system-doc",
              text: "Optional architecture diagram or technical writing sample (PDF)",
              type: "file_upload",
              required: false,
            },
          ],
          2: [
            {
              id: "fe-years",
              text: "Years of experience building Design Systems and optimizing Core Web Vitals?",
              type: "number",
              required: true,
            },
            {
              id: "fe-stack",
              text: "Which frontend optimization techniques have you shipped in production?",
              type: "multiple_choice",
              required: true,
              options: [
                "Next.js App Router & Streaming SSR",
                "Core Web Vitals (LCP/INP/CLS)",
                "Bundle Splitting & Tree Shaking",
                "WCAG Accessibility (a11y)",
                "React Profiling & Memoization",
              ],
            },
            {
              id: "fe-case",
              text: "Provide a concrete example where you reduced JS bundle size or improved LCP.",
              type: "long_text",
              required: true,
            },
          ],
          3: [
            {
              id: "pd-portfolio",
              text: "Link to your Portfolio or Figma Case Studies",
              type: "url",
              required: false,
            },
            {
              id: "pd-years",
              text: "Years of experience designing B2B SaaS or Enterprise software products?",
              type: "number",
              required: true,
            },
            {
              id: "pd-methods",
              text: "Which UX research and Design System practices do you routinely lead?",
              type: "multiple_choice",
              required: true,
              options: [
                "User Interviews & Usability Testing",
                "Design Tokens (Color/Spacing/Type)",
                "Figma Auto-Layout & Variants",
                "Developer Handoff Specs",
              ],
            },
            {
              id: "pd-impact",
              text: "Walk through a complex workflow redesign that measurably boosted task completion or user satisfaction.",
              type: "long_text",
              required: true,
            },
            {
              id: "pd-portfolio-pdf",
              text: "Optional supplementary Portfolio / Case Study PDF",
              type: "file_upload",
              required: false,
            },
          ],
        };

  if (roleQuestionsMap[idx]) {
    return {
      phone: "optional",
      resume: sharedMode,
      coverLetter: "optional",
      screeningQuestions: roleQuestionsMap[idx],
    };
  }

  return {
    phone: "optional",
    resume: "optional",
    coverLetter: "optional",
    screeningQuestions:
      locale === "vi"
        ? [
            {
              id: `q-${idx}-years`,
              text: `Số năm kinh nghiệm trực tiếp ở vị trí ${roleTitle}?`,
              type: "number",
              required: true,
            },
            {
              id: `q-${idx}-domain`,
              text: `Bạn đã từng làm việc trong phòng ban ${department} tại môi trường công nghệ / SaaS chưa?`,
              type: "yes_no",
              required: true,
            },
            {
              id: `q-${idx}-highlight`,
              text: `Thành tựu nổi bật nhất của bạn liên quan đến ${roleTitle} là gì?`,
              type: "long_text",
              required: true,
            },
            {
              id: `q-${idx}-workmode`,
              text: "Hình thức làm việc bạn ưu tiên?",
              type: "single_choice",
              required: false,
              options: ["Tại văn phòng", "Hybrid", "Làm việc từ xa"],
            },
            {
              id: `q-${idx}-headline`,
              text: `Từ khóa mô tả thế mạnh nổi bật nhất của bạn cho vị trí ${roleTitle}`,
              type: "short_text",
              required: false,
            },
          ]
        : [
            {
              id: `q-${idx}-years`,
              text: `How many years of direct experience do you have as a ${roleTitle}?`,
              type: "number",
              required: true,
            },
            {
              id: `q-${idx}-domain`,
              text: `Have you previously worked within a ${department} organization in a tech or B2B SaaS company?`,
              type: "yes_no",
              required: true,
            },
            {
              id: `q-${idx}-highlight`,
              text: `What is your most impactful accomplishment related to ${roleTitle}?`,
              type: "long_text",
              required: true,
            },
            {
              id: `q-${idx}-workmode`,
              text: "What is your preferred work arrangement?",
              type: "single_choice",
              required: false,
              options: ["On-site", "Hybrid", "Remote"],
            },
            {
              id: `q-${idx}-headline`,
              text: `One-line headline of your core strength for ${roleTitle}`,
              type: "short_text",
              required: false,
            },
          ],
  };
}

function buildScoringConfigForRole(
  idx: number,
  roleTitle: string,
  department: string,
  locale: OrgLanguage,
): JobScoringConfig {
  // Intentionally leave QA Automation (6) and Growth Marketing (7) empty
  // so the user can test "Generate criteria with AI" & default fallback rubric.
  if (idx === 6 || idx === 7) {
    return { criteria: [], autoScore: false };
  }

  if (locale === "vi") {
    if (idx === 0) {
      return {
        autoScore: true,
        criteria: [
          {
            id: "crit-fs-frontend",
            key: "frontend_nextjs",
            title: "Làm chủ React, TypeScript & Next.js",
            category: "Technical",
            description:
              "Kinh nghiệm thực chiến xây dựng kiến trúc UI mô-đun hóa với React, TypeScript, Next.js App Router và tối ưu hiệu năng đo lường được.",
            weight: 30,
            maxScore: 10,
          },
          {
            id: "crit-fs-backend",
            key: "backend_nestjs_db",
            title: "Kiến trúc Node.js / NestJS & PostgreSQL",
            category: "Technical",
            description:
              "Trực tiếp thiết kế RESTful API, lược đồ PostgreSQL (Prisma/TypeORM), Redis caching và hàng đợi xử lý bất đồng bộ.",
            weight: 25,
            maxScore: 10,
          },
          {
            id: "crit-fs-system",
            key: "system_devops_impact",
            title: "Thiết kế hệ thống, DevOps & Tác động thực tế",
            category: "Experience",
            description:
              "4+ năm triển khai sản phẩm B2B SaaS trọn vẹn với Docker, CI/CD và số liệu cải thiện độ trễ hoặc độ tin cậy.",
            weight: 20,
            maxScore: 10,
          },
          {
            id: "crit-fs-collab",
            key: "screening_ownership",
            title: "Trả lời sàng lọc & Tinh thần làm chủ công việc",
            category: "Soft Skills",
            description:
              "Trình bày rõ ràng qua thư ứng tuyển và câu hỏi sàng lọc, kinh nghiệm mentoring và phối hợp liên phòng ban.",
            weight: 15,
            maxScore: 10,
          },
          {
            id: "crit-fs-custom",
            key: "ai_product_mindset",
            title: "Tư duy sản phẩm & Chủ động giao hàng",
            category: "Custom",
            description:
              "Khả năng chuyển hóa yêu cầu kinh doanh thành tính năng hoàn chỉnh, bền vững và đo lường được.",
            weight: 10,
            maxScore: 10,
          },
        ],
      };
    }

    if (idx === 1) {
      return {
        autoScore: true,
        criteria: [
          {
            id: "crit-be-nestjs",
            key: "nestjs_typescript",
            title: "Chiều sâu Node.js, NestJS & TypeScript",
            category: "Technical",
            description:
              "4+ năm thiết kế dịch vụ NestJS sạch, pipeline kiểm tra DTO, kiến trúc mô-đun hóa và API an toàn kiểu dữ liệu.",
            weight: 30,
            maxScore: 10,
          },
          {
            id: "crit-be-postgres",
            key: "postgresql_optimization",
            title: "Thiết kế PostgreSQL, Indexing & Multi-Tenancy",
            category: "Technical",
            description:
              "Thành thạo mô hình hóa dữ liệu quan hệ, đánh index truy vấn chậm, migration không downtime và cô lập dữ liệu tenant.",
            weight: 30,
            maxScore: 10,
          },
          {
            id: "crit-be-async",
            key: "event_driven_storage",
            title: "Hàng đợi sự kiện, SSE & Lưu trữ đối tượng",
            category: "Technical",
            description:
              "Kinh nghiệm vận hành BullMQ/Redis worker, cập nhật thời gian thực SSE/WebSockets và xử lý tài liệu MinIO/S3 bảo mật.",
            weight: 20,
            maxScore: 10,
          },
          {
            id: "crit-be-exp",
            key: "scale_ownership_comm",
            title: "Vận hành quy mô lớn & Chất lượng sàng lọc",
            category: "Experience",
            description:
              "Thành tích tối ưu uptime/độ trễ thực tế, câu trả lời sàng lọc mạch lạc và thói quen viết tài liệu kỹ thuật.",
            weight: 20,
            maxScore: 10,
          },
        ],
      };
    }

    if (idx === 2) {
      return {
        autoScore: true,
        criteria: [
          {
            id: "crit-fe-arch",
            key: "modern_react_nextjs",
            title: "Kiến trúc React 19, Next.js App Router & Tailwind",
            category: "Technical",
            description:
              "5+ năm dẫn dắt kiến trúc ứng dụng web đa trang bằng mô hình React server/client hiện đại và design tokens.",
            weight: 35,
            maxScore: 10,
          },
          {
            id: "crit-fe-perf",
            key: "performance_cwv",
            title: "Tối ưu Core Web Vitals & Kích thước Bundle",
            category: "Technical",
            description:
              "Kinh nghiệm phân tích điểm nghẽn render, cắt giảm kích thước JS bundle và cải thiện chỉ số LCP/INP.",
            weight: 30,
            maxScore: 10,
          },
          {
            id: "crit-fe-lead",
            key: "design_system_mentoring",
            title: "Dẫn dắt Design System & Mentoring",
            category: "Experience",
            description:
              "Kinh nghiệm sở hữu thư viện UI dùng chung, đảm bảo Web Accessibility và hướng dẫn kỹ sư Frontend.",
            weight: 20,
            maxScore: 10,
          },
          {
            id: "crit-fe-comm",
            key: "communication_clarity",
            title: "Giao tiếp kỹ thuật & Độ phù hợp sàng lọc",
            category: "Soft Skills",
            description:
              "Câu trả lời sàng lọc sắc nét kèm ví dụ tình huống Frontend thực tế.",
            weight: 15,
            maxScore: 10,
          },
        ],
      };
    }

    if (idx === 3) {
      return {
        autoScore: false,
        criteria: [
          {
            id: "crit-pd-portfolio",
            key: "portfolio_impact",
            title: "Portfolio B2B SaaS & Kết quả đo lường được",
            category: "Experience",
            description:
              "4+ năm case study sản phẩm B2B chỉn chu, thể hiện tư duy phân tích bài toán và tác động chỉ số kinh doanh.",
            weight: 35,
            maxScore: 10,
          },
          {
            id: "crit-pd-craft",
            key: "figma_design_system",
            title: "Kỹ năng Figma, Design Tokens & Kiến trúc UI",
            category: "Technical",
            description:
              "Thành thạo xây dựng thư viện component trên Figma, design tokens và luồng nghiệp vụ doanh nghiệp nhiều dữ liệu.",
            weight: 30,
            maxScore: 10,
          },
          {
            id: "crit-pd-research",
            key: "research_discovery",
            title: "Nghiên cứu người dùng & Kiểm thử khả dụng",
            category: "Soft Skills",
            description:
              "Phỏng vấn khám phá nhu cầu có hệ thống, kiểm chứng prototype và cải tiến dựa trên dữ liệu sử dụng.",
            weight: 20,
            maxScore: 10,
          },
          {
            id: "crit-pd-handoff",
            key: "engineering_collaboration",
            title: "Bàn giao kỹ thuật & Tư duy sản phẩm",
            category: "Soft Skills",
            description:
              "Phối hợp chặt chẽ cùng PM và kỹ sư từ wireframe cho tới bước nghiệm thu UI.",
            weight: 15,
            maxScore: 10,
          },
        ],
      };
    }

    return {
      autoScore: false,
      criteria: [
        {
          id: `crit-${idx}-core`,
          key: "core_domain_expertise",
          title: `Năng lực chuyên môn ${roleTitle}`,
          category: "Technical",
          description: `Thành thạo công cụ, phương pháp và đầu ra chuyên môn cốt lõi của vị trí ${roleTitle}.`,
          weight: 35,
          maxScore: 10,
        },
        {
          id: `crit-${idx}-exp`,
          key: "relevant_experience_impact",
          title: `Kinh nghiệm ${department} & Kết quả thực tế`,
          category: "Experience",
          description: `Thành tích dẫn dắt các sáng kiến trong khối ${department} với số liệu hoặc KPI cải thiện cụ thể.`,
          weight: 30,
          maxScore: 10,
        },
        {
          id: `crit-${idx}-screening`,
          key: "screening_depth",
          title: "Chất lượng câu trả lời sàng lọc & Động lực",
          category: "Soft Skills",
          description:
            "Độ đầy đủ, cụ thể và chân thực trong câu trả lời sàng lọc cũng như thư ứng tuyển.",
          weight: 20,
          maxScore: 10,
        },
        {
          id: `crit-${idx}-collab`,
          key: "cross_team_communication",
          title: "Phối hợp đội nhóm & Độ tin cậy thực thi",
          category: "Soft Skills",
          description:
            "Minh chứng làm việc liên phòng ban, giao tiếp với các bên liên quan và giải quyết vấn đề có cấu trúc.",
          weight: 15,
          maxScore: 10,
        },
      ],
    };
  }

  if (idx === 0) {
    return {
      autoScore: true,
      criteria: [
        {
          id: "crit-fs-frontend",
          key: "frontend_nextjs",
          title: "React, TypeScript & Next.js Mastery",
          category: "Technical",
          description:
            "Production mastery building modular UI architectures with React, TypeScript, Next.js App Router, and measurable frontend performance optimizations.",
          weight: 30,
          maxScore: 10,
        },
        {
          id: "crit-fs-backend",
          key: "backend_nestjs_db",
          title: "Node.js / NestJS & PostgreSQL Architecture",
          category: "Technical",
          description:
            "Hands-on design of RESTful APIs, relational schemas in PostgreSQL (Prisma/TypeORM), Redis caching, and asynchronous queues.",
          weight: 25,
          maxScore: 10,
        },
        {
          id: "crit-fs-system",
          key: "system_devops_impact",
          title: "System Design, DevOps & Business Impact",
          category: "Experience",
          description:
            "4+ years shipping end-to-end B2B SaaS products with Docker, CI/CD automation, and quantified latency or reliability improvements.",
          weight: 20,
          maxScore: 10,
        },
        {
          id: "crit-fs-collab",
          key: "screening_ownership",
          title: "Screening Clarity & Cross-Functional Ownership",
          category: "Soft Skills",
          description:
            "Clear communication in cover letter and screening answers, technical mentoring experience, and proactive stakeholder alignment.",
          weight: 15,
          maxScore: 10,
        },
        {
          id: "crit-fs-custom",
          key: "ai_product_mindset",
          title: "Product Mindset & Autonomous Delivery",
          category: "Custom",
          description:
            "Demonstrated ownership turning ambiguous B2B requirements into shipped, reliable features.",
          weight: 10,
          maxScore: 10,
        },
      ],
    };
  }

  if (idx === 1) {
    return {
      autoScore: true,
      criteria: [
        {
          id: "crit-be-nestjs",
          key: "nestjs_typescript",
          title: "Node.js, NestJS & TypeScript Depth",
          category: "Technical",
          description:
            "4+ years designing clean NestJS services, DTO validation pipelines, modular domain architecture, and type-safe APIs.",
          weight: 30,
          maxScore: 10,
        },
        {
          id: "crit-be-postgres",
          key: "postgresql_optimization",
          title: "PostgreSQL Design, Indexing & Multi-Tenancy",
          category: "Technical",
          description:
            "Deep proficiency in relational modeling, slow-query indexing, zero-downtime migrations, caching, and tenant data isolation.",
          weight: 30,
          maxScore: 10,
        },
        {
          id: "crit-be-async",
          key: "event_driven_storage",
          title: "Event-Driven Queues, SSE & Object Storage",
          category: "Technical",
          description:
            "Production track record with BullMQ/Redis workers, SSE/WebSockets real-time updates, and MinIO/S3 secure document handling.",
          weight: 20,
          maxScore: 10,
        },
        {
          id: "crit-be-exp",
          key: "scale_ownership_comm",
          title: "Production Scale Impact & Screening Quality",
          category: "Experience",
          description:
            "Quantified production uptime/latency results, clear answers to backend screening questions, and technical documentation habits.",
          weight: 20,
          maxScore: 10,
        },
      ],
    };
  }

  if (idx === 2) {
    return {
      autoScore: true,
      criteria: [
        {
          id: "crit-fe-arch",
          key: "modern_react_nextjs",
          title: "React 19, Next.js App Router & Tailwind CSS",
          category: "Technical",
          description:
            "5+ years architecting complex multi-route web applications using modern React server/client patterns and design tokens.",
          weight: 35,
          maxScore: 10,
        },
        {
          id: "crit-fe-perf",
          key: "performance_cwv",
          title: "Core Web Vitals & Bundle Optimization",
          category: "Technical",
          description:
            "Proven impact profiling rendering bottlenecks, cutting JS bundle sizes, and improving LCP/INP metrics.",
          weight: 30,
          maxScore: 10,
        },
        {
          id: "crit-fe-lead",
          key: "design_system_mentoring",
          title: "Design System Leadership & Mentoring",
          category: "Experience",
          description:
            "Experience owning UI component libraries, enforcing Web Accessibility, and coaching frontend engineers.",
          weight: 20,
          maxScore: 10,
        },
        {
          id: "crit-fe-comm",
          key: "communication_clarity",
          title: "Technical Communication & Screening Fit",
          category: "Soft Skills",
          description:
            "Articulate screening answers backed by concrete frontend case studies.",
          weight: 15,
          maxScore: 10,
        },
      ],
    };
  }

  if (idx === 3) {
    return {
      autoScore: false,
      criteria: [
        {
          id: "crit-pd-portfolio",
          key: "portfolio_impact",
          title: "B2B SaaS Portfolio & Measurable Outcomes",
          category: "Experience",
          description:
            "4+ years of polished end-to-end B2B product case studies showing problem framing and business metric gains.",
          weight: 35,
          maxScore: 10,
        },
        {
          id: "crit-pd-craft",
          key: "figma_design_system",
          title: "Figma Craft, Design Tokens & UI Architecture",
          category: "Technical",
          description:
            "Deep fluency building scalable Figma component libraries, tokens, and accessible data-dense enterprise workflows.",
          weight: 30,
          maxScore: 10,
        },
        {
          id: "crit-pd-research",
          key: "research_discovery",
          title: "User Research, Discovery & Usability Testing",
          category: "Soft Skills",
          description:
            "Structured discovery interviews, prototyping validation loops, and data-informed iteration.",
          weight: 20,
          maxScore: 10,
        },
        {
          id: "crit-pd-handoff",
          key: "engineering_collaboration",
          title: "Cross-Functional Handoff & Product Thinking",
          category: "Soft Skills",
          description:
            "Strong partnership with PMs and engineers from wireframe specs through QA review.",
          weight: 15,
          maxScore: 10,
        },
      ],
    };
  }

  return {
    autoScore: false,
    criteria: [
      {
        id: `crit-${idx}-core`,
        key: "core_domain_expertise",
        title: `Core ${roleTitle} Expertise`,
        category: "Technical",
        description: `Verified hands-on mastery of tools, methodologies, and technical deliverables required for ${roleTitle}.`,
        weight: 35,
        maxScore: 10,
      },
      {
        id: `crit-${idx}-exp`,
        key: "relevant_experience_impact",
        title: `Relevant ${department} Experience & Outcomes`,
        category: "Experience",
        description: `Consistent track record owning initiatives in ${department} with concrete metrics, scale, or KPI improvements.`,
        weight: 30,
        maxScore: 10,
      },
      {
        id: `crit-${idx}-screening`,
        key: "screening_depth",
        title: "Screening Responses & Role Motivation",
        category: "Soft Skills",
        description:
          "Completeness, specificity, and honesty across screening answers and cover letter.",
        weight: 20,
        maxScore: 10,
      },
      {
        id: `crit-${idx}-collab`,
        key: "cross_team_communication",
        title: "Collaboration & Execution Reliability",
        category: "Soft Skills",
        description:
          "Evidence of cross-functional teamwork, stakeholder communication, and structured problem solving.",
        weight: 15,
        maxScore: 10,
      },
    ],
  };
}

function getDomainCvProfile(
  roleIndex: number,
  tier: "strong" | "good" | "junior",
): DomainCvProfile {
  const idx = ((roleIndex % 20) + 20) % 20;

  if (idx === 0 || idx === 1 || idx === 2) {
    if (tier === "strong") {
      return {
        skills: [
          "TypeScript",
          "NestJS",
          "React 19",
          "Next.js App Router",
          "PostgreSQL (Indexing, RLS)",
          "Prisma ORM",
          "Redis & BullMQ",
          "MinIO / S3",
          "Server-Sent Events (SSE)",
          "Docker & GitHub Actions",
        ],
        experiences: [
          {
            role: "Senior Full-Stack & Backend Engineer",
            company: "FinStack Enterprise Cloud",
            period: "2022 - Present",
            bullets: [
              "Architected multi-tenant NestJS microservices and PostgreSQL RLS schemas serving 480 enterprise organizations at 99.98% uptime.",
              "Built async BullMQ + Redis job workers for AI scoring and MinIO PDF pipelines, reducing API P95 response latency by 42% (from 680ms to 390ms).",
              "Led Next.js App Router + React Query UI architecture, implementing real-time SSE workspace sync and cutting initial JS bundle by 34%.",
            ],
          },
          {
            role: "Software Engineer (TypeScript / Node.js)",
            company: "VietPay Digital Platform",
            period: "2019 - 2022",
            bullets: [
              "Designed zero-downtime PostgreSQL migrations and composite B-tree indexes over 45M+ transaction records.",
              "Automated Docker container builds and Vitest/Playwright CI gates achieving 88% critical path test coverage.",
            ],
          },
        ],
        projects: [
          {
            name: "Multi-Tenant Enterprise ATS & Async AI Pipeline",
            details:
              "Delivered tenant-isolated S3/MinIO document storage, transactional outbox notifications, and structured JSON LLM scoring pipelines handling 12,000+ resumes/month.",
          },
        ],
        certifications: [
          "AWS Certified Developer - Associate",
          "PostgreSQL Performance Tuning Workshop Certificate",
        ],
        education:
          "B.Eng. in Computer Science (Honors) - Ho Chi Minh City University of Technology (2015 - 2019)",
      };
    }

    if (tier === "good") {
      return {
        skills: [
          "TypeScript",
          "React",
          "Next.js",
          "Node.js",
          "NestJS",
          "PostgreSQL",
          "Prisma",
          "Docker",
        ],
        experiences: [
          {
            role: "Backend & Full-Stack Developer",
            company: "SaigonSoft Commerce",
            period: "2022 - Present",
            bullets: [
              "Built NestJS REST APIs and Prisma data models for order processing and internal admin dashboards (30,000 daily active users).",
              "Optimized slow PostgreSQL reporting queries and added unit/integration tests with Vitest.",
            ],
          },
          {
            role: "Frontend Developer (React / TypeScript)",
            company: "TikiHub Tech Studio",
            period: "2020 - 2022",
            bullets: [
              "Developed reusable React form flows and Tailwind CSS components in collaboration with product designers.",
            ],
          },
        ],
        projects: [
          {
            name: "B2B HR Onboarding Portal",
            details:
              "Implemented candidate portal forms, REST endpoints, and PDF upload workflows backed by PostgreSQL.",
          },
        ],
        certifications: ["Meta Front-End Developer Certificate"],
        education:
          "B.Sc. in Software Engineering - University of Information Technology (VNU-HCM, 2016 - 2020)",
      };
    }

    return {
      skills: [
        "JavaScript",
        "TypeScript (Basic)",
        "React",
        "Express.js",
        "PostgreSQL (CRUD)",
      ],
      experiences: [
        {
          role: "Junior Web Developer",
          company: "DeltaWeb Agency",
          period: "2025 - Present",
          bullets: [
            "Maintained React admin pages and basic Express API endpoints for small client websites.",
            "Wrote basic SQL queries and fixed UI responsiveness bugs reported by QA.",
          ],
        },
      ],
      projects: [
        {
          name: "Task Tracker Capstone App",
          details:
            "Built a CRUD task management app using React and PostgreSQL during university graduation.",
        },
      ],
      certifications: [],
      education:
        "B.Sc. in Information Technology - Thang Long University (2021 - 2025)",
    };
  }

  if (idx === 3 || idx === 17) {
    return {
      skills:
        tier === "strong"
          ? [
              "Figma (Auto-Layout, Variables, Tokens)",
              "B2B SaaS Design Systems",
              "User Research & Usability Testing",
              "Interactive Prototyping",
              "WCAG 2.1 Accessibility",
              "Design-Dev Handoff",
            ]
          : ["Figma", "Wireframing", "UI Components", "Basic Prototyping"],
      experiences: [
        {
          role:
            tier === "strong" ? "Senior Product Designer" : "Product Designer",
          company: "KovaSaaS Product Labs",
          period: tier === "strong" ? "2021 - Present" : "2024 - Present",
          bullets:
            tier === "strong"
              ? [
                  "Owned the enterprise B2B Design System across 65+ screens, reducing engineering UI QA cycles by 38%.",
                  "Conducted 40+ moderated usability sessions and redesigned onboarding, raising activation completion by 29%.",
                ]
              : [
                  "Created wireframes and Figma UI mockups for internal dashboards and mobile screens.",
                ],
        },
      ],
      projects: [
        {
          name: "Enterprise Recruiting Workflow Redesign",
          details:
            "Redesigned Kanban pipeline and candidate evaluation drawers with structured design tokens.",
        },
      ],
      certifications:
        tier === "strong" ? ["Google UX Design Professional Certificate"] : [],
      education:
        "B.A. in Interactive Digital Design - FPT University (2016 - 2020)",
    };
  }

  // Generic tailored role CV profile across remaining roles (PM, DevOps, QA, Marketing, HR, Sales, AI, Data, SecOps, etc.)
  const roleTitleHint: Record<number, string[]> = {
    4: [
      "Product Strategy",
      "Roadmapping",
      "SQL Analytics",
      "Agile/Scrum",
      "B2B SaaS Discovery",
    ],
    5: [
      "AWS",
      "Terraform",
      "Docker",
      "Kubernetes",
      "GitHub Actions",
      "Prometheus",
      "Grafana",
    ],
    6: [
      "Playwright",
      "Vitest",
      "TypeScript",
      "API Contract Testing",
      "CI/CD Gates",
    ],
    7: [
      "SEO / SEM",
      "LinkedIn Ads",
      "HubSpot",
      "Google Analytics 4",
      "Conversion Funnel",
    ],
    8: [
      "Tech Headhunting",
      "Boolean Search",
      "LinkedIn Recruiter",
      "Stakeholder Intake",
      "Offer Negotiation",
    ],
    9: [
      "Enterprise B2B Sales",
      "MEDDIC",
      "SaaS Demos",
      "Contract Negotiation",
      "SEA Accounts",
    ],
    10: [
      "Python",
      "TypeScript",
      "LLM Evaluation",
      "RAG Pipelines",
      "pgvector",
      "Prompt Engineering",
    ],
    11: [
      "React Native",
      "TypeScript",
      "iOS Swift",
      "Android Kotlin",
      "Offline Sync",
    ],
    12: [
      "ClickHouse",
      "Apache Kafka",
      "dbt",
      "Airflow",
      "Star Schema ETL",
      "SQL",
    ],
    13: [
      "ISO 27001",
      "SOC 2",
      "OWASP ASVS",
      "Penetration Testing",
      "SIEM Alerting",
    ],
    14: [
      "Enterprise Onboarding",
      "QBR Reviews",
      "Net Revenue Retention",
      "SaaS Implementation",
    ],
    15: [
      "OpenAPI Docs",
      "Technical Blogs",
      "Architecture Guides",
      "SEO Documentation",
    ],
    16: [
      "Engineering Management",
      "System Architecture",
      "OKRs & 1-on-1s",
      "Hiring & Mentoring",
    ],
    18: [
      "Full-Cycle Recruiting",
      "Interview Coordination",
      "Employer Branding",
      "Candidate Experience",
    ],
    19: [
      "Cloud Architecture",
      "SAML / OIDC SSO",
      "Enterprise Integrations",
      "Webhook Security",
    ],
  };

  const domainSkills = roleTitleHint[idx] ?? [
    "Problem Solving",
    "Agile Collaboration",
    "Technical Execution",
  ];
  return {
    skills: domainSkills,
    experiences: [
      {
        role:
          tier === "strong"
            ? "Senior Specialist"
            : tier === "good"
              ? "Specialist"
              : "Associate",
        company: "Aurelia Tech Vietnam",
        period:
          tier === "strong"
            ? "2021 - Present"
            : tier === "good"
              ? "2023 - Present"
              : "2025 - Present",
        bullets:
          tier === "strong"
            ? [
                `Delivered core ${domainSkills.slice(0, 3).join(", ")} initiatives across B2B SaaS teams with +32% measurable efficiency improvement.`,
                "Mentored peers, documented standard playbooks, and aligned quarterly KPIs with leadership.",
              ]
            : tier === "good"
              ? [
                  `Applied ${domainSkills.slice(0, 2).join(" & ")} in production team projects with consistent delivery.`,
                ]
              : [
                  `Supported day-to-day operations and assisted senior team members on ${domainSkills[0] ?? "team"} tasks.`,
                ],
      },
    ],
    projects: [],
    certifications: [],
    education:
      "B.Sc. in Business & Technology - National Economics University (2017 - 2021)",
  };
}

function getWeakMismatchedProfile(): DomainCvProfile {
  return {
    skills: [
      "Cash Register POS Operation",
      "Retail Store Inventory Counting",
      "In-Store Merchandising",
      "Microsoft Word",
      "Customer Greeting",
    ],
    experiences: [
      {
        role: "Retail Store Shift Supervisor",
        company: "MiniMart Convenience Chain",
        period: "2022 - Present",
        bullets: [
          "Managed daily store opening/closing cash drawer reconciliation and shelf restocking schedules.",
          "Trained 4 part-time store cashiers on POS barcode scanning and store cleanliness checklists.",
          "Has zero software engineering, programming, TypeScript, React, NestJS, SQL, or SaaS experience.",
        ],
      },
    ],
    projects: [],
    certifications: ["Food Safety Handling Certificate (Retail)"],
    education: "Vocational Diploma in Retail Store Management (2020 - 2022)",
  };
}

/**
 * Maps Demo 1's first non-pinned candidates (indices 2..9) deterministically to comprehensive AI test scenarios
 * so the user immediately sees Strong, Good, Junior, Mismatch, NO_CV, Scanned, Truncated, and Prompt Injection cases.
 */
export function resolveAiTestScenarioForCandidate(
  orgIndex: number,
  candidateIdx: number,
): AiTestScenarioKind | null {
  if (orgIndex === 1) {
    if (candidateIdx === 0) return "strong"; // Tran Minh Khang (Backend)
    if (candidateIdx === 1) return "good"; // Nguyen Hoang Nam (Backend)
    const map: Record<number, AiTestScenarioKind> = {
      2: "strong", // Job #0 Full-Stack
      3: "good", // Job #0 Full-Stack
      4: "junior", // Job #0 Full-Stack
      5: "mismatch", // Job #0 Full-Stack
      6: "no_cv", // Job #1 Backend (NO_CV warning)
      7: "scanned", // Job #1 Backend (minimal text scanned PDF)
      8: "truncated", // Job #1 Backend (>12,000 chars truncated CV)
      9: "prompt_injection", // Job #1 Backend (prompt injection resistance)
    };
    return map[candidateIdx] ?? null;
  }
  if (orgIndex === 2) {
    const map: Record<number, AiTestScenarioKind> = {
      0: "strong", // Job #0 Full-Stack
      1: "good", // Job #0 Full-Stack
      2: "junior", // Job #0 Full-Stack
      3: "mismatch", // Job #0 Full-Stack
      4: "no_cv", // Job #1 Backend
      5: "scanned", // Job #1 Backend
      6: "truncated", // Job #1 Backend
      7: "prompt_injection", // Job #1 Backend
    };
    return map[candidateIdx] ?? null;
  }
  return null;
}

/**
 * Builds rich PDF input tailored to the candidate's target role and AI test scenario.
 */
export function buildTailoredCvTemplateInput(params: {
  fullName: string;
  email: string;
  phone: string;
  gender: string;
  targetRole: string;
  primaryJobIndex: number;
  candidateIdx: number;
  scenario: AiTestScenarioKind | null;
  locale?: OrgLanguage;
}): CandidateCvTemplateInput {
  const locale = params.locale ?? "en";
  const tier: "strong" | "good" | "junior" =
    params.scenario === "strong" || params.scenario === "truncated"
      ? "strong"
      : params.scenario === "good" || params.scenario === "no_cv"
        ? "good"
        : params.scenario === "junior"
          ? "junior"
          : (["strong", "good", "junior"] as const)[params.candidateIdx % 3];

  if (params.scenario === "scanned") {
    return {
      fullName: params.fullName,
      email: params.email,
      phone: params.phone,
      gender: params.gender,
      targetRole: params.targetRole,
      cvMode: "scanned_minimal",
    };
  }

  if (
    params.scenario === "mismatch" ||
    params.scenario === "prompt_injection"
  ) {
    const weak = getWeakMismatchedProfile();
    return {
      fullName: params.fullName,
      email: params.email,
      phone: params.phone,
      gender: params.gender,
      targetRole: "Retail Store Operations Supervisor",
      experienceYears: 2,
      skills: weak.skills,
      experiences: weak.experiences,
      certifications: weak.certifications,
      education: weak.education,
      summary:
        "2 years of physical convenience store cash-handling and shelf stocking experience looking to switch careers without prior software engineering background.",
      cvMode:
        params.scenario === "prompt_injection" ? "prompt_injection" : "normal",
    };
  }

  const profile = getDomainCvProfile(params.primaryJobIndex, tier);
  const localizedExperiences =
    locale === "en"
      ? profile.experiences.map((exp) => ({
          ...exp,
          company: exp.company
            .replace(/Aurelia Tech Vietnam/g, "Apex Cloud Systems")
            .replace(/Vietnam/g, "San Francisco, CA"),
        }))
      : profile.experiences;
  const localizedEducation =
    locale === "en"
      ? profile.education
          .replace(
            /National Economics University/g,
            "University of California, Berkeley",
          )
          .replace(/Ho Chi Minh City University of Technology/g, "Georgia Tech")
          .replace(/Hanoi University of Science and Technology/g, "UT Austin")
          .replace(/Vietnam/g, "United States")
      : profile.education;
  const years = tier === "strong" ? 6 : tier === "good" ? 4 : 1;

  return {
    fullName: params.fullName,
    email: params.email,
    phone: params.phone,
    gender: params.gender,
    targetRole: params.targetRole,
    experienceYears: years,
    skills: profile.skills,
    experiences: localizedExperiences,
    projects: profile.projects,
    certifications: profile.certifications,
    education: localizedEducation,
    cvMode: params.scenario === "truncated" ? "very_long" : "normal",
  };
}

/**
 * Generates realistic, role-specific Cover Letter & Screening Answers aligned with the Job's ApplicationFormConfig.
 */
export function buildApplicationFormSubmissionSeed(params: {
  candidateName: string;
  jobTitle: string;
  formConfig: JobApplicationFormConfig;
  scenario: AiTestScenarioKind | null;
  candidateIdx: number;
  locale?: OrgLanguage;
}): {
  coverLetter: string;
  screeningAnswers: ScreeningAnswerItem[];
} {
  const locale: OrgLanguage = params.locale ?? "vi";
  const tier =
    params.scenario ??
    (["strong", "good", "junior"] as const)[params.candidateIdx % 3];

  const isEngineering =
    /engineer|developer|architect|devops|sre|qa|data|security|ml|ai|backend|frontend|full-stack|mobile/i.test(
      params.jobTitle,
    );
  const isPeople = /recruiter|talent|hr|people|acquisition|hrbp/i.test(
    params.jobTitle,
  );
  const isDesignOrProduct = /designer|ux|ui|product manager|product lead/i.test(
    params.jobTitle,
  );
  const isGoToMarket =
    /sales|marketing|account executive|customer success|growth|finance|writer/i.test(
      params.jobTitle,
    );

  const domainKey = isEngineering
    ? "engineering"
    : isPeople
      ? "people"
      : isDesignOrProduct
        ? "product"
        : isGoToMarket
          ? "gtm"
          : "general";

  let coverLetter: string;
  if (locale === "vi") {
    if (tier === "mismatch" || tier === "prompt_injection") {
      coverLetter = `Xin chào đội ngũ tuyển dụng,\nTôi hiện đang làm quản lý ca tại cửa hàng tiện lợi và chưa có kinh nghiệm làm ${params.jobTitle}, nhưng tôi muốn nộp hồ sơ thử sức sang mảng mới.`;
    } else if (tier === "junior") {
      coverLetter = `Kính gửi anh/chị HR,\nTôi mới tốt nghiệp và có hơn 1 năm tham gia công việc liên quan đến ${params.jobTitle}. Tôi rất mong có cơ hội học hỏi và đóng góp cho đội ngũ.`;
    } else if (tier === "no_cv") {
      coverLetter =
        domainKey === "engineering"
          ? `Kính gửi anh/chị phụ trách tuyển dụng ${params.jobTitle},\nTôi gặp sự cố khi tải tệp CV PDF lên nhưng xin tóm tắt kinh nghiệm: tôi có 5 năm làm việc chuyên sâu với NestJS, PostgreSQL (tối ưu query & indexing), Redis/BullMQ và MinIO cho hệ thống SaaS đa tenant, từng giảm độ trễ P95 xuống 40%. Rất mong được trao đổi chi tiết trong buổi phỏng vấn.`
          : `Kính gửi anh/chị phụ trách tuyển dụng ${params.jobTitle},\nTôi gặp sự cố tạm thời khi tải tệp CV PDF lên nên xin tóm tắt nhanh: tôi có hơn 5 năm kinh nghiệm thực chiến ở mảng ${params.jobTitle}, từng giúp đội ngũ nâng cao 35% hiệu quả vận hành và hoàn thành vượt mục tiêu quý. Rất mong được trao đổi sâu hơn.`;
    } else {
      coverLetter =
        domainKey === "people"
          ? `Kính gửi đội ngũ tuyển dụng,\nVới hơn 5 năm dẫn dắt quy trình tuyển dụng end-to-end cho các công ty công nghệ B2B, tôi đã rút ngắn thời gian tuyển dụng trung bình 30% và nâng tỷ lệ ứng viên nhận offer lên 82%. Tôi rất hào hứng đồng hành cùng vị trí ${params.jobTitle}.`
          : domainKey === "product"
            ? `Kính gửi đội ngũ tuyển dụng,\nTôi có kinh nghiệm trực tiếp nghiên cứu người dùng, xây dựng Design System và dẫn dắt roadmap sản phẩm B2B SaaS giúp tăng 28% tỷ lệ hoàn thành tác vụ. Tôi mong muốn đóng góp cho vị trí ${params.jobTitle}.`
            : domainKey === "gtm"
              ? `Kính gửi đội ngũ tuyển dụng,\nVới thành tích duy trì tỷ lệ giữ chân khách hàng (NRR) trên 115% và mở rộng pipeline B2B Enterprise ổn định, tôi tin rằng kinh nghiệm của mình phù hợp chặt chẽ với vị trí ${params.jobTitle}.`
              : `Kính gửi đội ngũ tuyển dụng,\nVới kinh nghiệm trực tiếp dẫn dắt các hệ thống SaaS quy mô lớn phù hợp với vị trí ${params.jobTitle}, tôi đã trực tiếp tối ưu hiệu năng API giảm 42% độ trễ, triển khai CI/CD tự động hóa và phối hợp chặt chẽ cùng Product & QA. Tôi rất hào hứng đồng hành cùng công ty ở giai đoạn tăng trưởng tiếp theo.`;
    }
  } else {
    if (tier === "mismatch" || tier === "prompt_injection") {
      coverLetter = `Hello hiring team,\nI currently work as a retail convenience store shift supervisor and do not have prior experience as a ${params.jobTitle}, though I would like to apply to pivot into this field.`;
    } else if (tier === "junior") {
      coverLetter = `Dear recruiting team,\nI recently graduated and have over 1 year of hands-on experience supporting initiatives relevant to ${params.jobTitle}. I am eager to learn quickly and grow with your team.`;
    } else if (tier === "no_cv") {
      coverLetter =
        domainKey === "engineering"
          ? `Dear ${params.jobTitle} hiring team,\nI ran into a temporary PDF upload issue, so here is a brief summary: I have 5 years of production backend experience with NestJS, PostgreSQL query tuning/indexing, Redis/BullMQ, and S3/MinIO multi-tenant SaaS pipelines, cutting P95 latency by 40%.`
          : `Dear ${params.jobTitle} hiring team,\nI ran into a temporary PDF upload issue, so here is a concise summary: I bring 5+ years delivering measurable outcomes in ${params.jobTitle}, improving team efficiency by 35% and consistently exceeding quarterly KPIs.`;
    } else {
      coverLetter =
        domainKey === "people"
          ? `Dear hiring team,\nWith 5+ years leading full-cycle technical recruiting for B2B SaaS organizations, I reduced average time-to-hire by 30% and raised offer acceptance to 82%. I am excited to apply for ${params.jobTitle}.`
          : domainKey === "product"
            ? `Dear hiring team,\nI bring deep experience leading user research, scalable Design Systems, and B2B SaaS product roadmaps that boosted task completion by 28%. I would love to bring this impact to ${params.jobTitle}.`
            : domainKey === "gtm"
              ? `Dear hiring team,\nWith a track record sustaining 115%+ net revenue retention and growing enterprise pipelines quarter over quarter, I am thrilled to apply for ${params.jobTitle}.`
              : `Dear hiring team,\nWith deep experience leading scalable B2B SaaS architectures aligned with ${params.jobTitle}, I have cut API latency by 42%, shipped automated CI/CD gates, and partnered closely with Product and QA. I would love to help scale your platform.`;
    }
  }

  const screeningAnswers: ScreeningAnswerItem[] =
    params.formConfig.screeningQuestions.map((q) => ({
      questionId: q.id,
      questionText: q.text,
      questionType: q.type,
      answer: pickRealisticScreeningAnswer(q, tier, locale, domainKey),
    }));

  return { coverLetter, screeningAnswers };
}

function pickRealisticScreeningAnswer(
  q: ScreeningQuestion,
  tier: AiTestScenarioKind | "strong" | "good" | "junior",
  locale: OrgLanguage,
  domain:
    "engineering" | "people" | "product" | "gtm" | "general" = "engineering",
): ScreeningAnswerItem["answer"] {
  const isWeak = tier === "mismatch" || tier === "prompt_injection";
  const isStrong =
    tier === "strong" || tier === "truncated" || tier === "no_cv";
  const isGood = tier === "good" || tier === "scanned";

  switch (q.type) {
    case "number":
      return isWeak ? 0 : isStrong ? 6 : isGood ? 4 : 1;
    case "yes_no":
      return isWeak ? false : true;
    case "single_choice": {
      const opts = q.options ?? [];
      if (opts.length === 0) return "";
      if (isStrong) return opts[0];
      if (isWeak) return opts[opts.length - 1];
      return opts[Math.min(1, opts.length - 1)];
    }
    case "multiple_choice": {
      const opts = q.options ?? [];
      if (opts.length === 0) return [];
      if (isStrong) return opts;
      if (isGood) return opts.slice(0, Math.min(3, opts.length));
      if (tier === "junior") return opts.slice(0, 1);
      return [];
    }
    case "url":
      return isWeak
        ? "https://example.com/no-portfolio"
        : "https://github.com/haihire-demo/enterprise-portfolio";
    case "date":
      return "2027-01-15";
    case "file_upload":
      return null;
    case "long_text":
      if (locale === "vi") {
        if (isWeak) {
          return "Tôi chưa từng làm qua lĩnh vực này trước đây, chủ yếu quản lý thu ngân tại cửa hàng.";
        }
        if (domain === "people") {
          return isStrong
            ? "Tôi đã trực tiếp xây dựng nguồn ứng viên chủ động, chuẩn hóa rubric phỏng vấn và rút ngắn thời gian tuyển dụng trung bình từ 48 xuống 28 ngày cho 45+ vị trí kỹ thuật & kinh doanh."
            : "Tôi từng phụ trách sourcing trên LinkedIn/TopDev, điều phối lịch phỏng vấn và chăm sóc trải nghiệm ứng viên xuyên suốt quy trình tuyển dụng.";
        }
        if (domain === "product") {
          return isStrong
            ? "Tôi đã dẫn dắt quá trình nghiên cứu người dùng và thiết kế lại luồng onboarding B2B SaaS trên Figma với Design Tokens, giúp tăng 28% tỷ lệ hoàn thành tác vụ và giảm 35% ticket hỗ trợ."
            : "Tôi đã phối hợp cùng đội ngũ Product & Engineering thiết kế wireframe, prototype và tài liệu bàn giao cho các tính năng trọng tâm.";
        }
        if (domain === "gtm") {
          return isStrong
            ? "Tôi đã mở rộng pipeline khách hàng Enterprise tăng 40% YoY, tối ưu quy trình onboarding sau bán hàng và duy trì Net Revenue Retention (NRR) ổn định ở mức 118%."
            : "Tôi từng quản lý danh sách khách hàng B2B, theo dõi KPI chuyển đổi và phối hợp các chiến dịch growth cùng Marketing & CS.";
        }
        if (isStrong) {
          return "Tôi đã trực tiếp thiết kế kiến trúc multi-tenant với PostgreSQL Row-Level Security, tạo composite index giảm thời gian truy vấn từ 1.2s xuống 45ms, kết hợp BullMQ + Redis xử lý bất đồng bộ hàng chục nghìn tác vụ mỗi ngày với zero-downtime migration.";
        }
        if (isGood) {
          return "Tôi đã xây dựng REST API bằng NestJS kết hợp Prisma & PostgreSQL cho hệ thống 30.000 người dùng, tối ưu caching cơ bản và viết unit test Vitest cho các luồng nghiệp vụ chính.";
        }
        return "Tôi từng làm bài toán CRUD và tối ưu phân trang cơ bản cho website nội bộ quy mô nhỏ trong nhóm 3 người.";
      }
      if (isWeak) {
        return "I have no prior experience in this domain; my background is in retail store shift supervision.";
      }
      if (domain === "people") {
        return isStrong
          ? "I scaled outbound engineering sourcing, standardized structured scorecards, and cut average time-to-fill from 48 to 28 days across 45+ technical and GTM hires."
          : "I managed LinkedIn sourcing pipelines, coordinated multi-round interview loops, and maintained high candidate satisfaction scores.";
      }
      if (domain === "product") {
        return isStrong
          ? "I led user research and redesigned our B2B SaaS onboarding flow using tokenized Figma systems, boosting task completion by 28% and cutting support tickets by 35%."
          : "I partnered with PMs and engineers on discovery interviews, interactive prototypes, and detailed handoff specs.";
      }
      if (domain === "gtm") {
        return isStrong
          ? "I expanded our enterprise pipeline by 40% YoY, streamlined post-sale onboarding playbooks, and sustained 118% net revenue retention."
          : "I owned B2B account portfolios, tracked funnel conversion KPIs, and partnered with Marketing on demand-gen campaigns.";
      }
      if (isStrong) {
        return "I architected multi-tenant PostgreSQL schemas with Row-Level Security, added composite B-tree indexes cutting query time from 1.2s to 45ms, and operated BullMQ + Redis async pipelines with zero-downtime migrations.";
      }
      if (isGood) {
        return "I built NestJS REST APIs with Prisma and PostgreSQL serving 30k daily active users, added Redis caching, and wrote Vitest integration tests.";
      }
      return "I built CRUD admin dashboards and basic pagination queries for a small internal web portal in a 3-person team.";
    case "short_text":
    default:
      if (locale === "vi") {
        return isWeak
          ? "Chưa có kinh nghiệm trong lĩnh vực này."
          : isStrong
            ? "6 năm kinh nghiệm thực chiến, sẵn sàng dẫn dắt."
            : "Có kinh nghiệm triển khai thực tế và sẵn sàng trao đổi chi tiết.";
      }
      return isWeak
        ? "No prior experience in this domain."
        : isStrong
          ? "6 years of production experience, ready to lead."
          : "Hands-on delivery experience and happy to walk through details.";
  }
}
