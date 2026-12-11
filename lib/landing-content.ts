export type LandingThemeKey = "online" | "offline" | "bootcamp" | "unknown";

export interface LandingContent {
  source: string;
  eyebrow: string;
  headlinePrefix: string;
  headlineHighlight: string;
  valueProposition: string;
  highlights: string[];
  trustBadge: {
    label: string;
    sublabel: string;
  };
  formCard: {
    badge: string;
    title: string;
    subtitle: string;
    submitText: string;
    successMessage: string;
    nextSteps: string[];
  };
  features: Array<{
    title: string;
    desc: string;
    icon: "TrendingUp" | "GraduationCap" | "Award" | "Users" | "Building2" | "Plane" | "Briefcase" | "ShieldCheck";
  }>;
}

export const LANDING_CONTENT_MAP: Record<LandingThemeKey, LandingContent> = {
  offline: {
    source: "offline",
    eyebrow: "IN-PERSON MENTORSHIP • PHYSICAL TRADING ROOM",
    headlinePrefix: "Learn Live On Our Trading Floor With ",
    headlineHighlight: "In-Office Mentorship",
    valueProposition:
      "Step onto our physical trading floor in our office. Learn institutional price action, liquidity sweeps, and order flow directly beside senior market veterans. Meet mentors face-to-face, trade live market sessions, and master professional execution desk-by-desk.",
    highlights: [
      "Live market-hours trading on our dedicated office trading desks",
      "Direct 1-on-1 desk audits & instant trade reviews with senior floor mentors",
      "Intensive physical cohort environment with daily pre-market & post-market briefings",
    ],
    trustBadge: {
      label: "Physical Trading Hub",
      sublabel: "Over 60,000+ Students Mentored",
    },
    formCard: {
      badge: "In-Office Seat Reservation",
      title: "Apply For In-Office Mentorship",
      subtitle: "Reserve your seat at our trading floor and meet our mentors live.",
      submitText: "Reserve In-Office Seat",
      successMessage:
        "Thank you for applying. A One Stock Academy senior mentor will contact you shortly on WhatsApp with our office address, timing slots, and visit pass.",
      nextSteps: [
        "Check your WhatsApp for our office address, location map, and visitor pass.",
        "Save our official contact number to coordinate your visit time.",
        "Meet senior desk mentors face-to-face for live chart execution.",
      ],
    },
    features: [
      {
        title: "Trading Floor Execution",
        desc: "Live multi-screen desks, real-time liquidity analysis, and order flow execution.",
        icon: "Building2",
      },
      {
        title: "Face-to-Face Mentorship",
        desc: "Sit directly beside verified floor mentors and watch institutional setups unfold.",
        icon: "Users",
      },
      {
        title: "Live Trade Auditing",
        desc: "Immediate desk-level feedback on entry precision, risk sizing, and psychology.",
        icon: "Award",
      },
      {
        title: "In-Person Trader Network",
        desc: "Collaborate and brainstorm daily with a high-calibre cohort of serious in-office traders.",
        icon: "Briefcase",
      },
    ],
  },

  bootcamp: {
    source: "bootcamp",
    eyebrow: "DUBAI RESIDENCY • HYBRID MASTERCLASS & IMMERSIVE RETREAT",
    headlinePrefix: "Elite Institutional Trading & ",
    headlineHighlight: "Dubai Mentorship Residency",
    valueProposition:
      "The ultimate hybrid trading experience. Combine deep, structured online masterclasses from home with an elite, all-inclusive trading residency in Dubai. Trade live alongside global mentors, expand your network, and connect with international funds.",
    highlights: [
      "Comprehensive online institutional curriculum & pre-residency strategy labs",
      "Multi-day Dubai trading immersion with live floor analysis & mentor sessions",
      "Exclusive luxury networking dinners & global trader community access",
    ],
    trustBadge: {
      label: "Global Residency Cohort",
      sublabel: "Online Study + Dubai In-Person Trip",
    },
    formCard: {
      badge: "Dubai Residency Cohort",
      title: "Apply For Dubai Bootcamp",
      subtitle: "Secure your spot for our online preparation & exclusive Dubai trading trip.",
      submitText: "Apply For Dubai Bootcamp",
      successMessage:
        "Thank you for applying. A One Stock Academy senior mentor will contact you shortly on WhatsApp with the complete Dubai Residency brochure and curriculum.",
      nextSteps: [
        "Check your WhatsApp for the Dubai itinerary, hotel details, and curriculum.",
        "Save our official contact number for priority travel and visa guidance.",
        "Our admissions team will schedule a brief video consultation with you.",
      ],
    },
    features: [
      {
        title: "Hybrid Study Model",
        desc: "Master rigorous institutional theory online, then execute live on-site in Dubai.",
        icon: "GraduationCap",
      },
      {
        title: "Dubai Trading Floor",
        desc: "Trade live London & New York market opens with senior international analysts.",
        icon: "Plane",
      },
      {
        title: "High-Net-Worth Network",
        desc: "Connect with global prop traders, international investors, and elite bootcamp alumni.",
        icon: "Users",
      },
      {
        title: "Exclusive Masterminds",
        desc: "Curated networking dinners, private mastermind discussions, and lifetime community access.",
        icon: "Award",
      },
    ],
  },

  online: {
    source: "online",
    eyebrow: "LIVE MASTERCLASS • INTERACTIVE WEBINAR",
    headlinePrefix: "Master High-Probability Trading With ",
    headlineHighlight: "Live Institutional Mentorship",
    valueProposition:
      "Join India's premier trading education programme. Learn structured price action, disciplined risk-reward management, and live chart execution directly from experienced market veterans from the comfort of your home.",
    highlights: [
      "Interactive live masterclass with real-time chart walkthroughs",
      "Complete roadmap from foundational analysis to advanced institutional setups",
      "Dedicated 30-minute interactive live Q&A with certified mentors",
    ],
    trustBadge: {
      label: "Verified Curriculum",
      sublabel: "Over 60,000+ Students Mentored",
    },
    formCard: {
      badge: "Priority Access",
      title: "Apply For Guidance",
      subtitle: "Complete the form below to receive your session invite and curriculum.",
      submitText: "Submit Application",
      successMessage:
        "Thank you for applying. A One Stock Academy senior mentor will contact you shortly on WhatsApp with your programme schedule and access details.",
      nextSteps: [
        "Check your WhatsApp for an introductory message.",
        "Save our official contact number to ensure delivery.",
        "Sessions are conducted live via Zoom with live Q&A.",
      ],
    },
    features: [
      {
        title: "Practical Learning",
        desc: "Real-time chart execution, liquidity sweeps, and price action mechanics.",
        icon: "TrendingUp",
      },
      {
        title: "Beginner Friendly",
        desc: "Structured from zero to professional without unnecessary jargon.",
        icon: "GraduationCap",
      },
      {
        title: "Expert Mentors",
        desc: "Senior analysts with verifiable track records in derivatives & equities.",
        icon: "Award",
      },
      {
        title: "Community Access",
        desc: "Post-programme trader community for daily analysis & follow-ups.",
        icon: "Users",
      },
    ],
  },

  unknown: {
    source: "unknown",
    eyebrow: "LIVE MASTERCLASS • INTERACTIVE WEBINAR",
    headlinePrefix: "Master High-Probability Trading With ",
    headlineHighlight: "Live Institutional Mentorship",
    valueProposition:
      "Join India's premier trading education programme. Learn structured price action, disciplined risk-reward management, and live chart execution directly from experienced market veterans from the comfort of your home.",
    highlights: [
      "Interactive live masterclass with real-time chart walkthroughs",
      "Complete roadmap from foundational analysis to advanced institutional setups",
      "Dedicated 30-minute interactive live Q&A with certified mentors",
    ],
    trustBadge: {
      label: "Verified Curriculum",
      sublabel: "Over 60,000+ Students Mentored",
    },
    formCard: {
      badge: "Priority Access",
      title: "Apply For Guidance",
      subtitle: "Complete the form below to receive your session invite and curriculum.",
      submitText: "Submit Application",
      successMessage:
        "Thank you for applying. A One Stock Academy senior mentor will contact you shortly on WhatsApp with your programme schedule and access details.",
      nextSteps: [
        "Check your WhatsApp for an introductory message.",
        "Save our official contact number to ensure delivery.",
        "Sessions are conducted live via Zoom with live Q&A.",
      ],
    },
    features: [
      {
        title: "Practical Learning",
        desc: "Real-time chart execution, liquidity sweeps, and price action mechanics.",
        icon: "TrendingUp",
      },
      {
        title: "Beginner Friendly",
        desc: "Structured from zero to professional without unnecessary jargon.",
        icon: "GraduationCap",
      },
      {
        title: "Expert Mentors",
        desc: "Senior analysts with verifiable track records in derivatives & equities.",
        icon: "Award",
      },
      {
        title: "Community Access",
        desc: "Post-programme trader community for daily analysis & follow-ups.",
        icon: "Users",
      },
    ],
  },
};

export function getLandingContent(source?: string | null): LandingContent {
  if (!source) return LANDING_CONTENT_MAP.online;
  const lower = source.toLowerCase().trim();
  if (lower === "offline") return LANDING_CONTENT_MAP.offline;
  if (lower === "bootcamp") return LANDING_CONTENT_MAP.bootcamp;
  return LANDING_CONTENT_MAP.online;
}
