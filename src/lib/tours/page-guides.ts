import type { DriveStep } from "driver.js";

export interface PageGuide {
  key: string;
  steps: DriveStep[];
  autoStart?: boolean;
}
const step = (title: string, description: string, element?: string): DriveStep => ({
  ...(element ? { element } : {}),
  popover: { title, description, side: "bottom", align: "start" },
});
const guide = (key: string, steps: DriveStep[], autoStart = true): PageGuide => ({
  key: `${key}.v2`,
  steps,
  autoStart,
});

const teacherDashboard = guide("teacher.dashboard", [
  step(
    "Your teacher workspace",
    "Create and publish quizzes for your assigned courses or JAMB subjects. Each page has its own short guide; reopen it from <strong>Page guide</strong> in the header.",
  ),
  step(
    "Check your activity",
    "See your authored questions and published quizzes. Your assignments determine which courses and subjects you can work with.",
    "main h1",
  ),
  step(
    "Recently published",
    "Check what is already live, then open a quiz to preview its content or view its results.",
    '[aria-label="Recently published"]',
  ),
  step(
    "Choose your next task",
    "<ul><li><strong>Topics:</strong> organise a course.</li><li><strong>Quizzes:</strong> write, import and publish questions.</li><li><strong>Results:</strong> review attempts.</li><li><strong>Videos:</strong> share lesson links.</li></ul>",
  ),
  step(
    "Account and appearance",
    "Use the account menu to change your password or sign out. The theme control switches between light and dark mode.",
  ),
]);
const teacherTopics = guide("teacher.topics", [
  step(
    "Organise your course",
    "Topics group practice quizzes within an assigned course. Start by choosing the course you want to teach.",
    "main h1",
  ),
  step(
    "Create or find a topic",
    "Filter the list by course, then create a topic with a clear title. You can also choose <strong>+ New Topic</strong> while creating a Topic Quiz.",
  ),
  step(
    "Manage existing topics",
    "Use a topic's available actions to view its details and quizzes or edit it. A topic with linked content may be protected from deletion.",
    '[aria-label="Topics"]',
  ),
  step(
    "Turn a topic into practice",
    "Open <strong>Quizzes → New quiz</strong>, select Topic Quiz, choose the course and topic, then add questions. Publishing makes it available to eligible learners.",
  ),
]);
const teacherQuizzes = guide("teacher.quizzes", [
  step(
    "Find and manage quizzes",
    "Your list shows quiz type, course or subject, and publication status. Use the view action to preview; open the title to edit.",
    "main h1",
  ),
  step(
    "Search and filter",
    "Search by title and narrow the list by type or course. Pagination lets you browse the remaining matches.",
    '[aria-label="Quiz filters"]',
  ),
  step(
    "Create a quiz",
    "Choose <strong>New quiz</strong>. Topic Quiz is the default for course practice; select its course and topic, or add a topic without leaving setup.",
  ),
  step(
    "Choose the right quiz type",
    "<ul><li><strong>Topic Quiz:</strong> practice; its score does not affect CGPA.</li><li><strong>Course Quiz:</strong> scheduled assessment; released results feed the official record.</li></ul>Published manual Course questions also take priority in the student weekend question pool.",
  ),
  step(
    "Draft, preview, publish",
    "Write questions or import them in bulk. Save a draft while working, use Preview to check the learner view, then fix any publishing issues before publishing.",
  ),
  step(
    "Protect existing attempts",
    "Published quizzes are locked for editing. Available archive/delete actions depend on your permissions and whether attempts already exist; they do not erase a student's results.",
  ),
]);
const teacherBuilder = guide("teacher.quiz-builder", [
  step(
    "Build your question paper",
    "Write questions directly in this editor. You can use <strong>Options, Fill in the gap, or True / False</strong>; there is no fixed 50-question requirement for teacher-authored quizzes.",
    '[aria-label="Quiz header title"]',
  ),
  step(
    "Questions, settings and results",
    "Use these tabs to edit the paper, configure instructions and quiz settings, or review results when attempts are available. Switching tabs does not save your edits.",
    '[aria-label="Quiz sections"]',
  ),
  step(
    "Add and organise questions",
    "Use <strong>Add question</strong>, duplicate a question to reuse its structure, or reorder questions. For Options, enter each answer and select its correct-answer radio button.",
    '[aria-label="Add question"]',
  ),
  step(
    "Import a batch",
    "Use <strong>Bulk paste questions</strong> in the Add question menu and its formatting guide. Choose the matching question type, end each block with one <strong>Answer:</strong> line, then review the preview before inserting.",
  ),
  step(
    "Math, chemistry and images",
    "Use <strong>fx</strong> inside question or option text to insert editable formulas. Templates can be nested: insert a fraction or power inside an integral. Arrow keys move within the expression; the image action adds an illustration.",
  ),
  step(
    "Marks and readiness",
    "Set question marks and check the assessment overview and question outline. Publishing issues point you to incomplete questions; settings control duration, attempts and result visibility.",
    '[aria-label="Quiz summary"]',
  ),
  step(
    "Save your work",
    "Choose <strong>Save draft</strong> to persist changes. Preview and Print let you check the paper; neither replaces saving. Leave only after your latest changes are saved.",
    '[aria-label="Save draft"]',
  ),
  step(
    "Publish with confidence",
    "Preview the full paper, resolve the listed issues, then Publish. Published content is locked, and scores remain held until an Admin releases them. You can reopen this guide at any time.",
  ),
]);
const teacherResults = guide("teacher.results", [
  step(
    "Review quiz performance",
    "See the quizzes and attempt summaries available to you. Open a quiz's results to inspect its learners and performance.",
    "main h1",
  ),
  step(
    "Read the summary",
    "Attempt counts, average score and pass rate help identify areas that need another lesson. A quiz without attempts has no performance data yet.",
  ),
  step(
    "Open individual results",
    "Use <strong>View results</strong> for the per-person breakdown. A missing or held score is not a zero.",
  ),
  step(
    "Who releases scores?",
    "Teachers review results; <strong>an Admin releases held scores</strong>. Student CGPA uses released Course Quiz results, never Topic Quiz practice scores.",
  ),
]);
const teacherResultDetail = guide("teacher.result-detail", [
  step(
    "This quiz's results",
    "Check the quiz title and aggregate performance before reviewing individual learners.",
    "main h1",
  ),
  step(
    "Per-person breakdown",
    "Compare each learner's available attempt details and best result. Use the rows to identify learners who may need follow-up.",
    '[aria-label="Per-person results"]',
  ),
  step(
    "Held and released results",
    "Held scores are awaiting Admin release. Students cannot see an unreleased score, even though authorised staff can review it here.",
  ),
  step(
    "Return to the quiz list",
    "Use the page's back link to compare another quiz. Topic practice results remain separate from the official Course Quiz record.",
  ),
]);
const teacherVideos = guide("teacher.videos", [
  step(
    "Share lesson videos",
    "Add a video link for an assigned course or JAMB subject. This page shares external links; PDF and article uploads are Admin-only.",
    "main h1",
  ),
  step(
    "Add a useful link",
    "Give the video a clear title, select its course or subject, and paste a supported video URL. Check the destination before sharing.",
  ),
  step(
    "Find and manage links",
    "Browse the list and use its available actions to open or manage a link. Choose the correct course or subject so the right learners can find it.",
  ),
  step(
    "How students use videos",
    "Eligible learners find these links under <strong>Resources</strong>, alongside the learning material provided by the Admin.",
  ),
]);

function dashboard(aspirant: boolean) {
  return guide(`${aspirant ? "aspirant" : "student"}.dashboard`, [
    step(
      "Your learning dashboard",
      "Find available quizzes, follow your progress and return to your learning resources. Reopen any page's guidance with <strong>Page guide</strong>.",
    ),
    step(
      "Your academic progress",
      aspirant
        ? "Your JAMB subject practice and released Post-UTME record appear here. CGPA belongs to the student track."
        : "Your profile and released CGPA record appear here. Only released Course Quiz results contribute to CGPA; Topic Quizzes are practice.",
      "main h1",
    ),
    ...(aspirant
      ? [
          step(
            "Choose subject practice",
            "Browse quizzes for your JAMB subjects. Check the quiz's availability and attempt rules before starting.",
          ),
        ]
      : [
          step(
            "Weekend Course Quizzes",
            "On <strong>Saturday and Sunday, Nigerian time</strong>, eligible courses appear here. Start prepares your random selection from published Course and Topic Quiz history for that course; Course questions take priority.",
            '[aria-label="Weekend Course Quizzes"]',
          ),
          step(
            "Start, continue or completed",
            "Choose <strong>Start Course Quiz</strong> for a fresh attempt, or <strong>Continue Course Quiz</strong> to resume the same saved selection. Completed and unavailable courses cannot be started from the banner.",
          ),
          step(
            "Keep practising",
            "Use the other available quizzes for topic practice. The weekend banner is hidden on weekdays; that does not remove your History or Resources.",
          ),
        ]),
    step(
      "After submission",
      "Your submission is recorded, but the score stays held until the Admin releases it. Use <strong>History</strong> to check the result when available.",
    ),
    step(
      "Study and account tools",
      "Open <strong>Resources</strong> for notes and videos. Your account menu contains password and identifier tools; the theme control changes the appearance.",
    ),
  ]);
}
function history(aspirant: boolean) {
  return guide(`${aspirant ? "aspirant" : "student"}.history`, [
    step(
      "Your attempts in one place",
      "Find previous attempts and their current result status. A pending or held result is not a failed quiz.",
      "main h1",
    ),
    step(
      "Narrow the list",
      `Filter by quiz type and ${aspirant ? "JAMB subject" : "course"} to find an attempt quickly.`,
      '[aria-label="Filter by quiz type"]',
    ),
    step(
      "Understand the result",
      `Scores appear only after release and according to the quiz's visibility settings. ${aspirant ? "Eligible released assessments feed Post-UTME." : "Only Course Quiz results feed CGPA; Topic Quiz results do not."}`,
    ),
    step(
      "Review or retake",
      "Open the available review action for answers and explanations when the quiz permits them. Retake is available only when multiple attempts are allowed.",
    ),
    step(
      "Your saved record",
      "A weekend attempt keeps its selected questions; resuming does not give you a new random set. Browse further pages to find older attempts.",
    ),
  ]);
}
function resources(aspirant: boolean) {
  return guide(`${aspirant ? "aspirant" : "student"}.resources`, [
    step(
      "Your study library",
      "Find the resources available to your track: Admin-provided notes or articles and shared video links.",
      "main h1",
    ),
    step(
      "Find the right material",
      `Use the ${aspirant ? "JAMB subject" : "course"} filter to narrow the list.`,
      `[aria-label="${aspirant ? "JAMB subject" : "Course"} filter"]`,
    ),
    step(
      "Read or watch",
      "Open a resource using its action. Supported videos can play here; the external watch action opens the original video destination.",
    ),
    step(
      "Keep browsing",
      "Use pagination for more material. An empty list means nothing matches the current filter; try another selection. These resources are for studying, not graded attempts.",
    ),
  ]);
}
const attemptSteps = [
  step(
    "Help during your attempt",
    "This guide opens only when you request it. <strong>The quiz timer continues while help is open.</strong> Close the guide to return to your answers.",
  ),
  step(
    "Track questions and time",
    "Check the remaining time and question navigator. Use question numbers to move between questions and identify unanswered ones.",
    '[aria-label="Quiz completion"]',
  ),
  step(
    "Enter your answer",
    "For Options or True / False, choose one answer. For Fill in the gap, enter each missing answer. Read formulas and any passage before choosing.",
  ),
  step(
    "Save and continue",
    "When resume is enabled, the attempt saves progress. Follow the save status; an error needs attention. Your saved selection and original deadline stay the same when you return.",
  ),
  step(
    "Check, then submit",
    "Review unanswered questions, then use Submit and its confirmation. The submission is recorded, but the score stays held until Admin release and may depend on the quiz's visibility settings.",
  ),
];
const reviewSteps = [
  step(
    "Review your attempt",
    "Review is controlled by the quiz's answer and result visibility settings. Some details may remain unavailable even after you submit.",
    "main h1",
  ),
  step(
    "Compare your responses",
    "When permitted, check your submitted answers, correct answers and explanations. This page reviews a saved attempt; it does not change its score.",
  ),
  step(
    "Keep the tracks separate",
    "Topic Quizzes are practice. Released Course Quiz results feed the official student CGPA or aspirant Post-UTME record.",
  ),
];

export function teacherGuideFor(pathname: string): PageGuide | null {
  if (pathname === "/teacher") return teacherDashboard;
  if (pathname === "/teacher/topics") return teacherTopics;
  if (pathname === "/teacher/quizzes") return teacherQuizzes;
  if (/^\/teacher\/quizzes\/\d+$/.test(pathname)) return teacherBuilder;
  if (pathname === "/teacher/results") return teacherResults;
  if (/^\/teacher\/results\/\d+$/.test(pathname)) return teacherResultDetail;
  if (pathname === "/teacher/resources") return teacherVideos;
  return null;
}
const learnerGuides = {
  student: {
    dashboard: dashboard(false),
    history: history(false),
    resources: resources(false),
    attempt: guide("student.attempt", attemptSteps, false),
    review: guide("student.review", reviewSteps, false),
  },
  aspirant: {
    dashboard: dashboard(true),
    history: history(true),
    resources: resources(true),
    attempt: guide("aspirant.attempt", attemptSteps, false),
    review: guide("aspirant.review", reviewSteps, false),
  },
};
export function learnerGuideFor(
  pathname: string,
  role: "student" | "aspirant",
): PageGuide | null {
  const guides = learnerGuides[role];
  if (pathname === "/dashboard") return guides.dashboard;
  if (pathname === "/history") return guides.history;
  if (pathname === "/resources") return guides.resources;
  if (/^\/quizzes\/\d+\/attempt$/.test(pathname)) return guides.attempt;
  if (/^\/quizzes\/\d+\/review\/\d+$/.test(pathname)) return guides.review;
  return null;
}
