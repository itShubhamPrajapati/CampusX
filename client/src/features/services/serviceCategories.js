import {
  Camera,
  Code2,
  FileCheck2,
  FileText,
  Film,
  Globe,
  Layout,
  Palette,
  Presentation,
  Sparkles,
  Wrench,
} from 'lucide-react';

export const SERVICE_CATEGORY_CONFIG = [
  {
    key: 'DESIGNING',
    label: 'Graphic & Poster Design',
    shortLabel: 'Design & Posters',
    icon: Palette,
    description: 'Event posters, club banners, club logos, and social media graphics.',
  },
  {
    key: 'VIDEO_EDITING',
    label: 'Video Editing & Reels',
    shortLabel: 'Video Editing',
    icon: Film,
    description: 'Campus event highlights, short reels, transitions, and color grading.',
  },
  {
    key: 'PHOTOGRAPHY',
    label: 'Campus Photography',
    shortLabel: 'Photography',
    icon: Camera,
    description: 'Headshots, club event coverage, portraits, and product shots.',
  },
  {
    key: 'DOCUMENT_FORMATTING',
    label: 'Document Formatting',
    shortLabel: 'Document Formatting',
    icon: FileText,
    description: 'Clean LaTeX/Word formatting for lab manuals, project reports, and notes.',
  },
  {
    key: 'PRESENTATION_DESIGN',
    label: 'PPT & Pitch Deck Design',
    shortLabel: 'PPT Design',
    icon: Presentation,
    description: 'Visual slide styling, diagrams, and seminar presentation templates.',
  },
  {
    key: 'WEB_DEVELOPMENT',
    label: 'Web Development Help',
    shortLabel: 'Web Development',
    icon: Globe,
    description: 'Portfolio sites, static club landing pages, and debugging walkthroughs.',
  },
  {
    key: 'UI_UX_DESIGN',
    label: 'UI/UX Design & Wireframes',
    shortLabel: 'UI/UX Design',
    icon: Layout,
    description: 'Figma prototypes, mobile app screens, and user flow wireframes.',
  },
  {
    key: 'PROGRAMMING_TUTORING',
    label: '1-on-1 Programming Tutoring',
    shortLabel: 'Coding Tutoring',
    icon: Code2,
    description: 'Live coding mentorship, DSA concepts, and language fundamentals.',
  },
  {
    key: 'TECHNICAL_SUPPORT',
    label: 'Technical Setup & Support',
    shortLabel: 'Tech Support',
    icon: Wrench,
    description: 'Linux dual-boot help, Git setup, IDE troubleshooting, and tool guidance.',
  },
  {
    key: 'RESUME_PORTFOLIO',
    label: 'Resume & Portfolio Review',
    shortLabel: 'Resume & Portfolio',
    icon: FileCheck2,
    description: 'ATS-friendly CV formatting, LinkedIn feedback, and developer portfolios.',
  },
  {
    key: 'OTHER',
    label: 'Other Campus Skills',
    shortLabel: 'Other Skills',
    icon: Sparkles,
    description: 'Other legitimate student creative or technical campus micro-services.',
  },
];

export const SERVICE_CATEGORY_MAP = Object.fromEntries(
  SERVICE_CATEGORY_CONFIG.map((item) => [item.key, item])
);

export const SERVICE_CATEGORY_KEYS = SERVICE_CATEGORY_CONFIG.map((item) => item.key);
