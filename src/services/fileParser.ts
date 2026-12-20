import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import type { FileKind, UploadedFile } from '../types';

let pdfjsConfigured = false;
async function getPdfJs() {
  const pdfjsLib = await import('pdfjs-dist');
  if (!pdfjsConfigured) {
    pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;
    pdfjsConfigured = true;
  }
  return pdfjsLib;
}

const LEGACY_BINARY_EXTS = new Set(['doc', 'ppt', 'xls', 'wps', 'rtf', 'zip', 'rar', '7z', 'exe', 'bin']);

export function detectFileKind(fileName: string, mimeType: string): FileKind {
  const ext = fileName.split('.').pop()?.toLowerCase() || '';
  if (LEGACY_BINARY_EXTS.has(ext)) return 'other';
  if (ext === 'pdf' || mimeType === 'application/pdf') return 'pdf';
  if (ext === 'docx' || mimeType.includes('wordprocessingml')) return 'docx';
  if (ext === 'pptx' || mimeType.includes('presentationml')) return 'pptx';
  if (ext === 'md' || ext === 'markdown') return 'markdown';
  if (['png', 'jpg', 'jpeg', 'webp', 'gif', 'bmp'].includes(ext) || mimeType.startsWith('image/')) {
    return 'image';
  }
  if (
    ['txt', 'csv', 'json', 'tex', 'html', 'htm', 'xml', 'yaml', 'yml', 'py', 'js', 'ts', 'java', 'c', 'cpp', 'h', 'sql', 'sh'].includes(ext) ||
    mimeType.startsWith('text/')
  ) {
    return 'text';
  }
  return 'other';
}

function isGarbledBinaryText(text: string): boolean {
  if (!text) return false;
  const sample = text.slice(0, 4000);
  if (sample.length === 0) return false;
  let badChars = 0;
  for (let i = 0; i < sample.length; i++) {
    const code = sample.charCodeAt(i);
    if (
      code === 0 ||
      code === 0xfffd ||
      (code < 32 && code !== 9 && code !== 10 && code !== 13)
    ) {
      badChars++;
    }
  }
  return badChars > 10 || badChars / sample.length > 0.05;
}

async function renderPdfPagesToImages(pdf: any, maxPages = 8, maxDim = 1280): Promise<string[]> {
  const images: string[] = [];
  const count = Math.min(pdf.numPages, maxPages);
  for (let i = 1; i <= count; i++) {
    const page = await pdf.getPage(i);
    try {
      const baseViewport = page.getViewport({ scale: 1 });
      const scale = Math.min(2, maxDim / Math.max(baseViewport.width, baseViewport.height));
      const viewport = page.getViewport({ scale: Math.max(0.8, scale) });

      const canvas = document.createElement('canvas');
      canvas.width = Math.round(viewport.width);
      canvas.height = Math.round(viewport.height);
      const ctx = canvas.getContext('2d');
      if (!ctx) continue;

      await page.render({ canvasContext: ctx, viewport }).promise;
      images.push(canvas.toDataURL('image/jpeg', 0.78));
    } finally {
      page.cleanup?.();
    }
  }
  return images;
}

function extractPdfPageTextLines(items: any[]): string {
  const lines: string[] = [];
  let currentLine = '';
  let lastY: number | null = null;

  for (const item of items) {
    if (!('str' in item)) continue;
    const str = String(item.str);
    const y = Array.isArray(item.transform) && typeof item.transform[5] === 'number'
      ? item.transform[5]
      : null;

    if (lastY !== null && y !== null && Math.abs(y - lastY) > 4) {
      if (currentLine.trim()) lines.push(currentLine.trim());
      currentLine = str;
    } else if (!currentLine) {
      currentLine = str;
    } else if (str.trim()) {
      currentLine += currentLine.endsWith(' ') || str.startsWith(' ') ? str : ` ${str}`;
    }

    if (y !== null && str.trim()) {
      lastY = y;
    }
    if (item.hasEOL && currentLine.trim()) {
      lines.push(currentLine.trim());
      currentLine = '';
      lastY = null;
    }
  }

  if (currentLine.trim()) {
    lines.push(currentLine.trim());
  }
  return lines.join('\n').trim();
}

async function parsePdf(file: File): Promise<{
  text: string;
  pageCount: number;
  isScanned: boolean;
  pageImages?: string[];
  warningMessage?: string;
}> {
  const pdfjsLib = await getPdfJs();
  const arrayBuffer = await file.arrayBuffer();
  const loadingTask = pdfjsLib.getDocument({ data: arrayBuffer });
  const pdf = await loadingTask.promise;
  const pageCount = pdf.numPages;
  const parts: string[] = [];
  let rawCharTotal = 0;

  try {
    for (let i = 1; i <= pageCount; i++) {
      const page = await pdf.getPage(i);
      try {
        const content = await page.getTextContent();
        const pageText = extractPdfPageTextLines(content.items);
        if (pageText) {
          rawCharTotal += pageText.replace(/\s+/g, '').length;
          parts.push(`--- 第 ${i} 页 ---\n${pageText}`);
        }
      } finally {
        page.cleanup?.();
      }
    }

    const text = parts.join('\n\n').trim();
    const avgCharsPerPage = pageCount > 0 ? rawCharTotal / pageCount : 0;
    const isScanned = rawCharTotal < 25 || (pageCount >= 2 && avgCharsPerPage < 15);

    if (isScanned) {
      const pageImages = await renderPdfPagesToImages(pdf, 8, 1280);
      const renderedNote =
        pageCount > pageImages.length
          ? `（已自动渲染前 ${pageImages.length}/${pageCount} 页）`
          : `（已自动渲染全部 ${pageImages.length} 页）`;
      const scanHeader = `[扫描版 PDF：${file.name}，共 ${pageCount} 页${renderedNote}，将通过多模态视觉模型直接识图解析]`;
      return {
        text: text ? `${scanHeader}\n\n${text}` : scanHeader,
        pageCount,
        isScanned: true,
        pageImages,
        warningMessage: `检测到扫描版或纯图 PDF${renderedNote}，已自动转为高清页图！请确保在「API 设置」中开启多模态视觉并使用支持识图的模型（如 Gemini / GPT-4o / Qwen-VL）；纯文本模型（如 DeepSeek）无法读取图片内容。`,
      };
    }

    const warningMessage =
      file.size > 3 * 1024 * 1024 && avgCharsPerPage < 80
        ? '该 PDF 体积较大但可提取文字较少，可能包含大量扫描图片或手写公式，建议核对原件。'
        : undefined;

    return { text, pageCount, isScanned: false, warningMessage };
  } finally {
    await pdf.destroy?.();
  }
}

async function parseDocx(file: File): Promise<{ text: string; warningMessage?: string }> {
  const mammoth = (await import('mammoth')).default;
  const arrayBuffer = await file.arrayBuffer();
  const result = await mammoth.extractRawText({ arrayBuffer });
  let warningMessage: string | undefined;

  try {
    const JSZip = (await import('jszip')).default;
    const zip = await JSZip.loadAsync(arrayBuffer);
    const mediaFiles = Object.keys(zip.files).filter((p) =>
      /^word\/media\/.+\.(png|jpe?g|gif|bmp|webp|wmf|emf)$/i.test(p)
    );
    const docXml = zip.files['word/document.xml']
      ? await zip.files['word/document.xml'].async('string')
      : '';
    const hasMath = /<m:oMath|<w:object|<v:imagedata/i.test(docXml);

    if (mediaFiles.length > 0 || hasMath) {
      const reasons: string[] = [];
      if (mediaFiles.length > 0) reasons.push(`${mediaFiles.length} 张内嵌图片`);
      if (hasMath) reasons.push('公式/对象');
      warningMessage = `检测到文档内含 ${reasons.join('与')}，纯文本提取可能会丢失部分题干或图示，建议核对原件或另存截图补充。`;
    }
  } catch {
    // non-fatal inspection error
  }

  return { text: result.value.trim(), warningMessage };
}

function cleanSlideLines(lines: string[], slideNum: number): string {
  return lines
    .map((l) => l.trim())
    .filter((l) => {
      if (!l) return false;
      if (/^\d{1,3}$/.test(l) && (Number(l) === slideNum || l.length <= 2)) return false;
      return true;
    })
    .join('\n');
}

function extractXmlTextNodes(xmlText: string, slideNum: number): string {
  const parser = new DOMParser();
  const doc = parser.parseFromString(xmlText, 'application/xml');
  const allElements = Array.from(doc.getElementsByTagName('*'));
  const paragraphs = allElements.filter((el) => el.localName === 'p');

  if (paragraphs.length > 0) {
    const lines: string[] = [];
    for (const p of paragraphs) {
      const texts = Array.from(p.getElementsByTagName('*'))
        .filter((el) => el.localName === 't')
        .map((t) => t.textContent || '');
      const line = texts.join('').trim();
      if (line) lines.push(line);
    }
    return cleanSlideLines(lines, slideNum);
  }

  const allTextNodes = allElements.filter((el) => el.localName === 't');
  const fallback = allTextNodes.map((n) => n.textContent || '').join(' ').trim();
  return /^\d{1,3}$/.test(fallback) ? '' : fallback;
}

async function resolveNotesSlidePath(zip: import('jszip'), slideNum: number): Promise<string | null> {
  const relsPath = `ppt/slides/_rels/slide${slideNum}.xml.rels`;
  if (zip.files[relsPath]) {
    try {
      const relsXml = await zip.files[relsPath].async('string');
      const doc = new DOMParser().parseFromString(relsXml, 'application/xml');
      const rels = Array.from(doc.getElementsByTagName('*')).filter(
        (el) => el.localName === 'Relationship'
      );
      for (const rel of rels) {
        const type = rel.getAttribute('Type') || '';
        const target = rel.getAttribute('Target') || '';
        if (type.endsWith('/notesSlide') && target) {
          const normalized = target.replace(/^\.\.\//, 'ppt/').replace(/^\/+/, '');
          if (zip.files[normalized]) return normalized;
        }
      }
    } catch {
      // fall through to conventional path
    }
  }

  const fallback = `ppt/notesSlides/notesSlide${slideNum}.xml`;
  return zip.files[fallback] ? fallback : null;
}

async function parsePptx(file: File): Promise<{
  text: string;
  pageCount: number;
  mediaCount: number;
}> {
  const JSZip = (await import('jszip')).default;
  const arrayBuffer = await file.arrayBuffer();
  const zip = await JSZip.loadAsync(arrayBuffer);

  const mediaCount = Object.keys(zip.files).filter((p) =>
    /^ppt\/media\/.+\.(png|jpe?g|gif|bmp|webp|wmf|emf)$/i.test(p)
  ).length;

  const slideEntries = Object.keys(zip.files)
    .map((path) => {
      const match = path.match(/^ppt\/slides\/slide(\d+)\.xml$/i);
      return match ? { path, num: parseInt(match[1], 10) } : null;
    })
    .filter((x): x is { path: string; num: number } => x !== null)
    .sort((a, b) => a.num - b.num);

  const parts: string[] = [];
  for (const slide of slideEntries) {
    const xml = await zip.files[slide.path].async('string');
    const slideText = extractXmlTextNodes(xml, slide.num);

    const notesPath = await resolveNotesSlidePath(zip, slide.num);
    let notesText = '';
    if (notesPath) {
      const notesXml = await zip.files[notesPath].async('string');
      notesText = extractXmlTextNodes(notesXml, slide.num);
    }

    if (slideText || notesText) {
      let block = `--- 第 ${slide.num} 页幻灯片 ---\n${slideText}`;
      if (notesText) {
        block += `\n[讲义备注]: ${notesText}`;
      }
      parts.push(block);
    }
  }

  return {
    text: parts.join('\n\n').trim(),
    pageCount: slideEntries.length,
    mediaCount,
  };
}

async function compressImageToDataUrl(file: File, maxDim = 1280): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('图片读取失败'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('图片解码失败'));
      img.onload = () => {
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          const ratio = Math.min(maxDim / width, maxDim / height);
          width = Math.round(width * ratio);
          height = Math.round(height * ratio);
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(reader.result as string);
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', 0.82));
      };
      img.src = reader.result as string;
    };
    reader.readAsDataURL(file);
  });
}

function formatReadErrorMessage(err: any): string {
  const name = err?.name || '';
  const msg = String(err?.message || '');
  if (name === 'NotReadableError' || /could not be read/i.test(msg)) {
    return '无法读取该文件（可能已被移动、修改，或刷新页面后浏览器临时文件夹授权已过期，请重新拖入或选择文件）。';
  }
  return msg || '文件解析失败，请检查文件是否损坏或加密';
}

function dataUrlToUint8Array(dataUrl: string): { bytes: Uint8Array; ext: string } | null {
  const match = /^data:image\/([a-zA-Z0-9+.-]+);base64,(.+)$/.exec(dataUrl);
  if (!match) return null;
  const rawType = match[1].toLowerCase();
  const ext = rawType === 'jpeg' ? 'jpg' : rawType;
  const bin = atob(match[2]);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    bytes[i] = bin.charCodeAt(i);
  }
  return { bytes, ext };
}

/** In Electron Desktop mode, use Windows WinRT OCR for zero-token offline text extraction */
async function tryLocalDesktopOcr(dataUrl: string): Promise<string> {
  if (typeof window === 'undefined' || !window.studyForgeElectron?.ocrImageBuffer) return '';
  const decoded = dataUrlToUint8Array(dataUrl);
  if (!decoded) return '';
  try {
    const res = await window.studyForgeElectron.ocrImageBuffer(decoded);
    return res?.ok ? res.text.trim() : '';
  } catch {
    return '';
  }
}

export async function parseUploadedFile(file: File): Promise<UploadedFile> {
  const id = `file_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const ext = file.name.split('.').pop()?.toLowerCase() || '';
  const kind = detectFileKind(file.name, file.type);

  if (ext === 'doc' || ext === 'ppt') {
    return {
      id,
      name: file.name,
      size: file.size,
      kind: 'other',
      status: 'error',
      errorMessage: `暂不支持旧版 .${ext} 二进制格式（直接读取会产生乱码）。请用 Word/WPS 另存为 .${ext}x 或 PDF 后重新上传。`,
      extractedText: '',
      charCount: 0,
      enabled: false,
      addedAt: Date.now(),
    };
  }

  if (kind === 'other') {
    return {
      id,
      name: file.name,
      size: file.size,
      kind: 'other',
      status: 'error',
      errorMessage: `暂不支持 .${ext || '未知'} 格式文件，请转换为 PDF / DOCX / PPTX / MD / TXT 或图片后上传。`,
      extractedText: '',
      charCount: 0,
      enabled: false,
      addedAt: Date.now(),
    };
  }

  try {
    if (kind === 'pdf') {
      const { text, pageCount, isScanned, pageImages, warningMessage } = await parsePdf(file);
      if (isScanned) {
        if (!pageImages || pageImages.length === 0) {
          return {
            id,
            name: file.name,
            size: file.size,
            kind,
            status: 'error',
            errorMessage: `该扫描版 PDF（共 ${pageCount} 页）页面渲染失败，建议手动截图后上传。`,
            extractedText: '',
            pageCount,
            charCount: 0,
            enabled: false,
            addedAt: Date.now(),
          };
        }
        let combinedText = text;
        let resolvedWarning = warningMessage;
        if (typeof window !== 'undefined' && window.studyForgeElectron?.ocrImageBuffer) {
          const ocrSections: string[] = [];
          const maxOcrPages = Math.min(pageImages.length, 15);
          for (let i = 0; i < maxOcrPages; i++) {
            const pageOcr = await tryLocalDesktopOcr(pageImages[i]);
            if (pageOcr) {
              ocrSections.push(`=== 第 ${i + 1} 页 [本机 OCR] ===\n${pageOcr}`);
            }
          }
          if (ocrSections.length > 0) {
            combinedText = ocrSections.join('\n\n');
            resolvedWarning = `检测到扫描版 PDF，已通过 Windows 本机离线 OCR 免费提取前 ${ocrSections.length} 页文字（0 Token，可直接检索、跑真题热力图或用纯文本模型），同时保留了高清页图供多模态识图。`;
          }
        }
        return {
          id,
          name: file.name,
          size: file.size,
          kind,
          status: 'ready',
          isScannedPdf: true,
          pageImages,
          imageDataUrl: pageImages[0],
          warningMessage: resolvedWarning,
          extractedText: combinedText,
          pageCount,
          charCount: combinedText.length,
          enabled: true,
          addedAt: Date.now(),
        };
      }
      return {
        id,
        name: file.name,
        size: file.size,
        kind,
        status: 'ready',
        warningMessage,
        extractedText: text,
        pageCount,
        charCount: text.length,
        enabled: true,
        addedAt: Date.now(),
      };
    }

    if (kind === 'docx') {
      const { text, warningMessage } = await parseDocx(file);
      if (!text) {
        return {
          id,
          name: file.name,
          size: file.size,
          kind,
          status: 'error',
          errorMessage: '未从该 DOCX 提取到正文（可能全部为扫描图片）。建议导出为 PDF 或图片后上传。',
          extractedText: '',
          charCount: 0,
          enabled: false,
          addedAt: Date.now(),
        };
      }
      return {
        id,
        name: file.name,
        size: file.size,
        kind,
        status: 'ready',
        warningMessage,
        extractedText: text,
        charCount: text.length,
        enabled: true,
        addedAt: Date.now(),
      };
    }

    if (kind === 'pptx') {
      const { text, pageCount, mediaCount } = await parsePptx(file);
      if (!text) {
        return {
          id,
          name: file.name,
          size: file.size,
          kind,
          status: 'error',
          errorMessage:
            mediaCount > 0
              ? `该 PPTX（共 ${pageCount} 页）含 ${mediaCount} 张图片但无可提取文字，建议用 WPS/PPT 导出为 PDF 后上传以自动开启视觉识图。`
              : `该 PPTX（共 ${pageCount} 页）未提取到有效文字，可能全为图片页。`,
          extractedText: '',
          pageCount,
          charCount: 0,
          enabled: false,
          addedAt: Date.now(),
        };
      }
      return {
        id,
        name: file.name,
        size: file.size,
        kind,
        status: 'ready',
        extractedText: text,
        pageCount,
        charCount: text.length,
        enabled: true,
        addedAt: Date.now(),
      };
    }

    if (kind === 'image') {
      const dataUrl = await compressImageToDataUrl(file);
      const ocrText = await tryLocalDesktopOcr(dataUrl);
      const extractedText = ocrText
        ? `[图片课件: ${file.name}]\n\n=== 本机离线 OCR 识别文字 ===\n${ocrText}`
        : `[图片课件: ${file.name}]（已准备好发送给支持视觉识别的多模态大模型）`;
      return {
        id,
        name: file.name,
        size: file.size,
        kind,
        status: 'ready',
        extractedText,
        imageDataUrl: dataUrl,
        charCount: ocrText ? extractedText.length : 0,
        warningMessage: ocrText
          ? '已自动完成 Windows 本机离线 OCR（0 Token），纯文本模型与关键词检索可直接使用；搭配视觉模型识图精度更高。'
          : undefined,
        enabled: true,
        addedAt: Date.now(),
      };
    }

    // Text / Markdown / Code
    const text = (await file.text()).trim();
    if (!text) {
      return {
        id,
        name: file.name,
        size: file.size,
        kind,
        status: 'error',
        errorMessage: '文件内容为空，已跳过导入。',
        extractedText: '',
        charCount: 0,
        enabled: false,
        addedAt: Date.now(),
      };
    }
    if (isGarbledBinaryText(text)) {
      return {
        id,
        name: file.name,
        size: file.size,
        kind: 'other',
        status: 'error',
        errorMessage: '检测到二进制乱码内容，已自动拦截以免浪费 Token，请检查文件格式。',
        extractedText: '',
        charCount: 0,
        enabled: false,
        addedAt: Date.now(),
      };
    }

    return {
      id,
      name: file.name,
      size: file.size,
      kind,
      status: 'ready',
      extractedText: text,
      charCount: text.length,
      enabled: true,
      addedAt: Date.now(),
    };
  } catch (err: any) {
    return {
      id,
      name: file.name,
      size: file.size,
      kind,
      status: 'error',
      errorMessage: formatReadErrorMessage(err),
      extractedText: '',
      charCount: 0,
      enabled: false,
      addedAt: Date.now(),
    };
  }
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function estimateTokens(charCount: number): number {
  return Math.ceil(charCount * 0.65);
}
