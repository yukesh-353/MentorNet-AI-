import { useEffect, useState, useRef, useCallback } from 'react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../contexts/AuthContext';
import { Link } from 'react-router-dom';

const ROLE_COLORS = { admin: '#ef4444', alumni: '#f97316', student: '#3b82f6' };
const ROLE_LIGHT = { admin: '#fee2e2', alumni: '#ffedd5', student: '#dbeafe' };

function getInitials(name, email) {
  if (name) return name.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2);
  return (email || 'U')[0].toUpperCase();
}

export default function NetworkGraph() {
  const { profile } = useAuth();
  const svgRef = useRef(null);
  const [nodes, setNodes] = useState([]);
  const [edges, setEdges] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState(null);
  const [stats, setStats] = useState({ total: 0, connections: 0, students: 0, alumni: 0, admins: 0 });
  const [filter, setFilter] = useState('all');
  const [dragging, setDragging] = useState(null);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [viewBox, setViewBox] = useState({ x: 0, y: 0, w: 900, h: 600 });
  const isPanning = useRef(false);
  const panStart = useRef({ x: 0, y: 0 });

  useEffect(() => {
    loadGraph();
  }, []);

  const loadGraph = async () => {
    setLoading(true);
    try {
      const [{ data: users }, { data: conns }] = await Promise.all([
        supabase.from('users').select('id,full_name,email,role,avatar_url,company,position,university').eq('approval_status', 'approved'),
        supabase.from('connections').select('requester_id,receiver_id,status').eq('status', 'accepted'),
      ]);

      const userList = users || [];
      const connList = conns || [];

      // Layout: place nodes in a circle with role-based clustering
      const W = 900, H = 600, cx = W / 2, cy = H / 2;
      const byRole = { admin: [], alumni: [], student: [] };
      userList.forEach(u => { (byRole[u.role] || byRole.student).push(u); });

      const positioned = [];
      const roleAngles = { admin: 0, alumni: (2 * Math.PI) / 3, student: (4 * Math.PI) / 3 };
      const roleRadius = { admin: 80, alumni: 200, student: 220 };

      Object.entries(byRole).forEach(([role, members]) => {
        const baseAngle = roleAngles[role];
        const spread = role === 'admin' ? Math.PI / 3 : (2 * Math.PI) / 3;
        members.forEach((u, i) => {
          const angle = baseAngle + (members.length > 1 ? (i / (members.length - 1) - 0.5) * spread : 0);
          const r = roleRadius[role] + (Math.random() - 0.5) * 40;
          positioned.push({
            ...u,
            x: cx + r * Math.cos(angle),
            y: cy + r * Math.sin(angle),
            r: role === 'admin' ? 28 : role === 'alumni' ? 24 : 20,
          });
        });
      });

      setNodes(positioned);
      setEdges(connList);
      setStats({
        total: userList.length,
        connections: connList.length,
        students: byRole.student.length,
        alumni: byRole.alumni.length,
        admins: byRole.admin.length,
      });
    } catch (e) { console.error(e); }
    finally { setLoading(false); }
  };

  const getNode = (id) => nodes.find(n => n.id === id);

  const visibleNodes = filter === 'all' ? nodes : nodes.filter(n => n.role === filter);
  const visibleEdges = edges.filter(e => {
    if (filter === 'all') return true;
    const a = getNode(e.requester_id), b = getNode(e.receiver_id);
    return a?.role === filter || b?.role === filter;
  });

  const selectedConnections = selected
    ? edges.filter(e => e.requester_id === selected.id || e.receiver_id === selected.id)
    : [];
  const connectedIds = new Set(selectedConnections.flatMap(e => [e.requester_id, e.receiver_id]));

  // Drag node
  const onNodeMouseDown = (e, node) => {
    e.stopPropagation();
    setDragging(node.id);
    setOffset({ x: e.clientX - node.x, y: e.clientY - node.y });
    setSelected(node);
  };

  const onMouseMove = useCallback((e) => {
    if (dragging) {
      const svg = svgRef.current;
      if (!svg) return;
      const rect = svg.getBoundingClientRect();
      const scaleX = viewBox.w / rect.width;
      const scaleY = viewBox.h / rect.height;
      const nx = viewBox.x + (e.clientX - rect.left) * scaleX;
      const ny = viewBox.y + (e.clientY - rect.top) * scaleY;
      setNodes(prev => prev.map(n => n.id === dragging ? { ...n, x: nx, y: ny } : n));
    } else if (isPanning.current) {
      const dx = (e.clientX - panStart.current.x) * (viewBox.w / (svgRef.current?.clientWidth || 900));
      const dy = (e.clientY - panStart.current.y) * (viewBox.h / (svgRef.current?.clientHeight || 600));
      setViewBox(v => ({ ...v, x: v.x - dx, y: v.y - dy }));
      panStart.current = { x: e.clientX, y: e.clientY };
    }
  }, [dragging, viewBox]);

  const onMouseUp = () => { setDragging(null); isPanning.current = false; };

  const onSvgMouseDown = (e) => {
    if (e.target === svgRef.current || e.target.tagName === 'svg') {
      isPanning.current = true;
      panStart.current = { x: e.clientX, y: e.clientY };
      setSelected(null);
    }
  };

  const onWheel = (e) => {
    e.preventDefault();
    const factor = e.deltaY > 0 ? 1.1 : 0.9;
    setViewBox(v => {
      const nw = v.w * factor, nh = v.h * factor;
      return { x: v.x - (nw - v.w) / 2, y: v.y - (nh - v.h) / 2, w: nw, h: nh };
    });
  };

  if (loading) return (
    <div className="min-h-screen bg-gray-900 flex items-center justify-center">
      <div className="text-center">
        <div className="w-10 h-10 border-4 border-blue-500 border-t-transparent rounded-full animate-spin mx-auto mb-3" />
        <p className="text-gray-400 text-sm">Loading network graph...</p>
      </div>
    </div>
  );

  return (
    <div className="h-screen bg-gray-900 flex flex-col overflow-hidden">
      {/* Header */}
      <div className="bg-gray-800 border-b border-gray-700 px-6 py-3 flex items-center gap-6 flex-shrink-0">
        <div>
          <h1 className="text-white font-bold text-lg">Network Graph</h1>
          <p className="text-gray-400 text-xs">Drag nodes · Scroll to zoom · Click to inspect</p>
        </div>

        {/* Stats */}
        <div className="flex gap-4 ml-4">
          {[
            { label: 'Users', value: stats.total, color: 'text-white' },
            { label: 'Connections', value: stats.connections, color: 'text-green-400' },
            { label: 'Students', value: stats.students, color: 'text-blue-400' },
            { label: 'Alumni', value: stats.alumni, color: 'text-orange-400' },
            { label: 'Admins', value: stats.admins, color: 'text-red-400' },
          ].map(s => (
            <div key={s.label} className="text-center">
              <p className={`text-lg font-bold ${s.color}`}>{s.value}</p>
              <p className="text-gray-500 text-xs">{s.label}</p>
            </div>
          ))}
        </div>

        {/* Filter */}
        <div className="ml-auto flex gap-2">
          {['all', 'student', 'alumni', 'admin'].map(f => (
            <button key={f} onClick={() => setFilter(f)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium capitalize transition-colors ${
                filter === f ? 'bg-blue-600 text-white' : 'bg-gray-700 text-gray-300 hover:bg-gray-600'
              }`}>
              {f}
            </button>
          ))}
        </div>

        <button onClick={loadGraph} className="p-2 bg-gray-700 hover:bg-gray-600 rounded-lg transition-colors" title="Refresh">
          <svg className="w-4 h-4 text-gray-300" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
          </svg>
        </button>
      </div>

      <div className="flex flex-1 overflow-hidden">
        {/* SVG Graph */}
        <svg ref={svgRef} className="flex-1 cursor-grab active:cursor-grabbing select-none"
          viewBox={`${viewBox.x} ${viewBox.y} ${viewBox.w} ${viewBox.h}`}
          onMouseMove={onMouseMove} onMouseUp={onMouseUp} onMouseLeave={onMouseUp}
          onMouseDown={onSvgMouseDown} onWheel={onWheel}>

          <defs>
            <marker id="arrow" markerWidth="6" markerHeight="6" refX="5" refY="3" orient="auto">
              <path d="M0,0 L0,6 L6,3 z" fill="#4b5563" />
            </marker>
          </defs>

          {/* Edges */}
          {visibleEdges.map((e, i) => {
            const a = getNode(e.requester_id), b = getNode(e.receiver_id);
            if (!a || !b) return null;
            const isHighlighted = selected && (connectedIds.has(a.id) && connectedIds.has(b.id));
            return (
              <line key={i}
                x1={a.x} y1={a.y} x2={b.x} y2={b.y}
                stroke={isHighlighted ? '#60a5fa' : '#374151'}
                strokeWidth={isHighlighted ? 2 : 1}
                strokeOpacity={selected && !isHighlighted ? 0.2 : 0.8}
              />
            );
          })}

          {/* Nodes */}
          {visibleNodes.map(node => {
            const isSelected = selected?.id === node.id;
            const isConnected = selected && connectedIds.has(node.id);
            const isDimmed = selected && !isSelected && !isConnected;
            const color = ROLE_COLORS[node.role] || '#6b7280';
            const light = ROLE_LIGHT[node.role] || '#f3f4f6';

            return (
              <g key={node.id} transform={`translate(${node.x},${node.y})`}
                onMouseDown={e => onNodeMouseDown(e, node)}
                style={{ cursor: 'pointer', opacity: isDimmed ? 0.25 : 1 }}>

                {/* Glow ring for selected/connected */}
                {(isSelected || isConnected) && (
                  <circle r={node.r + 6} fill="none" stroke={isSelected ? '#60a5fa' : color} strokeWidth={2} opacity={0.6} />
                )}

                {/* Node circle */}
                <circle r={node.r} fill={isSelected ? '#1d4ed8' : color} stroke={isSelected ? '#93c5fd' : '#1f2937'} strokeWidth={2} />

                {/* Avatar or initials */}
                {node.avatar_url ? (
                  <>
                    <clipPath id={`clip-${node.id}`}>
                      <circle r={node.r - 2} />
                    </clipPath>
                    <image href={node.avatar_url} x={-(node.r - 2)} y={-(node.r - 2)}
                      width={(node.r - 2) * 2} height={(node.r - 2) * 2}
                      clipPath={`url(#clip-${node.id})`} preserveAspectRatio="xMidYMid slice" />
                  </>
                ) : (
                  <text textAnchor="middle" dominantBaseline="central"
                    fill="white" fontSize={node.r * 0.6} fontWeight="bold" style={{ pointerEvents: 'none' }}>
                    {getInitials(node.full_name, node.email)}
                  </text>
                )}

                {/* Name label */}
                <text y={node.r + 14} textAnchor="middle" fill="#d1d5db" fontSize="10"
                  style={{ pointerEvents: 'none' }}>
                  {(node.full_name || node.email || '').split(' ')[0]}
                </text>

                {/* Role dot */}
                <circle cx={node.r - 4} cy={-(node.r - 4)} r={5} fill={color} stroke="#111827" strokeWidth={1.5} />
              </g>
            );
          })}
        </svg>

        {/* Side panel */}
        {selected && (
          <div className="w-72 bg-gray-800 border-l border-gray-700 flex flex-col flex-shrink-0 overflow-y-auto">
            <div className="p-5 border-b border-gray-700">
              <div className="flex items-center gap-3 mb-3">
                <div className="w-14 h-14 rounded-full flex items-center justify-center overflow-hidden flex-shrink-0"
                  style={{ backgroundColor: ROLE_COLORS[selected.role] }}>
                  {selected.avatar_url
                    ? <img src={selected.avatar_url} alt="" className="w-full h-full object-cover" />
                    : <span className="text-white font-bold text-lg">{getInitials(selected.full_name, selected.email)}</span>
                  }
                </div>
                <div className="min-w-0">
                  <p className="text-white font-bold truncate">{selected.full_name || selected.email}</p>
                  <span className="text-xs px-2 py-0.5 rounded-full capitalize font-medium"
                    style={{ backgroundColor: ROLE_LIGHT[selected.role], color: ROLE_COLORS[selected.role] }}>
                    {selected.role}
                  </span>
                </div>
                <button onClick={() => setSelected(null)} className="ml-auto text-gray-500 hover:text-gray-300 flex-shrink-0">
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>
                </button>
              </div>
              {selected.position && <p className="text-gray-300 text-sm">{selected.position}{selected.company ? ` · ${selected.company}` : ''}</p>}
              {selected.university && <p className="text-gray-400 text-xs mt-1">{selected.university}</p>}
              <Link to={`/user/${selected.id}`}
                className="mt-3 flex items-center gap-1.5 px-3 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-medium rounded-lg transition-colors w-full justify-center">
                <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
                </svg>
                View Full Profile
              </Link>
            </div>

            <div className="p-4">
              <p className="text-gray-400 text-xs font-semibold uppercase tracking-wider mb-3">
                Connections ({selectedConnections.length})
              </p>
              {selectedConnections.length === 0
                ? <p className="text-gray-500 text-sm">No accepted connections yet</p>
                : selectedConnections.map(e => {
                    const otherId = e.requester_id === selected.id ? e.receiver_id : e.requester_id;
                    const other = getNode(otherId);
                    if (!other) return null;
                    return (
                      <button key={otherId} onClick={() => setSelected(other)}
                        className="w-full flex items-center gap-3 py-2.5 hover:bg-gray-700 rounded-xl px-2 transition-colors text-left">
                        <div className="w-8 h-8 rounded-full flex items-center justify-center flex-shrink-0 overflow-hidden text-xs font-bold text-white"
                          style={{ backgroundColor: ROLE_COLORS[other.role] }}>
                          {other.avatar_url
                            ? <img src={other.avatar_url} alt="" className="w-full h-full object-cover" />
                            : getInitials(other.full_name, other.email)
                          }
                        </div>
                        <div className="min-w-0">
                          <p className="text-gray-200 text-sm font-medium truncate">{other.full_name || other.email}</p>
                          <p className="text-gray-500 text-xs capitalize">{other.role}</p>
                        </div>
                      </button>
                    );
                  })
              }
            </div>
          </div>
        )}
      </div>

      {/* Legend */}
      <div className="bg-gray-800 border-t border-gray-700 px-6 py-2 flex items-center gap-6 flex-shrink-0">
        {Object.entries(ROLE_COLORS).map(([role, color]) => (
          <div key={role} className="flex items-center gap-2">
            <div className="w-3 h-3 rounded-full" style={{ backgroundColor: color }} />
            <span className="text-gray-400 text-xs capitalize">{role}</span>
          </div>
        ))}
        <span className="text-gray-600 text-xs ml-auto">Lines = accepted connections</span>
      </div>
    </div>
  );
}
