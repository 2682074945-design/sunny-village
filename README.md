<h1 align="center">Sunny Village</h1>
<p align="center"><strong>A 3D café game for practicing spoken English</strong></p>
<p align="center">
  <a href="#the-first-order">First order</a> ·
  <a href="#how-practice-changes">Learning design</a> ·
  <a href="#around-the-village">Village tour</a> ·
  <a href="#run-locally">Quick start</a> ·
  <a href="README.zh-CN.md">简体中文</a>
</p>

You run a small café. Your first customer wants a hot oat milk latte, and you have **no oat milk**. Do you offer a different drink or head to the market for supplies?

![Liam orders a hot oat milk latte at Sunny Brew. The ticket flags the missing ingredient, and Mochi waits on the counter.](docs/cafe.jpg)

Sunny Village is a browser game for Chinese speakers learning English. Every conversation starts with something you want to do in the village. A customer can agree to a different order, a supplier can offer a discount, and a neighbor can help you grow ingredients. You can speak or type, ask for help in Chinese, and return to the same conversation in English.

**Try the first order without an API key.** The built-in demo uses scripted responses. Connect DeepSeek or a compatible model for open-ended conversations and personalized feedback.

## The first order

On a fresh save, click the customer or press **E**. Listen to the order, then check the ticket on the left. If you know what you want to say but can't find the words, select **问Mochi** (Ask Mochi). The café cat can hear your question in Chinese without sending it to the customer.

| Ask Mochi for a phrase | Make the offer yourself |
| --- | --- |
| [![Mochi suggests an English reply after a question in Chinese.](docs/mochi.jpg)](docs/mochi.jpg) | [![Liam agrees to a classic latte. The ticket updates to show the new drink.](docs/switch.jpg)](docs/switch.jpg) |
| *“燕麦奶卖完了，怎么推荐别的？”* Mochi uses the current order and the customer's last line to suggest a reply. | *“We're out of oat milk. Would you like a classic latte instead?”* Once the customer agrees, the ticket changes. |

Choose **Classic**, check the temperature and sweetness, then **Grind → Pour → Steam → Serve**. The game checks what you actually made against the revised ticket. It deducts ingredients and calculates the sale and tip.

## How practice changes

The first time you ask for help, Mochi can model a whole sentence. If you complete a café task with help, the game records that distinction. On a later attempt, asking for help with the same skill brings up **keywords and a sentence with gaps**. You can still reveal and hear the full line.

<table>
<tr>
<td width="53%"><a href="docs/practice.jpg"><img src="docs/practice.jpg" alt="The speaking tracker marks offering a substitute as Assisted and Will Retry after the player asks Mochi for help."></a></td>
<td valign="top">

**What happens after the sale?**

Open **Menu → Speaking Skills**. In this example, the fourth row shows **Assisted** and **Will Retry** for suggesting a substitute.

The next order takes both inventory and practice history into account. If the café is still out of oat milk, another customer can give you a reason to try that offer again.

Complete the exchange independently to clear the retry flag.

</td>
</tr>
</table>

The tracker covers **eight skills** across four kinds of conversation.

| Setting | What you practice |
| --- | --- |
| Café | Confirm a custom order, suggest a substitute, clarify something you misheard, reassure a customer in a hurry |
| Market | Negotiate a price, check freshness and quantity |
| Farm | Ask for growing advice |
| Square | Make small talk |

After a conversation, open **Mochi** to review your wording. With a model connected, Mochi can quote a line you used, suggest a more natural alternative, and explain the change in Chinese. You can ask a follow-up question. The skill labels describe in-game attempts and do not measure language proficiency.

## Around the village

A shortage can change what you practice next. Offer a substitute at the counter, ask Ben for a better price, or grow oats on the farm. Each choice gives you a different reason to speak.

| Sunny Brew | Ben's Market |
| --- | --- |
| [![The player serves a latte and earns coins at the café.](docs/served.jpg)](docs/served.jpg) | [![Ben stands behind a market stall with ingredients and prices.](docs/market.jpg)](docs/market.jpg) |
| **Serve an order.** “Was that hot or iced?” | **Restock the café.** “Could you give me a discount if I buy three packs?” |
| **Sunny Farm** | **Fountain Square** |
| [![Coffee, oats and mint growing in the four plots near Rose.](docs/farm.jpg)](docs/farm.jpg) | [![Leo asks about the player's weekend beside the fountain.](docs/leo.jpg)](docs/leo.jpg) |
| **Ask Rose for advice.** “How often should I water these?” | **Catch up with Leo.** “I spent the weekend getting the café ready.” |
| **Mia's Bakery** | **Lakeside Pier** |
| [![Mia waits by a pink bakery counter with fresh pastries.](docs/bakery.jpg)](docs/bakery.jpg) | [![Mochi and the player reach the wooden pier where Captain Gus waits.](docs/pier.jpg)](docs/pier.jpg) |
| **Propose a partnership.** “What if we sold your croissants with our coffee?” | **Swap travel stories.** “What's the most interesting port you've visited?” |

The bakery and pier open as you progress. **Menu → Showcase Mode** lets you explore all six locations with a stocked café. Some gallery images use this mode. The first-order walkthrough uses a fresh save.

## Design decisions

**What keeps a conversation going?** An early version let players buy something and walk away. Running the shop created a reason to come back. Selling a latte uses milk and beans, and the next order depends on what's left. The [order generator](src/data/entrepreneurWorld.ts) combines that inventory with the [speaking tracker](src/engine/learningTracker.ts).

**When should the customer wait?** A pause after “Could I get a…” often means someone is searching for a word. At the beginner setting, the [turn detector](src/services/turnDetector.ts) waits up to 3.9 seconds after that unfinished phrase, compared with 1.65 seconds after “Yes.” These rules apply to interim speech transcripts. A final transcript can end the turn sooner.

**Who decides what a sale is worth?** The [dialogue service](src/services/entrepreneurLlm.ts) interprets the player's offer and returns an intent, such as accepting a substitute. The [game engine](src/engine/businessEngine.ts) checks stock, prices the drink and updates the balance. A friendly reply alone cannot create a sale.

## Run locally

Use Node.js 24 and npm. From a terminal, run the following commands.

```bash
git clone https://github.com/2682074945-design/sunny-village.git
cd sunny-village
npm ci
npm run dev
```

Open the address printed by Vite, usually [http://127.0.0.1:5173](http://127.0.0.1:5173), in Chrome or Edge. Use **WASD**, click the ground, or select a destination at the top. Press **E** near a character to talk. If speech recognition is unavailable, type a reply and press **Enter**.

- **Demo mode** — Leave the API key blank. The first order works with keyword matching and preset replies.
- **Model mode** — Open **Menu → DeepSeek API** to configure your own provider. Requests go directly from your browser to that provider and may incur charges. The browser stores settings, including the key, in local storage. Use a trusted device and clear the key when finished.
- **Voice** — Speech recognition depends on browser support and may use online services. The Vite development server provides an optional `/api/tts` route that sends text to a speech service. A static build omits this route and can use browser speech synthesis where available.

### Tests and build

```bash
npm test
npm run build
```

The [five automated tests](tests/village.test.mjs) cover missing ingredients, an assisted order change and sale, independent retry, an incorrect drink, and the discount cap. They run without a paid model or microphone.

### Implementation and credits

Built with React, TypeScript, Three.js, Tailwind CSS and Vite. The village combines procedural geometry with [KayKit and Kenney assets](public/models) loaded by the [scene loader](src/scene/cc0AssetLoader.ts). Earlier everyday and workplace scenarios remain available in the project under the original Lingo Town name.
