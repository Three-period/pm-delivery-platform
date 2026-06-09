// 轻量 ID 生成：prefix_<时间戳36进制><随机6位>
// MVP 阶段不引入 uuid 依赖，够用且可读
export function genId(prefix) {
  const t = Date.now().toString(36);
  const r = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${t}${r}`;
}
