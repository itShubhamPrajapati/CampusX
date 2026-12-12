export const SERVICE_CATEGORY_CONFIG = [
  {
    key: 'DESIGNING',
    label: 'Graphic & Poster Design',
    description: 'Event posters, club banners, club logos, and social media graphics.',
  },
  {
    key: 'VIDEO_EDITING',
    label: 'Video Editing & Reels',
    description: 'Campus event highlights, short reels, transitions, and color grading.',
  },
  {
    key: 'PHOTOGRAPHY',
    label: 'Campus Photography',
    description: 'Headshots, club event coverage, portraits, and product shots.',
  },
  {
    key: 'DOCUMENT_FORMATTING',
    label: 'Document Formatting',
    description: 'Clean LaTeX/Word formatting for lab manuals, project reports, and notes.',
  },
  {
    key: 'PRESENTATION_DESIGN',
    label: 'PPT & Pitch Deck Design',
    description: 'Visual slide styling, diagrams, and seminar presentation templates.',
  },
  {
    key: 'WEB_DEVELOPMENT',
    label: 'Web Development Help',
    description: 'Portfolio sites, static club landing pages, and debugging walkthroughs.',
  },
  {
    key: 'UI_UX_DESIGN',
    label: 'UI/UX Design & Wireframes',
    description: 'Figma prototypes, mobile app screens, and user flow wireframes.',
  },
  {
    key: 'PROGRAMMING_TUTORING',
    label: '1-on-1 Programming Tutoring',
    description: 'Live coding mentorship, DSA concepts, and language fundamentals.',
  },
  {
    key: 'TECHNICAL_SUPPORT',
    label: 'Technical Setup & Support',
    description: 'Linux dual-boot help, Git setup, IDE troubleshooting, and tool guidance.',
  },
  {
    key: 'RESUME_PORTFOLIO',
    label: 'Resume & Portfolio Review',
    description: 'ATS-friendly CV formatting, LinkedIn feedback, and developer portfolios.',
  },
  {
    key: 'OTHER',
    label: 'Other Campus Skills',
    description: 'Other legitimate student creative or technical campus micro-services.',
  },
];

export const SERVICE_CATEGORIES = SERVICE_CATEGORY_CONFIG.map((item) => item.key);
