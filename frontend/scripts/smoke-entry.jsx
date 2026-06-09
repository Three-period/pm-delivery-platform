// 冒烟测试入口：用真实卡片数据 SSR 渲染所有面板组件，捕捉运行时错误
import { renderToStaticMarkup } from "react-dom/server";
import { StageStepper } from "../src/components/StageStepper.jsx";
import { RequirementCardPanel } from "../src/components/RequirementCardPanel.jsx";
import { GatePanel } from "../src/components/GatePanel.jsx";
import { ContextPackagePanel } from "../src/components/ContextPackagePanel.jsx";
import { TestReadinessPanel } from "../src/components/TestReadinessPanel.jsx";
import { EvidenceTimeline } from "../src/components/EvidenceTimeline.jsx";
import { IntakePanel } from "../src/components/IntakePanel.jsx";
import { ConfirmBar } from "../src/components/ConfirmBar.jsx";
import card from "../../data/cards/card_cover_image_001.json";

const gate = {
  stage: "release", result: "pass", reason: "准出条件已满足",
  admission: "a", exit_criteria: "e", failure_handling: "f", human_confirm_point: "h",
};

const html =
  renderToStaticMarkup(<StageStepper card={card} />) +
  renderToStaticMarkup(<RequirementCardPanel card={card} />) +
  renderToStaticMarkup(<GatePanel gate={gate} />) +
  renderToStaticMarkup(<ContextPackagePanel card={card} />) +
  renderToStaticMarkup(<TestReadinessPanel card={card} />) +
  renderToStaticMarkup(<EvidenceTimeline items={card.evidence} />) +
  renderToStaticMarkup(<IntakePanel busy={false} onSubmit={() => {}} onLoadDemo={() => {}} />) +
  renderToStaticMarkup(
    <ConfirmBar
      card={{ ...card, stage_status: "waiting_user" }}
      gate={gate}
      busy={false}
      onConfirm={() => {}}
      onReturn={() => {}}
    />
  );

process.stdout.write("SMOKE_LEN=" + html.length + "\n");
process.stdout.write("HAS_COVER=" + html.includes("coverImage") + "\n");
process.stdout.write("HAS_STAGE=" + html.includes("需求澄清") + "\n");
process.stdout.write("HAS_SCENARIO=" + html.includes("正常路径") + "\n");
process.stdout.write("HAS_EVIDENCE=" + html.includes("Orchestrator") + "\n");
