import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'vite';

const server = await createServer({
  configFile: false, server: { middlewareMode: true, hmr: false, watch: null },
  optimizeDeps: { noDiscovery: true }, appType: 'custom',
});
after(() => server.close());
const business = await server.ssrLoadModule('/src/engine/businessEngine.ts');
const learning = await server.ssrLoadModule('/src/engine/learningTracker.ts');
const { generateNextCustomerEvent } = await server.ssrLoadModule('/src/data/entrepreneurWorld.ts');
const { askMochiBuddy, sendCustomerServiceTurn } = await server.ssrLoadModule('/src/services/entrepreneurLlm.ts');
const fresh = business.createInitialBusinessState;
const newLearner = learning.createInitialLearningState;
const config = { apiKey: '' };
const latte = { drinkId: 'latte', temp: 'hot', sugar: 'regular' };

test('首单在缺货时触发替代品练习，出杯失败不扣原料', () => {
  const shop = fresh();
  const event = generateNextCustomerEvent(shop, newLearner());
  assert.equal(event.targetSkillId, 'suggest_substitute');
  const before = structuredClone(shop);
  const result = business.serveCraftedDrink(shop, event.requestedDrink, event.requestedDrink);
  assert.equal(result.ok, false);
  assert.deepEqual(result.state, before);
});

test('免 Key 演示中可中文求助、英文改单、交付并结算', async () => {
  const shop = fresh();
  const event = generateNextCustomerEvent(shop, newLearner());
  const hint = await askMochiBuddy({config, npcName: event.customer.name,
    userChineseQuery: '燕麦奶卖完了怎么说？', lastNpcLineEn: event.openingEn,
    contextDesc: event.situationZh, fallbackHint: event.onDemandHint});
  assert.match(hint.suggested_en, /out of oat milk/i);
  const response = await sendCustomerServiceTurn({config, business: shop, event,
    history: [], userText: hint.suggested_en});
  assert.equal(response.order_confirmed, true);
  assert.equal(response.accepted_substitute_drink_id, 'latte');
  const expected = {...event.requestedDrink, drinkId: response.accepted_substitute_drink_id};
  const result = business.serveCraftedDrink(shop, latte, expected);
  assert.equal(result.data.matchQuality, 'perfect');
  assert.equal(result.state.inventory.milk, shop.inventory.milk - 1);
  assert.equal(result.state.inventory.oat_milk, 0);
  assert.equal(result.state.coins, shop.coins + result.data.earnedCoins);
  assert.ok(result.data.earnedCoins > 0);
});

test('借助提示完成后优先复练，独立完成后解除薄弱标记', () => {
  const skillId = 'clarify_misheard';
  const base = newLearner();
  assert.equal(Object.keys(base.skills).length, 8);
  const assisted = learning.recordSkillAttempt(base, {skillId, usedHelp:true, succeeded:true});
  assert.equal(assisted.skills[skillId].status, 'assisted');
  assert.equal(learning.getPriorityShopSkill(assisted), skillId);
  const shop = fresh();
  shop.inventory.oat_milk = 1;
  assert.equal(generateNextCustomerEvent(shop, assisted).targetSkillId, skillId);
  const independent = learning.recordSkillAttempt(assisted, {skillId, usedHelp:false, succeeded:true});
  assert.equal(independent.skills[skillId].status, 'independent');
  assert.equal(independent.skills[skillId].suspectedWeakness, false);
  assert.notEqual(learning.getPriorityShopSkill(independent), skillId);
});

test('错误品类消耗原料但不增加收入', () => {
  const shop = fresh();
  const res = business.serveCraftedDrink(shop, latte, {...latte, drinkId:'iced_americano'});
  assert.equal(res.data.matchQuality, 'wrong');
  assert.equal(res.state.coins, shop.coins);
  assert.equal(res.state.inventory.beans, shop.inventory.beans - 1);
});

test('多次议价不能叠加突破 25% 折扣上限', () => {
  const first = business.applyNegotiatedDiscount(fresh(), 'great_discount');
  const second = business.applyNegotiatedDiscount(first.state, 'small_discount');
  assert.equal(second.state.activeMarketDiscount, 0.25);
});
