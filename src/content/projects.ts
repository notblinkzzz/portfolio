import type { Project } from "@/types/content";

export const projects: Project[] = [
  {
    slug: "tourly-yours",
    title: "Tourly Yours",
    client: "Jazgot Tour Services",
    eyebrow: "2025–2026 capstone project · Four-person team",
    summary:
      "A community-driven web and mobile tourism platform for CALABARZON. Travelers get AI-assisted itineraries built from their profiles and recommendations for local tour agencies, while the community adds destinations, itineraries, and reviews.",
    status: "published",
    featured: true,
    role:
      "I built the complete React web app and the Laravel backend behind it: the shared REST API, authentication, dashboards, admin tools, and the AI itinerary workflow.",
    period: "2025–2026",
    team: "Four-person capstone team",
    statusLabel: "Complete",
    contributions: [
      { label: "Web app", text: "Developed the complete React 19 and TypeScript web application, including responsive traveler, travel-agency, staff, and administrator interfaces." },
      { label: "REST API", text: "Built the Laravel 13 REST API, MySQL data layer, validation, authentication, authorization, and administrative workflows." },
      { label: "AI itineraries", text: "Implemented the AI-assisted itinerary system with multiple model providers, queued generation, and automated backend tests." },
      { label: "Shared API", text: "Created and maintained the shared API that both the web app and the team-built mobile app use; the mobile app itself was built by my teammates." },
      { label: "Integrations", text: "Integrated maps, route services, Cloudflare R2 media storage, image processing, email workflows, and local Docker development services." },
    ],
    technologies: [
      "React 19",
      "TypeScript",
      "Vite",
      "Laravel 13",
      "PHP 8.3",
      "MySQL",
      "REST API",
      "JWT authentication",
      "Gemini API",
      "OpenAI API",
      "Leaflet",
      "Cloudflare R2",
      "Docker",
      "PHPUnit",
    ],
    stackHighlights: [
      "React",
      "TypeScript",
      "Vite",
      "Laravel",
      "PHP",
      "MySQL",
      "REST API",
      "JWT authentication",
      "Gemini API",
      "OpenAI API",
      "Leaflet",
      "Cloudflare R2",
      "Docker",
      "PHPUnit",
    ],
    sections: [
      {
        heading: "The problem & who it's for",
        body: [
          "Tourism information and service management were fragmented across different sources and workflows. Travelers needed a clearer way to discover destinations and plan trips, while travel agencies and administrators needed structured tools for managing records and platform activity.",
          "Tourly Yours brings those user-facing and operational needs into one platform without forcing every role through the same interface.",
          "The platform serves travelers, travel agencies, staff, and administrators, each with their own experience. A traveler can register, explore real destination information, build an itinerary, and track the status of what they submit.",
          "Staff and administrators work from separate dashboards to review activity, manage records and users, and keep the tourism content behind the traveler experience accurate.",
        ],
      },
      {
        heading: "How it works",
        parts: [
          {
            heading: "Architecture",
            body: [
              "The system uses a decoupled React single-page application and Laravel REST API backed by MySQL. Stateless JWT access and refresh tokens protect role-specific routes, while a centralized Axios layer handles API communication, token attachment, and automatic refresh behavior.",
              "The same backend API supports the web and mobile clients. Database queues handle asynchronous work, Cloudflare R2 stores media through an S3-compatible integration, and Leaflet, OpenStreetMap, Nominatim, OSRM, and OpenRouteService provide location and routing capabilities.",
            ],
          },
          {
            heading: "AI-assisted planning",
            body: [
              "The itinerary generator accepts personalized planning inputs and supports Google Gemini, OpenAI, and local Ollama providers. Generation runs as queued backend work while the client polls for status, keeping longer AI operations outside the immediate request cycle.",
              "Generated itineraries are validated and persisted, with retry and truncation handling, completion notifications, rule-based fallbacks, and automated backend coverage for the workflow.",
            ],
          },
        ],
      },
      {
        heading: "Challenges & decisions",
        body: [
          "The main challenge was keeping authentication, protected navigation, role behavior, and data consistent across a separate frontend, backend, and mobile integration. A shared API layer and centralized authentication behavior reduced duplication, while backend validation kept the server authoritative.",
          "Reusable interface components and responsive layout rules made the growing application manageable across traveler and administrative screens.",
        ],
      },
      {
        heading: "Outcome & learning",
        body: [
          "The project sharpened how I structure a modern frontend and backend, design REST workflows, model relational data, and keep a growing full-stack system consistent.",
        ],
      },
    ],
    metrics: [
      { value: "4.57/5.00", label: "System rating from 50 evaluation participants (Excellent)" },
      { value: "128", label: "Unique API routes in the platform's shared backend" },
    ],
    screenshots: [
      {
        src: "/assets/images/Landing-page.jpg",
        width: 1898,
        height: 948,
        alt: "Tourly Yours landing page over a CALABARZON landscape with the heading Dream the route, shape the trip.",
        caption: "Public landing page introducing destination discovery and intentional trip planning for CALABARZON.",
        previewLabel: "Landing",
        approvedForPublicDisplay: true,
      },
      {
        src: "/assets/images/Home-page-traveler.png",
        width: 1896,
        height: 948,
        alt: "Tourly Yours traveler dashboard with itinerary summaries and destination cards.",
        caption: "Traveler dashboard with itinerary summaries and featured destinations from across CALABARZON.",
        previewLabel: "Dashboard",
        approvedForPublicDisplay: true,
      },
      {
        src: "/assets/images/Login-page.png",
        width: 1912,
        height: 948,
        alt: "Tourly Yours sign-in page beside a blue-toned CALABARZON tourism image.",
        caption: "Sign-in page shared by every role on the platform.",
        previewLabel: "Sign in",
        approvedForPublicDisplay: true,
      },
    ],
    systemFacts: [
      {
        value: "8",
        label: "Core modules",
        detail: "Profiling, AI itineraries, community destinations and itineraries, agency matching, reviews, reporting, and moderation.",
      },
      {
        value: "4",
        label: "User roles",
        detail: "Travelers, travel agencies, staff, and administrators.",
      },
      {
        value: "2",
        label: "Applications",
        detail: "A web app and a mobile app, both running on one shared backend.",
      },
    ],
  },
];

export const featuredProject = projects.find((project) => project.featured) ?? projects[0];

export function getProject(slug: string) {
  return projects.find((project) => project.slug === slug);
}
