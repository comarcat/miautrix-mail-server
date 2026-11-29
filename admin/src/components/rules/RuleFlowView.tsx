import React, { useMemo } from 'react';
import {
  Background,
  BackgroundVariant,
  Controls,
  Edge,
  Node,
  ReactFlow,
} from '@xyflow/react';
import { RuleWrite } from '../../types';

interface RuleFlowViewProps {
  rule: RuleWrite;
}

export const RuleFlowView: React.FC<RuleFlowViewProps> = ({ rule }) => {
  const nodes = useMemo<Node[]>(
    () => [
      {
        id: 'in',
        type: 'input',
        position: { x: 20, y: 100 },
        data: { label: 'Inbound message' },
        draggable: false,
      },
      ...rule.conditions.map((condition, index) => ({
        id: `c${index}`,
        position: { x: 250, y: 30 + index * 90 },
        data: { label: formatCondition(condition) },
        draggable: false,
      })),
      ...rule.actions.map((action, index) => ({
        id: `a${index}`,
        type: 'output',
        position: { x: 530, y: 40 + index * 80 },
        data: { label: action.type },
        draggable: false,
      })),
    ],
    [rule],
  );

  const edges = useMemo<Edge[]>(
    () => [
      ...rule.conditions.map((_condition, index) => ({
        id: `in-c${index}`,
        source: 'in',
        target: `c${index}`,
      })),
      ...rule.actions.map((_action, index) => ({
        id: `c-a${index}`,
        source: rule.conditions.length
          ? `c${Math.max(0, rule.conditions.length - 1)}`
          : 'in',
        target: `a${index}`,
      })),
    ],
    [rule],
  );

  return (
    <section className="card rule-flow-view" aria-label="Read-only flow view">
      <h2>Read-only flow view</h2>
      <div className="rule-flow-canvas">
        <ReactFlow
          nodes={nodes}
          edges={edges}
          nodesDraggable={false}
          nodesConnectable={false}
          elementsSelectable={false}
          fitView
        >
          <Controls showInteractive={false} />
          <Background variant={BackgroundVariant.Dots} />
        </ReactFlow>
      </div>
    </section>
  );
};

function formatCondition(condition: RuleWrite['conditions'][number]): string {
  const value = Array.isArray(condition.value)
    ? condition.value.join(', ')
    : condition.value;
  return `${condition.negate ? 'NOT ' : ''}${condition.field} ${condition.operator} ${value}`;
}
