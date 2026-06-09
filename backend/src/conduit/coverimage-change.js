// coverImage 真实变更：对 Conduit 实仓做确定性全栈补丁
// 数据层(模型) + 后端(控制器) + 迁移 + 前端(编辑器/提交/详情/列表)
// 幂等：每次先 git restore 还原，再重新应用；CRLF 换行按文件实际换行符匹配
import * as repo from "../adapters/repo-adapter.js";

const FILES = {
  model: "backend/models/Article.js",
  ctrl: "backend/controllers/articles.js",
  migration: "backend/migrations/20260608000000-add-coverimage-to-article.js",
  editor: "frontend/src/components/ArticleEditorForm/ArticleEditorForm.jsx",
  setArticle: "frontend/src/services/setArticle.js",
  detail: "frontend/src/routes/Article/Article.jsx",
  preview: "frontend/src/components/ArticlesPreview/ArticlesPreview.jsx",
};

const TRACKED = [
  FILES.model, FILES.ctrl, FILES.editor, FILES.setArticle, FILES.detail, FILES.preview,
];

const eolOf = (s) => (s.includes("\r\n") ? "\r\n" : "\n");

function mustReplace(content, find, replace, label) {
  if (!content.includes(find)) throw new Error(`补丁未命中: ${label}`);
  return content.replace(find, replace);
}

// 按文件实际换行符应用一组 [find, replace, label] 编辑
async function patchFile(rel, buildEdits) {
  let content = await repo.readFile(rel);
  const nl = eolOf(content);
  for (const [find, replace, label] of buildEdits(nl)) {
    content = mustReplace(content, find, replace, `${rel}:${label}`);
  }
  await repo.writeFile(rel, content);
}

export async function applyCoverImageChange() {
  if (!(await repo.repoAvailable())) throw new Error("Conduit 仓库不可用");

  await repo.gitRestore(TRACKED);
  await repo.removeIfExists(FILES.migration);

  // 1. 模型
  await patchFile(FILES.model, (nl) => [
    [
      `      body: DataTypes.TEXT,${nl}    },`,
      `      body: DataTypes.TEXT,${nl}      coverImage: DataTypes.STRING,${nl}    },`,
      "模型字段",
    ],
  ]);

  // 2. 控制器
  await patchFile(FILES.ctrl, (nl) => [
    [
      "const { title, description, body, tagList } = req.body.article;",
      "const { title, description, body, tagList, coverImage } = req.body.article;",
      "create 解构",
    ],
    [
      `      body: body,${nl}    });`,
      `      body: body,${nl}      coverImage: coverImage,${nl}    });`,
      "create 入库",
    ],
    [
      `    const { title, description, body } = req.body.article;${nl}    if (title) {`,
      `    const { title, description, body, coverImage } = req.body.article;${nl}    if (coverImage !== undefined) article.coverImage = coverImage;${nl}    if (title) {`,
      "update 解构与赋值",
    ],
  ]);

  // 3. 前端：编辑器表单（state + 输入框 + 提交 + 编辑预填）
  await patchFile(FILES.editor, (nl) => [
    [
      `const emptyForm = { title: "", description: "", body: "", tagList: "" };`,
      `const emptyForm = { title: "", description: "", body: "", tagList: "", coverImage: "" };`,
      "emptyForm",
    ],
    [
      "const [{ title, description, body, tagList }, setForm] = useState(",
      "const [{ title, description, body, tagList, coverImage }, setForm] = useState(",
      "form state",
    ],
    [
      ".then(({ author: { username }, body, description, tagList, title }) => {",
      ".then(({ author: { username }, body, description, tagList, title, coverImage }) => {",
      "编辑预填解构",
    ],
    [
      "setForm({ body, description, tagList, title });",
      "setForm({ body, description, tagList, title, coverImage });",
      "编辑预填 setForm",
    ],
    [
      "setArticle({ headers, slug, body, description, tagList, title })",
      "setArticle({ headers, slug, body, description, tagList, title, coverImage })",
      "提交",
    ],
    [
      `        ></FormFieldset>${nl}${nl}        <fieldset className="form-group">`,
      `        ></FormFieldset>${nl}${nl}        <FormFieldset${nl}          normal${nl}          placeholder="Cover image URL"${nl}          name="coverImage"${nl}          value={coverImage}${nl}          handler={inputHandler}${nl}        ></FormFieldset>${nl}${nl}        <fieldset className="form-group">`,
      "输入框",
    ],
  ]);

  // 4. 前端：提交服务
  await patchFile(FILES.setArticle, () => [
    [
      "async function setArticle({ body, description, headers, slug, tagList, title }) {",
      "async function setArticle({ body, coverImage, description, headers, slug, tagList, title }) {",
      "参数",
    ],
    [
      "data: { article: { title, description, body, tagList } },",
      "data: { article: { title, description, body, tagList, coverImage } },",
      "请求体",
    ],
  ]);

  // 5. 前端：文章详情展示
  await patchFile(FILES.detail, (nl) => [
    [
      "const { title, body, tagList, createdAt, author } = article || {};",
      "const { title, body, tagList, createdAt, author, coverImage } = article || {};",
      "解构",
    ],
    [
      `<h1>{title}</h1>`,
      `<h1>{title}</h1>${nl}        {coverImage && (${nl}          <img src={coverImage} alt="cover" style={{ maxHeight: 220, marginTop: 12, borderRadius: 8 }} />${nl}        )}`,
      "详情展示",
    ],
  ]);

  // 6. 前端：列表卡片展示
  await patchFile(FILES.preview, (nl) => [
    [
      `            <h1>{article.title}</h1>`,
      `            {article.coverImage && (${nl}              <img src={article.coverImage} alt="cover" style={{ width: "100%", maxHeight: 140, objectFit: "cover", borderRadius: 6, marginBottom: 8 }} />${nl}            )}${nl}            <h1>{article.title}</h1>`,
      "列表展示",
    ],
  ]);

  // 7. 迁移文件
  const migration = `"use strict";
/** 为 Article 增加 coverImage 字段（PM 需求交付台自动生成） */
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.addColumn("Articles", "coverImage", {
      type: Sequelize.STRING,
      allowNull: true,
    });
  },
  async down(queryInterface) {
    await queryInterface.removeColumn("Articles", "coverImage");
  },
};
`;
  await repo.writeFile(FILES.migration, migration);

  const applied = [...TRACKED, FILES.migration];
  const diff = await repo.gitDiff(TRACKED);
  return { applied_files: applied, diff, migration_file: FILES.migration };
}
