import test from 'node:test';
import assert from 'node:assert/strict';
import { buildBulkCsv, generateSocialPost } from '../utils/socialContentGenerator.js';
import { DEFAULT_SOCIAL_CHANNELS } from '../config/socialChannels.js';

const SAMPLE_PRODUCT = {
  id: 146,
  name: 'PRO-NOUN Men’s Premium Tencel Linen Track Pant | White | D.No 1857',
  slug: 'pro-noun-mens-track-pant-white-dno-1857',
  category_name: 'Travel Wear Pant',
  fabric_details: 'Breathable Tencel Linen fabric, bio-washed. MRP: ₹1199 Wholesale ₹450.',
  moq: 1,
  variations: [
    { size: 'L TO 3XL', color_name: 'White', pieces: 4, b2b_price: 1800, set_price: 1800 },
    { size: 'L TO 2XL', color_name: 'Black', pieces: 3, b2b_price: 1350, set_price: 1350 },
  ],
};

test('generateSocialPost strips prices and respects channel character limits', () => {
  for (const channel of DEFAULT_SOCIAL_CHANNELS) {
    const post = generateSocialPost({
      product: SAMPLE_PRODUCT,
      channel,
      tone: 'new_arrival',
      language: 'en',
    });
    assert.ok(post.text.length > 0, `${channel.id} should produce non-empty text`);
    assert.ok(post.length <= channel.maxChars, `${channel.id} exceeded maxChars (${post.length} > ${channel.maxChars})`);
    assert.ok(!post.text.includes('1800'), `${channel.id} leaked b2b_price`);
    assert.ok(!post.text.includes('1350'), `${channel.id} leaked set_price`);
    assert.ok(!post.text.includes('₹1199'), `${channel.id} leaked MRP`);
    assert.ok(!post.text.includes('₹450'), `${channel.id} leaked description price`);
  }
});

test('generateSocialPost supports Hinglish and skips hashtags on WhatsApp', () => {
  const wa = DEFAULT_SOCIAL_CHANNELS.find((c) => c.id === 'whatsapp_channel');
  const post = generateSocialPost({
    product: SAMPLE_PRODUCT,
    channel: wa,
    tone: 'wholesale',
    language: 'hinglish',
  });
  assert.equal(post.hashtags.length, 0);
  assert.ok(!post.text.includes('#'));
  assert.ok(post.text.includes('https://www.pronounjeans.com/product/'));
});

test('buildBulkCsv escapes quotes and neutralizes formula injection', () => {
  const csv = buildBulkCsv([
    {
      channelName: 'Instagram',
      productCategory: 'Travel Wear Pant',
      productName: '=HYPERLINK("bad")',
      url: 'https://www.pronounjeans.com/product/x',
      imageUrl: 'https://example.com/a.jpg',
      text: 'Hello "world"\nLine 2',
      length: 20,
    },
  ]);
  assert.ok(csv.includes('"\'=HYPERLINK(""bad"")"'));
  assert.ok(csv.includes('"Hello ""world""\nLine 2"'));
});
