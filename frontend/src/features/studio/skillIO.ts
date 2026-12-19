import type { NativeSkill } from './recipes'
import type { Tool } from './skillCatalog'

const formats: Record<NativeSkill, [string, string]> = {
  x: ['Sample X posts', 'One row per post'],
  facebook: ['Sample Facebook posts and image captions', 'Posts with image labels'],
  linkedin: ['Sample company posts', 'Company updates'],
  rss: ['Sample feed entries', 'Topic and headline pairs'],
  input: ['Multiline sample text', 'One item per line'],
  vision: ['Rows with [Image] annotations', 'Image labels as text'],
  extract: ['Posts or headlines', 'Plain text without hashtag markers'],
  parse: ['Topic and title pairs', 'Rows with normalized separators'],
  merge: ['Two or more streams of rows', 'One combined stream'],
  unique: ['Rows with repeated values', 'Distinct rows'],
  filter: ['Rows and comma-separated keywords', 'Matching rows'],
  limit: ['Rows and a limit from 1 to 100', 'The first N rows'],
  analyze: ['Current stories and previously seen items', 'New stories only'],
  model: ['New stories from the novelty agent', 'Formatted brief or counts by topic'],
  stt: ['Audio · sample transcript', 'Transcribed text'],
  tts: ['Text to read aloud', 'Voice script preview'],
  conversationSummary: ['Conversation transcript', 'STT + GenAI summary preview'],
  ocr: ['Photo or scan · sample text layer', 'Recognized document text'],
  informationExtraction: ['Text from a known document template', 'Named fields and values'],
  documentSummary: ['Document text', 'Summary of key points'],
  vnSocial: ['Sample vnSocial topic feed', 'Trending topics'],
  sentiment: ['Social posts and comments', 'Positive, neutral or negative labels'],
  smartbotIn: ['Sample message from a selected channel', 'Message text for the workflow'],
  smartbotReply: ['Agent output and reply template', 'Channel reply preview'],
  smartbotNotify: ['Event or agent result', 'Notification draft'],
}

export function skillIO(item: Tool) {
  const key = typeof item === 'string' ? item : item.base
  const [input, output] = key ? formats[key] : ['One text item per line', 'Processed rows']
  if (typeof item === 'string' || !item.steps.length) return [input, output]
  return [input, item.steps.some(step => step.op === 'email') ? 'Extracted email addresses' : output + ' · custom rules']
}
