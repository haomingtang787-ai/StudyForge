export type ProviderId =
  | 'openai'
  | 'deepseek'
  | 'dashscope'
  | 'siliconflow'
  | 'openrouter'
  | 'gemini'
  | 'ollama'
  | 'custom';

export interface ProviderPreset {
  id: ProviderId;
  name: string;
  badge: string;
  baseUrl: string;
  defaultModel: string;
  suggestedModels: string[];
  supportsVision: boolean;
  requiresKey: boolean;
  docHint: string;
  apiKeyUrl?: string;
  apiKeyLinkLabel?: string;
}

export interface LLMConfig {
  providerId: ProviderId;
  baseUrl: string;
  apiKey: string;
  model: string;
  temperature: number;
  maxTokens: number;
  useLocalProxy: boolean;
  visionEnabled: boolean;
  /** 'safeStorage' uses OS keychain/DPAPI in Electron; 'session' clears on close; 'local' persists in browser */
  keyStorage: 'safeStorage' | 'session' | 'local';
}

export interface DesktopAppSettings {
  proxyMode: 'system' | 'direct' | 'custom';
  customProxyUrl: string;
  requestTimeoutSec: number;
  autoWatchFolders: boolean;
  autoSyncUpdatedFiles: boolean;
  confirmOnCloseWhileBusy: boolean;
  updateRepoOrManifestUrl: string;
}

export type FileKind = 'pdf' | 'docx' | 'pptx' | 'markdown' | 'text' | 'image' | 'other';

export interface UploadedFile {
  id: string;
  name: string;
  relativePath?: string;
  /** Absolute disk path when imported from a mounted desktop folder */
  diskPath?: string;
  /** Last parsed file mtime on disk (ms) */
  mtimeMs?: number;
  /** Sync status against disk file for desktop folder watching */
  diskStatus?: 'synced' | 'modified' | 'missing';
  /** 'courseware' for slides/handouts; 'past_exam' for previous midterm/final papers */
  sourceRole?: 'courseware' | 'past_exam';
  size: number;
  kind: FileKind;
  status: 'parsing' | 'ready' | 'error';
  errorMessage?: string;
  /** Non-fatal warning, e.g. docx contains embedded images/equations that cannot be extracted as plain text */
  warningMessage?: string;
  extractedText: string;
  imageDataUrl?: string;
  /** Rendered page images for scanned/image-only PDFs sent to vision LLMs */
  pageImages?: string[];
  isScannedPdf?: boolean;
  pageCount?: number;
  charCount: number;
  enabled: boolean;
  addedAt: number;
}

export interface FolderFileEntry {
  id: string;
  name: string;
  relativePath: string;
  folderPath: string;
  diskPath?: string;
  mtimeMs?: number;
  size: number;
  kind: FileKind;
  supported: boolean;
  file?: File;
}

export interface MountedFolder {
  id: string;
  name: string;
  diskPath?: string;
  missing?: boolean;
  recentChanges?: {
    added: string[];
    modified: string[];
    removed: string[];
    updatedAt: number;
  };
  entries: FolderFileEntry[];
  mountedAt: number;
}

export type StudyMode = 'exam_sprint' | 'deep_study' | 'graduate_exam' | 'bilingual';

export interface OutlineSubtopic {
  title: string;
  keyPoint: string;
  examTip?: string;
}

export interface OutlineNode {
  id: string;
  title: string;
  priority: 'critical' | 'important' | 'familiar';
  estimatedMinutes: number;
  summary: string;
  subtopics: OutlineSubtopic[];
}

export type MasteryStatus = 'unstarted' | 'fuzzy' | 'mastered';

export interface KnowledgePoint {
  id: string;
  chapter: string;
  title: string;
  importance: 'high' | 'medium' | 'low';
  summary: string;
  details: string;
  formulaOrExample?: string;
  commonPitfalls?: string;
  tags: string[];
  mastery: MasteryStatus;
}

export interface Flashcard {
  id: string;
  chapter: string;
  front: string;
  back: string;
  hint?: string;
  status: 'new' | 'review' | 'known';
}

export interface QuizQuestion {
  id: string;
  type: 'mcq' | 'short_answer';
  chapter: string;
  difficulty: 'easy' | 'medium' | 'hard';
  question: string;
  options?: string[];
  correctAnswer: string;
  explanation: string;
}

export interface CheatSheetTerm {
  term: string;
  category: string;
  definition: string;
  formulaOrNote?: string;
}

export interface ComparisonTable {
  title: string;
  colA: string;
  colB: string;
  rows: {
    aspect: string;
    itemA: string;
    itemB: string;
  }[];
}

export interface LessonSegment {
  id: string;
  chapter: string;
  title: string;
  sourceQuote: string;
  explain: string;
  beyondSlideNote?: string;
  checkQuestion?: string;
  userAnswer?: string;
  teacherFeedback?: string;
  deepDiveReply?: string;
}

export type RecitationTier = 'must_memorize' | 'understand_distinguish' | 'low_priority';

export interface RecitationItem {
  id: string;
  chapter: string;
  title: string;
  tier: RecitationTier;
  examReason: string;
  /** Supports {{keyword}} syntax for interactive cloze blanking */
  reciteContent: string;
  mnemonic?: string;
  scoringPoints: string[];
  answerTemplate?: string;
  knowledgeSupplement?: string;
  status: MasteryStatus;
}

export interface PastExamHotspot {
  id: string;
  topic: string;
  chapter: string;
  frequencyLabel: string;
  questionTypes: string[];
  examPattern: string;
  coursewareMatch: string;
  predictedQuestion: string;
  referenceOutline: string;
}

export interface ExamPredictionReport {
  summary: string;
  paperStructure: string;
  hotspots: PastExamHotspot[];
  generatedAt: number;
}

export interface FeynmanResult {
  score: number;
  hitPoints: string[];
  missedPoints: string[];
  logicGaps: string;
  polishedVersion: string;
  encouragement: string;
}

export interface StudyMaterials {
  courseOverview: string;
  teacherOpening: string;
  examStrategySummary?: string;
  coreThemes: string[];
  studyAdvice: string;
  totalEstimatedHours: number;
  outline: OutlineNode[];
  lessonSegments: LessonSegment[];
  revealedSegmentCount: number;
  knowledgePoints: KnowledgePoint[];
  recitationItems: RecitationItem[];
  hasRecitationPack: boolean;
  examPrediction?: ExamPredictionReport | null;
  flashcards: Flashcard[];
  quiz: QuizQuestion[];
  cheatSheet: {
    terms: CheatSheetTerm[];
    comparisons: ComparisonTable[];
  };
  hasPracticePack: boolean;
  generatedAt: number;
  modelUsed: string;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: number;
}

export interface StudyPack {
  id: string;
  title: string;
  subject: string;
  /** Optional ISO date string YYYY-MM-DD for countdown & Ebbinghaus schedule */
  examDate?: string;
  /** Completed daily task keys (e.g. "2026-12-20_rec-1") */
  completedDailyTasks?: Record<string, boolean>;
  /** Quiz question IDs answered incorrectly -> auto-fed into Weak-Point Rescue Hub */
  wrongQuizIds?: string[];
  /** Topic IDs scored < 75 in Feynman recall -> auto-fed into Weak-Point Rescue Hub */
  feynmanWeakIds?: string[];
  studyMode: StudyMode;
  customInstructions: string;
  files: UploadedFile[];
  materials: StudyMaterials | null;
  chatHistory: ChatMessage[];
  createdAt: number;
  updatedAt: number;
}

export type TopStage = 'prepare' | 'learn' | 'sprint' | 'tutor';
export type LearnSubTab = 'classroom' | 'recitation' | 'outline' | 'knowledge';
export type SprintSubTab = 'prediction' | 'plan' | 'rescue' | 'feynman' | 'materials';
