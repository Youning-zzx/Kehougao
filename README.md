# 课后稿

给设计专业新生的免费课程与作业工作台。打开课程就能选课时、查作业要求、找起步方法和参考。每门课的资料可以复制为 Markdown，也可以下载成 Agent Skills ZIP。

**直接看资料** · [九门课的课程索引](content/README.md)

**试点** · 《动态视觉设计》覆盖文本对照练习、食堂分镜剧本和文生图概念设计。其余八门课为自编示例。

**下载示例** · GitHub Release 提供试点 Skill ZIP 和使用固定配图的 Word 示例。

## 在本机启动

需要 Node.js 24。下载仓库代码，在项目目录运行：

```sh
npm ci
npm run dev
```

打开 [课后稿](http://127.0.0.1:3000/) 或 [直达文生图作业](http://127.0.0.1:3000/courses/motion-design?stage=stage-3&assignment=assignment-1#assignment-detail)。应用只监听本机。课程和下载无需注册，未配置模型时可以使用本地资料答疑，并用固定配图生成可编辑的 Word。

## 用免费额度验证真实模型

1. 在百炼北京控制台确认 `qwen3.8-flash` 和 `wan2.7-image` 都有余量，生图至少剩 3 张，并开启各自的「免费额度用完即停」。等待控制台显示开关已生效。可参照[百炼免费额度说明](https://help.aliyun.com/zh/model-studio/new-free-quota)。
2. 将 `.env.example` 复制为 `.env.local`，在本地填入 API Key、北京业务空间 ID，并将 `COURSE_FREE_TIER_CONFIRMED` 设为 `1`。重启应用。超出可用额度时，继续用本地资料答疑或下载示例。
3. 进入《动态视觉设计》文生图课时，先问一次作业要求，再点击「生成概念图与 Word」并输入主题。三张图准备好后下载 Word，核对图片、可编辑中文和模型参数。生成文件保存在 `.local-data/free-v01/assignments/`。

真实模型由各自的百炼配置启用。本站的模板和课程资料可直接使用。模型调用参数见[万相异步接口](https://help.aliyun.com/zh/model-studio/wan-image-generation-and-editing-api-reference)。

## 维护课程资料

- 在 [courses.json](content/courses.json) 修改课程、课时和作业资料。保留已经发布的 ID；修改资料时递增课程 `version`，并更新 `published`。课程页支持 `?stage=…&assignment=…#assignment-detail`。
- 为每份作业保留出处、交付格式、起步建议和分发范围。八门示例课维持「示例课程」标记。公开试点内容基于课程整理稿，示例短文与 Word 演示配图由项目编写或生成。
- 更新后运行 `npm run export:release`，提交新的课程索引，并从 `dist/` 取得 Skill ZIP 和 Word 示例。通过 Obsidian 维护的额外附件可以用 `npm run publish:skill -- "/path/to/course-id"` 发布到当前本地数据目录。清单中的附件需要明确标为 `public`。

## 验收

```sh
npm test
npm run export:release -- --check
npm run build
npm start
```

GitHub Actions 在干净环境运行上述测试、索引校验和构建。本机数据、密钥和生成任务保存在 Git 忽略的目录中。
