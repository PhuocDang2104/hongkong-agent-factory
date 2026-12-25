// Reviewed Factory outputs from scripts/benchmark-pip-factory.py, with short UI labels.
import type { Graph } from './pipeline'

export const procurementGraphs:Record<string,Graph> = {
  "acb-tenders": {
    nodes: [
      {"id":"apify","position":{"x":0,"y":-182},"data":{"skill":"apify","text":"x"},"type":"skill"},
      {"id":"feed-b","position":{"x":0,"y":0},"data":{"skill":"apify","text":"facebook"},"type":"skill"},
      {"id":"feed-c","position":{"x":0,"y":182},"data":{"skill":"apify","text":"linkedin"},"type":"skill"},
      {"id":"merge","position":{"x":222,"y":0},"data":{"skill":"merge","label":"Pool mentions"},"type":"skill"},
      {"id":"unique","position":{"x":444,"y":0},"data":{"skill":"unique","label":"Unique posts","text":"@posts"},"type":"skill"},
      {"id":"documentSummary","position":{"x":666,"y":-182},"data":{"skill":"documentSummary","label":"VNPT Summary","text":"@posts"},"type":"skill"},
      {"id":"sentiment","position":{"x":666,"y":0},"data":{"skill":"sentiment","label":"VNPT Sentiment","text":"@posts"},"type":"skill"},
      {"id":"verifyPosts","position":{"x":666,"y":182},"data":{"skill":"merge","label":"Verify sources","text":"@verify-posts"},"type":"skill"},
      {"id":"ranking","position":{"x":888,"y":0},"data":{"skill":"merge","label":"Rank suppliers","text":"@pulse"},"type":"skill"},
      {"id":"output","position":{"x":1110,"y":0},"data":{"skill":"output","label":"Supplier ranking"},"type":"skill"},
    ],
    edges: [
      {"id":"apify>merge","source":"apify","target":"merge"},
      {"id":"feed-b>merge","source":"feed-b","target":"merge"},
      {"id":"feed-c>merge","source":"feed-c","target":"merge"},
      {"id":"merge>unique","source":"merge","target":"unique"},
      {"id":"unique>documentSummary","source":"unique","target":"documentSummary"},
      {"id":"unique>sentiment","source":"unique","target":"sentiment"},
      {"id":"unique>verifyPosts","source":"unique","target":"verifyPosts"},
      {"id":"documentSummary>ranking","source":"documentSummary","target":"ranking"},
      {"id":"sentiment>ranking","source":"sentiment","target":"ranking"},
      {"id":"verifyPosts>ranking","source":"verifyPosts","target":"ranking"},
      {"id":"ranking>output","source":"ranking","target":"output"},
    ],
  },
  "acb-calls": {
    nodes: [
      {"id":"operation","position":{"x":0,"y":0},"data":{"skill":"operation","label":"My recordings","text":"@library"},"type":"skill"},
      {"id":"stt","position":{"x":222,"y":0},"data":{"skill":"stt","label":"VNPT SmartVoice","text":"@recordings"},"type":"skill"},
      {"id":"unique","position":{"x":444,"y":0},"data":{"skill":"unique","label":"Unique calls","text":"@calls"},"type":"skill"},
      {"id":"verifyCalls","position":{"x":666,"y":-273},"data":{"skill":"merge","label":"Verify calls","text":"@verify-calls"},"type":"skill"},
      {"id":"conversationSummary","position":{"x":666,"y":-91},"data":{"skill":"conversationSummary","label":"VNPT Summary","text":"@calls"},"type":"skill"},
      {"id":"sentiment","position":{"x":666,"y":91},"data":{"skill":"sentiment","label":"VNPT Sentiment","text":"@calls"},"type":"skill"},
      {"id":"merge","position":{"x":666,"y":273},"data":{"skill":"merge","label":"Coaching checks","text":"@rubric"},"type":"skill"},
      {"id":"ranking","position":{"x":888,"y":0},"data":{"skill":"merge","label":"Score calls","text":"@call-rank"},"type":"skill"},
      {"id":"output","position":{"x":1110,"y":0},"data":{"skill":"output","label":"Coaching report"},"type":"skill"},
    ],
    edges: [
      {"id":"operation>stt","source":"operation","target":"stt"},
      {"id":"stt>unique","source":"stt","target":"unique"},
      {"id":"unique>verifyCalls","source":"unique","target":"verifyCalls"},
      {"id":"unique>conversationSummary","source":"unique","target":"conversationSummary"},
      {"id":"unique>sentiment","source":"unique","target":"sentiment"},
      {"id":"unique>merge","source":"unique","target":"merge"},
      {"id":"verifyCalls>ranking","source":"verifyCalls","target":"ranking"},
      {"id":"conversationSummary>ranking","source":"conversationSummary","target":"ranking"},
      {"id":"sentiment>ranking","source":"sentiment","target":"ranking"},
      {"id":"merge>ranking","source":"merge","target":"ranking"},
      {"id":"ranking>output","source":"ranking","target":"output"},
    ],
  },
}
