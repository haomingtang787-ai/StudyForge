import type { UploadedFile } from '../types';

const STOP_WORDS = new Set([
  '以下', '关于', '什么', '如果', '答案', '解析', '选择题', '简答题', '填空题', '判断题',
  '计算题', '综合题', '分析题', '本题', '已知', '求证', '说明', '下列', '正确', '错误',
  '属于', '不是', '可以', '需要', '进行', '使用', '通过', '一个', '一种', '主要', '包括',
  '其中', '例如', '比如', '以及', '或者', '但是', '因为', '所以', '我们', '你们', '他们',
  '这个', '那个', '这些', '那些', '如何', '为什么', '问题', '方法', '过程', '系统', '数据',
  '结构', '设计', '实现', '定义', '概念', '特点', '原理', '应用', '考试', '期末', '期中',
  '试卷', '试题', '参考', '得分', '分值', '第1', '第2', '第3', 'the', 'and', 'for', 'with',
  'that', 'this', 'from', 'are', 'was', 'were', 'not', 'can', 'will', 'has', 'have',
]);

export interface SlidePage {
  pageNumber: number;
  label: string;
  text: string;
}

export interface PageMatch {
  pageNumber: number;
  label: string;
  score: number;
  matchedKeywords: string[];
  snippet: string;
}

export interface HeatmapFileResult {
  fileId: string;
  fileName: string;
  relativePath?: string;
  pageCount: number;
  heatScore: number; // 0 - 100
  tier: 'hot' | 'warm' | 'cold';
  matchedExamNames: string[];
  topKeywords: string[];
  topPages: PageMatch[];
}

export function splitFileIntoPages(file: UploadedFile): SlidePage[] {
  if (!file.extractedText) return [];
  const regex = /---\s*第\s*(\d+)\s*页(?:幻灯片)?\s*---/g;
  const matches = Array.from(file.extractedText.matchAll(regex));

  if (matches.length === 0) {
    return [{ pageNumber: 1, label: '全文', text: file.extractedText }];
  }

  const pages: SlidePage[] = [];
  for (let i = 0; i < matches.length; i++) {
    const num = parseInt(matches[i][1], 10) || i + 1;
    const start = (matches[i].index ?? 0) + matches[i][0].length;
    const end = i + 1 < matches.length ? matches[i + 1].index ?? file.extractedText.length : file.extractedText.length;
    const body = file.extractedText.slice(start, end).trim();
    if (body) {
      pages.push({ pageNumber: num, label: `第 ${num} 页`, text: body });
    }
  }
  return pages.length > 0 ? pages : [{ pageNumber: 1, label: '全文', text: file.extractedText }];
}

/**
 * Extract meaningful Chinese 2-4 char terms and English/Acronym technical tokens.
 */
export function extractAcademicTokens(text: string): Map<string, number> {
  const counts = new Map<string, number>();
  if (!text) return counts;

  // 1. Technical English / acronyms / alphanumeric tokens (e.g. BCNF, 3NF, 2PL, SQL, ACID, ER, B+树)
  const engMatches = text.match(/[A-Za-z][A-Za-z0-9_+-]{1,18}|[1-5]NF|2PL|B\+树/g) || [];
  for (const raw of engMatches) {
    const tok = raw.toUpperCase();
    if (tok.length < 2 || STOP_WORDS.has(tok.toLowerCase())) continue;
    counts.set(tok, (counts.get(tok) || 0) + 1);
  }

  // 2. Chinese segments -> extract 2-char and 3-char overlapping n-grams
  const zhChunks = text.match(/[\u4e00-\u9fa5]{2,}/g) || [];
  for (const chunk of zhChunks) {
    if (chunk.length <= 4) {
      if (!STOP_WORDS.has(chunk)) {
        counts.set(chunk, (counts.get(chunk) || 0) + 1);
      }
      if (chunk.length >= 3) {
        for (let i = 0; i <= chunk.length - 2; i++) {
          const bi = chunk.slice(i, i + 2);
          if (!STOP_WORDS.has(bi)) counts.set(bi, (counts.get(bi) || 0) + 1);
        }
      }
      continue;
    }

    // Longer Chinese phrase: extract 2-grams and 3-grams
    for (let i = 0; i <= chunk.length - 2; i++) {
      const bi = chunk.slice(i, i + 2);
      if (!STOP_WORDS.has(bi)) counts.set(bi, (counts.get(bi) || 0) + 1);
      if (i <= chunk.length - 3) {
        const tri = chunk.slice(i, i + 3);
        if (!STOP_WORDS.has(tri)) counts.set(tri, (counts.get(tri) || 0) + 1);
      }
    }
  }

  return counts;
}

/**
 * Local-first instant cross-analysis between all past exam files and all courseware files.
 * Costs ZERO tokens and runs in milliseconds even for 70+ PPT files.
 */
export function computeExamCoursewareHeatmap(
  coursewareFiles: UploadedFile[],
  pastExamFiles: UploadedFile[]
): HeatmapFileResult[] {
  const validCourse = coursewareFiles.filter((f) => f.status === 'ready' && f.extractedText);
  const validExams = pastExamFiles.filter((f) => f.status === 'ready' && f.extractedText);

  if (validCourse.length === 0) return [];
  if (validExams.length === 0) {
    return validCourse.map((f) => ({
      fileId: f.id,
      fileName: f.name,
      relativePath: f.relativePath,
      pageCount: f.pageCount || splitFileIntoPages(f).length,
      heatScore: 0,
      tier: 'cold',
      matchedExamNames: [],
      topKeywords: [],
      topPages: [],
    }));
  }

  // Build exam token index & document frequency across courseware
  const examTokenMaps = validExams.map((ex) => ({
    name: ex.name,
    tokens: extractAcademicTokens(ex.extractedText),
  }));

  const globalExamTokens = new Map<string, { examCount: number; totalFreq: number }>();
  for (const ex of examTokenMaps) {
    for (const [tok, freq] of ex.tokens.entries()) {
      const cur = globalExamTokens.get(tok) || { examCount: 0, totalFreq: 0 };
      cur.examCount += 1;
      cur.totalFreq += freq;
      globalExamTokens.set(tok, cur);
    }
  }

  // Compute courseware DF to down-weight ultra-generic words appearing in >75% of all slides
  const courseTokenMaps = validCourse.map((cf) => ({
    file: cf,
    pages: splitFileIntoPages(cf),
    tokens: extractAcademicTokens(cf.extractedText),
  }));

  const courseDf = new Map<string, number>();
  for (const item of courseTokenMaps) {
    for (const tok of item.tokens.keys()) {
      courseDf.set(tok, (courseDf.get(tok) || 0) + 1);
    }
  }

  const totalCourseFiles = Math.max(1, validCourse.length);

  const rawResults = courseTokenMaps.map(({ file, pages, tokens }) => {
    const keywordWeights = new Map<string, number>();

    for (const [tok, courseFreq] of tokens.entries()) {
      const exInfo = globalExamTokens.get(tok);
      if (!exInfo) continue;

      const df = courseDf.get(tok) || 1;
      // Skip overly generic words if we have multiple courseware files
      if (totalCourseFiles >= 4 && df / totalCourseFiles > 0.78) continue;

      const idf = Math.log(1 + totalCourseFiles / df);
      const lengthBonus = tok.length >= 3 ? 1.45 : 1.0;
      const weight =
        Math.min(exInfo.totalFreq, 8) *
        (1 + exInfo.examCount * 0.6) *
        Math.log(1 + courseFreq) *
        idf *
        lengthBonus;
      keywordWeights.set(tok, weight);
    }

    const sortedKeywords = Array.from(keywordWeights.entries())
      .sort((a, b) => b[1] - a[1])
      .map(([k]) => k);

    // Deduplicate overlapping 2-gram / 3-gram keywords for clean display
    const topKeywords: string[] = [];
    for (const kw of sortedKeywords) {
      if (topKeywords.length >= 7) break;
      const redundant = topKeywords.some((existing) => existing.includes(kw) || kw.includes(existing));
      if (!redundant) topKeywords.push(kw);
    }

    const rawScore = Array.from(keywordWeights.values())
      .sort((a, b) => b - a)
      .slice(0, 15)
      .reduce((s, v) => s + v, 0);

    // Which specific exams matched this file (check top weighted shared keywords, not just top 5)
    const matchedKeyPool = sortedKeywords.slice(0, 20);
    const matchedExamNames = examTokenMaps
      .filter((ex) => {
        for (const kw of matchedKeyPool) {
          if (ex.tokens.has(kw)) return true;
        }
        return false;
      })
      .map((ex) => ex.name);

    // Rank pages inside this file
    const topPages: PageMatch[] = pages
      .map((p) => {
        const pTokens = extractAcademicTokens(p.text);
        let pScore = 0;
        const matched: string[] = [];
        for (const [kw, w] of keywordWeights.entries()) {
          if (pTokens.has(kw)) {
            pScore += w;
            if (matched.length < 5 && !matched.some((e) => e.includes(kw) || kw.includes(e))) {
              matched.push(kw);
            }
          }
        }
        return {
          pageNumber: p.pageNumber,
          label: p.label,
          score: pScore,
          matchedKeywords: matched,
          snippet: p.text.slice(0, 140).replace(/\s+/g, ' '),
        };
      })
      .filter((p) => p.score > 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, 3);

    return {
      fileId: file.id,
      fileName: file.name,
      relativePath: file.relativePath,
      pageCount: file.pageCount || pages.length,
      rawScore,
      matchedExamNames,
      topKeywords,
      topPages,
    };
  });

  const maxRaw = Math.max(1, ...rawResults.map((r) => r.rawScore));

  return rawResults
    .map((r) => {
      const heatScore = r.rawScore <= 0 ? 0 : Math.min(100, Math.max(8, Math.round((r.rawScore / maxRaw) * 100)));
      const tier: HeatmapFileResult['tier'] =
        heatScore >= 65 ? 'hot' : heatScore >= 30 ? 'warm' : 'cold';
      return {
        fileId: r.fileId,
        fileName: r.fileName,
        relativePath: r.relativePath,
        pageCount: r.pageCount,
        heatScore,
        tier,
        matchedExamNames: r.matchedExamNames,
        topKeywords: r.topKeywords,
        topPages: r.topPages,
      };
    })
    .sort((a, b) => b.heatScore - a.heatScore);
}

/**
 * Find the single best matching slide/page across all courseware files for a given concept or question.
 * Powers 1-click "对照原文" grounding from any card.
 */
export function findBestSourceSlide(
  queryText: string,
  coursewareFiles: UploadedFile[]
): { fileId: string; pageNumber: number; highlightKeywords: string[] } | null {
  const valid = coursewareFiles.filter((f) => f.status === 'ready' && f.extractedText);
  if (valid.length === 0) return null;

  const qTokens = extractAcademicTokens(queryText);
  if (qTokens.size === 0) {
    return { fileId: valid[0].id, pageNumber: 1, highlightKeywords: [] };
  }

  // Compute IDF across all pages so rare technical terms outweigh common words
  const allPages = valid.map((file) => ({
    file,
    pages: splitFileIntoPages(file).map((p) => ({
      ...p,
      tokens: extractAcademicTokens(p.text),
    })),
  }));

  const totalPages = Math.max(
    1,
    allPages.reduce((sum, item) => sum + item.pages.length, 0)
  );
  const pageDf = new Map<string, number>();
  for (const item of allPages) {
    for (const p of item.pages) {
      for (const tok of qTokens.keys()) {
        if (p.tokens.has(tok)) {
          pageDf.set(tok, (pageDf.get(tok) || 0) + 1);
        }
      }
    }
  }

  const normalizedQuery = queryText.trim().toLowerCase();
  let best: { fileId: string; pageNumber: number; score: number; keywords: string[] } | null = null;

  for (const item of allPages) {
    for (const p of item.pages) {
      let score = 0;
      const hits: string[] = [];
      for (const [tok] of qTokens.entries()) {
        if (p.tokens.has(tok)) {
          const df = pageDf.get(tok) || 1;
          const idf = Math.log(1 + totalPages / df);
          const lenBonus = tok.length >= 3 ? 1.8 : 1.0;
          score += idf * lenBonus;
          hits.push(tok);
        }
      }
      if (normalizedQuery.length >= 4 && p.text.toLowerCase().includes(normalizedQuery.slice(0, 12))) {
        score += 5;
      }
      const dedupedHits: string[] = [];
      for (const h of hits.sort((a, b) => b.length - a.length)) {
        if (dedupedHits.length >= 6) break;
        if (!dedupedHits.some((e) => e.includes(h) || h.includes(e))) {
          dedupedHits.push(h);
        }
      }
      if (!best || score > best.score) {
        best = { fileId: item.file.id, pageNumber: p.pageNumber, score, keywords: dedupedHits };
      }
    }
  }

  return best
    ? { fileId: best.fileId, pageNumber: best.pageNumber, highlightKeywords: best.keywords }
    : { fileId: valid[0].id, pageNumber: 1, highlightKeywords: [] };
}

/**
 * Retrieve the most relevant slide excerpts across large multi-file courses for a specific question.
 */
export function selectRelevantCoursewareContext(
  queryText: string,
  coursewareFiles: UploadedFile[],
  maxChars = 24000
): string {
  const valid = coursewareFiles.filter((f) => f.enabled && f.status === 'ready' && f.extractedText);
  if (valid.length === 0) return '';

  const totalChars = valid.reduce((sum, f) => sum + f.extractedText.length, 0);
  if (totalChars <= maxChars) {
    return valid.map((f) => `=== 资料来源：《${f.name}》 ===\n${f.extractedText}`).join('\n\n');
  }

  const qTokens = extractAcademicTokens(queryText);
  const scoredPages: { fileName: string; label: string; text: string; score: number }[] = [];

  for (const file of valid) {
    const pages = splitFileIntoPages(file);
    for (const p of pages) {
      const pTokens = extractAcademicTokens(p.text);
      let score = 0;
      for (const [tok] of qTokens.entries()) {
        if (pTokens.has(tok)) {
          score += tok.length >= 3 ? 2 : 1;
        }
      }
      scoredPages.push({ fileName: file.name, label: p.label, text: p.text, score });
    }
  }

  scoredPages.sort((a, b) => b.score - a.score);

  const selected: string[] = [];
  let used = 0;
  for (const pg of scoredPages) {
    if (used >= maxChars) break;
    const chunk = `=== 《${pg.fileName}》 ${pg.label} ===\n${pg.text.slice(0, 3500)}`;
    if (used + chunk.length > maxChars && selected.length > 0) continue;
    selected.push(chunk);
    used += chunk.length + 2;
  }

  return selected.join('\n\n');
}
