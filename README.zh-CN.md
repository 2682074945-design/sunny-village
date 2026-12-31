[English](README.md) · 简体中文

# Sunny Village · 3D AI 英语口语小镇

顾客点了一杯燕麦拿铁，你的燕麦奶库存却是 0。怎么用英语说明情况，让对方愿意换一杯？

Sunny Village 是一个可在浏览器运行的口语练习原型。玩家在咖啡馆、市场、农场、广场、烘焙坊和湖畔码头之间走动，一边经营小店，一边练习确认订单、推荐替代品、进货议价和日常寒暄。

![咖啡店首单中，玩家需要回应顾客的燕麦拿铁需求，左侧订单显示燕麦奶缺货，右下方可向店猫 Mochi 求助。](docs/cafe.jpg)

## 走完第一单

1. 在新存档中点击顾客或按 E，听顾客点单。
2. 点「问 Mochi」，用中文说或输入「燕麦奶没了，怎么推荐经典拿铁？」。店猫结合当前订单和顾客上一句话提供英语示范。
3. 回到对话，自己开口或打字回复 *Sorry, we're out of oat milk. Would you like a classic latte instead?*
4. 顾客同意后，按更新的小票制作并交付饮品。系统检查配方、温度和甜度，扣减库存并结算。

## 产品设计

| 玩家遇到的问题 | 交互设计 | 实现 |
| --- | --- | --- |
| 自由对话不知道聊什么 | 从库存和订单生成沟通任务。玩家可以协商换单，也可以补货。 | [订单事件](src/data/entrepreneurWorld.ts) |
| 知道想说什么，临时想不起英语 | Mochi 提供中文解释和英文示范。已借助提示完成的店内技能再次求助时，优先给关键词和填空，允许展开整句。 | [对话与语音交互](src/components/VillageDialogueBar.tsx) |
| 跟读一句后，如何知道能否独立表达 | 记录 8 类口语技能的接触、求助和独立完成情况。后续订单结合库存，优先安排需要再练的店内表达。 | [学习记录](src/engine/learningTracker.ts) |
| 对话同意改单，库存却不够 | 模型返回意图和对话，程序检查原料、限制折扣并计算收入。 | [对话服务](src/services/entrepreneurLlm.ts) · [经营规则](src/engine/businessEngine.ts) |

## 本地运行

使用 Node.js 24 和 npm，在仓库根目录执行以下命令。

```bash
npm ci
npm run dev
```

用 Chrome 或 Edge 打开终端提示的本地地址，默认访问 http://127.0.0.1:5173 。如果麦克风不可用，可以直接打字。

- **无需密钥试用**　留空 API Key 即可使用内置规则体验第一单。规则演示通过关键词匹配，不能用于衡量真实口语水平。
- **模型对话**　在 Menu 的 API 设置中配置自己的 DeepSeek 或兼容接口。浏览器将请求直接发送到所选服务，配置保存在当前站点的 localStorage。仅在可信设备上使用，避免输入敏感信息，使用后清空密钥。服务商可能按量收费。
- **语音**　识别能力取决于浏览器。开发服务器提供 /api/tts 语音合成代理，使用时会向外部服务发送待朗读文本。静态构建不包含该代理，浏览器语音可用时可回退。

## 验证

```bash
npm test
npm run build
```

[自动化测试](tests/village.test.mjs)覆盖缺货拦截、免密钥求助与改单结算、辅助后复练、错误出杯和折扣上限。测试不调用付费模型，也不评估真实用户的学习效果。

## 技术与素材

React、TypeScript、Three.js、Vite 和 Tailwind CSS。3D 场景使用程序化建模及 KayKit、Kenney 模型，见 [模型加载器](src/scene/cc0AssetLoader.ts) 和 [模型目录](public/models)。早期的生活与职场练习模式保留在项目中，部分内部标识沿用 Lingo Town。
