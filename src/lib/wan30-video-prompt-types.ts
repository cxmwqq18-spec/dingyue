/**
 * 视频工作台「视频类型」选择器与 wan30 提示词优化器共用的工作类型定义。
 * 只放纯数据与纯函数，前后端都能导入。
 *
 * 2026-12-17 改版：统一为 6 套（与视频模板 1:1 对应），旧 7 套 id 保留别名映射，
 * 历史草稿/优化请求里的旧 id 会自动归一化，不会失效。
 */
export type Wan30VideoTypeId =
  | "general_product"
  | "hook_ad"
  | "ugc_review"
  | "product_demo"
  | "voiceover_explainer"
  | "cinematic_launch";

export type Wan30VideoType = {
  id: Wan30VideoTypeId;
  label: string;
  /** 追加到优化请求 user message 的创作指令（英文，与工作台其他文案一致，由浏览器翻译）。 */
  instruction: string;
  /** 该类型的专属优化策略：注入优化器 user message，指导七段结构的镜头编排、
   * 口播风格与负面约束侧重。与 instruction 互补——instruction 说明"做什么"，
   * strategy 说明"怎么编排"。 */
  strategy: string;
};

/** 旧版 7 套模板/风格 id → 新 6 套 id 的兼容映射。 */
export const LEGACY_WAN30_VIDEO_TYPE_ALIASES: Record<string, Wan30VideoTypeId> = {
  general: "general_product",
  product_ad: "hook_ad",
  tiktok_ad: "hook_ad",
  social_reels: "ugc_review",
  how_to_demo: "product_demo"
};

export const WAN30_VIDEO_TYPES: readonly Wan30VideoType[] = [
  {
    id: "general_product",
    label: "General Product Video",
    instruction: "General shoppable product video: clear product proof, a buyer-relevant demonstration, and a clean final product view.",
    strategy: "结构上按「产品出场→核心功能演示→细节特写→干净收尾」四拍编排；口播为中性可信的介绍语气，每镜头一句短事实；负面约束侧重：外观/配色漂移、标签文字变形、手持抖动过强。"
  },
  {
    id: "hook_ad",
    label: "Hook & Convert Ad",
    instruction: "Hook-led short ad: a bold visual hook in the first two seconds, one key selling point shown in action, and a clear call-to-action close.",
    strategy: "结构上按「强钩子(0-2秒)→单一卖点演示→信任特写→行动号召收尾」编排，全片只讲一个核心卖点且每 2-3 秒一次切换、保持竖屏手持原生感；口播为短促广告口语（最后一句必须是明确的行动号召）；负面约束侧重：品牌标识错误、多卖点堆砌、结尾画面不稳定、口头承诺未出现过的折扣。"
  },
  {
    id: "ugc_review",
    label: "UGC Creator Review",
    instruction: "UGC review style: authentic handheld phone footage, natural casual speech, a real-use demonstration, no studio polish.",
    strategy: "结构上按「开箱或拿出→真实使用过程→主观评价→自然收尾」编排，镜头允许轻微手持晃动和生活化背景；口播为第一人称真诚分享语气，允许一处小瑕疵式表达（如“说实话一开始我怀疑…”）；负面约束侧重：过度布光、影棚感、表演痕迹过重。"
  },
  {
    id: "product_demo",
    label: "Product Demo & Details",
    instruction: "Product demo & details: step-by-step usage proof, macro material texture close-ups, accurate product handling, and a clear call to action at the end.",
    strategy: "结构上按「步骤1→步骤2→步骤3→完成态展示+行动号召」编排，每个步骤一个镜头且动作完整可跟随，中间穿插材质/细节特写，步骤间用硬切；口播为清晰的指令句（每步以动词开头）；负面约束侧重：手部动作与步骤不匹配、步骤跳序、产品状态前后不一致、材质纹理失真。"
  },
  {
    id: "voiceover_explainer",
    label: "Voiceover Explainer",
    instruction: "Voiceover explainer: off-camera narration paired with clean visual proof; no on-camera host speaking to camera.",
    strategy: "结构上按「问题/痛点提出（旁白）→产品登场与关键证据镜头→使用过程或原理解释→总结+行动号召」编排，全程无出镜主持人，画面用产品特写、手部演示、对比镜头承接旁白；口播为清晰利落的解说句（每句只传递一个信息点）；负面约束侧重：出现人物正脸对镜头讲口播、口播与画面信息不一致、大段文字字幕堆砌。"
  },
  {
    id: "cinematic_launch",
    label: "Cinematic Launch",
    instruction: "Cinematic product launch: premium lighting, slow confident camera moves, and a high-end brand finish.",
    strategy: "结构上按「暗场引入→缓慢移轨展现产品轮廓→光线揭示材质细节→品牌定版画面」编排，镜头运动缓慢自信、少于三次切换；口播极简或无口播，仅一句品牌宣言；负面约束侧重：快切、廉价光线、材质反色、多余文字元素。"
  }
];

export const WAN30_VIDEO_TYPE_IDS: readonly Wan30VideoTypeId[] = WAN30_VIDEO_TYPES.map((type) => type.id);

/** 新 id 或旧别名都能归一化到当前 6 套里的合法 id。 */
export function normalizeWan30VideoTypeId(value: unknown): Wan30VideoTypeId | undefined {
  if (typeof value !== "string") return undefined;
  const raw = value.trim();
  if (!raw) return undefined;
  if ((WAN30_VIDEO_TYPE_IDS as readonly string[]).includes(raw)) return raw as Wan30VideoTypeId;
  return LEGACY_WAN30_VIDEO_TYPE_ALIASES[raw];
}

export function isWan30VideoTypeId(value: unknown): value is Wan30VideoTypeId {
  return normalizeWan30VideoTypeId(value) !== undefined;
}

export function wan30VideoType(id: Wan30VideoTypeId | string): Wan30VideoType {
  const normalized = normalizeWan30VideoTypeId(id) ?? WAN30_VIDEO_TYPE_IDS[0];
  return WAN30_VIDEO_TYPES.find((type) => type.id === normalized) ?? WAN30_VIDEO_TYPES[0];
}
