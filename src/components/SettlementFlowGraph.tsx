import { ArrowRight, Check, MessageSquareText } from 'lucide-react';
import { useMemo, useState } from 'react';
import type { CurrencyCode, Transfer } from '../types/trip';
import { formatMinorUnits } from '../utils/currency';

interface SettlementFlowGraphProps {
  transfers: Transfer[];
  currency: CurrencyCode;
  isLocked?: boolean;
  onMarkPaid: (transfer: Transfer) => void;
  onCopyReminder: (transfer: Transfer) => void;
  copiedReminderId?: string | null;
}

interface FlowNode {
  id: string;
  name: string;
  initials: string;
  totalMinor: number;
  x: number;
  y: number;
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/);
  if (parts.length >= 2) {
    return `${parts[0][0] ?? ''}${parts[1][0] ?? ''}`.toUpperCase();
  }
  return name.slice(0, 2).toUpperCase();
}

export function SettlementFlowGraph({
  transfers,
  currency,
  isLocked = false,
  onMarkPaid,
  onCopyReminder,
  copiedReminderId = null,
}: SettlementFlowGraphProps) {
  const [hoveredNodeId, setHoveredNodeId] = useState<string | null>(null);
  const [selectedEdgeId, setSelectedEdgeId] = useState<string | null>(null);
  const [hoveredEdgeId, setHoveredEdgeId] = useState<string | null>(null);

  const layout = useMemo(() => {
    const debtorTotals = new Map<string, { name: string; total: number }>();
    const creditorTotals = new Map<string, { name: string; total: number }>();

    for (const tx of transfers) {
      const prevFrom = debtorTotals.get(tx.fromId);
      debtorTotals.set(tx.fromId, {
        name: tx.fromName,
        total: (prevFrom?.total ?? 0) + tx.amountMinor,
      });
      const prevTo = creditorTotals.get(tx.toId);
      creditorTotals.set(tx.toId, {
        name: tx.toName,
        total: (prevTo?.total ?? 0) + tx.amountMinor,
      });
    }

    const debtors = Array.from(debtorTotals.entries()).sort(
      (a, b) => b[1].total - a[1].total,
    );
    const creditors = Array.from(creditorTotals.entries()).sort(
      (a, b) => b[1].total - a[1].total,
    );

    const maxRows = Math.max(1, debtors.length, creditors.length);
    const rowHeight = 68;
    const padTop = 34;
    const padBottom = 26;
    const width = 460;
    const height = Math.max(170, padTop + padBottom + (maxRows - 1) * rowHeight + 44);
    const leftX = 76;
    const rightX = width - 76;

    const distributeY = (count: number) => {
      if (count <= 1) return [height / 2 + 6];
      const usable = height - padTop - padBottom - 44;
      const step = usable / (count - 1);
      return Array.from({ length: count }, (_, i) => padTop + 22 + i * step);
    };

    const debtorYs = distributeY(debtors.length);
    const creditorYs = distributeY(creditors.length);

    const leftNodes: FlowNode[] = debtors.map(([id, info], idx) => ({
      id,
      name: info.name,
      initials: getInitials(info.name),
      totalMinor: info.total,
      x: leftX,
      y: debtorYs[idx],
    }));

    const rightNodes: FlowNode[] = creditors.map(([id, info], idx) => ({
      id,
      name: info.name,
      initials: getInitials(info.name),
      totalMinor: info.total,
      x: rightX,
      y: creditorYs[idx],
    }));

    const leftMap = new Map(leftNodes.map((n) => [n.id, n]));
    const rightMap = new Map(rightNodes.map((n) => [n.id, n]));
    const maxAmount = Math.max(1, ...transfers.map((t) => t.amountMinor));

    const edges = transfers.map((tx, idx) => {
      const from = leftMap.get(tx.fromId)!;
      const to = rightMap.get(tx.toId)!;
      const startX = from.x + 21;
      const endX = to.x - 23;
      const c1x = startX + (endX - startX) * 0.44;
      const c2x = startX + (endX - startX) * 0.56;
      const d = `M ${startX} ${from.y} C ${c1x} ${from.y}, ${c2x} ${to.y}, ${endX} ${to.y}`;
      // Stagger midpoint labels slightly when multiple edges converge
      const t = 0.5 + (transfers.length > 2 ? ((idx % 2 === 0 ? -1 : 1) * 0.06) : 0);
      const omt = 1 - t;
      const labelX =
        omt * omt * omt * startX +
        3 * omt * omt * t * c1x +
        3 * omt * t * t * c2x +
        t * t * t * endX;
      const labelY =
        omt * omt * omt * from.y +
        3 * omt * omt * t * from.y +
        3 * omt * t * t * to.y +
        t * t * t * to.y;
      const strokeWidth = 2 + (tx.amountMinor / maxAmount) * 4.5;
      return {
        tx,
        d,
        labelX,
        labelY,
        strokeWidth,
      };
    });

    return { width, height, leftNodes, rightNodes, edges };
  }, [transfers]);

  const activeEdgeId = hoveredEdgeId ?? selectedEdgeId;
  const focusedEdge =
    transfers.find((t) => t.id === activeEdgeId) ?? null;

  const isEdgeHighlighted = (tx: Transfer) => {
    if (hoveredNodeId) {
      return tx.fromId === hoveredNodeId || tx.toId === hoveredNodeId;
    }
    if (activeEdgeId) {
      return tx.id === activeEdgeId;
    }
    return true;
  };

  const isNodeHighlighted = (nodeId: string, side: 'from' | 'to') => {
    if (hoveredNodeId) {
      if (nodeId === hoveredNodeId) return true;
      return transfers.some((tx) =>
        side === 'from'
          ? tx.fromId === nodeId && tx.toId === hoveredNodeId
          : tx.toId === nodeId && tx.fromId === hoveredNodeId,
      );
    }
    if (focusedEdge) {
      return side === 'from'
        ? focusedEdge.fromId === nodeId
        : focusedEdge.toId === nodeId;
    }
    return true;
  };

  if (transfers.length === 0) {
    return null;
  }

  return (
    <div
      data-testid="settlement-flow-graph"
      className="border-b border-slate-200 bg-slate-50/60 px-4 py-3 space-y-2.5"
    >
      <div className="flex items-center justify-between text-[10.5px] font-semibold uppercase tracking-wide text-slate-400 px-2">
        <span className="text-rose-600">Owes</span>
        <span className="text-slate-400 normal-case font-medium tracking-normal">
          Hover or tap a person or arrow
        </span>
        <span className="text-emerald-700">Gets back</span>
      </div>

      <svg
        viewBox={`0 0 ${layout.width} ${layout.height}`}
        className="w-full h-auto select-none"
        role="img"
        aria-label="Interactive settlement flow graph showing who owes whom"
      >
        <defs>
          <marker
            id="flow-arrow-blue"
            markerUnits="userSpaceOnUse"
            markerWidth="10"
            markerHeight="10"
            refX="8.5"
            refY="5"
            orient="auto"
          >
            <path d="M 1 1.5 L 8.5 5 L 1 8.5 z" fill="#1d4ed8" />
          </marker>
          <marker
            id="flow-arrow-muted"
            markerUnits="userSpaceOnUse"
            markerWidth="10"
            markerHeight="10"
            refX="8.5"
            refY="5"
            orient="auto"
          >
            <path d="M 1 1.5 L 8.5 5 L 1 8.5 z" fill="#cbd5e1" />
          </marker>
        </defs>

        {/* Curved Flow Edges */}
        {layout.edges.map(({ tx, d, strokeWidth }) => {
          const highlighted = isEdgeHighlighted(tx);
          return (
            <g
              key={tx.id}
              data-testid={`flow-edge-${tx.fromId}-${tx.toId}`}
              className="cursor-pointer"
              onMouseEnter={() => setHoveredEdgeId(tx.id)}
              onMouseLeave={() => setHoveredEdgeId((curr) => (curr === tx.id ? null : curr))}
              onClick={() =>
                setSelectedEdgeId((curr) => (curr === tx.id ? null : tx.id))
              }
            >
              {/* Wider invisible hit path for easier hover/click */}
              <path d={d} fill="none" stroke="transparent" strokeWidth={18} />
              <path
                d={d}
                fill="none"
                stroke={highlighted ? '#2563eb' : '#cbd5e1'}
                strokeOpacity={highlighted ? 0.85 : 0.4}
                strokeWidth={highlighted ? strokeWidth : Math.max(1.5, strokeWidth * 0.7)}
                strokeLinecap="round"
                markerEnd={highlighted ? 'url(#flow-arrow-blue)' : 'url(#flow-arrow-muted)'}
                className="transition-all duration-150"
              />
            </g>
          );
        })}

        {/* Edge Amount Pills */}
        {layout.edges.map(({ tx, labelX, labelY }) => {
          const highlighted = isEdgeHighlighted(tx);
          const amountLabel = formatMinorUnits(tx.amountMinor, currency);
          const pillW = Math.max(54, amountLabel.length * 7 + 14);
          return (
            <g
              key={`lbl-${tx.id}`}
              className="cursor-pointer"
              opacity={highlighted ? 1 : 0.3}
              onMouseEnter={() => setHoveredEdgeId(tx.id)}
              onMouseLeave={() => setHoveredEdgeId((curr) => (curr === tx.id ? null : curr))}
              onClick={() =>
                setSelectedEdgeId((curr) => (curr === tx.id ? null : tx.id))
              }
            >
              <rect
                x={labelX - pillW / 2}
                y={labelY - 10}
                width={pillW}
                height={20}
                rx={10}
                fill={activeEdgeId === tx.id ? '#1d4ed8' : '#ffffff'}
                stroke={highlighted ? '#93c5fd' : '#e2e8f0'}
                strokeWidth={1.2}
              />
              <text
                x={labelX}
                y={labelY + 3.5}
                textAnchor="middle"
                fontSize={10.5}
                fontWeight={700}
                fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
                fill={activeEdgeId === tx.id ? '#ffffff' : '#1e3a8a'}
              >
                {amountLabel}
              </text>
            </g>
          );
        })}

        {/* Debtor Nodes (Left) */}
        {layout.leftNodes.map((node) => {
          const active = isNodeHighlighted(node.id, 'from');
          return (
            <g
              key={`from-${node.id}`}
              data-testid={`flow-node-debtor-${node.id}`}
              className="cursor-pointer"
              opacity={active ? 1 : 0.35}
              onMouseEnter={() => setHoveredNodeId(node.id)}
              onMouseLeave={() => setHoveredNodeId((curr) => (curr === node.id ? null : curr))}
              onClick={() =>
                setHoveredNodeId((curr) => (curr === node.id ? null : node.id))
              }
            >
              <circle
                cx={node.x}
                cy={node.y}
                r={19}
                fill="#fef2f2"
                stroke={hoveredNodeId === node.id ? '#e11d48' : '#fda4af'}
                strokeWidth={hoveredNodeId === node.id ? 2.5 : 1.6}
              />
              <text
                x={node.x}
                y={node.y + 4}
                textAnchor="middle"
                fontSize={11}
                fontWeight={700}
                fill="#be123c"
              >
                {node.initials}
              </text>
              <text
                x={node.x - 26}
                y={node.y - 3}
                textAnchor="end"
                fontSize={11.5}
                fontWeight={600}
                fill="#0f172a"
              >
                {node.name.length > 9 ? `${node.name.slice(0, 8)}…` : node.name}
              </text>
              <text
                x={node.x - 26}
                y={node.y + 10}
                textAnchor="end"
                fontSize={9.5}
                fontWeight={600}
                fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
                fill="#be123c"
              >
                −{formatMinorUnits(node.totalMinor, currency)}
              </text>
            </g>
          );
        })}

        {/* Creditor Nodes (Right) */}
        {layout.rightNodes.map((node) => {
          const active = isNodeHighlighted(node.id, 'to');
          return (
            <g
              key={`to-${node.id}`}
              data-testid={`flow-node-creditor-${node.id}`}
              className="cursor-pointer"
              opacity={active ? 1 : 0.35}
              onMouseEnter={() => setHoveredNodeId(node.id)}
              onMouseLeave={() => setHoveredNodeId((curr) => (curr === node.id ? null : curr))}
              onClick={() =>
                setHoveredNodeId((curr) => (curr === node.id ? null : node.id))
              }
            >
              <circle
                cx={node.x}
                cy={node.y}
                r={19}
                fill="#ecfdf5"
                stroke={hoveredNodeId === node.id ? '#059669' : '#6ee7b7'}
                strokeWidth={hoveredNodeId === node.id ? 2.5 : 1.6}
              />
              <text
                x={node.x}
                y={node.y + 4}
                textAnchor="middle"
                fontSize={11}
                fontWeight={700}
                fill="#047857"
              >
                {node.initials}
              </text>
              <text
                x={node.x + 26}
                y={node.y - 3}
                textAnchor="start"
                fontSize={11.5}
                fontWeight={600}
                fill="#0f172a"
              >
                {node.name.length > 9 ? `${node.name.slice(0, 8)}…` : node.name}
              </text>
              <text
                x={node.x + 26}
                y={node.y + 10}
                textAnchor="start"
                fontSize={9.5}
                fontWeight={600}
                fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
                fill="#047857"
              >
                +{formatMinorUnits(node.totalMinor, currency)}
              </text>
            </g>
          );
        })}
      </svg>

      {focusedEdge && (
        <div
          data-testid="flow-selected-detail"
          className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-blue-200 bg-white px-3 py-2 text-xs shadow-2xs"
        >
          <div className="flex min-w-0 items-center gap-1.5 font-medium text-slate-800">
            <span className="truncate font-semibold text-slate-900">
              {focusedEdge.fromName}
            </span>
            <ArrowRight className="h-3.5 w-3.5 shrink-0 text-blue-600" aria-hidden="true" />
            <span className="truncate font-semibold text-slate-900">
              {focusedEdge.toName}
            </span>
            <span className="font-mono font-semibold text-blue-700 tabular-nums ml-1">
              {formatMinorUnits(focusedEdge.amountMinor, currency)}
            </span>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => onCopyReminder(focusedEdge)}
              className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
            >
              {copiedReminderId === focusedEdge.id ? (
                <>
                  <Check className="h-3 w-3 text-emerald-700" aria-hidden="true" />
                  <span className="text-emerald-700">Copied</span>
                </>
              ) : (
                <>
                  <MessageSquareText className="h-3 w-3 text-slate-500" aria-hidden="true" />
                  <span>Remind</span>
                </>
              )}
            </button>
            <button
              type="button"
              disabled={isLocked}
              onClick={() => onMarkPaid(focusedEdge)}
              className="rounded-md bg-blue-700 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-blue-800 disabled:opacity-50 whitespace-nowrap"
            >
              Mark Paid
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
