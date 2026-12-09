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
      { label: "Web app", text: "Developed the complete React 19 and TypeScript web application, including responsive traveler, travel-agency (with agency staff), and administrator interfaces." },
      { label: "REST API", text: "Built the Laravel 13 REST API, MySQL data layer, validation, authentication, authorization, and administrative workflows." },
      { label: "AI itineraries", text: "Implemented the AI-assisted itinerary system with multiple model providers, queued generation, and automated backend tests." },
      { label: "Shared API", text: "Created and maintained the shared API that both the web app and the team-built mobile app use; the mobile app itself was built by my teammates." },
      { label: "Integrations", text: "Integrated maps, route services, Cloudflare R2 media storage, image processing, and email workflows for verification, password resets, and agency staff invitations." },
    ],
    technologies: [
      { label: "Frontend & mobile", items: ["React 19", "React Native", "TypeScript", "Vite", "React Router", "Axios"] },
      { label: "Backend & APIs", items: ["Laravel 13", "PHP 8.3", "REST API", "JWT authentication", "OpenAPI", "Laravel queues"] },
      { label: "AI & maps", items: ["Gemini API", "OpenAI API", "Leaflet", "OpenStreetMap", "Nominatim", "OpenRouteService"] },
      { label: "Data, cloud & tools", items: ["MySQL", "Cloudflare R2", "Cloudflare Workers", "PHPUnit"] },
    ],
    stackHighlights: [
      "React",
      "React Native",
      "TypeScript",
      "Vite",
      "Laravel",
      "PHP",
      "MySQL",
      "REST API",
      "JWT authentication",
      "OpenAPI",
      "Gemini API",
      "OpenAI API",
      "Leaflet",
      "Cloudflare R2",
      "PHPUnit",
    ],
    sections: [
      {
        heading: "The problem & who it's for",
        body: [
          // Verified against the thesis (Ch. 1) and codebase (2026-12-10): staff are agency members; contributions come through mobile.
          "Travelers planning trips around CALABARZON relied on social media, general searches, and fixed agency packages, and none of them considered a traveler's own interests or pace. Information was scattered across sources, lesser-known attractions were hard to find, and every trip started from scratch, with no single platform connecting travelers and agencies.",
          "Tourly Yours brings it all together. A short questionnaire captures each traveler's travel style, morning preference, and interests, and the platform turns that profile into AI-generated itineraries and local tour agency recommendations across CALABARZON's 5 provinces and about 141 cities and municipalities.",
          "Tourly Yours is a community-driven platform where travelers share new destinations and itineraries through the mobile app, and once an administrator approves them, they become part of what other travelers can explore and generate their own trips from. Travelers can also browse destinations, generate or build itineraries, save and review what others share, contact agencies, and follow the status of everything they submit.",
          "Travel agencies get their own workspace to publish packages and destinations, verify their business, and bring in staff, with the agency's own admin managing its profile and team. Platform administrators keep everything trustworthy: they verify agencies, moderate community submissions with help from an AI scan, and manage users, reports, and logs.",
        ],
      },
      {
        heading: "How it works",
        // Checked against the thesis codebase (2026-12-10): OSRM, completion notifications and "stateless" corrected.
        parts: [
          {
            heading: "Architecture",
            body: [
              "A React single-page app and a decoupled Laravel REST API on MySQL let the web and mobile apps share one reliable backend. JWT tokens and role-based middleware secure every route, while a central Axios layer handles requests and automatic token refresh. Queues keep slow work in the background, Cloudflare R2 stores media, and Leaflet, OpenStreetMap, Nominatim, and OpenRouteService power maps, geocoding, and routing.",
            ],
          },
          {
            heading: "AI-assisted planning",
            body: [
              "Google Gemini or OpenAI turns each traveler's inputs into a personalized itinerary. Generation runs as a background job while the app polls for status, so even long AI requests never hold up the interface. Every itinerary is checked against real destinations before it is saved, with automatic retries and backend tests keeping the workflow reliable.",
            ],
          },
          {
            // Verified against the codebase (AgencyRecommendationService, PaperRecommendationScorer) and thesis §1.7.
            heading: "Agency recommendations",
            body: [
              "Tour agency packages are matched to each traveler's profile using content-based filtering and ranked by cosine similarity, so travelers see the local packages that best fit their interests first.",
            ],
          },
        ],
      },
      {
        heading: "Challenges & decisions",
        body: [
          // Mobile API details verified against the thesis codebase (2026-12-10): 128 routes, the submissions
          // visibility fix and the R2 image Worker (kept general by user decision), the OpenAPI spec and mobile handoff docs.
          "The biggest challenge was keeping authentication, protected navigation, role behavior, and data consistent across a separate frontend, backend, and mobile app. I built the API out to 128 routes across the traveler, agency, and admin features, and got sign-in and image uploads working through many rounds of testing on real devices, tracing missing mobile submissions and images that wouldn't load on some networks back to the server and fixing them at the source.",
          "A shared API layer and centralized authentication removed duplication, backend validation kept the server authoritative, and agreed endpoints, an OpenAPI spec, and mobile handoff docs kept both apps on the same contract. Reusable interface components and responsive layout rules kept the growing application easy to extend across traveler and administrative screens.",
        ],
      },
      {
        heading: "Outcome & learning",
        body: [
          // Expanded from the user's answers (2026-12-10): API design, async AI work, testing & feedback,
          // team communication, and designing the data first next time.
          "The project sharpened how I structure a modern frontend and backend, design REST workflows, model relational data, and keep a growing full-stack system consistent. Serving the web and mobile apps from one API taught me to design endpoints both clients can rely on, and queuing AI itinerary generation taught me to keep the experience responsive even when outside services are slow.",
          "Three testing cycles and user acceptance testing showed me how much real feedback improves a product, and working in a four-person team showed me how regular check-ins and clearly divided tasks keep everyone's work fitting together. Going forward, I'll define the data model and user roles before designing a single screen, giving every feature a stable foundation to grow from.",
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
        detail: "Travelers, travel agencies, agency staff, and administrators.",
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
