import type { Certification, SiteProfile } from "@/types/content";

const CERT_DIR = "/assets/images/certifications";
const CERTIPORT_VERIFY_URL = "https://verify.certiport.com";
const CERT_IMAGE = { width: 1651, height: 1275 } as const;

const issuerLogos = {
  cisco: { src: `${CERT_DIR}/logos/cisco.png`, width: 100, height: 53, alt: "Cisco" },
  its: { src: `${CERT_DIR}/logos/its.png`, width: 130, height: 67, alt: "Information Technology Specialist" },
  microsoft: { src: `${CERT_DIR}/logos/microsoft.png`, width: 125, height: 27, alt: "Microsoft" },
  pmi: { src: `${CERT_DIR}/logos/pmi.png`, width: 101, height: 31, alt: "Project Management Institute" },
} as const;

function certificateImage(file: string, title: string, date: string) {
  return {
    src: `${CERT_DIR}/${file}`,
    ...CERT_IMAGE,
    alt: `Certificate for ${title} issued to Johanne Jamieson Ventura on ${date}.`,
  };
}

/** Verified against the supplied certificate images and the public CV. Newest first. */
const certifications: Certification[] = [
  {
    id: "ccst-cybersecurity",
    title: "Cisco Certified Support Technician (CCST) Cybersecurity",
    issuer: "Cisco",
    issued: "2026-11-27",
    issuedLabel: "Nov 2026",
    issuerLogo: issuerLogos.cisco,
    image: certificateImage("ccst-cybersecurity.jpg", "Cisco Certified Support Technician Cybersecurity", "November 27, 2026"),
    verificationCode: "wEeCJ-48cp",
    verificationUrl: CERTIPORT_VERIFY_URL,
  },
  {
    id: "ms-ai-900",
    title: "Microsoft Certified: Azure AI Fundamentals (AI-900)",
    issuer: "Microsoft",
    issued: "2026-11-27",
    issuedLabel: "Nov 2026",
    issuerLogo: issuerLogos.microsoft,
    image: certificateImage("ms-ai-900.jpg", "Microsoft Certified: Azure AI Fundamentals", "November 27, 2026"),
    verificationCode: "wvqzk-H9uQ",
    verificationUrl: CERTIPORT_VERIFY_URL,
  },
  {
    id: "ms-az-900",
    title: "Microsoft Certified: Azure Fundamentals (AZ-900)",
    issuer: "Microsoft",
    issued: "2026-11-27",
    issuedLabel: "Nov 2026",
    issuerLogo: issuerLogos.microsoft,
    image: certificateImage("ms-az-900.jpg", "Microsoft Certified: Azure Fundamentals", "November 27, 2026"),
    verificationCode: "wvqKV-Fa44",
    verificationUrl: CERTIPORT_VERIFY_URL,
  },
  {
    id: "ms-sc-900",
    title: "Microsoft Certified: Security, Compliance, and Identity Fundamentals (SC-900)",
    issuer: "Microsoft",
    issued: "2026-11-27",
    issuedLabel: "Nov 2026",
    issuerLogo: issuerLogos.microsoft,
    image: certificateImage("ms-sc-900.jpg", "Microsoft Certified: Security, Compliance, and Identity Fundamentals", "November 27, 2026"),
    verificationCode: "wBsEa-2FmN",
    verificationUrl: CERTIPORT_VERIFY_URL,
  },
  {
    id: "its-artificial-intelligence",
    title: "IT Specialist – Artificial Intelligence",
    issuer: "Certiport, a Pearson VUE business",
    issued: "2026-11-27",
    issuedLabel: "Nov 2026",
    issuerLogo: issuerLogos.its,
    image: certificateImage("its-artificial-intelligence.jpg", "IT Specialist – Artificial Intelligence", "November 27, 2026"),
    verificationCode: "n7B8-uTEm",
    verificationUrl: CERTIPORT_VERIFY_URL,
  },
  {
    id: "pmi-project-management-ready",
    title: "PMI Project Management Ready®",
    issuer: "Project Management Institute",
    issued: "2026-03-17",
    issuedLabel: "Mar 2026",
    issuerLogo: issuerLogos.pmi,
    image: certificateImage("pmi-project-management-ready.jpg", "PMI Project Management Ready", "March 17, 2026"),
    verificationCode: "waQpa-Fahz",
    verificationUrl: CERTIPORT_VERIFY_URL,
  },
  {
    id: "ccst-networking",
    title: "Cisco Certified Support Technician (CCST) Networking",
    issuer: "Cisco",
    issued: "2025-02-13",
    issuedLabel: "Feb 2025",
    issuerLogo: issuerLogos.cisco,
    image: certificateImage("ccst-networking.jpg", "Cisco Certified Support Technician Networking", "February 13, 2025"),
    verificationCode: "wLyCu-H9QR",
    verificationUrl: CERTIPORT_VERIFY_URL,
  },
  {
    id: "its-python",
    title: "IT Specialist – Python",
    issuer: "Certiport, a Pearson VUE business",
    issued: "2025-02-13",
    issuedLabel: "Feb 2025",
    issuerLogo: issuerLogos.its,
    image: certificateImage("its-python.jpg", "IT Specialist – Python", "February 13, 2025"),
    verificationCode: "uRzB-XMzH",
    verificationUrl: CERTIPORT_VERIFY_URL,
  },
];

export const siteProfile: SiteProfile = {
  name: "Johanne Jamieson Ventura",
  firstName: "Johanne",
  middleName: "Jamieson",
  lastName: "Ventura",
  title: "Full-Stack Developer",
  location: "Metro Manila, Philippines",
  introduction:
    "A fourth-year BS Information Technology student at FEU Institute of Technology, specializing in Web and Mobile Application.",
  pitch:
    "I like turning ideas into real, working products people can actually use. Fourth-year IT student at FEU Tech, open to internships.",
  availability: "Open to internships and opportunities.",
  email: "johannejamieson.ventura@gmail.com",
  portrait: {
    src: "/assets/images/johanne-ventura-portrait.jpg",
    alt: "Portrait of Johanne Jamieson Ventura wearing glasses and a black shirt against a neutral background.",
  },
  cvHref: "/assets/documents/johanne-ventura-cv.pdf",
  socialLinks: [
    {
      label: "LinkedIn",
      href: "https://www.linkedin.com/in/johanne-jamieson-ventura/",
      iconSrc: "/assets/images/linkedin-logo.png",
    },
    {
      label: "GitHub",
      href: "https://github.com/notblinkzzz",
      iconSrc: "/assets/images/github-logo.png",
    },
    {
      label: "Instagram",
      href: "https://www.instagram.com/jamie.ventura/",
      iconSrc: "/assets/images/instagram-logo.png",
    },
  ],
  // Approved for publication 2026-12-06 (CV and Tourly Yours).
  skills: [
    {
      label: "Frontend",
      items: ["React", "Next.js", "TypeScript", "JavaScript", "Tailwind CSS", "Vite", "HTML"],
    },
    {
      label: "Backend & APIs",
      items: ["Laravel", "PHP", "REST APIs", "JWT authentication", "Swagger/OpenAPI"],
    },
    {
      label: "Data, cloud & tools",
      items: ["MySQL", "Supabase", "Firebase", "Cloudflare R2", "Docker", "Git & GitHub", "Figma"],
    },
    {
      label: "Mobile & languages",
      items: ["React Native", "Kotlin (Android)", "Swift (iOS)", "Python", "C++"],
    },
  ],
  education: {
    institution: "FEU Institute of Technology",
    program: "Bachelor of Science in Information Technology",
    specialization: "Web and Mobile Application",
    expectedGraduation: "September 2027",
  },
  certifications,
};

export const primaryNavigation = [
  { href: "/", label: "Home", number: "01" },
  { href: "/about", label: "About", number: "02" },
  { href: "/projects", label: "Projects", number: "03" },
  { href: "/credentials", label: "Credentials", number: "04" },
  { href: "/contact", label: "Contact", number: "05" },
] as const;
