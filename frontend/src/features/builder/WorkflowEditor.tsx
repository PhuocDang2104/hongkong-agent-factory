import { useEffect, useState } from 'react'
import { ReactFlow, Background, Controls, applyNodeChanges, type Node, type Edge } from '@xyflow/react'
import { encode } from './graphCodec'
import { useLabel, useText } from '@/shared/i18n'
import type { Graph, Workflow } from '@/shared/api/client'

export function WorkflowEditor({
  graph,
  layout,
  select,
  selected,
  move,
  add,
  preview,
}: {
  graph: Graph
  layout: Workflow['layout']
  select: (id: string) => void
  selected: string
  move: (id: string, p: { x: number; y: number }) => void
  add: (kind: string) => void
  preview: boolean
}) {
  const label = useLabel(),
    t = useText()
  const [nodes, setNodes] = useState<Node[]>([]),
    [edges, setEdges] = useState<Edge[]>([])
  useEffect(() => {
    const model = encode(graph, layout)
    setNodes(
      model.nodes.map((n) => ({
        ...n,
        selected: n.id === selected,
        draggable: !preview,
        data: {
          ...n.data,
          label: (
            <>
              <b>{n.id === 'brief' ? t('Case brief', '個案摘要') : label(n.data.kind)}</b>
              <small>
                {Object.values(n.data.config).join(' · ') ||
                  (
                    {
                      approval: t('Independent checker', '獨立覆核者'),
                      draft: t('Missing documents', '欠缺文件'),
                      inbox: t('Test inbox only', '測試收件匣'),
                    } as Record<string, string>
                  )[n.data.kind]}
              </small>
            </>
          ),
        },
      })),
    )
    setEdges(
      model.edges.map((e) => ({
        ...e,
        type: 'smoothstep',
        label: e.data.port !== 'next' ? label(e.data.port) : '',
        labelBgStyle: { fill: '#f3f7fe' },
        labelStyle: { fill: '#263e62' },
        style: { stroke: '#6385bb' },
      })),
    )
  }, [graph, layout, selected, preview])
  return (
    <div
      className="map"
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault()
        add(e.dataTransfer.getData('application/office'))
      }}
    >
      <ReactFlow
        nodes={nodes}
        edges={edges}
        fitView
        fitViewOptions={{ padding: 0.08 }}
        minZoom={0.3}
        maxZoom={2}
        deleteKeyCode={null}
        nodesConnectable={false}
        onNodeClick={(_, n) => select(n.id)}
        onNodesChange={(changes) => setNodes((n) => applyNodeChanges(changes, n))}
        onNodeDragStop={(_, n) => move(n.id, n.position)}
        colorMode="light"
      >
        <Background gap={18} color="#c4d2e8" />
        <Controls showInteractive={false} />
      </ReactFlow>
      <div className="steps scroll">
        {graph.nodes.map((n) => (
          <button key={n.id} aria-pressed={n.id === selected} onClick={() => select(n.id)}>
            {label(n.kind)}
          </button>
        ))}
      </div>
    </div>
  )
}
