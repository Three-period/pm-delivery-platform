// 通用「给 Article 加字段」真实变更：参数化（字段名/类型），对 Conduit 实仓做确定性补丁
// 泛化自 coverimage-change.js，覆盖 spec 中的 backend-field 任务（加字段/加接口类可控变更）
// 复用 coverImage 已验证过的锚点，保证补丁命中率
import * as repo from "../adapters/repo-adapter.js";

const FILES = {
  model: "backend/models/Article.js",
  ctrl: "backend/controllers/articles.js",
};

const SEQ_TYPE = {
  STRING: "DataTypes.STRING",
  TEXT: "DataTypes.TEXT",
  INTEGER: "DataTypes.INTEGER",
  BOOLEAN: "DataTypes.BOOLEAN",
  FLOAT: "DataTypes.FLOAT",
  DATE: "DataTypes.DATE",
};
const MIG_TYPE = {
  STRING: "Sequelize.STRING",
  TEXT: "Sequelize.TEXT",
  INTEGER: "Sequelize.INTEGER",
  BOOLEAN: "Sequelize.BOOLEAN",
  FLOAT: "Sequelize.FLOAT",
  DATE: "Sequelize.DATE",
};

const eolOf = (s) => (s.includes("\r\n") ? "\r\n" : "\n");
const stamp = () => new Date().toISOString().replace(/[^0-9]/g, "").slice(0, 14);

function mustReplace(content, find, replace, label) {
  if (!content.includes(find)) throw new Error(`补丁未命中: ${label}`);
  return content.replace(find, replace);
}

async function patchFile(rel, edits) {
  let content = await repo.readFile(rel);
  for (const [find, replace, label] of edits) {
    content = mustReplace(content, find, replace, `${rel}:${label}`);
  }
  await repo.writeFile(rel, content);
}

function migrationContent(field, type) {
  const seq = MIG_TYPE[type?.toUpperCase()] || "Sequelize.STRING";
  return `"use strict";
/** 为 Article 增加 ${field} 字段（PM 需求交付台自动生成） */
module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.addColumn("Articles", "${field}", { type: ${seq}, allowNull: true });
  },
  async down(queryInterface) {
    await queryInterface.removeColumn("Articles", "${field}");
  },
};
`;
}

// 给 Article 加一个字段：改模型 + 控制器透传 + 迁移文件，返回真实 git diff
export async function applyFieldChange({ field, type = "STRING" }) {
  if (!field || !/^[a-zA-Z][a-zA-Z0-9_]*$/.test(field)) {
    throw new Error(`非法字段名: ${field}`);
  }
  if (!(await repo.repoAvailable())) throw new Error("Conduit 仓库不可用");

  const seqType = SEQ_TYPE[type?.toUpperCase()] || "DataTypes.STRING";
  const tracked = [FILES.model, FILES.ctrl];
  await repo.gitRestore(tracked); // 幂等：先还原再应用

  // 1. 模型：在 body 字段后插入新字段
  const modelContent = await repo.readFile(FILES.model);
  const nl = eolOf(modelContent);
  await patchFile(FILES.model, [
    [
      `      body: DataTypes.TEXT,${nl}    },`,
      `      body: DataTypes.TEXT,${nl}      ${field}: ${seqType},${nl}    },`,
      "模型字段",
    ],
  ]);

  // 2. 控制器：create / update 透传该字段
  const ctrlContent = await repo.readFile(FILES.ctrl);
  const nl2 = eolOf(ctrlContent);
  await patchFile(FILES.ctrl, [
    [
      "const { title, description, body, tagList } = req.body.article;",
      `const { title, description, body, tagList, ${field} } = req.body.article;`,
      "create 解构",
    ],
    [
      `      body: body,${nl2}    });`,
      `      body: body,${nl2}      ${field}: ${field},${nl2}    });`,
      "create 入库",
    ],
    [
      `    const { title, description, body } = req.body.article;${nl2}    if (title) {`,
      `    const { title, description, body, ${field} } = req.body.article;${nl2}    if (${field} !== undefined) article.${field} = ${field};${nl2}    if (title) {`,
      "update 解构与赋值",
    ],
  ]);

  // 3. 迁移文件
  const migration = `backend/migrations/${stamp()}-add-${field}-to-article.js`;
  await repo.writeFile(migration, migrationContent(field, type));

  const diff = await repo.gitDiff(tracked);
  return { applied_files: [...tracked, migration], migration_file: migration, diff, field, type };
}
