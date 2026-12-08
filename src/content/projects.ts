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
      { label: "Frontend", items: ["React 19", "TypeScript", "Vite"] },
      { label: "Backend & APIs", items: ["Laravel 13", "PHP 8.3", "REST API", "JWT authentication"] },
      { label: "AI & maps", items: ["Gemini API", "OpenAI API", "Leaflet"] },
      { label: "Data, cloud & tools", items: ["MySQL", "Cloudflare R2", "Docker", "PHPUnit"] },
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
      // From the CV and the research poster (approved 2026-12-09; the poster's "18 modules" is a typo for 8).
      { value: "4.57/5.00", label: "Web app rating on a FURPS-based questionnaire (Excellent)" },
      { value: "4.62/5.00", label: "Mobile app rating on the same questionnaire (Excellent)" },
      { value: "100%", label: "Functional test success: all 8 modules passed after three testing cycles" },
      { value: "50", label: "Evaluation participants: 42 travelers, 5 IT professionals, and 3 travel agency representatives" },
      { value: "128", label: "Unique API routes in the platform's shared backend" },
    ],
    // Journey order (same as the film chapters). Gallery shows all; `carousel` marks the /projects slides.
    screenshots: [
      {
        src: "/assets/images/landing-page.png",
        width: 3200,
        height: 1814,
        alt: "Tourly Yours landing page over a CALABARZON landscape with the heading Dream the route, shape the trip.",
        caption: "Public landing page introducing destination discovery and intentional trip planning for CALABARZON.",
        previewLabel: "Landing",
        step: "Arrive",
        carousel: true,
        approvedForPublicDisplay: true,
      },
      {
        src: "/assets/images/login.png",
        width: 3200,
        height: 1814,
        alt: "Tourly Yours sign-in page beside a blue-toned CALABARZON tourism image.",
        caption: "Sign-in page shared by every role on the platform.",
        previewLabel: "Sign in",
        step: "Arrive",
        carousel: true,
        approvedForPublicDisplay: true,
      },
      {
        src: "/assets/images/questionnaire-style.webp",
        width: 3200,
        height: 1814,
        alt: "Traveler Questionnaire step one, Travel style, with Balanced Mix selected among four options.",
        caption: "Questionnaire step 1: the traveler's usual travel style.",
        previewLabel: "Travel style",
        step: "Traveler profile",
        approvedForPublicDisplay: true,
      },
      {
        src: "/assets/images/questionnaire-interests.webp",
        width: 3200,
        height: 1814,
        alt: "Traveler Questionnaire step two, Travel interests, listing nine interest checkboxes such as Culture & Heritage and Food, Cafés & Culinary.",
        caption: "Step 2: travel interests used for itinerary personalization and agency matching.",
        previewLabel: "Traveler profile",
        step: "Traveler profile",
        carousel: true,
        approvedForPublicDisplay: true,
      },
      {
        src: "/assets/images/questionnaire-rhythm.webp",
        width: 3200,
        height: 1814,
        alt: "Traveler Questionnaire step three asking Are you a morning person?, with a Continue to Dashboard button.",
        caption: "Step 3: a morning or afternoon preference, so activities land at the right time of day.",
        previewLabel: "Daily rhythm",
        step: "Traveler profile",
        approvedForPublicDisplay: true,
      },
      {
        src: "/assets/images/dashboard.png",
        width: 3200,
        height: 1814,
        alt: "Tourly Yours traveler dashboard with itinerary summaries and destination cards.",
        caption: "Traveler dashboard with itinerary summaries and featured destinations from across CALABARZON.",
        previewLabel: "Dashboard",
        step: "Dashboard",
        carousel: true,
        approvedForPublicDisplay: true,
      },
      {
        src: "/assets/images/itinerary-setup.webp",
        width: 3200,
        height: 1814,
        alt: "AI itinerary page, Design a smarter CALABARZON route, with the Trip setup form filled in for My Antipolo City Trip beside the traveler's saved profile.",
        caption: "AI itinerary setup: trip name, city, duration and start date beside the saved travel profile.",
        previewLabel: "Plan with AI",
        step: "Plan with AI",
        carousel: true,
        approvedForPublicDisplay: true,
      },
      {
        src: "/assets/images/itinerary-preferences.webp",
        width: 3200,
        height: 1814,
        alt: "AI itinerary step two, Budget and preferences, with traveler count, budget range, trip details and experience-type chips.",
        caption: "Budget and preferences: travelers, budget range, transport, timing and experience types.",
        previewLabel: "Preferences",
        step: "Plan with AI",
        approvedForPublicDisplay: true,
      },
      {
        src: "/assets/images/itinerary-result-v2.webp",
        width: 3200,
        height: 1814,
        alt: "Generated itinerary My Antipolo City Trip with a cover photo, an estimated planning budget breakdown and trip details.",
        caption: "A generated one-day Antipolo itinerary with an estimated planning budget and trip details.",
        previewLabel: "Itinerary",
        step: "Itinerary",
        carousel: true,
        approvedForPublicDisplay: true,
      },
      {
        src: "/assets/images/itinerary-stops-v2.webp",
        width: 3200,
        height: 1814,
        alt: "Day plan Cultural and Culinary Delights in Antipolo, listing timed stops with photos: Pintô Art Museum, lunch at Crescent Moon Cafe and Studio Pottery, and Cloud 9 360° View.",
        caption: "The day plan: timed stops with places, photos and short descriptions.",
        previewLabel: "Day plan",
        step: "Itinerary",
        approvedForPublicDisplay: true,
      },
    ],
    posters: [
      {
        src: "/assets/images/tourly-yours-project-poster.webp",
        width: 1600,
        height: 2264,
        alt: "Tourly Yours project poster: a laptop showing the landing page over an aerial coastline, the full project title, four features (AI Trip Planner, Explore CALABARZON, Agency Recommendations, Share Itineraries & Destinations), and credits for the four team members and two advisers.",
        title: "Project poster",
        caption: "The project poster our team presented for Tourly Yours.",
      },
      {
        src: "/assets/images/tourly-yours-research-poster-v2.webp",
        width: 1600,
        height: 2264,
        alt: "Tourly Yours research poster with the full study title and sections for Introduction, Objectives, Methodology, Results, and Conclusion & Recommendation, beside screenshots of the landing page and traveler dashboard.",
        title: "Research poster",
        caption: "The research poster summarizing the study's objectives, method, and results.",
      },
    ],
    film: {
      src: "/assets/videos/tourly-yours-film.mp4",
      srcMobile: "/assets/videos/tourly-yours-film-720.mp4",
      poster: "/assets/videos/tourly-yours-film-poster.jpg",
      width: 1920,
      height: 1080,
      duration: 25,
      label: "Tourly Yours walkthrough film",
      description:
        "A 25-second silent walkthrough of the Tourly Yours web app with demo data. It opens on the landing page, signs in, completes the traveler questionnaire (travel style, interests and daily rhythm), lands on the traveler dashboard, sets up an AI itinerary with a trip name, city, budget and interests, and ends on the generated day plan for a one-day Antipolo City trip.",
      chapters: [
        { label: "Landing", start: 0 },
        { label: "Sign in", start: 4 },
        { label: "Traveler profile", start: 7 },
        { label: "Plan with AI", start: 12 },
        { label: "Itinerary", start: 18 },
      ],
    },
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
