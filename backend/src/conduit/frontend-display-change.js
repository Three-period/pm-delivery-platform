// 通用「给文章前端加字段展示」真实变更：参数化（字段名/类型），改 Conduit 前端详情页 + 列表卡片
// 与 field-change.js 配套，实现加字段需求的跨栈一致性（后端字段 → 前端展示）
// 幂等：已插入过则跳过；每次先 gitRestore 目标文件再改
import * as repo from "../adapters/repo-adapter.js";

const FILES = {
  detail: "frontend/src/routes/Article/Article.jsx",
  preview: "frontend/src/components/ArticlesPreview/ArticlesPreview.jsx",
};

const eolOf = (s) => (s.includes("\r\n") ? "\r\n" : "\n");

// 按字段类型生成展示 JSX 片段（统一用 article.<field>，不依赖解构，更鲁棒）
function displaySnippet(field, type) {
  const t = (type || "STRING").toUpperCase();
  const cls = `article-${field}`;
  if (t === "INTEGER" || t === "FLOAT") {
    return `{article.${field} != null && <span className="${cls}" style={{ marginRight: 12, color: "#888", fontSize: 14 }}>📊 {article.${field}}</span>}`;
  }
  if (t === "BOOLEAN") {
    return `{article.${field} && <span className="${cls}" style={{ marginRight: 8, padding: "1px 8px", borderRadius: 10, background: "#eef", fontSize: 12 }}>${field}</span>}`;
  }
  if (t === "DATE") {
    return `{article.${field} && <span className="${cls}" style={{ marginRight: 12, color: "#888", fontSize: 13 }}>{new Date(article.${field}).toLocaleString()}</span>}`;
  }
  // STRING / TEXT / URL
  return `{article.${field} && <span className="${cls}" style={{ marginRight: 12, color: "#666" }}>{article.${field}}</span>}`;
}

function mustReplace(content, find, replace, label) {
  if (!content.includes(find)) throw new Error(`补丁未命中: ${label}`);
  return content.replace(find, replace);
}

// 幂等：已含 marker 则跳过插入
async function patchIdempotent(rel, marker, buildEdits) {
  let content = await repo.readFile(rel);
  if (content.includes(marker)) return;
  const nl = eolOf(content);
  for (const [find, replace, label] of buildEdits(nl)) {
    content = mustReplace(content, find, replace, `${rel}:${label}`);
  }
  await repo.writeFile(rel, content);
}

export async function applyFrontendDisplayChange({ field, type = "STRING" }) {
  if (!field || !/^[a-zA-Z][a-zA-Z0-9_]*$/.test(field)) {
    throw new Error(`非法字段名: ${field}`);
  }
  if (!(await repo.repoAvailable())) throw new Error("Conduit 仓库不可用");

  const marker = `article-${field}`;
  await repo.gitRestore([FILES.detail, FILES.preview]); // 幂等：先还原再改
  const snippet = displaySnippet(field, type);

  // 详情页：标题下方展示
  await patchIdempotent(FILES.detail, marker, (nl) => [
    [`<h1>{title}</h1>`, `<h1>{title}</h1>${nl}        ${snippet}`, "详情展示"],
  ]);
  // 列表卡片：标题上方展示
  await patchIdempotent(FILES.preview, marker, (nl) => [
    [`<h1>{article.title}</h1>`, `${snippet}${nl}            <h1>{article.title}</h1>`, "列表展示"],
  ]);

  const diff = await repo.gitDiff([FILES.detail, FILES.preview]);
  return { applied_files: [FILES.detail, FILES.preview], diff, field, type };
}
