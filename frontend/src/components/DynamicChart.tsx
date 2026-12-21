import React from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  LineChart,
  Line,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  AreaChart,
  Area,
} from 'recharts';
import { DashboardWidget } from '../lib/api';

const MATTE_PALETTE = [
  '#D6A84B', // Electric Amber
  '#7C8EA6', // Steel Slate
  '#5E9E8B', // Muted Sage
  '#B9924B', // Subtle Gold
  '#9A7AA0', // Dusty Plum
  '#B8735E', // Terracotta Matte
  '#6E8CA0', // Cool Slate Blue
  '#8C996E', // Olive Matte
];

interface DynamicChartProps {
  widget: DashboardWidget;
  height?: number;
  compact?: boolean;
}

const tooltipStyle = {
  backgroundColor: '#191B20',
  border: '1px solid #323640',
  borderRadius: '6px',
  color: '#F2F3F5',
  fontSize: '12px',
  boxShadow: '0 4px 16px rgba(0,0,0,0.45)',
};

export const DynamicChart: React.FC<DynamicChartProps> = ({ widget, height = 270, compact = false }) => {
  const xKey = widget.xKey || 'name';
  const yKeys = widget.yKeys && widget.yKeys.length > 0 ? widget.yKeys : ['value'];

  if (!widget.data || widget.data.length === 0) {
    return (
      <div className="matte-card p-5 flex items-center justify-center text-xs text-[#7A7F8A]" style={{ minHeight: height }}>
        No usable data available for this visualization.
      </div>
    );
  }

  return (
    <div className={`matte-card ${compact ? 'p-3.5' : 'p-5'} flex flex-col`}>
      <div className="mb-3">
        <h3 className="text-sm font-semibold text-[#F2F3F5] truncate">{widget.title}</h3>
        {widget.subtitle && <p className="text-xs text-[#A6AAB3] mt-0.5 truncate">{widget.subtitle}</p>}
      </div>

      <div style={{ width: '100%', height }}>
        <ResponsiveContainer width="100%" height="100%">
          {widget.chartType === 'pie' || widget.chartType === 'donut' ? (
            <PieChart>
              <Pie
                data={widget.data}
                dataKey={yKeys[0]}
                nameKey={xKey}
                cx="50%"
                cy="50%"
                innerRadius={widget.chartType === 'donut' ? '52%' : 0}
                outerRadius="78%"
                paddingAngle={2}
                stroke="#191B20"
                strokeWidth={2}
              >
                {widget.data.map((_entry, index) => (
                  <Cell key={`cell-${index}`} fill={MATTE_PALETTE[index % MATTE_PALETTE.length]} />
                ))}
              </Pie>
              <Tooltip contentStyle={tooltipStyle} itemStyle={{ color: '#F2F3F5' }} />
              <Legend
                verticalAlign="bottom"
                height={32}
                wrapperStyle={{ fontSize: '11px', color: '#A6AAB3' }}
              />
            </PieChart>
          ) : widget.chartType === 'line' ? (
            <LineChart data={widget.data} margin={{ top: 8, right: 16, left: 0, bottom: 8 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#24272E" />
              <XAxis dataKey={xKey} tick={{ fill: '#A6AAB3', fontSize: 11 }} stroke="#2E323B" />
              <YAxis tick={{ fill: '#A6AAB3', fontSize: 11 }} stroke="#2E323B" />
              <Tooltip contentStyle={tooltipStyle} />
              {yKeys.length > 1 && <Legend wrapperStyle={{ fontSize: '11px', color: '#A6AAB3' }} />}
              {yKeys.map((k, idx) => (
                <Line
                  key={k}
                  type="monotone"
                  dataKey={k}
                  stroke={MATTE_PALETTE[idx % MATTE_PALETTE.length]}
                  strokeWidth={2.2}
                  dot={{ r: 3, fill: MATTE_PALETTE[idx % MATTE_PALETTE.length] }}
                  activeDot={{ r: 5 }}
                />
              ))}
            </LineChart>
          ) : widget.chartType === 'area' ? (
            <AreaChart data={widget.data} margin={{ top: 8, right: 16, left: 0, bottom: 8 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#24272E" />
              <XAxis dataKey={xKey} tick={{ fill: '#A6AAB3', fontSize: 11 }} stroke="#2E323B" />
              <YAxis tick={{ fill: '#A6AAB3', fontSize: 11 }} stroke="#2E323B" />
              <Tooltip contentStyle={tooltipStyle} />
              {yKeys.map((k, idx) => (
                <Area
                  key={k}
                  type="monotone"
                  dataKey={k}
                  stroke={MATTE_PALETTE[idx % MATTE_PALETTE.length]}
                  fill={MATTE_PALETTE[idx % MATTE_PALETTE.length]}
                  fillOpacity={0.18}
                  strokeWidth={2}
                />
              ))}
            </AreaChart>
          ) : (
            <BarChart data={widget.data} margin={{ top: 8, right: 16, left: 0, bottom: 20 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#24272E" vertical={false} />
              <XAxis
                dataKey={xKey}
                tick={{ fill: '#A6AAB3', fontSize: 11 }}
                stroke="#2E323B"
                interval={0}
                angle={widget.data.length > 5 ? -20 : 0}
                textAnchor={widget.data.length > 5 ? 'end' : 'middle'}
                height={widget.data.length > 5 ? 50 : 30}
              />
              <YAxis tick={{ fill: '#A6AAB3', fontSize: 11 }} stroke="#2E323B" />
              <Tooltip contentStyle={tooltipStyle} cursor={{ fill: 'rgba(214, 168, 75, 0.08)' }} />
              {yKeys.length > 1 && <Legend wrapperStyle={{ fontSize: '11px', color: '#A6AAB3' }} />}
              {yKeys.map((k, idx) => (
                <Bar
                  key={k}
                  dataKey={k}
                  fill={MATTE_PALETTE[idx % MATTE_PALETTE.length]}
                  radius={[3, 3, 0, 0]}
                  maxBarSize={44}
                />
              ))}
            </BarChart>
          )}
        </ResponsiveContainer>
      </div>
    </div>
  );
};
