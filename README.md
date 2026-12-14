<p align="center">
  <img src="app/icon.png" alt="课后稿 Logo" width="88" />
</p>

<h1 align="center">课后稿</h1>

<p align="center">
  给设计专业新生的免费课程与作业工作台。<br />
  打开课程就能选课时、查作业要求、找起步方法，并一键导出 Markdown、Agent Skills ZIP 或可编辑 Word 作业稿。
</p>

---

## 同学们拿到「课后稿」可以怎么用？

### 方式一：不想装软件，直接看资料
- 直接点开 [九门课的课程索引](content/README.md)，即可查看课程目录、课时安排和作业要求。
- 如果你想用示例成品做参考，可以前往本仓库右侧的 **Releases** 下载试点 Skill ZIP 和 Word 示例文档。

### 方式二：在本机启动完整工作台（推荐，3 步完成）

> 运行环境需要 **Node.js 24** 或以上版本。

1. **下载项目**：点击页面右上角绿色 **`Code`** 按钮 → **`Download ZIP`** 并解压（或使用 `git clone https://github.com/Youning-zzx/Kehougao.git`）。
2. **安装并启动**：在项目根目录打开终端，运行：
   ```sh
   npm ci
   npm run dev
   ```
3. **打开浏览器**：访问 [课后稿首页](http://127.0.0.1:3000/) 或 [直达《动态视觉设计》文生图作业](http://127.0.0.1:3000/courses/motion-design?stage=stage-3&assignment=assignment-1#assignment-detail)。

启动后你可以直接在网页里做这些事：
- **查课程与作业**：浏览 9 门设计课程（其中《动态视觉设计》为完整试点，包含文本对照练习、食堂分镜剧本和文生图概念设计；其余 8 门为自编示例）。
- **找起步方法**：查看每节课的作业要求、交付格式、起步建议与常用设计/AI 工具参考。
- **一键导出**：把课程资料复制为 Markdown，或下载成 Agent Skills ZIP 放进你的 AI 助手中使用。
- **离线/零配置也能用**：无需注册、无需配置 API Key，即可使用本地资料答疑，并用固定配图生成可编辑的 Word 作业稿。

---

## 进阶：用免费额度体验真实 AI 生图与答疑

如果你想体验真实的 AI 概念图生成与课程答疑，可以按以下步骤配置自己的百炼免费额度：

1. 在阿里云百炼北京控制台确认 `qwen3.8-flash` 和 `wan2.7-image` 都有余量（生图至少剩 3 张），并开启各自的「免费额度用完即停」，等待控制台显示开关生效（可参照[百炼免费额度说明](https://help.aliyun.com/zh/model-studio/new-free-quota)）。
2. 将根目录的 `.env.example` 复制为 `.env.local`，填入你自己的 API Key、北京业务空间 ID，并将 `COURSE_FREE_TIER_CONFIRMED` 设为 `1`，然后重启应用。
3. 进入《动态视觉设计》文生图课时，先问一次作业要求，再点击「生成概念图与 Word」并输入主题；三张图准备好后下载 Word，核对图片、可编辑中文和模型参数。生成文件保存在 `.local-data/free-v01/assignments/`。

模型调用参数见[万相异步接口](https://help.aliyun.com/zh/model-studio/wan-image-generation-and-editing-api-reference)。超出可用额度时，仍可继续使用本地资料答疑或下载固定配图示例。

---

## 维护课程资料（给课程编辑 / 开发者）

- 在 [courses.json](content/courses.json) 修改课程、课时和作业资料。请保留已发布的 ID；修改资料时递增课程 `version` 并更新 `published`。课程页支持 `?stage=…&assignment=…#assignment-detail`。
- 为每份作业保留出处、交付格式、起步建议和分发范围。八门示例课维持「示例课程」标记。公开试点内容基于课程整理稿，示例短文与 Word 演示配图由项目编写或生成。
- 更新后运行 `npm run export:release`，提交新的课程索引，并从 `dist/` 取得 Skill ZIP 和 Word 示例。通过 Obsidian 维护的额外附件可以用 `npm run publish:skill -- "/path/to/course-id"` 发布到当前本地数据目录（清单中的附件需要明确标为 `public`）。

## 验收

```sh
npm test
npm run export:release -- --check
npm run build
npm start
```

GitHub Actions 会在干净环境运行上述测试、索引校验和构建。本机数据、密钥和生成任务均保存在 Git 忽略的目录中。
