import './diagramEnvironment'
import { renderMermaidSVG } from 'beautiful-mermaid'

// All layout work runs off the main thread. SVG is consumed as an image, never inserted into the page.
self.onmessage = ({data}:{data:{code:string;dark:boolean}}) => {
  try {
    const svg = renderMermaidSVG(data.code, {
      bg: data.dark ? '#132338' : '#f5f8ff',
      fg: data.dark ? '#e1ecff' : '#162f58',
      accent: data.dark ? '#87b8ff' : '#245fe6',
      line: data.dark ? '#83a8d7' : '#7a98c7',
      font: 'Arial', padding: 15, nodeSpacing: 18, layerSpacing: 26,
    })
    postMessage('data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg))
  } catch { postMessage('') }
}
