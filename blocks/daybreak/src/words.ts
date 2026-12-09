/**
 * A Mandarin word for the day, where Momentum keeps its quote. Brendan is
 * learning the language; one everyday word, seen each time the page opens, is
 * the kind of practice that sticks. Kept to common words whose pinyin and
 * meaning are not in doubt.
 */
export type Word = { hanzi: string; pinyin: string; meaning: string }

export const WORDS: Word[] = [
  { hanzi: "今天", pinyin: "jīntiān", meaning: "today" },
  { hanzi: "慢慢来", pinyin: "mànmàn lái", meaning: "take your time" },
  { hanzi: "开始", pinyin: "kāishǐ", meaning: "to begin" },
  { hanzi: "天气", pinyin: "tiānqì", meaning: "weather" },
  { hanzi: "工作", pinyin: "gōngzuò", meaning: "work" },
  { hanzi: "休息", pinyin: "xiūxi", meaning: "to rest" },
  { hanzi: "加油", pinyin: "jiāyóu", meaning: "keep going" },
  { hanzi: "线", pinyin: "xiàn", meaning: "thread" },
  { hanzi: "朋友", pinyin: "péngyou", meaning: "friend" },
  { hanzi: "喝茶", pinyin: "hē chá", meaning: "to drink tea" },
  { hanzi: "咖啡", pinyin: "kāfēi", meaning: "coffee" },
  { hanzi: "没问题", pinyin: "méi wèntí", meaning: "no problem" },
  { hanzi: "完成", pinyin: "wánchéng", meaning: "to finish" },
  { hanzi: "计划", pinyin: "jìhuà", meaning: "a plan" },
  { hanzi: "时间", pinyin: "shíjiān", meaning: "time" },
  { hanzi: "一起", pinyin: "yìqǐ", meaning: "together" },
  { hanzi: "学习", pinyin: "xuéxí", meaning: "to study" },
  { hanzi: "说话", pinyin: "shuōhuà", meaning: "to speak" },
  { hanzi: "风景", pinyin: "fēngjǐng", meaning: "scenery" },
  { hanzi: "太阳", pinyin: "tàiyáng", meaning: "the sun" },
  { hanzi: "月亮", pinyin: "yuèliang", meaning: "the moon" },
  { hanzi: "下雨", pinyin: "xià yǔ", meaning: "to rain" },
  { hanzi: "海", pinyin: "hǎi", meaning: "the sea" },
  { hanzi: "山", pinyin: "shān", meaning: "mountain" },
  { hanzi: "城市", pinyin: "chéngshì", meaning: "city" },
  { hanzi: "伦敦", pinyin: "Lúndūn", meaning: "London" },
  { hanzi: "安静", pinyin: "ānjìng", meaning: "quiet" },
  { hanzi: "重要", pinyin: "zhòngyào", meaning: "important" },
  { hanzi: "简单", pinyin: "jiǎndān", meaning: "simple" },
  { hanzi: "有意思", pinyin: "yǒu yìsi", meaning: "interesting" },
  { hanzi: "想法", pinyin: "xiǎngfǎ", meaning: "an idea" },
  { hanzi: "故事", pinyin: "gùshi", meaning: "a story" },
  { hanzi: "帮助", pinyin: "bāngzhù", meaning: "to help" },
  { hanzi: "谢谢", pinyin: "xièxie", meaning: "thank you" },
  { hanzi: "一步一步", pinyin: "yí bù yí bù", meaning: "step by step" },
  { hanzi: "散步", pinyin: "sànbù", meaning: "to go for a walk" },
  { hanzi: "帆船", pinyin: "fānchuán", meaning: "sailing boat" },
  { hanzi: "明天", pinyin: "míngtiān", meaning: "tomorrow" },
  { hanzi: "听", pinyin: "tīng", meaning: "to listen" },
  { hanzi: "晚安", pinyin: "wǎn'ān", meaning: "good night" },
]

export function wordFor(dayOfYear: number): Word {
  return WORDS[dayOfYear % WORDS.length]
}
