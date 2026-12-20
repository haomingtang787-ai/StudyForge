import type { StudyPack } from '../types';

export function createSampleStudyPack(): StudyPack {
  const now = Date.now();
  return {
    id: `pack_sample_${now}`,
    title: '软件工程（期末总复习示例）',
    subject: '软件工程',
    studyMode: 'exam_sprint',
    customInstructions: '重点梳理软件生命周期模型对比、UML 建模、耦合与内聚、白盒/黑盒测试方法。',
    createdAt: now,
    updatedAt: now,
    files: [
      {
        id: 'sample_file_1',
        name: '第1-3章_软件过程与需求分析.pptx',
        size: 2457600,
        kind: 'pptx',
        status: 'ready',
        pageCount: 38,
        charCount: 3620,
        enabled: true,
        addedAt: now - 60000,
        extractedText:
          '--- 第 1 页幻灯片 ---\n软件工程导论与软件过程模型\n软件危机：成本失控、进度延误、质量低劣、难以维护。\n瀑布模型：阶段划分清晰、文档驱动，但难以应对需求变更。\n增量模型与迭代模型：分批交付核心功能，降低风险。\n螺旋模型：引入风险分析，适合大型高风险项目。\n敏捷开发（Scrum）：短周期迭代（Sprint 1-4周）、每日站会、产品待办列表（Product Backlog）、拥抱需求变化。\n\n--- 第 18 页幻灯片 ---\n需求工程：需求获取、需求分析、需求规格说明（SRS）、需求验证。\n功能需求 vs 非功能需求（性能、可靠性、安全性、可维护性）。\nUML 用例图：参与者（Actor）、用例（Use Case）、包含（<<include>>）、扩展（<<extend>>）、泛化关系。',
      },
      {
        id: 'sample_file_2',
        name: '第4-6章_体系结构设计与软件测试讲义.pdf',
        size: 1843200,
        kind: 'pdf',
        status: 'ready',
        pageCount: 24,
        charCount: 4180,
        enabled: true,
        addedAt: now - 30000,
        extractedText:
          '--- 第 1 页 ---\n模块化设计原则：高内聚、低耦合。\n耦合程度（从低到高）：数据耦合 < 标记耦合 < 控制耦合 < 外部耦合 < 公共耦合 < 内容耦合。\n内聚程度（从低到高）：偶然内聚 < 逻辑内聚 < 时间内聚 < 过程内聚 < 通信内聚 < 顺序内聚 < 功能内聚。\n\n--- 第 12 页 ---\n软件测试：验证（Verification，是否正确地构造软件）与确认（Validation，是否构造了正确的软件）。\n黑盒测试：等价类划分、边界值分析、因果图与决策表。\n白盒测试：语句覆盖 < 判定覆盖（分支覆盖） < 条件覆盖 < 判定-条件覆盖 < 条件组合覆盖 < 路径覆盖。\nMcCabe 圈复杂度：V(G) = E - N + 2 = P + 1，用于衡量程序逻辑复杂度并确定基本路径测试的独立路径数。',
      },
    ],
    materials: {
      teacherOpening:
        '我把你上传的两份软件工程课件通读了一遍。咱们不一口气把几十页 PPT 全倒出来，我按「为什么需要工程化 → 需求怎么画准 → 模块怎么拆干净 → 测试怎么测到位」这条主线，拆成了 4 个小段。咱们一段一段聊，哪段觉得太抽象随时点「换个例子细讲」，我会直接跳出课件给你讲透！',
      courseOverview:
        '本套课件系统覆盖软件工程核心主线：从软件过程模型与需求建模出发，过渡到高内聚低耦合的模块化设计，最终落脚于黑盒/白盒测试与质量保证。期末考试高度侧重概念辨析（如过程模型、耦合内聚等级）、UML 图关系判断及测试覆盖率/圈复杂度计算。',
      coreThemes: ['软件过程与敏捷开发', '需求分析与 UML 建模', '高内聚低耦合设计原则', '黑盒与白盒测试技术'],
      studyAdvice:
        '建议先在「互动精讲课堂」顺着 4 个小段把主线聊通，顺手做完每段的“停一下”小问答；觉得哪里不熟再去刷闪卡和自测题，效率最高。',
      totalEstimatedHours: 3.5,
      revealedSegmentCount: 1,
      hasPracticePack: true,
      hasRecitationPack: true,
      examPrediction: {
        summary:
          '对比近 3 年软件工程期末卷与本学期课件发现：高达 65% 的主观大题分值高度集中在「白盒基本路径测试与圈复杂度计算」「黑盒等价类/边界值设计」「UML 用例图关系建模」三大模块；选择题则连年围绕耦合/内聚等级判断与过程模型选型出题，换汤不换药。',
        paperStructure:
          '典型卷面分布：单选 20 分（概念辨析）+ 简答 25 分（过程模型、需求与设计原则）+ 建模画图 25 分（UML 用例/类图/状态图）+ 测试计算大题 30 分（边界值 + 圈复杂度基本路径）。',
        generatedAt: now,
        hotspots: [
          {
            id: 'hot-1',
            topic: 'McCabe 圈复杂度与基本路径测试用例设计',
            chapter: '第四章：软件测试与质量保证',
            frequencyLabel: '连考 3 年 · 必考大题',
            questionTypes: ['计算大题', '画图题'],
            examPattern:
              '每年都会给一段 10-15 行带 while 和复合 if (a && b) 的伪代码，要求：(1) 画控制流图；(2) 计算 V(G)；(3) 列出所有独立路径并设计输入用例。',
            coursewareMatch: '对应《第4-6章_体系结构设计与软件测试讲义.pdf》第 12 页白盒测试与圈复杂度核心公式。',
            predictedQuestion:
              '给定含 1 个 while 循环、内部嵌套 if (x > 0 && y < 10) 的函数，请画出控制流图，计算圈复杂度 V(G)，并写出完整的基本路径集合。',
            referenceOutline:
              '1. 将复合条件 x > 0 && y < 10 拆成两个独立判定节点（关键踩分点！）；\n2. 统计判定节点数 P = 3（while 算 1 个，if 拆出 2 个），得 V(G) = P + 1 = 4 条独立路径；\n3. 依次写出覆盖每条新边的 4 条路径并配对应 (x, y) 输入。',
          },
          {
            id: 'hot-2',
            topic: '模块耦合度与内聚度代码案例判断',
            chapter: '第三章：软件设计与模块化原则',
            frequencyLabel: '高频选择 + 简答',
            questionTypes: ['选择题', '简答题'],
            examPattern:
              '不直接问死定义，而是描述具体场景（如“传递开关标志 flag”“多个模块读写同一全局数组”“上一步输出作下一步输入”）让你判断具体等级并提出重构建议。',
            coursewareMatch: '对应《第4-6章_体系结构设计与软件测试讲义.pdf》第 1 页高内聚低耦合等级表。',
            predictedQuestion:
              '某订单系统中，计价模块与库存模块通过共享全局变量 globalOrderList 交换数据。请指出这属于哪种耦合、有何危害，并给出降低耦合的改进方案。',
            referenceOutline:
              '1. 属于「公共耦合」（耦合度高、维护风险大）；\n2. 危害：任一模块修改全局数据结构都会导致其他模块隐式崩溃，难以测试与复用；\n3. 改进：改为「数据耦合」，通过显式函数参数或只读 DTO 传递必要字段。',
          },
        ],
      },
      examStrategySummary:
        '按国内高校《软件工程》期末通用命题规律：真正拉分的是「耦合/内聚等级判断」「UML 用例图箭头方向」和「黑盒边界值 + 白盒圈复杂度计算题」。至于“软件危机历史年份、传统结构化历史背景”这类低频内容，看一眼即可，绝对不要花时间死记硬背！',
      recitationItems: [
        {
          id: 'rec-1',
          chapter: '第三章：软件设计与模块化原则',
          title: '模块耦合度（6 级）与内聚度（7 级）排序',
          tier: 'must_memorize',
          examReason: '几乎 100% 必考选择/填空/简答，既考排序也考给一段代码判断属于哪种耦合或内聚。',
          reciteContent:
            '优良模块化设计追求 {{高内聚、低耦合}}。\n耦合度从优到劣（低到高）：{{数据耦合}} < {{标记耦合}} < {{控制耦合}} < 外部耦合 < {{公共耦合}} < {{内容耦合}}。\n内聚度从优到劣（高到低）：{{功能内聚}} > {{顺序内聚}} > {{通信内聚}} > 过程内聚 > {{时间内聚}} > 逻辑内聚 > 偶然内聚。',
          mnemonic: '耦合口诀「数标控，外公内」（从好到差）；内聚口诀「功顺通，过时逻偶」（从好到差）。',
          scoringPoints: ['准确写出等级顺序', '数据耦合只传基本参数', '控制耦合传开关标志', '公共耦合共享全局变量'],
          answerTemplate: '先答“应追求高内聚低耦合”，再定位题干特征（如共享全局区→公共耦合；前步输出作后步输入→顺序内聚），最后给出改进方向（拆分为单一职责并仅传递必要参数）。',
          knowledgeSupplement:
            '课件里通常只列名词不讲区分技巧：记住“顺序内聚 = 工厂流水线（上一步产出给下一步用）”，而“通信内聚 = 几个操作读写同一份数据但无先后依赖”，考试最爱考这俩的辨析。',
          status: 'unstarted',
        },
        {
          id: 'rec-2',
          chapter: '第四章：软件测试与质量保证',
          title: 'McCabe 圈复杂度计算与基本路径测试',
          tier: 'must_memorize',
          examReason: '期末计算大题头号热门（通常 10–15 分），直接考画控制流图 + 算 V(G) + 写独立路径。',
          reciteContent:
            'McCabe 圈复杂度三个等价公式：{{V(G) = E - N + 2}}（边数减节点数加2） = {{P + 1}}（判定节点数加1） = {{控制流图平面区域数}}（含外部无限区域）。\n遇到复合条件如 if (A && B) 时，必须拆分为 {{两个独立判定节点}}，不能只算作 1 个。',
          mnemonic: '记住「边减点加二，判定加一，复合条件拆开算」。',
          scoringPoints: ['写出任一正确公式', '复合逻辑条件拆分计数', '给出独立路径条数 = V(G)'],
          answerTemplate: '1. 标出语句块节点与控制流边；2. 列出 E、N 或判定节点数 P；3. 代入 V(G)=E-N+2 得出独立路径数；4. 按每次至少引入一条新边的原则写出 V(G) 条具体路径。',
          knowledgeSupplement:
            '实际考试中，while / for 循环条件本身算 1 个判定节点；switch-case 若有 k 个分支（含 default），判定贡献为 k-1。',
          status: 'unstarted',
        },
        {
          id: 'rec-3',
          chapter: '第二章：需求工程与 UML 用例建模',
          title: 'UML 用例图 <<include>> vs <<extend>> 辨析',
          tier: 'understand_distinguish',
          examReason: '画图题与选择题高频易错点，不需要死背长定义，核心是绝不画反箭头方向。',
          reciteContent:
            '{{<<include>>}} 表示必选的公共复用步骤，虚线箭头由 {{基础用例指向公共子用例}}；\n{{<<extend>>}} 表示可选的扩展或异常分支，虚线箭头由 {{扩展用例指回基础用例}}。',
          mnemonic: '万能法则：「谁离开谁活不了，箭头就指向谁」。优惠券离开结账没意义，所以优惠券 → 结账（extend）。',
          scoringPoints: ['区分必选与可选', '虚线带箭头方向正确', '标注构造型 <<include>> / <<extend>>'],
          knowledgeSupplement:
            'UML 中虚线箭头本质是依赖（Dependency），基础用例不关心扩展用例是否存在，因此 extend 箭头绝不能从基础用例往外指。',
          status: 'unstarted',
        },
        {
          id: 'rec-4',
          chapter: '第一章：软件工程概述与过程模型',
          title: '软件危机历史背景与传统文档分类',
          tier: 'low_priority',
          examReason: '通常仅占 1–2 分常识性选择题，考前看一眼印象即可，不必浪费时间逐字背诵。',
          reciteContent:
            '软件危机本质是 {{软件开发与维护成本失控、进度延误、质量难以保证}}；软件工程三要素为 {{方法、工具、过程}}，其中 {{维护阶段}} 通常占整个生命周期总成本的 60% 以上。',
          mnemonic: '记住「方法工具过程」三要素 + 「维护最烧钱」即可。',
          scoringPoints: ['三要素：方法、工具、过程', '维护阶段成本最高'],
          status: 'unstarted',
        },
      ],
      lessonSegments: [
        {
          id: 'seg-1',
          chapter: '第一章：软件工程概述与过程模型',
          title: '别死背模型名字：瀑布和敏捷到底在吵什么？',
          sourceQuote: '瀑布模型：阶段划分清晰、文档驱动，但难以应对需求变更；敏捷开发（Scrum）：短周期迭代、拥抱需求变化。',
          explain:
            '很多同学背过程模型容易背成枯燥的填空题，其实它们只围绕一个核心矛盾：做项目之前，甲方到底知不知道自己要什么？\n\n瀑布模型就像盖大楼——图纸必须先画死、审批通过再动工，建到十楼突然说要把地基改成地下车库，那肯定崩盘。所以它只适合需求极其稳定、法规严苛的项目（比如航天飞控、银行核心账务）。\n\n敏捷 Scrum 则是反过来的：与其憋半年做出一个没人用的完美产品，不如每两周交一个能跑的小版本，让用户真上手用，哪里不好立刻改。',
          beyondSlideNote:
            '真实互联网公司里其实很少“纯瀑布”或“纯敏捷”，很多团队会在架构底层用偏严谨的评审（保稳定），在前端交互和业务功能上跑两周一次的 Scrum 迭代（保速度）。',
          checkQuestion:
            '如果现在要做一个“全新玩法的校园 AI 社交小程序”，需求边试边改，你会选瀑布还是敏捷？用一句话说说理由。',
        },
        {
          id: 'seg-2',
          chapter: '第二章：需求工程与 UML 用例建模',
          title: '90% 的人都会画反：<<include>> 和 <<extend>> 怎么一秒分清？',
          sourceQuote: 'UML 用例图：包含（<<include>>）、扩展（<<extend>>）、泛化关系。',
          explain:
            '这道题期末几乎必考，而且大家最容易把虚线箭头画反。记住一个极其好用的判断法则：**谁离开谁活不了，箭头就指向谁**。\n\n比如在网银里，“转账”每次都必须先做“身份验证”，所以箭头从「转账」指向「身份验证」，这叫 `<<include>>`（必选复用）；反过来，“使用优惠券”离开“结账”就没意义了，所以箭头从「使用优惠券」指回「结账」，这叫 `<<extend>>`（可选扩展）。\n\n```mermaid\ngraph LR\n  A[结账] -->|<<include>> 必选| B[身份验证]\n  C[使用优惠券] -->|<<extend>> 可选| A\n```',
          beyondSlideNote:
            'UML 里的虚线箭头本质上就是“依赖（Dependency）”箭头，和类图里的依赖方向完全一致：使用方 → 被依赖方。把这个底层逻辑想通，以后永远不会记混。',
          checkQuestion:
            '在点外卖的用例图里，“下单支付”和“填写发票抬头”之间应该用 include 还是 extend？箭头从谁指向谁？',
        },
        {
          id: 'seg-3',
          chapter: '第三章：软件设计与模块化原则',
          title: '高内聚低耦合：为什么“全局变量”是大型代码的噩梦？',
          sourceQuote: '耦合程度（从低到高）：数据耦合 < 标记耦合 < 控制耦合 < 外部耦合 < 公共耦合 < 内容耦合。',
          explain:
            '“高内聚、低耦合”听起来像口号，拆开其实特别接地气：高内聚就是“一个模块只干一件专精的事”，低耦合就是“模块之间少打听对方的私事”。\n\n最理想的「数据耦合」，就像你去奶茶店点单：你只告诉店员“少冰三分糖”（传基本参数），他做好递给你就行。而「控制耦合」是你还要指挥店员“先加冰再倒茶”，依赖就开始变重了。\n\n最让人头疼的「公共耦合」，就像十个模块共用同一个全局变量——A 模块顺手改了个值，结果远在天边的 B 模块莫名其妙崩了，排查 Bug 能排到怀疑人生。',
          beyondSlideNote:
            '现代前端（如 React 组件的 props 单向数据流）和后端微服务拆分，本质上都是在用工程手段强制把系统推向“数据耦合”和“功能内聚”。',
          checkQuestion:
            '如果模块 A 把整个 User 结构体传给模块 B，但 B 其实只用到了里面的 user.age 字段，这属于哪一种耦合？怎么改成更好的数据耦合？',
        },
        {
          id: 'seg-4',
          chapter: '第四章：软件测试与质量保证',
          title: '圈复杂度 V(G) 怎么算才不踩坑？',
          sourceQuote: 'McCabe 圈复杂度：V(G) = E - N + 2 = P + 1，用于确定基本路径测试的独立路径数。',
          explain:
            '白盒测试里最爱考计算题的就是 McCabe 圈复杂度。它其实是在问一个非常直白的问题：这段代码里到底藏了多少条互相独立的岔路？\n\n三个公式里最省事的是 V(G) = P + 1（判定节点数加 1）：顺序执行的直线代码没有岔路，P = 0，所以只有 1 条路径；每多一个单条件 if 或 while，就多劈出一条岔路，P 就加 1。\n\n但期末卷子最喜欢挖的一个坑是复合条件，比如 if (a > 0 && b < 10)。因为编程语言有短路求值，a > 0 是一道坎，b < 10 又是另一道坎，画控制流图时必须拆成两个判定节点，P 要加 2 而不是加 1！',
          beyondSlideNote:
            '在真实的 CI/CD 代码质量门禁（比如 SonarQube）里，通常会把单个函数的圈复杂度上限卡在 10~15；一旦超标就会强制要求开发者拆分函数，否则测试根本测不过来。',
          checkQuestion:
            '一段代码里有一个单条件 while 循环，循环体内部有一个 if (x > 0 || y > 0) 判断，这段代码的圈复杂度 V(G) 是多少？',
        },
      ],
      outline: [
        {
          id: 'ch-1',
          title: '第一章：软件工程概述与过程模型',
          priority: 'critical',
          estimatedMinutes: 45,
          summary: '理解软件危机成因，掌握瀑布、原型、螺旋、敏捷 Scrum 等主流过程模型的优缺点与适用场景。',
          subtopics: [
            {
              title: '软件危机与软件工程三要素',
              keyPoint: '方法、工具、过程是软件工程三要素；软件维护成本通常占生命周期总成本 60% 以上。',
              examTip: '常考选择题：区分软件与硬件的退化曲线（浴盆曲线 vs 变更引入缺陷）。',
            },
            {
              title: '经典过程模型对比',
              keyPoint: '瀑布模型适合需求明确稳定项目；螺旋模型突出风险驱动；敏捷 Scrum 适合需求多变的互联网项目。',
              examTip: '简答题高频考点：给出具体项目场景，要求选择合适的过程模型并说明理由。',
            },
          ],
        },
        {
          id: 'ch-2',
          title: '第二章：需求工程与 UML 用例建模',
          priority: 'important',
          estimatedMinutes: 40,
          summary: '区分功能与非功能需求，准确绘制和辨析 UML 用例图中的 include 与 extend 关系。',
          subtopics: [
            {
              title: '功能需求与非功能需求',
              keyPoint: '功能需求定义系统“做什么”，非功能需求定义系统“做得多好”（响应时间、可用性、安全性等）。',
              examTip: '注意非功能需求必须可量化、可测试（如“并发 1000 用户下响应 < 2s”）。',
            },
            {
              title: 'UML 用例关系：<<include>> vs <<extend>>',
              keyPoint: 'include 表示必选的公共子功能（箭头指向被包含用例）；extend 表示可选的异常或扩展分支（箭头指向基础用例）。',
              examTip: '极易画反箭头方向！务必牢记：include 指向公共部分，extend 指向被扩展的主用例。',
            },
          ],
        },
        {
          id: 'ch-3',
          title: '第三章：软件设计与模块化原则',
          priority: 'critical',
          estimatedMinutes: 50,
          summary: '深入掌握“高内聚、低耦合”核心设计准则，背诵耦合与内聚的等级排序并能判断代码案例。',
          subtopics: [
            {
              title: '耦合（Coupling）的六大等级',
              keyPoint: '从优到劣（低到高）：数据耦合 < 标记耦合 < 控制耦合 < 外部耦合 < 公共耦合 < 内容耦合。',
              examTip: '传递控制开关参数属于控制耦合；多个模块共享全局变量属于公共耦合。',
            },
            {
              title: '内聚（Cohesion）的七大等级',
              keyPoint: '从优到劣（高到低）：功能内聚 > 顺序内聚 > 通信内聚 > 过程内聚 > 时间内聚 > 逻辑内聚 > 偶然内聚。',
              examTip: '“初始化模块”通常是时间内聚；“数据流输出作为下一环节输入”是顺序内聚。',
            },
          ],
        },
        {
          id: 'ch-4',
          title: '第四章：软件测试与质量保证',
          priority: 'critical',
          estimatedMinutes: 60,
          summary: '掌握黑盒（等价类、边界值）与白盒（逻辑覆盖、圈复杂度基本路径）测试用例设计计算。',
          subtopics: [
            {
              title: '黑盒测试用例设计',
              keyPoint: '等价类划分区分有效与无效等价类；边界值分析重点测试 min、min+1、nom、max-1、max。',
              examTip: '计算题大头：注意无效等价类每条用例通常只覆盖一个无效条件。',
            },
            {
              title: '白盒逻辑覆盖与圈复杂度',
              keyPoint: '逻辑覆盖强度递增；圈复杂度 V(G) = E - N + 2 = 判定节点数 P + 1 = 区域数。',
              examTip: '画控制流图时，复合条件（如 if (a && b)）必须拆分为两个独立判定节点！',
            },
          ],
        },
      ],
      knowledgePoints: [
        {
          id: 'kp-1',
          chapter: '第一章：软件工程概述与过程模型',
          title: '瀑布模型与敏捷 Scrum 的核心差异',
          importance: 'high',
          summary: '瀑布模型是计划与文档驱动的线性流程，Scrum 是价值与反馈驱动的短周期迭代流程。',
          details:
            '瀑布模型要求上一阶段产出经评审冻结后才能进入下一阶段，前期需求一旦失误，后期修改成本呈指数级上升。敏捷 Scrum 通过 1~4 周的 Sprint 持续交付可运行软件增量，配合 Product Owner、Scrum Master 和开发团队三种角色，快速响应市场变化。',
          formulaOrExample: 'Scrum 节奏：Sprint Planning -> 每日 15 分钟站会 -> Sprint Review（演示） -> Sprint Retrospective（复盘改进）',
          commonPitfalls: '不要误认为“敏捷开发完全不写文档”——敏捷强调“可工作的软件高于详尽的文档”，仍需必要的架构与接口文档。',
          tags: ['过程模型', 'Scrum', '简答高频'],
          mastery: 'unstarted',
        },
        {
          id: 'kp-2',
          chapter: '第二章：需求工程与 UML 用例建模',
          title: 'UML 用例图 <<include>> 与 <<extend>> 箭头方向辨析',
          importance: 'high',
          summary: '包含关系（include）由基础用例指向公共子用例；扩展关系（extend）由扩展用例指向基础用例。',
          details:
            '当多个用例共享一段必经步骤（如“转账”和“查询余额”都必须“身份验证”）时使用 <<include>>，基础用例依赖公共用例。当某个功能仅在特定条件下触发（如“结账”时可选“使用优惠券”）时使用 <<extend>>，基础用例不依赖扩展用例，因此虚线箭头由扩展用例指向基础用例。',
          formulaOrExample: '必选复用：[结账] --<<include>>--> [身份验证]\n可选扩展：[使用优惠券] --<<extend>>--> [结账]',
          commonPitfalls: '90% 的失分点在于将 <<extend>> 的箭头画成从基础用例指向扩展用例。',
          tags: ['UML', '用例图', '易错点'],
          mastery: 'unstarted',
        },
        {
          id: 'kp-3',
          chapter: '第三章：软件设计与模块化原则',
          title: '模块耦合度与内聚度的等级排序',
          importance: 'high',
          summary: '优良软件设计应追求“高内聚、低耦合”，以降低变更传播范围并提升模块可复用性。',
          details:
            '耦合度量模块间的依赖紧密程度：只通过参数传递基本数据是最佳的「数据耦合」；传递整个数据结构（且接收方只用其中一部分）是「标记耦合」；传递控制标志决定内部流程是「控制耦合」；共享全局数据区是「公共耦合」；直接修改另一模块内部数据或跳转是极差的「内容耦合」。内聚度量模块内部元素的关联紧密程度，单一职责的「功能内聚」最高。',
          formulaOrExample: '耦合（优→劣）：数据 < 标记 < 控制 < 外部 < 公共 < 内容\n内聚（优→劣）：功能 > 顺序 > 通信 > 过程 > 时间 > 逻辑 > 偶然',
          commonPitfalls: '容易混淆「顺序内聚」与「通信内聚」：顺序内聚强调前一步的输出是后一步的输入（流水线）；通信内聚是多个操作读写同一份数据，但彼此无先后输入输出依赖。',
          tags: ['模块化', '高内聚低耦合', '必背排序'],
          mastery: 'unstarted',
        },
        {
          id: 'kp-4',
          chapter: '第四章：软件测试与质量保证',
          title: 'McCabe 圈复杂度计算与基本路径测试',
          importance: 'high',
          summary: '圈复杂度 V(G) 给出程序控制流图中线性无关路径的精确数量，即基本路径测试所需的最少测试用例数。',
          details:
            '将程序转化为控制流图（节点表示语句块，边表示控制流向），有三种等价公式计算圈复杂度：(1) V(G) = E - N + 2（边数减节点数加2）；(2) V(G) = P + 1（判定节点数加1）；(3) V(G) = 控制流图划分的平面区域数（含外部无限区域）。工程上一般建议单个函数 V(G) 不超过 10。',
          formulaOrExample: 'V(G) = E - N + 2 = P + 1\n例：若函数包含 1 个 while 循环和 1 个单条件 if-else，则 P = 2，V(G) = 2 + 1 = 3 条基本路径。',
          commonPitfalls: '如果遇到复合逻辑条件如 `if (A && B)`，短路求值会产生两个分支判定节点（P += 2），不能只算作 1 个！',
          tags: ['白盒测试', '圈复杂度', '计算大题'],
          mastery: 'unstarted',
        },
        {
          id: 'kp-5',
          chapter: '第四章：软件测试与质量保证',
          title: '验证（Verification）与确认（Validation）的区别',
          importance: 'medium',
          summary: '验证问的是“我们是否正确地构造了软件”，确认问的是“我们是否构造了正确的软件”。',
          details:
            'Verification（验证）对照规格说明书检查开发过程与产物是否符合设计规范，强调“按规矩做对”；Validation（确认）在真实或模拟运行环境中检验软件是否真正满足用户的实际业务期望，强调“做对的事”。',
          formulaOrExample: 'Verification: Are we building the product right?\nValidation: Are we building the right product?',
          commonPitfalls: '选择题常把两句英文定义对调作为干扰项，记住 Validation（确认）对应用户需求（Right Product）。',
          tags: ['测试基础', '双语概念'],
          mastery: 'unstarted',
        },
      ],
      flashcards: [
        {
          id: 'fc-1',
          chapter: '第一章：软件工程概述与过程模型',
          front: '螺旋模型相比瀑布模型和原型模型，最核心的增量特征是什么？',
          back: '引入了显式的「风险分析」环节。每个迭代周期都包含制定计划、风险分析、实施工程、客户评估四个象限，适合大型高风险项目。',
          hint: '关键词：风险驱动',
          status: 'new',
        },
        {
          id: 'fc-2',
          chapter: '第二章：需求工程与 UML 用例建模',
          front: 'UML 用例图中 <<include>> 和 <<extend>> 的虚线箭头分别指向谁？',
          back: '<<include>>：基础用例 → 公共子用例（必选复用）；\n<<extend>>：扩展用例 → 基础用例（可选触发）。',
          hint: '谁依赖谁，箭头就指向谁',
          status: 'new',
        },
        {
          id: 'fc-3',
          chapter: '第三章：软件设计与模块化原则',
          front: '请按从低到高（从优到劣）背出 6 种模块耦合类型。',
          back: '数据耦合 < 标记耦合 < 控制耦合 < 外部耦合 < 公共耦合 < 内容耦合。',
          hint: '口诀：数标控，外公内',
          status: 'new',
        },
        {
          id: 'fc-4',
          chapter: '第三章：软件设计与模块化原则',
          front: '什么是“顺序内聚”与“通信内聚”的区别？',
          back: '顺序内聚：模块内前一个元素的输出是后一个元素的输入（有数据流水线依赖）；\n通信内聚：模块内各元素操作同一份输入/输出数据，但彼此无先后传递关系。',
          hint: '顺序 = 流水线，通信 = 共享同一数据源',
          status: 'new',
        },
        {
          id: 'fc-5',
          chapter: '第四章：软件测试与质量保证',
          front: 'McCabe 圈复杂度 V(G) 的三个等价计算公式是什么？',
          back: '1) V(G) = E - N + 2（边数 - 节点数 + 2）\n2) V(G) = P + 1（判定节点数 + 1）\n3) V(G) = 控制流图的平面区域数（包含外部区域）',
          hint: '遇到复合条件 A && B 要拆成 2 个判定节点',
          status: 'new',
        },
        {
          id: 'fc-6',
          chapter: '第四章：软件测试与质量保证',
          front: '白盒测试的 6 种逻辑覆盖按强度从弱到强如何排列？',
          back: '语句覆盖 < 判定覆盖（分支覆盖） < 条件覆盖（与判定无绝对包含） < 判定-条件覆盖 < 条件组合覆盖 < 路径覆盖。',
          hint: '注意：满足条件覆盖不一定满足判定覆盖！',
          status: 'new',
        },
      ],
      quiz: [
        {
          id: 'q-1',
          type: 'mcq',
          chapter: '第三章：软件设计与模块化原则',
          difficulty: 'medium',
          question: '模块 A 调用模块 B 时，传递了一个整型标志位 flag，模块 B 根据 flag 的值决定执行排序还是去重。这种耦合属于？',
          options: ['A. 数据耦合', 'B. 标记耦合', 'C. 控制耦合', 'D. 公共耦合'],
          correctAnswer: 'C',
          explanation: '当一个模块向另一个模块传递用于控制其内部执行逻辑的开关/标志信息时，构成控制耦合。',
        },
        {
          id: 'q-2',
          type: 'mcq',
          chapter: '第二章：需求工程与 UML 用例建模',
          difficulty: 'medium',
          question: '在电商系统 UML 用例图中，“提交订单”用例在满足条件时可以选择“使用积分抵扣”。这两个用例之间应建立何种关系？',
          options: [
            'A. 提交订单 --<<include>>--> 使用积分抵扣',
            'B. 使用积分抵扣 --<<extend>>--> 提交订单',
            'C. 提交订单 --<<extend>>--> 使用积分抵扣',
            'D. 使用积分抵扣 --<<include>>--> 提交订单',
          ],
          correctAnswer: 'B',
          explanation: '“使用积分抵扣”是可选的附加行为，属于扩展关系（<<extend>>），箭头必须由扩展用例指向基础用例（提交订单）。',
        },
        {
          id: 'q-3',
          type: 'mcq',
          chapter: '第四章：软件测试与质量保证',
          difficulty: 'hard',
          question: '某函数控制流图共有 9 个节点、12 条有向边，则采用基本路径测试法至少需要设计多少条独立路径测试用例？',
          options: ['A. 3 条', 'B. 4 条', 'C. 5 条', 'D. 6 条'],
          correctAnswer: 'C',
          explanation: '根据 McCabe 圈复杂度公式 V(G) = E - N + 2 = 12 - 9 + 2 = 5，因此至少需要 5 条独立路径。',
        },
        {
          id: 'q-4',
          type: 'short_answer',
          chapter: '第一章：软件工程概述与过程模型',
          difficulty: 'medium',
          question: '某高校科研团队准备开发一款全新的 AI 辅助教学平台，核心交互与算法需求尚不明确，需要边试用边调整。请推荐一种合适的软件过程模型并简述理由。',
          correctAnswer:
            '推荐敏捷开发模型（如 Scrum）或迭代/原型模型。\n理由：\n1. 需求初期不明确且变化频繁，瀑布模型难以适应；\n2. 通过短周期迭代快速交付可用原型，便于师生尽早体验并反馈调整；\n3. 可按优先级持续交付核心教学功能，降低整体研发风险。',
          explanation: '踩分点：准确选型（敏捷/原型/迭代任一合理项）+ 结合“需求不明确、需快速反馈”场景说明优势 + 对比指出瀑布模型的不足。',
        },
      ],
      cheatSheet: {
        terms: [
          {
            term: 'McCabe 圈复杂度 V(G)',
            category: '白盒测试',
            definition: '衡量程序控制流结构复杂度的度量指标',
            formulaOrNote: 'V(G) = E - N + 2 = P + 1（建议 ≤ 10）',
          },
          {
            term: '高内聚、低耦合',
            category: '模块化设计',
            definition: '模块内部职责高度单一集中，模块之间依赖尽可能少且清晰',
            formulaOrNote: '最佳组合：功能内聚 + 数据耦合',
          },
          {
            term: 'Verification vs Validation',
            category: '质量保证',
            definition: '验证检查是否符合规格说明；确认检查是否满足用户真实需求',
            formulaOrNote: 'Verification = 做对；Validation = 做对的事',
          },
          {
            term: '边界值分析法',
            category: '黑盒测试',
            definition: '针对输入域边界及紧邻边界点设计测试用例的方法',
            formulaOrNote: '单变量 5 点法：min, min+1, nom, max-1, max',
          },
          {
            term: 'SRS（软件需求规格说明书）',
            category: '需求工程',
            definition: '开发方与用户方对系统功能与非功能需求达成一致的正式契约文档',
            formulaOrNote: '要求：完整性、一致性、无二义性、可验证性',
          },
        ],
        comparisons: [
          {
            title: '瀑布模型 vs 敏捷 Scrum',
            colA: '瀑布模型',
            colB: '敏捷 Scrum',
            rows: [
              { aspect: '需求稳定性', itemA: '要求前期明确且稳定', itemB: '拥抱需求变更' },
              { aspect: '交付节奏', itemA: '项目末期一次性交付', itemB: '每 1-4 周交付可用增量' },
              { aspect: '驱动核心', itemA: '计划与详尽文档驱动', itemB: '用户价值与持续反馈驱动' },
              { aspect: '适用场景', itemA: '航天、传统政务等规范明确项目', itemB: '互联网、创新探索型产品' },
            ],
          },
          {
            title: '黑盒测试 vs 白盒测试',
            colA: '黑盒测试（功能测试）',
            colB: '白盒测试（结构测试）',
            rows: [
              { aspect: '关注视角', itemA: '输入输出规格，不看内部代码', itemB: '内部逻辑路径与代码结构' },
              { aspect: '常用方法', itemA: '等价类划分、边界值、决策表', itemB: '逻辑覆盖、基本路径测试' },
              { aspect: '主要阶段', itemA: '系统测试、验收测试', itemB: '单元测试、集成测试' },
            ],
          },
        ],
      },
      generatedAt: now,
      modelUsed: '示例预置资料（配置 API 后可对任意课件实时生成）',
    },
    chatHistory: [
      {
        id: 'sample_msg_1',
        role: 'assistant',
        content:
          '你好！我是你的课程复习 AI 助教。当前已载入「软件工程」示例课件与完整复习资料。你可以先自由浏览「总复习提纲」「知识点整理」和「复习资料库」，也可以在右上角配置你自己的大模型 API Key 后上传你的 PDF / PPTX / DOCX / 图片课件来一键生成专属复习资料！',
        timestamp: now,
      },
    ],
  };
}
