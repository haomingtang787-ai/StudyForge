import type { StudyPack } from '../types';

function escapeTableCell(text: string): string {
  return String(text || '-')
    .replace(/\|/g, '｜')
    .replace(/\r?\n+/g, ' ');
}

export function sanitizeDownloadFilename(name: string): string {
  const cleaned = String(name || '')
    .trim()
    .replace(/[\\/:*?"<>|]/g, '_');
  return cleaned || '未命名课程';
}

export function exportStudyPackToMarkdown(pack: StudyPack): string {
  const m = pack.materials;
  if (!m) return `# ${pack.title || '未命名课程'}\n\n尚未生成复习资料。`;

  const lines: string[] = [];
  lines.push(`# ${pack.title || '未命名课程'} — 总复习资料`);
  lines.push('');
  lines.push(
    `> 生成时间：${new Date(m.generatedAt).toLocaleString('zh-CN')} | 使用模型：${m.modelUsed} | 预计复习时长：${m.totalEstimatedHours} 小时`
  );
  lines.push('');

  lines.push('## 一、课程总览与备考建议');
  lines.push('');
  lines.push(m.courseOverview);
  lines.push('');
  if (m.examStrategySummary) {
    lines.push(`**考情研判与减负策略**：${m.examStrategySummary}`);
    lines.push('');
  }
  if (m.coreThemes.length > 0) {
    lines.push(`**核心主线**：${m.coreThemes.join(' · ')}`);
    lines.push('');
  }
  lines.push(`**复习建议**：${m.studyAdvice}`);
  lines.push('');

  if (m.outline.length > 0) {
    lines.push('## 二、总复习提纲');
    lines.push('');
    const priorityLabel = { critical: '核心必考', important: '重点掌握', familiar: '了解熟悉' };
    for (const ch of m.outline) {
      lines.push(`### ${ch.title} [${priorityLabel[ch.priority]} · 约 ${ch.estimatedMinutes} 分钟]`);
      lines.push(ch.summary);
      lines.push('');
      for (const sub of ch.subtopics) {
        lines.push(
          `- **${sub.title}**：${sub.keyPoint}${sub.examTip ? ` _（考点提示：${sub.examTip}）_` : ''}`
        );
      }
      lines.push('');
    }
  }

  if (m.lessonSegments && m.lessonSegments.length > 0) {
    lines.push('## 三、分段互动精讲课堂笔记');
    lines.push('');
    m.lessonSegments.forEach((seg, idx) => {
      lines.push(`### ${idx + 1}. [${seg.chapter}] ${seg.title}`);
      if (seg.sourceQuote) {
        lines.push(`> **课件原句**：${seg.sourceQuote}`);
        lines.push('');
      }
      lines.push(seg.explain);
      lines.push('');
      if (seg.beyondSlideNote) {
        lines.push(`- **课件外拓展**：${seg.beyondSlideNote}`);
      }
      if (seg.checkQuestion) {
        lines.push(`- **课堂思考题**：${seg.checkQuestion}`);
      }
      if (seg.deepDiveReply) {
        lines.push('');
        lines.push(seg.deepDiveReply);
      }
      lines.push('');
    });
  }

  if (m.recitationItems && m.recitationItems.length > 0) {
    const tierTitle = {
      must_memorize: '🔥 必背压轴',
      understand_distinguish: '💡 理解辨析',
      low_priority: '📌 低频略看',
    };
    lines.push('## 四、考前背诵冲刺手册');
    lines.push('');
    m.recitationItems.forEach((item, idx) => {
      lines.push(`### ${idx + 1}. [${tierTitle[item.tier]}] ${item.title}`);
      lines.push(`- **所属章节**：${item.chapter}`);
      lines.push(`- **考情依据**：${item.examReason}`);
      lines.push('');
      lines.push(item.reciteContent.replace(/\{\{([^}]+)\}\}/g, '**$1**'));
      lines.push('');
      if (item.mnemonic) lines.push(`> **记忆口诀**：${item.mnemonic}`);
      if (item.scoringPoints.length > 0) {
        lines.push(`- **考场踩分点**：${item.scoringPoints.join('；')}`);
      }
      if (item.answerTemplate) lines.push(`- **答题骨架**：${item.answerTemplate}`);
      if (item.knowledgeSupplement) lines.push(`- **知识库补全**：${item.knowledgeSupplement}`);
      lines.push('');
    });
  }

  if (m.knowledgePoints.length > 0) {
    lines.push('## 五、核心知识点整理');
    lines.push('');
    for (const kp of m.knowledgePoints) {
      lines.push(`### [${kp.chapter}] ${kp.title}`);
      lines.push(`- **核心结论**：${kp.summary}`);
      lines.push(`- **详细解析**：${kp.details}`);
      if (kp.formulaOrExample) {
        lines.push(`- **公式/示例**：\n\`\`\`\n${kp.formulaOrExample}\n\`\`\``);
      }
      if (kp.commonPitfalls) {
        lines.push(`- **易错点避坑**：${kp.commonPitfalls}`);
      }
      lines.push('');
    }
  }

  if (m.examPrediction && m.examPrediction.hotspots.length > 0) {
    lines.push('## 六、真题 × 课件交叉押题报告');
    lines.push('');
    lines.push(m.examPrediction.summary);
    lines.push('');
    if (m.examPrediction.paperStructure) {
      lines.push(`- **常见卷面结构**：${m.examPrediction.paperStructure}`);
      lines.push('');
    }
    m.examPrediction.hotspots.forEach((hot, idx) => {
      lines.push(`### TOP ${idx + 1}. ${hot.topic}（${hot.frequencyLabel}）`);
      lines.push(`- **对应章节**：${hot.chapter}`);
      lines.push(`- **命题套路**：${hot.examPattern}`);
      lines.push(`- **课件对应**：${hot.coursewareMatch}`);
      lines.push(`- **模拟押题**：${hot.predictedQuestion}`);
      lines.push(`- **参考思路**：${hot.referenceOutline}`);
      lines.push('');
    });
  }

  if (m.cheatSheet.terms.length > 0 || m.cheatSheet.comparisons.length > 0) {
    lines.push('## 七、高频速记表');
    lines.push('');
    if (m.cheatSheet.terms.length > 0) {
      lines.push('| 术语/公式 | 分类 | 核心释义 | 速记要点 |');
      lines.push('| --- | --- | --- | --- |');
      for (const t of m.cheatSheet.terms) {
        lines.push(
          `| ${escapeTableCell(t.term)} | ${escapeTableCell(t.category)} | ${escapeTableCell(t.definition)} | ${escapeTableCell(t.formulaOrNote || '-')} |`
        );
      }
      lines.push('');
    }

    for (const cmp of m.cheatSheet.comparisons) {
      lines.push(`### ${cmp.title}`);
      lines.push(`| 对比维度 | ${escapeTableCell(cmp.colA)} | ${escapeTableCell(cmp.colB)} |`);
      lines.push('| --- | --- | --- |');
      for (const row of cmp.rows) {
        lines.push(
          `| ${escapeTableCell(row.aspect)} | ${escapeTableCell(row.itemA)} | ${escapeTableCell(row.itemB)} |`
        );
      }
      lines.push('');
    }
  }

  if (m.quiz.length > 0) {
    lines.push('## 八、自测习题与解析');
    lines.push('');
    m.quiz.forEach((q, i) => {
      lines.push(`**${i + 1}. [${q.type === 'mcq' ? '单选' : '简答'} · ${q.chapter}] ${q.question}**`);
      if (q.options) {
        q.options.forEach((opt) => lines.push(`- ${opt}`));
      }
      lines.push(`> **参考答案**：${q.correctAnswer}`);
      lines.push(`> **解析**：${q.explanation}`);
      lines.push('');
    });
  }

  return lines.join('\n');
}

export function exportRecitationToMarkdown(pack: StudyPack, clozeBlanked = false): string {
  const m = pack.materials;
  if (!m || !m.recitationItems || m.recitationItems.length === 0) {
    return `# ${pack.title || '未命名课程'} — 背诵冲刺手册\n\n尚未生成背诵资料。`;
  }

  const tierTitle = {
    must_memorize: '🔥 必背压轴',
    understand_distinguish: '💡 理解辨析',
    low_priority: '📌 低频略看',
  };

  const lines: string[] = [];
  lines.push(`# ${pack.title || '未命名课程'} — ${clozeBlanked ? '考前挖空默写自测卷' : '考前背诵冲刺手册'}`);
  lines.push('');
  if (m.examStrategySummary) {
    lines.push(`> **AI 考情研判**：${m.examStrategySummary}`);
    lines.push('');
  }

  m.recitationItems.forEach((item, idx) => {
    lines.push(`## ${idx + 1}. [${tierTitle[item.tier]}] ${item.title}`);
    lines.push(`- **所属章节**：${item.chapter}`);
    lines.push(`- **考情依据**：${item.examReason}`);
    const content = clozeBlanked
      ? item.reciteContent.replace(/\{\{[^}]+\}\}/g, ' ________ ')
      : item.reciteContent.replace(/\{\{([^}]+)\}\}/g, '**$1**');
    lines.push('');
    lines.push(content);
    lines.push('');
    if (!clozeBlanked && item.mnemonic) {
      lines.push(`> **记忆口诀**：${item.mnemonic}`);
    }
    if (!clozeBlanked && item.scoringPoints.length > 0) {
      lines.push(`- **考场踩分点**：${item.scoringPoints.join('；')}`);
    }
    if (!clozeBlanked && item.answerTemplate) {
      lines.push(`- **答题骨架**：${item.answerTemplate}`);
    }
    if (!clozeBlanked && item.knowledgeSupplement) {
      lines.push(`- **知识库补全**：${item.knowledgeSupplement}`);
    }
    lines.push('');
  });

  return lines.join('\n');
}

export function exportFlashcardsToAnkiCsv(pack: StudyPack): string {
  const cards = pack.materials?.flashcards || [];
  const escapeCsv = (s: string) => `"${(s || '').replace(/"/g, '""')}"`;
  const rows = [['Front', 'Back', 'Tags'].join(',')];
  for (const c of cards) {
    const back = c.hint ? `${c.back}\n\n[提示] ${c.hint}` : c.back;
    rows.push([escapeCsv(c.front), escapeCsv(back), escapeCsv(c.chapter)].join(','));
  }
  return '\uFEFF' + rows.join('\n');
}

export function exportWorkspaceBackupJson(packs: StudyPack[]): string {
  return JSON.stringify(
    {
      app: 'StudyForge',
      version: 1,
      exportedAt: Date.now(),
      packs,
    },
    null,
    2
  );
}

export function parseWorkspaceBackupJson(rawText: string): StudyPack[] {
  let parsed: any;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    throw new Error('备份文件不是有效的 JSON 格式。');
  }

  const rawList = Array.isArray(parsed)
    ? parsed
    : Array.isArray(parsed?.packs)
    ? parsed.packs
    : null;

  if (!rawList || rawList.length === 0) {
    throw new Error('备份文件中未找到任何有效的课程空间数据。');
  }

  const now = Date.now();
  return rawList.map((item: any, idx: number): StudyPack => {
    if (!item || typeof item !== 'object') {
      throw new Error(`第 ${idx + 1} 条课程数据格式损坏。`);
    }
    return {
      id: typeof item.id === 'string' && item.id ? item.id : `pack_import_${now}_${idx}`,
      title: typeof item.title === 'string' && item.title.trim() ? item.title : `导入课程 ${idx + 1}`,
      subject: typeof item.subject === 'string' ? item.subject : '',
      examDate: typeof item.examDate === 'string' ? item.examDate : undefined,
      completedDailyTasks:
        item.completedDailyTasks && typeof item.completedDailyTasks === 'object'
          ? item.completedDailyTasks
          : undefined,
      wrongQuizIds: Array.isArray(item.wrongQuizIds) ? item.wrongQuizIds : undefined,
      feynmanWeakIds: Array.isArray(item.feynmanWeakIds) ? item.feynmanWeakIds : undefined,
      studyMode: ['exam_sprint', 'deep_study', 'graduate_exam', 'bilingual'].includes(item.studyMode)
        ? item.studyMode
        : 'exam_sprint',
      customInstructions: typeof item.customInstructions === 'string' ? item.customInstructions : '',
      files: Array.isArray(item.files) ? item.files : [],
      materials: item.materials && typeof item.materials === 'object' ? item.materials : null,
      chatHistory: Array.isArray(item.chatHistory) ? item.chatHistory : [],
      createdAt: Number(item.createdAt) || now,
      updatedAt: Number(item.updatedAt) || now,
    };
  });
}

export function triggerFileDownload(filename: string, content: string, mimeType = 'text/plain;charset=utf-8') {
  const bridge = typeof window !== 'undefined' ? window.studyForgeElectron : undefined;
  if (bridge?.saveFileDialog) {
    const ext = filename.split('.').pop()?.toLowerCase() || '';
    const filters =
      ext === 'md'
        ? [{ name: 'Markdown 文档', extensions: ['md'] }]
        : ext === 'csv'
        ? [{ name: 'CSV 表格', extensions: ['csv'] }]
        : ext === 'json'
        ? [{ name: 'JSON 备份文件', extensions: ['json'] }]
        : undefined;
    void bridge.saveFileDialog({ defaultName: filename, content, filters });
    return;
  }

  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
