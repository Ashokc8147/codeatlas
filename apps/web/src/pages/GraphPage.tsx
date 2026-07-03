import { useMemo } from 'react';
import { useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  ReactFlow, Background, Controls, MiniMap,
  type Node, type Edge,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import { Loader2 } from 'lucide-react';
import { api } from '../lib/api';
import RepoNav from '../components/RepoNav';
import Card from '../components/Card';

const typeColors: Record<string, string> = {
  class: '#6366f1',
  function: '#34d399',
  method: '#22d3ee',
  interface: '#fbbf24',
  file: '#94a3b8',
  module: '#a78bfa',
};

export default function GraphPage() {
  const { id } = useParams<{ id: string }>();

  const { data, isLoading } = useQuery({
    queryKey: ['graph', id],
    queryFn: () => api.getGraph(id!),
    enabled: !!id,
  });

  const { nodes, edges } = useMemo(() => {
    if (!data?.graph) return { nodes: [], edges: [] };

    const fileGroups = new Map<string, typeof data.graph.nodes>();
    for (const node of data.graph.nodes) {
      const group = fileGroups.get(node.file_path) ?? [];
      group.push(node);
      fileGroups.set(node.file_path, group);
    }

    const flowNodes: Node[] = [];
    let yOffset = 0;

    for (const [filePath, fileNodes] of fileGroups) {
      fileNodes.forEach((node, idx) => {
        flowNodes.push({
          id: node.id,
          position: { x: idx * 220, y: yOffset },
          data: {
            label: (
              <div className="text-xs">
                <div className="font-semibold">{node.name}</div>
                <div className="text-slate-400 truncate max-w-[160px]">{node.node_type}</div>
              </div>
            ),
          },
          style: {
            background: typeColors[node.node_type] ?? '#475569',
            color: '#fff',
            border: 'none',
            borderRadius: 8,
            padding: '8px 12px',
            fontSize: 12,
            minWidth: 140,
          },
        });
      });
      yOffset += 120;
    }

    const nodeNameToId = new Map(
      data.graph.nodes.map((n) => [`${n.file_path}:${n.name}`, n.id]),
    );

    const flowEdges: Edge[] = data.graph.edges
      .map((edge) => {
        const sourceId = nodeNameToId.get(`${edge.source_file}:${edge.source_name}`);
        const targetId = nodeNameToId.get(`${edge.target_file}:${edge.target_name}`);
        if (!sourceId || !targetId) return null;
        return {
          id: edge.id,
          source: sourceId,
          target: targetId,
          label: edge.edge_type,
          animated: edge.edge_type === 'calls',
          style: { stroke: '#64748b' },
        } satisfies Edge;
      })
      .filter(Boolean) as Edge[];

    return { nodes: flowNodes, edges: flowEdges };
  }, [data]);

  return (
    <div>
      <RepoNav />

      <Card title="Architecture Graph" subtitle="Interactive visualization of code structure and relationships">
        {isLoading ? (
          <div className="flex justify-center py-20">
            <Loader2 className="w-8 h-8 animate-spin text-brand-400" />
          </div>
        ) : nodes.length === 0 ? (
          <div className="text-center py-20 text-slate-400">
            No graph data available. Index a repository with parseable code files.
          </div>
        ) : (
          <div className="h-[600px] rounded-lg overflow-hidden border border-slate-800">
            <ReactFlow
              nodes={nodes}
              edges={edges}
              fitView
              minZoom={0.1}
              maxZoom={2}
            >
              <Background color="#334155" gap={20} />
              <Controls />
              <MiniMap
                nodeColor={(n) => (n.style?.background as string) ?? '#475569'}
                maskColor="rgba(15, 23, 42, 0.8)"
              />
            </ReactFlow>
          </div>
        )}

        <div className="flex flex-wrap gap-4 mt-4">
          {Object.entries(typeColors).map(([type, color]) => (
            <div key={type} className="flex items-center gap-2 text-sm">
              <div className="w-3 h-3 rounded" style={{ background: color }} />
              <span className="text-slate-400 capitalize">{type}</span>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}
