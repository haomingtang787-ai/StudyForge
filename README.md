# 学脉 StudyForge

智能课件复习与押题工作台（Web + Electron Windows 桌面端）。

## 核心特性

- **多格式课件解析**：支持 PDF（含扫描版 PDF 自动渲染页图）、PPTX（含讲义备注）、DOCX、Markdown、纯文本与图片课件；Windows 桌面端支持调用系统 WinRT 离线 OCR 提取图片/扫描件文字。
- **三段式学习工作台**：左侧可折叠课程与导航栏（课程与资料、课堂精讲、背诵与提纲、刷题与抢救、真题热力图），右侧可随时呼出 **AI 私教伴读** 侧边栏。
- **真题 × 课件交叉热力图**：本地 0 Token 计算往年试卷与课件章节的关键词匹配热度，并支持基于 LLM 的考点预测报告。
- **复习与刷题闭环**：分段互动精讲、挖空背诵手册、思维导图大纲、记忆闪卡（支持导出 Anki CSV）、自测习题、费曼抽查、错题抢救本与考前倒计时计划。
- **本地优先与安全存储**：支持 OpenAI 兼容协议（DeepSeek、OpenAI、通义千问、硅基流动、Gemini、OpenRouter、本地 Ollama 等），桌面端使用 Electron `safeStorage` 加密存储 API Key，支持本地课程文件夹实时监听同步。

## 本地开发与打包

```bash
# 安装依赖
npm install

# Web 开发模式
npm run dev

# 构建前端静态资源
npm run build

# 启动桌面端（开发 / 生产）
npm run electron:dev
npm run electron:start

# 打包 Windows 安装包与便携版（输出到 release/）
npm run dist:win
```
